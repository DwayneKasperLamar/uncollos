"""A signed-in person's own things: addresses, notifications, certificates, the delivery of an order, and leaving.
Plus the one public question a scanned sticker asks."""

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app import accounts, addresses, certificates, goyar, notices, orders
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_user

router = APIRouter(prefix="/v1", tags=["me"])


@router.get("/certificates/{code}")
def certificate(code: str) -> certificates.Certificate:
    """What a scanned sticker is told. No sign-in: the long random code is the key."""
    return certificates.find(code)


@router.get("/me/addresses")
def my_addresses(user: CurrentUser = Depends(require_user)) -> list[addresses.SavedAddress]:
    return addresses.mine(user.user_id)


@router.post("/me/addresses", status_code=201)
def add_address(body: addresses.AddressIn, user: CurrentUser = Depends(require_user)) -> list[addresses.SavedAddress]:
    return addresses.add(user.user_id, body)


@router.put("/me/addresses/{address_id}")
def change_address(address_id: str, body: addresses.AddressIn, user: CurrentUser = Depends(require_user)) -> list[addresses.SavedAddress]:
    return addresses.change(user.user_id, address_id, body)


@router.delete("/me/addresses/{address_id}")
def remove_address(address_id: str, user: CurrentUser = Depends(require_user)) -> list[addresses.SavedAddress]:
    return addresses.remove(user.user_id, address_id)


class Phone(BaseModel):
    token: str = Field(pattern=r"^Expo(nent)?PushToken\[[A-Za-z0-9_\-]{10,100}\]$")
    platform: Literal["android", "ios"] = "android"


@router.post("/me/push-token", status_code=204)
def keep_phone(body: Phone, user: CurrentUser = Depends(require_user)) -> None:
    notices.keep_token(user.user_id, body.token, body.platform, user.email or "")


@router.post("/me/push-token/forget", status_code=204)
def drop_phone(body: Phone, user: CurrentUser = Depends(require_user)) -> None:
    notices.drop_token(user.user_id, body.token)


@router.get("/me/notifications")
def my_notifications(user: CurrentUser = Depends(require_user)) -> notices.Inbox:
    return notices.inbox(user.user_id)


@router.post("/me/notifications/read", status_code=204)
def read_notifications(user: CurrentUser = Depends(require_user)) -> None:
    notices.mark_read(user.user_id)


@router.get("/me/copies/{artwork_id}/certificate")
def my_certificate(artwork_id: str, user: CurrentUser = Depends(require_user)) -> certificates.MyCertificate:
    return certificates.mine(user.user_id, artwork_id)


class ShowName(Camel):
    show_owner: bool


@router.put("/me/copies/{artwork_id}/certificate")
def set_my_certificate(artwork_id: str, body: ShowName, user: CurrentUser = Depends(require_user)) -> certificates.MyCertificate:
    return certificates.show_name(user.user_id, artwork_id, body.show_owner, user.name)


@router.get("/orders/{order_id}/delivery")
def my_delivery(order_id: str, user: CurrentUser = Depends(require_user)) -> goyar.BuyerDelivery:
    return goyar.for_buyer(orders.mine(order_id, user.user_id))


class Leaving(BaseModel):
    confirm: Literal["DELETE"]


@router.post("/me/delete", status_code=204)
def delete_me(body: Leaving, user: CurrentUser = Depends(require_user)) -> None:
    accounts.delete(user.user_id, user.email)
