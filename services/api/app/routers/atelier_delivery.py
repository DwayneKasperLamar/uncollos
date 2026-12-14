"""The Atelier's side of certificates, Goyar deliveries and messages to everyone."""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import audit, certificates, goyar, notices, orders
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_staff, require_super

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)


def _uid(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")


def _order(order_id: str) -> dict:
    orders.need_orders()
    row = orders.one(order_id)
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    return row


@router.get("/orders/{order_id}/labels")
def order_labels(order_id: str) -> list[certificates.Label]:
    return certificates.labels({"order_id": f"eq.{_order(order_id)['id']}"})


@router.get("/stores/{store_id}/labels")
def store_labels(store_id: str, user: CurrentUser = Depends(require_super)) -> list[certificates.Label]:
    return certificates.labels({"store_id": f"eq.{_uid(store_id)}"})


@router.get("/delivery-settings")
def delivery_settings() -> dict:
    place = goyar.pickup_place()
    return {"connected": goyar.configured(), "pickup": place.model_dump(by_alias=True) if place else None}


@router.put("/delivery-settings")
def set_delivery_settings(body: goyar.Pickup, user: CurrentUser = Depends(require_super)) -> goyar.Pickup:
    place = goyar.set_pickup_place(body)
    audit.record(user, "Changed where Goyar collects from", "delivery", place.place_name)
    return place


@router.get("/orders/{order_id}/goyar")
def delivery(order_id: str) -> goyar.Delivery:
    row = _order(order_id)
    try:
        goyar.sync()
    except HTTPException:
        pass  # show what we last heard
    return goyar.look(orders.one(row["id"]) or row)


class Ask(BaseModel):
    lat: float | None = None  # staff can type the map point when the buyer sent none
    lng: float | None = None


@router.post("/orders/{order_id}/goyar")
def ask_rider(order_id: str, body: Ask, user: CurrentUser = Depends(require_staff)) -> goyar.Delivery:
    row = _order(order_id)
    out = goyar.ask(row, orders.items_for([row["id"]]).get(row["id"], []), body.lat, body.lng)
    audit.record(user, "Asked Goyar for a rider", "order", row["number"])
    return out


@router.delete("/orders/{order_id}/goyar")
def cancel_rider(order_id: str, user: CurrentUser = Depends(require_staff)) -> goyar.Delivery:
    row = _order(order_id)
    out = goyar.cancel(row)
    audit.record(user, "Cancelled a Goyar rider", "order", row["number"])
    return out


class ReturnCode(BaseModel):
    code: str = Field(pattern=r"^\d{4}$")


@router.post("/orders/{order_id}/goyar/returned")
def parcels_back(order_id: str, body: ReturnCode, user: CurrentUser = Depends(require_staff)) -> dict:
    row = _order(order_id)
    out = goyar.parcels_back(row, body.code)
    if out["ok"]:
        audit.record(user, "Took a returned parcel back", "order", row["number"])
    return out


class Audience(Camel):
    ready: bool
    phones: int = 0


@router.get("/notifications")
def audience(user: CurrentUser = Depends(require_super)) -> Audience:
    if not notices.ready():
        return Audience(ready=False)
    return Audience(ready=True, phones=len(notices.phones()))


class Message(BaseModel):
    title: str = Field(min_length=2, max_length=80)
    body: str = Field(min_length=2, max_length=400)


@router.post("/notifications")
def send_message(body: Message, user: CurrentUser = Depends(require_super)) -> dict:
    if not notices.ready():
        raise HTTPException(status_code=503, detail="Notifications are being set up. Try again shortly.")
    title, text = " ".join(body.title.split()), body.body.strip()
    if len(title) < 2 or len(text) < 2:
        raise HTTPException(status_code=422, detail="Write a title and a message.")
    sent = notices.broadcast(title, text)
    audit.record(user, "Sent a message to everyone", "notification", title)
    return {"phones": sent}
