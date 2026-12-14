"""Orders: made by the server from its own prices, saved BEFORE payment starts, and marked paid only on Paystack's word."""

import logging
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException

from app import catalogue, db, editions, furniture, goyar, notices, paystack
from app.catalogue import Camel

log = logging.getLogger("uncollos.orders")

STEPS = ("paid", "made", "ready", "sent", "delivered")
ORDER_COLUMNS = "id,number,user_id,email,status,items_total,delivery_fee,total,delivery_time,name,phone,street,city,state,note,steps,created_at,paid_at"


class OrderItemOut(Camel):
    kind: str
    piece_id: str
    title: str
    detail: str
    image_url: str | None = None
    qty: int
    unit_price: int
    copy_no: int | None = None  # which copy of a limited piece this is (once paid)
    edition_size: int | None = None


class OrderOut(Camel):
    id: str
    number: str
    status: str
    created_at: str
    paid_at: str | None = None
    items_total: int
    delivery_fee: int
    total: int
    delivery_time: str
    name: str
    phone: str
    street: str
    city: str
    state: str
    steps: dict[str, str]
    items: list[OrderItemOut]


class Address(Camel):
    name: str
    phone: str
    street: str
    city: str
    state: str
    lat: float | None = None  # the map pin, if the buyer pinned it: what lets a rider be asked for
    lng: float | None = None


def available() -> bool:
    return db.table_exists("orders")


def need_orders() -> None:
    if not available():
        raise HTTPException(status_code=503, detail="Ordering is being set up. Try again shortly.")


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def clean_address(a: Address) -> dict:
    out = {k: " ".join(v.split()) for k, v in a.model_dump(exclude={"lat", "lng"}).items()}
    limits = {"name": 80, "phone": 30, "street": 160, "city": 60, "state": 40}
    names = {"name": "your name", "phone": "your phone number", "street": "your street address", "city": "your city or town", "state": "your state"}
    for key, limit in limits.items():
        if not out[key] or len(out[key]) > limit:
            raise HTTPException(status_code=422, detail=f"Enter {names[key]}.")
    if sum(c.isdigit() for c in out["phone"]) < 7:
        raise HTTPException(status_code=422, detail="Enter a phone number the rider can call.")
    return out


def items_for(order_ids: list[str]) -> dict[str, list[OrderItemOut]]:
    out: dict[str, list[OrderItemOut]] = {}
    for start in range(0, len(order_ids), 100):  # a hundred at a time, so the web address never gets too long
        chunk = order_ids[start:start + 100]
        for r in catalogue.select_all("order_items", {"select": "*", "order_id": f"in.({','.join(chunk)})", "order": "order_id,position"}):
            out.setdefault(r["order_id"], []).append(OrderItemOut(**{k: r.get(k) for k in OrderItemOut.model_fields if k not in ("copy_no", "edition_size")}))
    numbers = editions.copies_for_orders(order_ids)
    for order_id, rows in out.items():
        for item in rows:
            if item.kind == "art" and (order_id, item.piece_id) in numbers:
                item.copy_no, item.edition_size = numbers[(order_id, item.piece_id)]
    return out


def shape(row: dict, items: list[OrderItemOut]) -> OrderOut:
    fields = {k: row.get(k) for k in OrderOut.model_fields if k != "items"}
    fields["steps"] = row.get("steps") or {}
    return OrderOut(**fields, items=items)


def one(order_id: str) -> dict | None:
    try:
        uuid.UUID(order_id)
    except ValueError:
        return None
    rows = db.select("orders", {"select": ORDER_COLUMNS, "id": f"eq.{order_id}", "limit": "1"})
    return rows[0] if rows else None


def mine(order_id: str, user_id: str) -> dict:
    """The buyer's own order. Someone else's answers exactly like one that does not exist."""
    need_orders()
    row = one(order_id)
    if not row or row["user_id"] != user_id:
        raise HTTPException(status_code=404, detail="Order not found")
    return row


def out(row: dict) -> OrderOut:
    return shape(row, items_for([row["id"]]).get(row["id"], []))


def list_mine(user_id: str) -> list[OrderOut]:
    if not available():
        return []
    rows = db.select("orders", {"select": ORDER_COLUMNS, "user_id": f"eq.{user_id}", "order": "created_at.desc", "limit": "100"})
    items = items_for([r["id"] for r in rows])
    return [shape(r, items.get(r["id"], [])) for r in rows]


