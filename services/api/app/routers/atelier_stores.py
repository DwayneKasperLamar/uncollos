"""The Atelier's side of stores, plus the dashboard and the logs. Stores and logs are for super admins; the activity log is also open to admins."""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app import audit, db, server_log, stores
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_staff, require_super

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], include_in_schema=False)


class StoreList(Camel):
    ready: bool
    waiting: list[stores.StoreOut] = []
    partners: list[stores.StoreOut] = []
    declined: list[stores.StoreOut] = []


@router.get("/stores")
def list_stores(user: CurrentUser = Depends(require_super)) -> StoreList:
    if not stores.ready():
        return StoreList(ready=False)
    rows = db.select("stores", {"select": "*", "order": "created_at.desc", "limit": "500"})
    pick = lambda status: [stores._out(r) for r in rows if r["status"] == status]  # noqa: E731
    return StoreList(ready=True, waiting=pick("waiting"), partners=pick("partner"), declined=pick("declined"))


class Decision(BaseModel):
    decision: Literal["approve", "decline"]
    reason: str = Field(default="", max_length=300)


def _uid(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")


@router.post("/stores/{store_id}/decision")
def decide(store_id: str, body: Decision, user: CurrentUser = Depends(require_super)) -> StoreList:
    stores._need()
    sid = _uid(store_id)
    rows = db.select("stores", {"select": "id,name,status", "id": f"eq.{sid}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    status = "partner" if body.decision == "approve" else "declined"
    db.update("stores", {"id": f"eq.{sid}"}, {"status": status, "decline_reason": "" if status == "partner" else body.reason.strip(),
                                              "decided_by": (user.email or "").lower(), "decided_at": datetime.now(timezone.utc).isoformat()})
    audit.record(user, "Approved a store" if status == "partner" else "Declined a store", "store", rows[0]["name"])
    shop = db.select("stores", {"select": "*", "id": f"eq.{sid}", "limit": "1"})
    if shop:
        if status == "partner":
            stores.notify(shop[0], "approved", "You are a partner store", "Your store is approved. You can now ask to buy albums, list your own goods and price the pieces you hold.")
        else:
            stores.notify(shop[0], "declined", "About your application", body.reason.strip() or "We could not approve your store this time. You can fix the details and apply again.")
    return list_stores(user)


class AlbumSale(Camel):
    id: str
    store_id: str
    store_name: str
    album: str
    pieces: int
    price: int | None = None
    status: str
    requested_at: str | None = None
    delivered_at: str | None = None


@router.get("/album-sales")
def album_sales(user: CurrentUser = Depends(require_super)) -> list[AlbumSale]:
    if not stores.ready():
        return []
    rows = db.select("store_album_sales", {"select": "*", "order": "requested_at.desc", "limit": "200"})
    names = {s["id"]: s["name"] for s in db.select("stores", {"select": "id,name", "limit": "500"})}
    return [AlbumSale(id=r["id"], store_id=r["store_id"], store_name=names.get(r["store_id"], ""), album=r["album_name"], pieces=r["pieces"], price=r.get("price"),
                      status=r["status"], requested_at=r["requested_at"], delivered_at=r.get("delivered_at")) for r in rows]


class Delivery(BaseModel):
    price: int = Field(ge=0, le=1_000_000_000)


@router.post("/album-sales/{sale_id}/quote")
def quote(sale_id: str, body: Delivery, user: CurrentUser = Depends(require_super)) -> list[AlbumSale]:
    """Sets the price of an album request. The store then sees a Pay button and pays with Paystack; the pieces arrive when the money does."""
    stores._need()
    sid = _uid(sale_id)
    stores.quote_album(sid, body.price)
    sale = db.select("store_album_sales", {"select": "album_name,store_id", "id": f"eq.{sid}", "limit": "1"})
    audit.record(user, "Set an album price", "album sale", sale[0]["album_name"] if sale else sid, {"price": body.price})
    shop = db.select("stores", {"select": "*", "id": f"eq.{sale[0]['store_id']}", "limit": "1"}) if sale else []
    if shop:
        stores.notify(shop[0], "album_price", f"{sale[0]['album_name']} is ready to pay", f"The price is ₦{body.price:,}. Open My store, Albums and tap Pay.")
    return album_sales(user)


@router.post("/album-sales/{sale_id}/deliver")
def deliver(sale_id: str, body: Delivery, user: CurrentUser = Depends(require_super)) -> dict:
    """Marks an album as agreed, paid (outside the app) and handed over, and gives the store one copy of each piece in it."""
    result = stores.deliver_album(_uid(sale_id), body.price, (user.email or "").lower())
    audit.record(user, "Delivered an album to a store", "album sale", sale_id, {"price": body.price, **result})
    return result


@router.post("/album-sales/{sale_id}/cancel")
def cancel(sale_id: str, user: CurrentUser = Depends(require_super)) -> list[AlbumSale]:
    stores._need()
    rows = db.update("store_album_sales", {"id": f"eq.{_uid(sale_id)}", "status": "eq.requested"}, {"status": "cancelled"})
    if rows:
        audit.record(user, "Cancelled an album request", "album sale", rows[0]["album_name"])
    return album_sales(user)


class Dashboard(Camel):
    orders_to_move: int = 0
    stores_waiting: int = 0
    album_requests: int = 0
    copies_this_week: int = 0
    sold_out: int = 0


@router.get("/dashboard")
def dashboard(user: CurrentUser = Depends(require_staff)) -> Dashboard:
    out = Dashboard()
    try:
        out.orders_to_move = len(db.select("orders", {"select": "id", "status": "in.(paid,made,ready)", "limit": "1000"}))
    except HTTPException:
        pass
    if stores.ready():
        out.stores_waiting = len(db.select("stores", {"select": "id", "status": "eq.waiting"}))
        out.album_requests = len(db.select("store_album_sales", {"select": "id", "status": "eq.requested"}))
        since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
        out.copies_this_week = len(db.select("artwork_copies", {"select": "id", "sold_at": f"gte.{since}", "limit": "5000"}))
        out.sold_out = len(db.select("artworks", {"select": "id", "sold_out": "eq.true", "limit": "5000"}))
    return out


class ActivityLine(Camel):
    id: str
    who: str
    action: str
    target: str = ""
    kind: str = ""
    at: str | None = None


@router.get("/logs/activity")
def activity(offset: int = Query(0, ge=0), search: str = Query("", max_length=60), user: CurrentUser = Depends(require_staff)) -> list[ActivityLine]:
    return [ActivityLine(id=r["id"], who=r["admin_email"], action=r["action"], target=r.get("target_label") or "", kind=r.get("target_type") or "", at=r["created_at"])
            for r in audit.recent(offset, 50, search)]


class ErrorLine(Camel):
    id: str
    level: str
    category: str = ""
    message: str
    at: str | None = None


@router.get("/logs/errors")
def errors(offset: int = Query(0, ge=0), level: str = Query("all", max_length=10), search: str = Query("", max_length=60), user: CurrentUser = Depends(require_super)) -> list[ErrorLine]:
    return [ErrorLine(id=r["id"], level=r["level"], category=r.get("category") or "", message=r["message"], at=r["created_at"]) for r in server_log.recent(level, offset, 50, search)]
