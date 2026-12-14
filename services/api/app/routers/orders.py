"""The buyer's orders, and Paystack's two ways of reaching us (its signed message, and the page it sends the buyer back to)."""

import html
import json
import logging
import re
from urllib.parse import quote

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import Field
from starlette.concurrency import run_in_threadpool

from app import editions, orders, paystack, stores, tickets
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_user
from app.routers.auth_public import plain_page
from app.routers.catalogue import CheckoutItem, to_cart

log = logging.getLogger("uncollos.orders")
router = APIRouter()

# Only our own app's links (production, preview, development) may be opened after paying. Anything else could send a buyer somewhere bad.
APP_LINK = re.compile(r"(uncollos|uncollos-preview|uncollos-dev|exp\+uncollos)://[A-Za-z0-9\-._~/]{0,200}")
REFERENCE = re.compile(r"uncollos-[0-9a-f]{32}")


class NewOrder(Camel):
    items: list[CheckoutItem] = Field(min_length=1, max_length=50)
    address: orders.Address
    expected_total: int = Field(ge=0)  # what the buyer was shown; a different price now means nothing is charged
    return_url: str = Field("", max_length=300)
    lat: float | None = Field(default=None, ge=-90, le=90)  # where the buyer's phone is, if they allowed it: a store near there that holds the piece wins
    lng: float | None = Field(default=None, ge=-180, le=180)


class PayAgain(Camel):
    return_url: str = Field("", max_length=300)


class Started(Camel):
    order: orders.OrderOut
    pay_url: str


def _callback(request: Request, return_url: str) -> str:
    host = request.headers.get("host") or request.url.netloc
    scheme = (request.headers.get("x-forwarded-proto") or request.url.scheme).split(",")[0].strip()
    base = f"{scheme}://{host}/paystack/return"
    return f"{base}?to={quote(return_url, safe='')}" if APP_LINK.fullmatch(return_url) else base


def _need_payment(user: CurrentUser) -> str:
    if not paystack.configured():
        raise HTTPException(status_code=503, detail="Payment is not switched on yet.")
    if not user.email:
        raise HTTPException(status_code=422, detail="Your account needs an email address to pay.")
    return user.email


@router.post("/v1/orders", status_code=201)
def place(body: NewOrder, request: Request, user: CurrentUser = Depends(require_user)) -> Started:
    email = _need_payment(user)
    row = orders.create(user.user_id, email, to_cart(body.items), body.address, body.expected_total, (body.lat, body.lng) if body.lat is not None and body.lng is not None else None)
    try:
        pay_url = orders.start_payment(row, _callback(request, body.return_url))
    except HTTPException:
        orders.delete(row["id"])  # Paystack never started, so there is nothing to keep
        raise
    return Started(order=orders.out(row), pay_url=pay_url)


@router.get("/v1/orders")
def my_orders(user: CurrentUser = Depends(require_user)) -> list[orders.OrderOut]:
    return orders.list_mine(user.user_id)


@router.get("/v1/me/copies")
def my_copies(user: CurrentUser = Depends(require_user)) -> list[editions.MyCopy]:
    """The limited pieces this person owns, so the app can say "You own copy No. 3" instead of offering to sell it again."""
    return editions.mine(user.user_id)


@router.get("/v1/orders/{order_id}")
def my_order(order_id: str, user: CurrentUser = Depends(require_user)) -> orders.OrderOut:
    return orders.out(orders.mine(order_id, user.user_id))


@router.post("/v1/orders/{order_id}/check")
def check_order(order_id: str, user: CurrentUser = Depends(require_user)) -> orders.OrderOut:
    """"Has my payment arrived?" The server asks Paystack; the phone's word is not enough."""
    return orders.check(orders.mine(order_id, user.user_id))


@router.post("/v1/orders/{order_id}/pay")
def pay_again(order_id: str, body: PayAgain, request: Request, user: CurrentUser = Depends(require_user)) -> Started:
    _need_payment(user)
    row = orders.mine(order_id, user.user_id)
    current = orders.check(row)  # it may already have been paid
    if current.status != "waiting":
        raise HTTPException(status_code=409, detail="This order does not need paying.")
    return Started(order=current, pay_url=orders.start_payment(row, _callback(request, body.return_url)))


class BuyTickets(Camel):
    ticket_id: str = Field(max_length=64)
    qty: int = Field(ge=1, le=tickets.MAX_PER_ORDER)
    expected_total: int = Field(ge=0)
    return_url: str = Field("", max_length=300)


@router.post("/v1/tickets", status_code=201)
def buy_tickets(body: BuyTickets, request: Request, user: CurrentUser = Depends(require_user)) -> tickets.Started:
    return tickets.buy(user.user_id, user.email, body.ticket_id, body.qty, body.expected_total, _callback(request, body.return_url))


@router.get("/v1/me/tickets")
def my_tickets(user: CurrentUser = Depends(require_user)) -> list[tickets.TicketOrder]:
    return tickets.mine(user.user_id)


@router.post("/v1/me/tickets/{order_id}/check")
def check_tickets(order_id: str, user: CurrentUser = Depends(require_user)) -> tickets.TicketOrder:
    return tickets.check(user.user_id, order_id)


@router.post("/v1/paystack/webhook", include_in_schema=False)
async def webhook(request: Request, x_paystack_signature: str | None = Header(default=None)) -> dict:
    body = await request.body()
    if not paystack.signature_ok(body, x_paystack_signature):
        raise HTTPException(status_code=401, detail="Not from Paystack")
    try:
        message = json.loads(body)
        reference = (message.get("data") or {}).get("reference") if message.get("event") == "charge.success" else None
    except (ValueError, AttributeError):
        reference = None
    if isinstance(reference, str) and REFERENCE.fullmatch(reference):
        # If this fails Paystack is told so, and sends the message again later.
        await run_in_threadpool(orders.apply_payment, reference)
        await run_in_threadpool(stores.apply_album_payment, reference)  # an album a store paid for has the same kind of reference
        await run_in_threadpool(tickets.apply_payment, reference)  # and so has a ticket
    return {"received": True}


@router.get("/paystack/return", include_in_schema=False)
def back_from_paystack(to: str = Query("", max_length=300), reference: str = Query("", max_length=80)):
    if REFERENCE.fullmatch(reference):
        try:
            orders.apply_payment(reference)
            stores.apply_album_payment(reference)
            tickets.apply_payment(reference)
        except HTTPException:
            log.warning("could not check a payment on return; the app or Paystack's message will")
    if not APP_LINK.fullmatch(to):
        return plain_page("Back to Uncollos", "Close this window to see your order.")
    safe = html.escape(to, quote=True)
    return plain_page("Back to Uncollos", "The app shows what happened with the payment.",
                      f'<a href="{safe}">Open Uncollos</a><meta http-equiv="refresh" content="0;url={safe}">')