def create(user_id: str, email: str, cart: list[catalogue.CartItem], address: Address, expected_total: int, gps: tuple[float, float] | None = None) -> dict:
    """Saves a new order, priced now. `expected_total` is what the buyer was shown: if the price moved, nothing is made or charged."""
    need_orders()
    where = clean_address(address)
    lines = catalogue.price_cart(cart)
    editions.check_can_buy(user_id, lines, where["state"], *(gps or (None, None)))  # a limited piece: one copy each, and not one that is sold or being paid for by someone else
    area = catalogue.delivery_area(where["state"])
    if not area:
        raise HTTPException(status_code=422, detail="We cannot deliver to that state yet.")
    items_total = sum(line.unit_price * line.qty for line in lines)
    total = items_total + area.fee
    if total != expected_total:
        raise HTTPException(status_code=409, detail="The price has changed. Check the new total, then pay.")
    row = db.insert("orders", {"user_id": user_id, "email": email, "items_total": items_total, "delivery_fee": area.fee, "total": total,
                               "delivery_time": area.how_long, **where})
    try:
        for position, line in enumerate(lines):
            db.insert("order_items", {"order_id": row["id"], "position": position, "kind": line.kind, "piece_id": line.piece_id, "title": line.title,
                                      "detail": line.detail, "image_url": line.image_url, "qty": line.qty, "unit_price": line.unit_price})
    except HTTPException:
        delete(row["id"])  # never keep half an order
        raise
    if address.lat is not None and address.lng is not None and -90 <= address.lat <= 90 and -180 <= address.lng <= 180:
        goyar.pin(row["id"], address.lat, address.lng)
    return row


def delete(order_id: str) -> None:
    db.delete("orders", {"id": f"eq.{order_id}"})


def start_payment(row: dict, callback_url: str) -> str:
    reference = f"uncollos-{uuid.uuid4().hex}"
    db.insert("order_payments", {"reference": reference, "order_id": row["id"]})
    return paystack.start(row["email"], row["total"], reference, callback_url, row["number"])


def _note(order_id: str, text: str) -> None:
    row = one(order_id)
    if row and text not in (row.get("note") or ""):
        db.update("orders", {"id": f"eq.{order_id}"}, {"note": f"{row.get('note') or ''} {text}".strip()})


def apply_payment(reference: str) -> None:
    """Asks Paystack about one reference and, if it was paid in full, marks its order paid. Safe to call any number of times and
    from several places at once: the order moves from "waiting" to "paid" in one conditional change, so only one caller wins."""
    if not available():
        return
    found = db.select("order_payments", {"select": "reference,order_id,paid_at", "reference": f"eq.{reference}", "limit": "1"})
    if not found or found[0]["paid_at"]:
        return
    row = one(found[0]["order_id"])
    if not row:
        return
    answer = paystack.verify(reference)
    if not answer or answer["status"] != "success":
        return
    if answer["currency"] != "NGN" or answer["amount"] < row["total"] * 100:
        log.error("order %s: a payment does not match its total", row["number"])
        _note(row["id"], f"A payment does not match the total. Check {reference} in Paystack.")
        return
    stamp = now()
    won = db.update("orders", {"id": f"eq.{row['id']}", "status": "eq.waiting"}, {"status": "paid", "paid_at": stamp, "steps": {"paid": stamp}})
    db.update("order_payments", {"reference": f"eq.{reference}", "paid_at": "is.null"}, {"paid_at": stamp})
    if won:
        items = items_for([row["id"]]).get(row["id"], [])
        for item in items:
            if item.kind == "furniture" and not furniture.take(item.piece_id, item.qty):
                _note(row["id"], f"Not enough stock for {item.title}: restock it or refund.")
        for problem in editions.record_sale(row, items):
            _note(row["id"], problem)
        notices.order_step(row, "paid")
        return
    others = [p for p in db.select("order_payments", {"select": "reference,paid_at", "order_id": f"eq.{row['id']}"}) if p["paid_at"] and p["reference"] != reference]
    latest = one(row["id"])
    if others:
        _note(row["id"], f"Paid twice. Refund {reference} in Paystack.")
    elif latest and latest["status"] == "cancelled":
        _note(row["id"], f"Paid after it was cancelled. Refund {reference} in Paystack.")


def check(row: dict) -> OrderOut:
    """Asks Paystack about this order's unpaid references (the last few), then returns the order as it now stands."""
    if row["status"] == "waiting" and paystack.configured():
        refs = db.select("order_payments", {"select": "reference", "order_id": f"eq.{row['id']}", "paid_at": "is.null", "order": "created_at.desc", "limit": "3"})
        for ref in refs:
            apply_payment(ref["reference"])
        row = one(row["id"]) or row
    return out(row)
