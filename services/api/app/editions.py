"""Limited editions: every piece is made in a fixed number of copies, each copy is sold once, to one person, and then the piece leaves the shop.

The server keeps the books and decides; the app only shows what it is told.
  - A copy is written down (`artwork_copies`) the moment a payment is confirmed: "No. 3 of 10", who bought it, when.
  - Someone who is paying holds a place for HOLD_MINUTES, so two people cannot both pay for the last copy.
  - One copy of a piece per person, however many sizes or frames it comes in.
"""

import logging
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app import db
from app.catalogue import Camel

log = logging.getLogger("uncollos.editions")

HOLD_MINUTES = 15
DEFAULT_SIZE = 5
MAX_SIZE = 100_000

_ready = False  # once the table is known to exist it stays so, to save asking every time


def available() -> bool:
    """Has migration 0018 been run? Before it has, ordering works as it always did and no copies are counted."""
    global _ready
    if not _ready:
        _ready = db.table_exists("artwork_copies")
    return _ready


class MyCopy(Camel):
    artwork_id: str
    copy_no: int
    edition_size: int
    title: str


def _piece(artwork_id: str) -> dict | None:
    rows = db.select("artworks", {"select": "id,title,edition_size,copies_sold,sold_out", "id": f"eq.{artwork_id}", "limit": "1"})
    return rows[0] if rows else None


def held_by_others(artwork_id: str, user_id: str) -> int:
    """How many other people are paying for this piece right now (an unpaid order made in the last HOLD_MINUTES)."""
    mine = db.select("order_items", {"select": "order_id", "kind": "eq.art", "piece_id": f"eq.{artwork_id}"})
    if not mine:
        return 0
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=HOLD_MINUTES)).isoformat()
    ids = ",".join(sorted({r["order_id"] for r in mine}))
    waiting = db.select("orders", {"select": "id,user_id", "id": f"in.({ids})", "status": "eq.waiting", "created_at": f"gte.{cutoff}"})
    return sum(1 for o in waiting if o["user_id"] != user_id)


def check_can_buy(user_id: str, lines, state: str = "", lat: float | None = None, lng: float | None = None) -> None:
    """Refuses, in plain words, an order the books cannot honour. Called before anything is saved or charged."""
    if not available():
        return
    art = [line for line in lines if line.kind == "art"]
    ids = [line.piece_id for line in art]
    if len(set(ids)) < len(ids) or any(line.qty != 1 for line in art):
        raise HTTPException(status_code=422, detail="You can buy one copy of each piece. Take the extra out of your cart.")
    for line in art:
        piece = _piece(line.piece_id)
        if not piece or piece.get("sold_out"):
            raise HTTPException(status_code=409, detail=f"{line.title} has just gone. Every copy is sold.")
        if db.select("artwork_copies", {"select": "copy_no", "artwork_id": f"eq.{line.piece_id}", "user_id": f"eq.{user_id}", "limit": "1"}):
            raise HTTPException(status_code=409, detail=f"You already own a copy of {line.title}. There is one copy per person.")
        near = _store_near(line.piece_id, state, lat, lng)
        if near:
            raise HTTPException(status_code=409, detail=f"{line.title} is in a store near you: {near.store_name}, {near.city}. Go there and pay the store.")
        if piece["copies_sold"] >= piece["edition_size"]:
            raise HTTPException(status_code=409, detail=f"Every copy of {line.title} that we sell is gone. A few are in partner stores.")
        if piece["copies_sold"] + held_by_others(line.piece_id, user_id) >= piece["edition_size"]:
            raise HTTPException(status_code=409, detail=f"The last copy of {line.title} is being paid for by someone else right now. Try again in {HOLD_MINUTES} minutes.")


def _store_near(artwork_id: str, state: str, lat: float | None = None, lng: float | None = None):
    """A partner store near the buyer (by their phone's location, or their state) that holds this exact piece, or None. A buyer there is sent to the store, not sold the piece."""
    if not state and lat is None:
        return None
    from app import stores  # here, not at the top: stores uses this module too
    return stores.near_store_for_order(artwork_id, state, lat, lng)


def _in_stores(artwork_id: str) -> bool:
    """Is a copy of this piece sitting unsold in a partner store? Such a piece stays in the shop's lists so buyers can be told where it is."""
    try:
        return bool(db.select("artwork_copies", {"select": "id", "artwork_id": f"eq.{artwork_id}", "store_id": "not.is.null", "store_sold_at": "is.null", "limit": "1"}))
    except HTTPException:
        return False


def refresh(artwork_id: str) -> None:
    """Brings a piece's sold count and its sold-out flag in line with the copies written down."""
    piece = _piece(artwork_id)
    if not piece:
        return
    sold = len(db.select("artwork_copies", {"select": "id", "artwork_id": f"eq.{artwork_id}"}))
    gone = sold >= piece["edition_size"] and not _in_stores(artwork_id)
    if sold != piece["copies_sold"] or gone != bool(piece["sold_out"]):
        db.update("artworks", {"id": f"eq.{artwork_id}"}, {"copies_sold": sold, "sold_out": gone})


