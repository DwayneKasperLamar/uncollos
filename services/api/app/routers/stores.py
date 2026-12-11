"""Stores, from the app's side: a store applies, a partner buys albums, lists its own goods and prices what it holds, and a buyer is told which store has a piece."""

import re
import uuid
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field

from app import cloudinary_store, paystack, stores
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_user

router = APIRouter(prefix="/v1", tags=["stores"])
APP_LINK = re.compile(r"(uncollos|uncollos-preview|uncollos-dev|exp\+uncollos)://[A-Za-z0-9\-._~/]{0,200}")
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}
MAX_IMAGE, MAX_PAPER = 12 * 1024 * 1024, 8 * 1024 * 1024


class MyStore(Camel):
    store: stores.StoreOut | None = None
    albums: list[stores.AlbumOffer] = []
    sales: list[stores.StoreSale] = []
    holdings: list[stores.Holding] = []
    products: list[stores.ProductOut] = []
    notices: list[stores.Notice] = []
    unread: int = 0
    payments_on: bool = False


def _mine(user_id: str) -> MyStore:
    row = stores.mine(user_id)
    if not row:
        return MyStore()
    out = MyStore(store=stores._out(row))
    if row["status"] == "partner":
        out.albums, out.sales, out.holdings = stores.offers(row["id"]), stores.sales_of(row["id"]), stores.holdings(row["id"])
        out.products, out.notices = stores.products_of(row["id"]), stores.notices_of(row["id"])
        out.unread = sum(1 for n in out.notices if not n.read)
        out.payments_on = paystack.configured()
    elif row["status"] == "declined":
        out.notices = stores.notices_of(row["id"])
    return out


@router.post("/stores/files", status_code=201)
def upload_file(kind: Literal["photo", "paperwork", "product"] = Form(...), file: UploadFile = File(...), user: CurrentUser = Depends(require_user)) -> dict:
    """One picture (or, for paperwork, a PDF) for a store's application or product. The link comes back and goes in the form."""
    paper = kind == "paperwork"
    if file.content_type not in IMAGE_TYPES and not (paper and file.content_type == "application/pdf"):
        raise HTTPException(status_code=422, detail="Choose a photo (JPEG, PNG or WebP)." if not paper else "Choose a photo or a PDF.")
    limit = MAX_PAPER if paper else MAX_IMAGE
    data = file.file.read(limit + 1)
    if not data or len(data) > limit:
        raise HTTPException(status_code=422, detail=f"That file is too big. The limit is {limit // (1024 * 1024)} MB." if data else "That file is empty.")
    # An unguessable name: whoever has the link can open it, nobody can find it.
    done = cloudinary_store.upload(f"stores/{kind}", uuid.uuid4().hex, data, file.content_type or "application/octet-stream")
    return {"url": done["url"]}


@router.post("/stores", status_code=201)
def apply(body: stores.Application, user: CurrentUser = Depends(require_user)) -> MyStore:
    stores.apply(user.user_id, user.email, body)
    return _mine(user.user_id)


@router.get("/me/store")
def my_store(user: CurrentUser = Depends(require_user)) -> MyStore:
    return _mine(user.user_id)


class AlbumAsk(BaseModel):
    album: str = Field(min_length=1, max_length=120)


@router.post("/me/store/albums", status_code=201)
def ask_for_album(body: AlbumAsk, user: CurrentUser = Depends(require_user)) -> MyStore:
    shop = stores.partner_of(user.user_id)
    stores.request_album(shop, body.album)
    return _mine(user.user_id)


