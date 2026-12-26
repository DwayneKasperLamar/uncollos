"""Telling people things: a line in the app's own list, and an alert on their phone.

Nothing here raises into the caller of `tell` or `push_to`. Telling someone is a courtesy that must not stop the thing that
caused it (a payment, an order step, a rider picking up).

Phone alerts go through Expo's push service: the app gives us a token for the phone, we send Expo the words and the token, and
Expo hands them to Google or Apple. Until the app is built with its Firebase file no phone has a token, and only the list fills."""

import logging
from datetime import datetime, timezone

import httpx

from app import db, team
from app.catalogue import Camel

log = logging.getLogger("uncollos.notices")
EXPO = "https://exp.host/--/api/v2/push/send"


class Notice(Camel):
    id: str
    kind: str
    title: str
    body: str = ""
    order_id: str | None = None
    created_at: str | None = None
    read: bool = False


class Inbox(Camel):
    unread: int = 0
    notices: list[Notice] = []


def ready() -> bool:
    return db.table_exists("user_notices")


def _send(tokens: list[str], title: str, body: str, data: dict, image: str = "") -> int:
    """How many phones Expo accepted. A phone Expo says no longer exists is forgotten. An image shows in the alert on Android."""
    sent = 0
    for start in range(0, len(tokens), 100):  # Expo takes a hundred at a time
        chunk = tokens[start:start + 100]
        messages = [{"to": t, "title": title[:160], "body": body[:500], "data": data, "sound": "default", "channelId": "default",
                     **({"richContent": {"image": image}} if image else {})} for t in chunk]
        try:
            resp = httpx.post(EXPO, json=messages, timeout=8, headers={"Accept": "application/json"})
            answers = resp.json().get("data", []) if resp.status_code == 200 else []
        except (httpx.HTTPError, ValueError) as exc:
            log.warning("could not reach the push service: %s", type(exc).__name__)
            continue
        for token, answer in zip(chunk, answers):
            if answer.get("status") == "ok":
                sent += 1
            elif (answer.get("details") or {}).get("error") == "DeviceNotRegistered":
                db.delete("push_tokens", {"token": f"eq.{token}"})
    return sent


def push_to(user_id: str, title: str, body: str = "", data: dict | None = None) -> None:
    """An alert on this person's phones, without a line in the list."""
    try:
        if not db.table_exists("push_tokens"):
            return
        tokens = [r["token"] for r in db.select("push_tokens", {"select": "token", "user_id": f"eq.{user_id}", "limit": "20"})]
        if tokens:
            _send(tokens, title, body, data or {})
    except Exception:  # noqa: BLE001 - see the module note
        log.warning("could not send an alert")


def tell(user_id: str, kind: str, title: str, body: str = "", order_id: str | None = None) -> None:
    """A line in this person's list and an alert on their phone."""
    try:
        if not ready():
            return
        db.insert("user_notices", {"user_id": user_id, "kind": kind, "title": title[:160], "body": body[:1000], "order_id": order_id})
    except Exception:  # noqa: BLE001
        log.warning("could not write a notice")
        return
    push_to(user_id, title, body, {"orderId": order_id} if order_id else {})


ORDER_WORDS = {
    "paid": ("Payment received", "We have your money for order {n}. We will tell you as it moves."),
    "made": ("Your order is framed", "Order {n} is printed and framed."),
    "ready": ("Your order is ready", "Order {n} is waiting for its rider."),
    "sent": ("Your order is on its way", "Order {n} is with the delivery rider."),
    "delivered": ("Delivered", "Order {n} has arrived. Enjoy it."),
    "cancelled": ("Order cancelled", "Order {n} was cancelled."),
}


def order_step(order: dict, status: str) -> None:
    words = ORDER_WORDS.get(status)
    if words and order.get("user_id"):
        tell(order["user_id"], f"order_{status}", words[0], words[1].format(n=order.get("number", "")), order.get("id"))


def inbox(user_id: str) -> Inbox:
    if not ready():
        return Inbox()
    rows = db.select("user_notices", {"select": "id,kind,title,body,order_id,created_at", "or": f"(user_id.eq.{user_id},user_id.is.null)",
                                      "order": "created_at.desc", "limit": "60"})
    seen = db.select("notice_reads", {"select": "read_at", "user_id": f"eq.{user_id}", "limit": "1"})
    last = datetime.fromisoformat(seen[0]["read_at"]) if seen else None
    notices = [Notice(id=r["id"], kind=r["kind"], title=r["title"], body=r.get("body") or "", order_id=r.get("order_id"), created_at=r.get("created_at"),
                      read=bool(last and r.get("created_at") and datetime.fromisoformat(r["created_at"]) <= last)) for r in rows]
    return Inbox(unread=sum(1 for n in notices if not n.read), notices=notices)


def mark_read(user_id: str) -> None:
    if ready():
        db.upsert("notice_reads", {"user_id": user_id, "read_at": datetime.now(timezone.utc).isoformat()}, "user_id")


def keep_token(user_id: str, token: str, platform: str, email: str = "") -> None:
    if not db.table_exists("push_tokens"):
        return
    row = {"token": token, "user_id": user_id, "platform": platform, "updated_at": datetime.now(timezone.utc).isoformat()}
    if db.column_exists("push_tokens", "email"):  # added by migration 0026: it is how the team's phones are found
        row["email"] = email.strip().lower()
    db.upsert("push_tokens", row, "token")


def push_staff(title: str, body: str, data: dict) -> int:
    """An alert on the phones of everyone on the team now. Never raises; returns how many Expo accepted."""
    try:
        if not db.table_exists("push_tokens") or not db.column_exists("push_tokens", "email"):
            return 0
        staff = team.staff_emails()
        rows = db.select("push_tokens", {"select": "token,email", "email": "neq.", "limit": "1000"})
        tokens = [r["token"] for r in rows if (r.get("email") or "").lower() in staff]
        return _send(tokens, title, body, data) if tokens else 0
    except Exception:  # noqa: BLE001 - see the module note
        log.warning("could not alert the team")
        return 0


def drop_token(user_id: str, token: str) -> None:
    if db.table_exists("push_tokens"):
        db.delete("push_tokens", {"token": f"eq.{token}", "user_id": f"eq.{user_id}"})


def phones() -> list[str]:
    from app import catalogue

    return [r["token"] for r in catalogue.select_all("push_tokens", {"select": "token", "order": "token"})]


def broadcast(title: str, body: str, image: str = "") -> int:
    """One line everyone sees in their list, and an alert to every phone. Returns how many phones took it."""
    db.insert("user_notices", {"user_id": None, "kind": "message", "title": title[:160], "body": body[:1000]}, explain=True)
    return _send(phones(), title, body, {}, image)


def test_to(user_id: str, title: str, body: str, image: str = "") -> tuple[int, int]:
    """Only to one person's own phones, and nothing in anyone's list: (phones found, phones Expo took)."""
    if not db.table_exists("push_tokens"):
        return 0, 0
    tokens = [r["token"] for r in db.select("push_tokens", {"select": "token", "user_id": f"eq.{user_id}", "limit": "20"})]
    return len(tokens), _send(tokens, title, body, {}, image) if tokens else 0
