"""The places a person saves to deliver to (Home, Office, a friend). One of them is the main one, chosen first at checkout."""

import uuid

from fastapi import HTTPException

from app import db, orders
from app.catalogue import Camel

MAX_SAVED = 10


class AddressIn(Camel):
    label: str = "Home"
    name: str
    phone: str
    street: str
    city: str
    state: str
    lat: float | None = None
    lng: float | None = None
    is_main: bool = False


class SavedAddress(AddressIn):
    id: str


def _need() -> None:
    if not db.table_exists("addresses"):
        raise HTTPException(status_code=503, detail="Saved addresses are being set up. Try again shortly.")


def _rows(user_id: str) -> list[dict]:
    return db.select("addresses", {"select": "*", "user_id": f"eq.{user_id}", "order": "created_at", "limit": str(MAX_SAVED + 5)})


def mine(user_id: str) -> list[SavedAddress]:
    """The main one first, then in the order they were added."""
    if not db.table_exists("addresses"):
        return []
    rows = sorted(_rows(user_id), key=lambda r: not r["is_main"])
    return [SavedAddress(**{k: r.get(k) for k in SavedAddress.model_fields}) for r in rows]


def _clean(a: AddressIn) -> dict:
    if (a.lat is None) != (a.lng is None) or (a.lat is not None and not (-90 <= a.lat <= 90 and -180 <= a.lng <= 180)):
        raise HTTPException(status_code=422, detail="That map point does not look right. Pin it again.")
    out = orders.clean_address(orders.Address(name=a.name, phone=a.phone, street=a.street, city=a.city, state=a.state))
    label = " ".join(a.label.split())[:30]
    if not label:
        raise HTTPException(status_code=422, detail="Give the address a name, such as Home.")
    return {**out, "label": label, "lat": a.lat, "lng": a.lng}


def _one(user_id: str, address_id: str) -> dict:
    try:
        uuid.UUID(address_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Address not found")
    rows = db.select("addresses", {"select": "*", "id": f"eq.{address_id}", "user_id": f"eq.{user_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Address not found")  # someone else's looks exactly the same
    return rows[0]


def _clear_main(user_id: str) -> None:
    db.update("addresses", {"user_id": f"eq.{user_id}", "is_main": "eq.true"}, {"is_main": False})


def add(user_id: str, a: AddressIn) -> list[SavedAddress]:
    _need()
    row = _clean(a)
    have = _rows(user_id)
    if len(have) >= MAX_SAVED:
        raise HTTPException(status_code=409, detail=f"You can save {MAX_SAVED} addresses. Remove one first.")
    main = a.is_main or not any(r["is_main"] for r in have)  # the first one is the main one
    if main:
        _clear_main(user_id)
    db.insert("addresses", {**row, "user_id": user_id, "is_main": main})
    return mine(user_id)


def change(user_id: str, address_id: str, a: AddressIn) -> list[SavedAddress]:
    _need()
    was = _one(user_id, address_id)
    row = _clean(a)
    if a.is_main and not was["is_main"]:
        _clear_main(user_id)
    db.update("addresses", {"id": f"eq.{address_id}", "user_id": f"eq.{user_id}"}, {**row, "is_main": a.is_main or was["is_main"]})
    return mine(user_id)


def remove(user_id: str, address_id: str) -> list[SavedAddress]:
    _need()
    was = _one(user_id, address_id)
    db.delete("addresses", {"id": f"eq.{address_id}", "user_id": f"eq.{user_id}"})
    rest = _rows(user_id)
    if was["is_main"] and rest:
        db.update("addresses", {"id": f"eq.{rest[0]['id']}"}, {"is_main": True})
    return mine(user_id)