class Where(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


@router.post("/me/store/location")
def store_location(body: Where, user: CurrentUser = Depends(require_user)) -> MyStore:
    """The store taps this while standing in its shop, so buyers' phones can find it."""
    row = stores.mine(user.user_id)
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    stores.set_location(row["id"], body.lat, body.lng)
    return _mine(user.user_id)


@router.post("/me/store/notices/read")
def read_notices(user: CurrentUser = Depends(require_user)) -> MyStore:
    row = stores.mine(user.user_id)
    if row:
        stores.read_notices(row["id"])
    return _mine(user.user_id)


class PriceBody(BaseModel):
    price: int = Field(ge=0, le=1_000_000_000)


def _uuid(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")


@router.patch("/me/store/holdings/{copy_id}")
def price_copy(copy_id: str, body: PriceBody, user: CurrentUser = Depends(require_user)) -> MyStore:
    stores.set_price(stores.partner_of(user.user_id)["id"], _uuid(copy_id), body.price)
    return _mine(user.user_id)


@router.post("/me/store/holdings/{copy_id}/sold")
def sold_copy(copy_id: str, user: CurrentUser = Depends(require_user)) -> MyStore:
    stores.mark_sold(stores.partner_of(user.user_id)["id"], _uuid(copy_id))
    return _mine(user.user_id)


class ProductChange(stores.ProductIn):
    name: str = ""
    price: int = 0
    active: bool | None = None
    edit: bool = False  # true: the name, price, words and photo are being changed; false: only `active`


@router.post("/me/store/products", status_code=201)
def add_product(body: stores.ProductIn, user: CurrentUser = Depends(require_user)) -> MyStore:
    stores.add_product(stores.partner_of(user.user_id)["id"], body)
    return _mine(user.user_id)


@router.patch("/me/store/products/{product_id}")
def change_product(product_id: str, body: ProductChange, user: CurrentUser = Depends(require_user)) -> MyStore:
    stores.change_product(stores.partner_of(user.user_id)["id"], _uuid(product_id), stores.ProductIn(name=body.name, description=body.description, price=body.price, photo_url=body.photo_url) if body.edit else None, body.active)
    return _mine(user.user_id)


class PayBody(BaseModel):
    return_url: str = Field(default="", max_length=300, alias="returnUrl")


def _callback(request: Request, return_url: str) -> str:
    host = request.headers.get("host") or request.url.netloc
    scheme = (request.headers.get("x-forwarded-proto") or request.url.scheme).split(",")[0].strip()
    base = f"{scheme}://{host}/paystack/return"
    return f"{base}?to={quote(return_url, safe='')}" if APP_LINK.fullmatch(return_url) else base


@router.post("/me/store/sales/{sale_id}/pay")
def pay_album(sale_id: str, body: PayBody, request: Request, user: CurrentUser = Depends(require_user)) -> dict:
    """Starts a Paystack payment for an album whose price we have set. The pieces arrive when Paystack says the money is in."""
    shop = stores.partner_of(user.user_id)
    return {"payUrl": stores.start_album_payment({**shop, "email": shop.get("email") or user.email}, _uuid(sale_id), _callback(request, body.return_url))}


@router.post("/me/store/sales/{sale_id}/check")
def check_album(sale_id: str, user: CurrentUser = Depends(require_user)) -> MyStore:
    """"Has my payment arrived?" We ask Paystack; the phone's word is not enough."""
    shop = stores.partner_of(user.user_id)
    rows = [s for s in stores.sales_of(shop["id"]) if s.id == _uuid(sale_id)]
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    from app import db
    ref = db.select("store_album_sales", {"select": "reference", "id": f"eq.{rows[0].id}", "limit": "1"})
    if ref and ref[0].get("reference"):
        stores.apply_album_payment(ref[0]["reference"])
    return _mine(user.user_id)


@router.get("/artworks/{artwork_id}/stores")
def where_to_buy(artwork_id: str, state: str = "", city: str = "", lat: float | None = None, lng: float | None = None) -> list[stores.StoreHolding]:
    """Partner stores that hold this exact piece. No sign-in needed: it is the same for every buyer, only the order differs."""
    return stores.near_stores(_uuid(artwork_id), state[:40], city[:60], lat, lng)


class Coming(BaseModel):
    name: str = Field(default="", max_length=60)
    copy_no: int | None = Field(default=None, alias="copyNo")


@router.post("/artworks/{artwork_id}/stores/{store_id}/coming", status_code=202)
def on_my_way(artwork_id: str, store_id: str, body: Coming, user: CurrentUser = Depends(require_user)) -> dict:
    """"I'm on my way": the store is told a customer is coming for this piece."""
    stores.coming(user.user_id, body.name, _uuid(store_id), _uuid(artwork_id), body.copy_no)
    return {"told": True}


@router.get("/store-products")
def store_products(state: str = "", city: str = "", lat: float | None = None, lng: float | None = None) -> list[stores.ProductOut]:
    """What partner stores have listed to sell, the nearest first. The buyer goes to the store and pays it."""
    return stores.listed_products(state[:40], city[:60], lat, lng)