def record_sale(order: dict, items) -> list[str]:
    """Writes down a copy for each artwork in a paid order. Returns what staff must look at (an empty list when all went well).
    Safe to repeat: an order's copy is written once."""
    if not available():
        return []
    problems: list[str] = []
    for item in items:
        if item.kind == "art":
            problem = _record_copy(order, item)
            if problem:
                problems.append(problem)
    return problems


def _record_copy(order: dict, item) -> str | None:
    piece_id, user_id = item.piece_id, order["user_id"]
    if db.select("artwork_copies", {"select": "copy_no", "order_id": f"eq.{order['id']}", "artwork_id": f"eq.{piece_id}", "limit": "1"}):
        return None
    piece = _piece(piece_id)
    if not piece:
        return f"{item.title} no longer exists: refund this order."
    if db.select("artwork_copies", {"select": "copy_no", "artwork_id": f"eq.{piece_id}", "user_id": f"eq.{user_id}", "limit": "1"}):
        return f"The buyer already owns a copy of {item.title}: refund this order."
    for _ in range(8):
        last = db.select("artwork_copies", {"select": "copy_no", "artwork_id": f"eq.{piece_id}", "order": "copy_no.desc", "limit": "1"})
        number = (last[0]["copy_no"] if last else 0) + 1
        if number > piece["edition_size"]:
            refresh(piece_id)
            return f"The edition of {item.title} was already full: refund this order."
        try:
            db.insert("artwork_copies", {"artwork_id": piece_id, "copy_no": number, "order_id": order["id"], "user_id": user_id})
            break
        except HTTPException as exc:
            if exc.status_code != 409:
                raise  # a real failure: Paystack is told, and sends the message again
            # someone else took that number a moment ago: try the next one
    else:
        return f"Could not give {item.title} a copy number: write it down by hand and check the books."
    refresh(piece_id)
    return None


def copies_for_orders(order_ids: list[str]) -> dict[tuple[str, str], tuple[int, int]]:
    """(order id, artwork id) -> (copy number, edition size), for showing "No. 3 of 10" on an order."""
    if not order_ids or not available():
        return {}
    rows = db.select("artwork_copies", {"select": "order_id,artwork_id,copy_no", "order_id": f"in.({','.join(order_ids)})"})
    if not rows:
        return {}
    pieces = db.select("artworks", {"select": "id,edition_size", "id": f"in.({','.join(sorted({r['artwork_id'] for r in rows}))})"})
    sizes = {p["id"]: p["edition_size"] for p in pieces}
    return {(r["order_id"], r["artwork_id"]): (r["copy_no"], sizes.get(r["artwork_id"], 0)) for r in rows}


def mine(user_id: str) -> list[MyCopy]:
    if not available():
        return []
    rows = db.select("artwork_copies", {"select": "artwork_id,copy_no", "user_id": f"eq.{user_id}", "order": "sold_at.desc", "limit": "500"})
    if not rows:
        return []
    pieces = db.select("artworks", {"select": "id,title,edition_size", "id": f"in.({','.join(sorted({r['artwork_id'] for r in rows}))})"})
    by_id = {p["id"]: p for p in pieces}
    return [MyCopy(artwork_id=r["artwork_id"], copy_no=r["copy_no"], edition_size=by_id[r["artwork_id"]]["edition_size"], title=by_id[r["artwork_id"]]["title"])
            for r in rows if r["artwork_id"] in by_id]


def book_for_staff(artwork_id: str) -> dict:
    """The whole story of a piece's edition, for the Atelier: size, sold, held, and every copy with its buyer."""
    piece = _piece(artwork_id)
    if not piece:
        raise HTTPException(status_code=404, detail="Not found")
    copies = db.select("artwork_copies", {"select": "copy_no,order_id,sold_at", "artwork_id": f"eq.{artwork_id}", "order": "copy_no"}) if available() else []
    orders = {}
    if copies:
        found = db.select("orders", {"select": "id,number,name,email", "id": f"in.({','.join(sorted({c['order_id'] for c in copies if c['order_id']}))})"}) if any(c["order_id"] for c in copies) else []
        orders = {o["id"]: o for o in found}
    held = held_by_others(artwork_id, "") if available() else 0
    return {
        "editionSize": piece["edition_size"], "sold": len(copies), "held": held, "soldOut": bool(piece.get("sold_out")),
        "copies": [{"copyNo": c["copy_no"], "soldAt": c["sold_at"], "orderNumber": (orders.get(c["order_id"]) or {}).get("number"),
                    "buyer": (orders.get(c["order_id"]) or {}).get("name"), "email": (orders.get(c["order_id"]) or {}).get("email")} for c in copies],
    }
