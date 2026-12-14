"""Buying event tickets. The same rules as art: the server prices it, the order is saved before money moves, and it counts as
paid only on Paystack's word. Each ticket gets a short code that is shown at the door."""

import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app import db, events, notices, paystack
from app.catalogue import Camel

log = logging.getLogger("uncollos.tickets")

HOLD_MINUTES = 15  # while someone is paying, their tickets are kept for them
MAX_PER_ORDER = 10
CODE_LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"  # no 0/O or 1/I: a code may be read aloud at a door


class TicketOrder(Camel):
    id: str
    event_id: str | None = None
    event_title: str
    ticket_name: str
    venue: str
    city: str
    starts_at: str
    qty: int
    total: int
    status: str
    codes: list[str] = []


class Started(Camel):
    order: TicketOrder
    pay_url: str | None = None  # None: a free ticket, already yours


def available() -> bool:
    return db.table_exists("ticket_orders")


def _need() -> None:
    if not available():
        raise HTTPException(status_code=503, detail="Ticket sales are being set up. Try again shortly.")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _uuid(value: str, what: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=404, detail=what)


def _one(order_id: str) -> dict | None:
    rows = db.select("ticket_orders", {"select": "*", "id": f"eq.{order_id}", "limit": "1"})
    return rows[0] if rows else None


def _codes(order_ids: list[str]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    if order_ids:
        for t in db.select("tickets", {"select": "order_id,seq,code", "order_id": f"in.({','.join(order_ids)})", "order": "order_id,seq"}):
            out.setdefault(t["order_id"], []).append(t["code"])
    return out


def _shape(row: dict, codes: list[str]) -> TicketOrder:
    fields = {k: row.get(k) for k in TicketOrder.model_fields if k != "codes"}
    return TicketOrder(**fields, codes=codes if row["status"] == "paid" else [])


def out(row: dict) -> TicketOrder:
    return _shape(row, _codes([row["id"]]).get(row["id"], []))


def _held_by_others(ticket_id: str, user_id: str) -> int:
    cutoff = (_now() - timedelta(minutes=HOLD_MINUTES)).isoformat()
    rows = db.select("ticket_orders", {"select": "user_id,qty", "ticket_id": f"eq.{ticket_id}", "status": "eq.waiting", "created_at": f"gte.{cutoff}"})
    return sum(r["qty"] for r in rows if r["user_id"] != user_id)


def buy(user_id: str, email: str | None, ticket_id: str, qty: int, expected_total: int, callback_url: str) -> Started:
    _need()
    gone = "That ticket is no longer on sale."
    ticket_id = _uuid(ticket_id, gone)
    kinds = db.select("event_tickets", {"select": "id,event_id,name,price,quantity,sold", "id": f"eq.{ticket_id}", "limit": "1"})
    if not kinds:
        raise HTTPException(status_code=404, detail=gone)
    kind = kinds[0]
    found = db.select("events", {"select": events.COLUMNS, "id": f"eq.{kind['event_id']}", "published": "eq.true", "limit": "1"})
    if not found or events.when(found[0]["starts_at"]) < _now() - timedelta(hours=events.SHOW_FOR_HOURS):
        raise HTTPException(status_code=404, detail=gone)
    event = found[0]
    left = kind["quantity"] - kind["sold"] - _held_by_others(ticket_id, user_id)
    if left < qty:
        raise HTTPException(status_code=409, detail="Sold out." if left <= 0 else f"Only {left} left.")
    total = kind["price"] * qty
    if total != expected_total:
        raise HTTPException(status_code=409, detail="The price has changed. Check the new total, then pay.")
    if total > 0:
        if not paystack.configured():
            raise HTTPException(status_code=503, detail="Payment is not switched on yet.")
        if not email:
            raise HTTPException(status_code=422, detail="Your account needs an email address to pay.")
    elif db.select("ticket_orders", {"select": "id", "ticket_id": f"eq.{ticket_id}", "user_id": f"eq.{user_id}", "status": "eq.paid", "limit": "1"}):
        raise HTTPException(status_code=409, detail="You already have your free ticket. It is under My tickets.")
    row = db.insert("ticket_orders", {
        "user_id": user_id, "email": email or "", "event_id": event["id"], "ticket_id": ticket_id, "event_title": event["title"],
        "ticket_name": kind["name"], "venue": event["venue"], "city": event["city"], "starts_at": event["starts_at"],
        "qty": qty, "unit_price": kind["price"], "total": total,
    })
    if total == 0:
        _issue(row)
        return Started(order=out(_one(row["id"])))
    reference = f"uncollos-{uuid.uuid4().hex}"
    try:
        db.insert("ticket_payments", {"reference": reference, "order_id": row["id"]})
        pay_url = paystack.start(email, total, reference, callback_url, event["title"])
    except HTTPException:
        db.delete("ticket_orders", {"id": f"eq.{row['id']}"})  # Paystack never started, so there is nothing to keep
        raise
    return Started(order=out(row), pay_url=pay_url)


def _count_as_sold(row: dict) -> bool:
    """Adds the order's tickets to "sold", only if that many are still there. False: they have gone."""
    for _ in range(8):
        kinds = db.select("event_tickets", {"select": "quantity,sold", "id": f"eq.{row['ticket_id']}", "limit": "1"})
        if not kinds or kinds[0]["sold"] + row["qty"] > kinds[0]["quantity"]:
            return False
        sold = kinds[0]["sold"]
        if db.update("event_tickets", {"id": f"eq.{row['ticket_id']}", "sold": f"eq.{sold}"}, {"sold": sold + row["qty"]}):
            return True
        # someone else bought a ticket a moment ago: read again
    raise HTTPException(status_code=503, detail="Could not save. Try again.")


def _write_codes(row: dict) -> None:
    have = {t["seq"] for t in db.select("tickets", {"select": "seq", "order_id": f"eq.{row['id']}"})}
    for seq in range(1, row["qty"] + 1):
        if seq in have:
            continue
        for attempt in range(5):
            text = "".join(secrets.choice(CODE_LETTERS) for _ in range(8))
            try:
                db.insert("tickets", {"order_id": row["id"], "seq": seq, "code": f"{text[:4]}-{text[4:]}"})
                break
            except HTTPException as exc:
                if exc.status_code != 409 or attempt == 4:
                    raise


def _issue(row: dict) -> None:
    """Turns a paid-for order into tickets. Safe to call again: only one caller moves it from "waiting", and missing codes are filled in."""
    stamp = _now().isoformat()
    if db.update("ticket_orders", {"id": f"eq.{row['id']}", "status": "eq.waiting"}, {"status": "paid", "paid_at": stamp}):
        if not _count_as_sold(row):
            db.update("ticket_orders", {"id": f"eq.{row['id']}"}, {"status": "refund"})
            log.error("tickets for %s sold out before payment arrived: refund ticket order %s", row["event_title"], row["id"])
            return
        _write_codes(row)
        notices.tell(row["user_id"], "tickets", "Your tickets are ready", f"{row['event_title']}. Find them under My tickets.")
        return
    latest = _one(row["id"])
    if latest and latest["status"] == "paid":
        _write_codes(latest)


def apply_payment(reference: str) -> None:
    """Asks Paystack about one reference and, if it was paid in full, issues the tickets. Safe to repeat."""
    if not available():
        return
    found = db.select("ticket_payments", {"select": "reference,order_id,paid_at", "reference": f"eq.{reference}", "limit": "1"})
    if not found or found[0]["paid_at"]:
        return
    row = _one(found[0]["order_id"])
    if not row:
        return
    answer = paystack.verify(reference)
    if not answer or answer["status"] != "success":
        return
    if answer["currency"] != "NGN" or answer["amount"] < row["total"] * 100:
        log.error("ticket order %s: a payment does not match its total. Check %s in Paystack.", row["id"], reference)
        return
    if row["status"] in ("cancelled", "refund"):
        log.error("ticket order %s was paid after it was closed: refund %s in Paystack", row["id"], reference)
    _issue(row)
    db.update("ticket_payments", {"reference": f"eq.{reference}", "paid_at": "is.null"}, {"paid_at": _now().isoformat()})


def mine(user_id: str) -> list[TicketOrder]:
    """Bought tickets, and anything from the last day still waiting for its payment."""
    if not available():
        return []
    rows = db.select("ticket_orders", {"select": "*", "user_id": f"eq.{user_id}", "order": "created_at.desc", "limit": "100"})
    day_ago = _now() - timedelta(days=1)
    rows = [r for r in rows if r["status"] in ("paid", "refund") or (r["status"] == "waiting" and events.when(r["created_at"]) > day_ago)]
    codes = _codes([r["id"] for r in rows if r["status"] == "paid"])
    return [_shape(r, codes.get(r["id"], [])) for r in rows]


def check(user_id: str, order_id: str) -> TicketOrder:
    """"Has my payment arrived?" Asks Paystack about this order's unpaid references."""
    _need()
    nothing = "Ticket order not found"
    row = _one(_uuid(order_id, nothing))
    if not row or row["user_id"] != user_id:
        raise HTTPException(status_code=404, detail=nothing)
    if row["status"] == "waiting" and paystack.configured():
        refs = db.select("ticket_payments", {"select": "reference", "order_id": f"eq.{row['id']}", "paid_at": "is.null", "order": "created_at.desc", "limit": "3"})
        for ref in refs:
            apply_payment(ref["reference"])
        row = _one(row["id"]) or row
    return out(row)
