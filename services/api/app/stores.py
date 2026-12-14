"""Partner stores. A store applies in the app; a super admin approves it and it becomes a partner. Only partners buy albums
(an album is one to ten pieces). A partner sells its copies in its own shop at its own price.

The app takes no money for those sales. When a buyer wants a piece that a store near them holds, the app says where it is and the
buyer pays the store. The store taps "Mark as sold" so our books stay right. A copy a store holds is a copy of the edition like any
other: it counts as sold from the day the album is delivered, and it is not sold again in the app."""

import math
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app import catalogue, cloudinary_store, db, editions, mailer, notices, paystack
from app.catalogue import Camel
from app.config import settings

MAX_ALBUM = 10
PHONE_DIGITS = 7
NEAR_KM = 40  # a store this close to the buyer's phone counts as near


def ready() -> bool:
    return db.table_exists("stores") and editions.available()


def _need() -> None:
    if not ready():
        raise HTTPException(status_code=409, detail="Stores are not set up yet. The server sets them up when it starts: wait a minute and try again.")


def norm_place(text: str | None) -> str:
    """'Lagos State', ' lagos ' and 'LAGOS' are the same place."""
    t = " ".join((text or "").lower().split())
    return t[:-6].strip() if t.endswith(" state") else t


class StoreOut(Camel):
    id: str
    name: str
    contact_name: str
    phone: str
    street: str
    city: str
    state: str
    note: str = ""
    status: str
    decline_reason: str = ""
    created_at: str | None = None
    email: str | None = None
    goods: str = ""
    photo_url: str | None = None
    paperwork_url: str | None = None
    lat: float | None = None
    lng: float | None = None


def _out(r: dict) -> StoreOut:
    return StoreOut(id=r["id"], name=r["name"], contact_name=r["contact_name"], phone=r["phone"], street=r["street"], city=r["city"], state=r["state"],
                    note=r.get("note") or "", status=r["status"], decline_reason=r.get("decline_reason") or "", created_at=r.get("created_at"), email=r.get("email"),
                    goods=r.get("goods") or "", photo_url=r.get("photo_url"), paperwork_url=r.get("paperwork_url"), lat=r.get("lat"), lng=r.get("lng"))


class Application(Camel):
    name: str
    contact_name: str
    phone: str
    street: str
    city: str
    state: str
    note: str = ""
    goods: str = ""  # what kind of goods the store sells
    photo_url: str = ""  # a photo of the outside of the shop (required)
    paperwork_url: str = ""  # business papers (optional)
    lat: float | None = None
    lng: float | None = None


def _ours(url: str) -> bool:
    """Only pictures that were uploaded through us, into our own Cloudinary folder, are accepted as a store's photo or paperwork."""
    return url.startswith(f"https://res.cloudinary.com/{settings.cloudinary_cloud_name}/") and "/stores/" in url and len(url) < 400


def _clean(a: Application) -> dict:
    out = {k: " ".join(v.split()) for k, v in a.model_dump().items() if k in ("name", "contact_name", "phone", "street", "city", "state", "goods")}
    out["note"] = a.note.strip()[:500]
    out["goods"] = out["goods"][:200]
    if not out["goods"]:
        raise HTTPException(status_code=422, detail="Say what kind of goods the store sells.")
    if not a.photo_url or not _ours(a.photo_url):
        raise HTTPException(status_code=422, detail="Add a photo of the outside of the store.")
    out["photo_url"] = a.photo_url
    if a.paperwork_url:
        if not _ours(a.paperwork_url):
            raise HTTPException(status_code=422, detail="That paperwork was not uploaded here. Add it again.")
        out["paperwork_url"] = a.paperwork_url
    if (a.lat is None) != (a.lng is None) or (a.lat is not None and not (-90 <= a.lat <= 90 and -180 <= a.lng <= 180)):  # type: ignore[operator]
        raise HTTPException(status_code=422, detail="That location does not look right. Try again.")
    out["lat"], out["lng"] = a.lat, a.lng
    limits = {"name": 80, "contact_name": 80, "phone": 30, "street": 160, "city": 60, "state": 40}
    names = {"name": "the store name", "contact_name": "a contact person", "phone": "a phone number", "street": "the store's street address", "city": "the city or town", "state": "the state"}
    for key, limit in limits.items():
        if not out[key] or len(out[key]) > limit:
            raise HTTPException(status_code=422, detail=f"Enter {names[key]}.")
    if sum(c.isdigit() for c in out["phone"]) < PHONE_DIGITS:
        raise HTTPException(status_code=422, detail="Enter a phone number that people can call.")
    return out


def apply(user_id: str, email: str | None, a: Application) -> StoreOut:
    _need()
    row = _clean(a)
    row = {k: v for k, v in row.items() if v is not None or k in ("lat", "lng")}
    existing = db.select("stores", {"select": "*", "user_id": f"eq.{user_id}", "limit": "1"})
    if existing:
        if existing[0]["status"] != "declined":
            raise HTTPException(status_code=409, detail="You have already applied. We will tell you what we decide.")
        rows = db.update("stores", {"user_id": f"eq.{user_id}"}, {**row, "status": "waiting", "decline_reason": "", "decided_by": None, "decided_at": None, "email": email})
        return _out(rows[0])
    return _out(db.insert("stores", {**row, "user_id": user_id, "email": email}))


def mine(user_id: str) -> dict | None:
    if not ready():
        return None
    rows = db.select("stores", {"select": "*", "user_id": f"eq.{user_id}", "limit": "1"})
    return rows[0] if rows else None


def partner_of(user_id: str) -> dict:
    s = mine(user_id)
    if not s or s["status"] != "partner":
        raise HTTPException(status_code=403, detail="Only a partner store can do that.")
    return s


# ---- albums and what a partner holds

class AlbumOffer(Camel):
    name: str
    pieces: int
    covers: list[str] = []
    requested: bool = False  # a request for this album is already waiting


def _album_pieces(category_id: str) -> list[dict]:
    cols = "id,title,image_url,sold_out,edition_size,copies_sold"
    params = {"select": cols, "category_id": f"eq.{category_id}", "status": "eq.live", "order": "sort_order,created_at.desc,id", "limit": "200"}
    if db.column_exists("artworks", "kind"):
        params["kind"] = "eq.print"
    return db.select("artworks", params)


def offers(store_id: str) -> list[AlbumOffer]:
    cats = [c for c in catalogue.config().categories if c["is_published"]]
    open_ = {r["album_name"] for r in db.select("store_album_sales", {"select": "album_name", "store_id": f"eq.{store_id}", "status": "eq.requested"})}
    out = []
    for c in cats:
        pieces = [p for p in _album_pieces(c["id"]) if not p.get("sold_out")]
        if 0 < len(pieces) <= MAX_ALBUM:
            out.append(AlbumOffer(name=c["name"], pieces=len(pieces), covers=[cloudinary_store.sized(p["image_url"], 320) for p in pieces[:3] if p.get("image_url")], requested=c["name"] in open_))
    return out


def request_album(store: dict, album: str) -> None:
    cat = next((c for c in catalogue.config().categories if c["is_published"] and c["name"] == album), None)
    if not cat:
        raise HTTPException(status_code=404, detail="Not found")
    if db.select("store_album_sales", {"select": "id", "store_id": f"eq.{store['id']}", "album_name": f"eq.{album}", "status": "eq.requested", "limit": "1"}):
        raise HTTPException(status_code=409, detail="You already asked for this album. We will be in touch.")
    n = len([p for p in _album_pieces(cat["id"]) if not p.get("sold_out")])
    if not 0 < n <= MAX_ALBUM:
        raise HTTPException(status_code=409, detail=f"An album for stores has one to {MAX_ALBUM} pieces.")
    db.insert("store_album_sales", {"store_id": store["id"], "category_id": cat["id"], "album_name": album, "pieces": n})


class Holding(Camel):
    id: str
    title: str
    image_url: str | None = None
    copy_no: int
    edition_size: int
    price: int | None = None
    sold: bool = False
    sold_at: str | None = None


def holdings(store_id: str) -> list[Holding]:
    rows = db.select("artwork_copies", {"select": "id,artwork_id,copy_no,store_price,store_sold_at", "store_id": f"eq.{store_id}", "order": "sold_at.desc", "limit": "500"})
    if not rows:
        return []
    pieces = {p["id"]: p for p in db.select("artworks", {"select": "id,title,image_url,edition_size", "id": f"in.({','.join(sorted({r['artwork_id'] for r in rows}))})"})}
    out = []
    for r in rows:
        p = pieces.get(r["artwork_id"])
        if p:
            out.append(Holding(id=r["id"], title=p["title"], image_url=cloudinary_store.sized(p["image_url"], 320) if p.get("image_url") else None, copy_no=r["copy_no"],
                               edition_size=p["edition_size"], price=r.get("store_price"), sold=bool(r.get("store_sold_at")), sold_at=r.get("store_sold_at")))
    return out


def _own_copy(store_id: str, copy_id: str) -> dict:
    rows = db.select("artwork_copies", {"select": "id,artwork_id,store_sold_at", "id": f"eq.{copy_id}", "store_id": f"eq.{store_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


def set_price(store_id: str, copy_id: str, price: int) -> None:
    c = _own_copy(store_id, copy_id)
    if c.get("store_sold_at"):
        raise HTTPException(status_code=409, detail="That one is already sold.")
    db.update("artwork_copies", {"id": f"eq.{c['id']}"}, {"store_price": price})


def mark_sold(store_id: str, copy_id: str) -> None:
    c = _own_copy(store_id, copy_id)
    if not c.get("store_sold_at"):
        db.update("artwork_copies", {"id": f"eq.{c['id']}"}, {"store_sold_at": datetime.now(timezone.utc).isoformat()})
        editions.refresh(c["artwork_id"])  # a piece whose last copies sat in stores is now fully sold


class StoreSale(Camel):
    id: str
    album: str
    pieces: int
    price: int | None = None
    status: str
    requested_at: str | None = None
    delivered_at: str | None = None
    store_name: str | None = None
    store_id: str | None = None


def sales_of(store_id: str) -> list[StoreSale]:
    rows = db.select("store_album_sales", {"select": "*", "store_id": f"eq.{store_id}", "order": "requested_at.desc", "limit": "50"})
    return [StoreSale(id=r["id"], album=r["album_name"], pieces=r["pieces"], price=r.get("price"), status=r["status"], requested_at=r["requested_at"], delivered_at=r.get("delivered_at")) for r in rows]


# ---- what a buyer sees

class StoreHolding(Camel):
    store_id: str
    store_name: str
    street: str
    city: str
    state: str
    phone: str
    price: int | None = None
    copy_no: int
    near: bool = False  # close to the buyer: within NEAR_KM of their phone, or, with no location, in their state
    same_city: bool = False
    distance_km: float | None = None
    photo_url: str | None = None


def km_between(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Straight-line distance over the earth, in kilometres."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(a))


def _closeness(shop: dict, state: str, city: str, lat: float | None, lng: float | None) -> tuple[bool, bool, float | None]:
    """(near, same city, distance in km) for one store. Phone location wins when both sides have one; otherwise the state decides."""
    if lat is not None and lng is not None and shop.get("lat") is not None and shop.get("lng") is not None:
        d = round(km_between(lat, lng, shop["lat"], shop["lng"]), 1)
        return d <= NEAR_KM, d <= 8, d
    near = bool(norm_place(state)) and norm_place(shop["state"]) == norm_place(state)
    return near, near and bool(norm_place(city)) and norm_place(shop["city"]) == norm_place(city), None


def near_stores(artwork_id: str, state: str = "", city: str = "", lat: float | None = None, lng: float | None = None) -> list[StoreHolding]:
    """Partner stores that hold this exact piece right now, the nearest first."""
    if not ready():
        return []
    copies = db.select("artwork_copies", {"select": "store_id,copy_no,store_price", "artwork_id": f"eq.{artwork_id}", "store_id": "not.is.null", "store_sold_at": "is.null", "order": "copy_no"})
    if not copies:
        return []
    shops = {s["id"]: s for s in db.select("stores", {"select": "*", "id": f"in.({','.join(sorted({c['store_id'] for c in copies}))})", "status": "eq.partner"})}
    out = []
    for c in copies:
        s = shops.get(c["store_id"])
        if s:
            near, same_city, dist = _closeness(s, state, city, lat, lng)
            out.append(StoreHolding(store_id=s["id"], store_name=s["name"], street=s["street"], city=s["city"], state=s["state"], phone=s["phone"], price=c.get("store_price"), copy_no=c["copy_no"],
                                    near=near, same_city=same_city, distance_km=dist, photo_url=s.get("photo_url")))
    out.sort(key=lambda h: (not h.near, h.distance_km if h.distance_km is not None else 0, not h.same_city, h.state, h.city, h.copy_no))
    return out


def near_store_for_order(artwork_id: str, state: str, lat: float | None = None, lng: float | None = None) -> StoreHolding | None:
    return next((h for h in near_stores(artwork_id, state, "", lat, lng) if h.near), None)


# ---- telling a store things

class Notice(Camel):
    id: str
    kind: str
    title: str
    body: str = ""
    created_at: str | None = None
    read: bool = False


def notify(store: dict, kind: str, title: str, body: str = "", dedupe: str | None = None, email: bool = True) -> bool:
    """Writes a notice the store sees in the app and, when email is set up, mails it too. Never raises: telling a store is a courtesy
    that must not stop the thing that caused it. `dedupe` stops the same notice being sent twice within an hour."""
    try:
        if not db.table_exists("store_notices"):
            return False
        if dedupe:
            since = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
            if db.select("store_notices", {"select": "id", "store_id": f"eq.{store['id']}", "dedupe": f"eq.{dedupe}", "created_at": f"gte.{since}", "limit": "1"}):
                return False
        db.insert("store_notices", {"store_id": store["id"], "kind": kind, "title": title[:160], "body": body[:1000], "dedupe": dedupe})
        if email:
            mailer.send(store.get("email"), title, f"{body}\n\nOpen the Uncollos app, You, My store, to see more.")
        if store.get("user_id"):
            notices.push_to(store["user_id"], title, body)
        return True
    except Exception:  # noqa: BLE001 - see the docstring
        return False


def notices_of(store_id: str) -> list[Notice]:
    if not db.table_exists("store_notices"):
        return []
    rows = db.select("store_notices", {"select": "id,kind,title,body,created_at,read_at", "store_id": f"eq.{store_id}", "order": "created_at.desc", "limit": "40"})
    return [Notice(id=r["id"], kind=r["kind"], title=r["title"], body=r.get("body") or "", created_at=r.get("created_at"), read=bool(r.get("read_at"))) for r in rows]


def read_notices(store_id: str) -> None:
    if db.table_exists("store_notices"):
        db.update("store_notices", {"store_id": f"eq.{store_id}", "read_at": "is.null"}, {"read_at": datetime.now(timezone.utc).isoformat()})


def coming(user_id: str, who: str, store_id: str, artwork_id: str, copy_no: int | None = None) -> None:
    """A buyer taps "I'm on my way": the store is told, so it can keep the piece aside."""
    _need()
    shop = db.select("stores", {"select": "*", "id": f"eq.{store_id}", "status": "eq.partner", "limit": "1"})
    params = {"select": "id,copy_no", "artwork_id": f"eq.{artwork_id}", "store_id": f"eq.{store_id}", "store_sold_at": "is.null", "order": "copy_no", "limit": "1"}
    if copy_no is not None:
        params["copy_no"] = f"eq.{copy_no}"
    copy = db.select("artwork_copies", params) if shop else []
    if not shop or not copy:
        raise HTTPException(status_code=404, detail="That store no longer has this piece.")
    piece = db.select("artworks", {"select": "title", "id": f"eq.{artwork_id}", "limit": "1"})
    title = piece[0]["title"] if piece else "a piece"
    name = " ".join(who.split())[:60] or "A customer"
    notify(shop[0], "visit", f"{name} is on the way for {title}", f"{name} is coming to {shop[0]['name']} to see {title} (copy {copy[0]['copy_no']}). Please keep it aside for them.", dedupe=f"visit:{user_id}:{artwork_id}")


def set_location(store_id: str, lat: float, lng: float) -> None:
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise HTTPException(status_code=422, detail="That location does not look right. Try again.")
    db.update("stores", {"id": f"eq.{store_id}"}, {"lat": lat, "lng": lng})


# ---- a store's own products

class ProductIn(Camel):
    name: str
    description: str = ""
    price: int
    photo_url: str = ""


class ProductOut(Camel):
    id: str
    name: str
    description: str = ""
    price: int
    photo_url: str | None = None
    active: bool = True
    store_id: str | None = None
    store_name: str | None = None
    city: str | None = None
    state: str | None = None
    phone: str | None = None
    street: str | None = None
    near: bool = False
    distance_km: float | None = None


def _product(r: dict, shop: dict | None = None, near: bool = False, dist: float | None = None) -> ProductOut:
    return ProductOut(id=r["id"], name=r["name"], description=r.get("description") or "", price=r["price"], photo_url=r.get("photo_url"), active=bool(r.get("active", True)),
                      store_id=shop["id"] if shop else None, store_name=shop["name"] if shop else None, city=shop["city"] if shop else None, state=shop["state"] if shop else None,
                      phone=shop["phone"] if shop else None, street=shop["street"] if shop else None, near=near, distance_km=dist)


def _clean_product(p: ProductIn) -> dict:
    name = " ".join(p.name.split())
    if not name or len(name) > 120:
        raise HTTPException(status_code=422, detail="Give the product a name.")
    if p.price < 0 or p.price > 1_000_000_000:
        raise HTTPException(status_code=422, detail="Enter a price.")
    if p.photo_url and not _ours(p.photo_url):
        raise HTTPException(status_code=422, detail="That photo was not uploaded here. Add it again.")
    return {"name": name, "description": p.description.strip()[:1000], "price": p.price, "photo_url": p.photo_url or None}


def products_of(store_id: str) -> list[ProductOut]:
    if not db.table_exists("store_products"):
        return []
    return [_product(r) for r in db.select("store_products", {"select": "*", "store_id": f"eq.{store_id}", "order": "created_at.desc", "limit": "200"})]


def add_product(store_id: str, p: ProductIn) -> None:
    _need()
    db.insert("store_products", {"store_id": store_id, **_clean_product(p)})


def change_product(store_id: str, product_id: str, p: ProductIn | None, active: bool | None) -> None:
    rows = db.select("store_products", {"select": "id", "id": f"eq.{product_id}", "store_id": f"eq.{store_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    patch: dict = _clean_product(p) if p else {}
    if active is not None:
        patch["active"] = active
    if patch:
        db.update("store_products", {"id": f"eq.{product_id}"}, patch)


def listed_products(state: str = "", city: str = "", lat: float | None = None, lng: float | None = None) -> list[ProductOut]:
    """What partner stores have listed, the nearest first. Buyers go to the store and pay it; the app takes no payment for these."""
    if not db.table_exists("store_products"):
        return []
    shops = {s["id"]: s for s in db.select("stores", {"select": "*", "status": "eq.partner", "limit": "500"})}
    if not shops:
        return []
    rows = db.select("store_products", {"select": "*", "active": "eq.true", "order": "created_at.desc", "limit": "300"})
    out = []
    for r in rows:
        shop = shops.get(r["store_id"])
        if shop:
            near, _same, dist = _closeness(shop, state, city, lat, lng)
            out.append(_product(r, shop, near, dist))
    out.sort(key=lambda x: (not x.near, x.distance_km if x.distance_km is not None else 0))
    return out


# ---- paying for an album with Paystack

def quote_album(sale_id: str, price: int) -> None:
    rows = db.update("store_album_sales", {"id": f"eq.{sale_id}", "status": "eq.requested"}, {"price": price})
    if not rows:
        raise HTTPException(status_code=409, detail="That sale is not waiting for a price.")


def start_album_payment(store: dict, sale_id: str, callback_url: str) -> str:
    _need()
    rows = db.select("store_album_sales", {"select": "*", "id": f"eq.{sale_id}", "store_id": f"eq.{store['id']}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    sale = rows[0]
    if sale["status"] != "requested" or sale.get("paid_at"):
        raise HTTPException(status_code=409, detail="This album does not need paying.")
    if sale.get("price") is None:
        raise HTTPException(status_code=409, detail="We have not set the price yet. We will tell you when it is ready to pay.")
    email = store.get("email")
    if not email:
        raise HTTPException(status_code=422, detail="Your account needs an email address to pay.")
    reference = sale.get("reference") or f"uncollos-{uuid.uuid4().hex}"
    db.update("store_album_sales", {"id": f"eq.{sale_id}"}, {"reference": reference})
    return paystack.start(email, sale["price"], reference, callback_url, f"ALBUM {sale['album_name']}")


def apply_album_payment(reference: str) -> bool:
    """Asks Paystack about an album payment and, if it was paid in full, gives the store its pieces. Safe to call any number of times."""
    if not ready():
        return False
    rows = db.select("store_album_sales", {"select": "*", "reference": f"eq.{reference}", "limit": "1"})
    if not rows or rows[0]["status"] != "requested" or rows[0].get("price") is None:
        return False
    sale = rows[0]
    answer = paystack.verify(reference)
    if not answer or answer["status"] != "success":
        return False
    if answer["currency"] != "NGN" or answer["amount"] < sale["price"] * 100:
        import logging
        logging.getLogger("uncollos.stores").error("album %s: a payment does not match its price. Check %s in Paystack.", sale["album_name"], reference)
        return False
    if not db.update("store_album_sales", {"id": f"eq.{sale['id']}", "paid_at": "is.null"}, {"paid_at": datetime.now(timezone.utc).isoformat()}):
        return False  # another caller already took this payment
    shop = db.select("stores", {"select": "*", "id": f"eq.{sale['store_id']}", "limit": "1"})
    try:
        done = deliver_album(sale["id"], sale["price"], "Paystack")
    except HTTPException as exc:
        import logging
        logging.getLogger("uncollos.stores").error("album %s was paid (%s) but could not be delivered: %s. Refund or fix by hand.", sale["album_name"], reference, exc.detail)
        if shop:
            notify(shop[0], "album_problem", f"{sale['album_name']} is paid, we will sort it out", "Your payment arrived but we could not hand over the pieces automatically. We will contact you.")
        return False
    if shop:
        notify(shop[0], "album_delivered", f"{sale['album_name']} is yours", f"Your payment arrived. {done['given']} pieces are now in your store list.")
    return True


# ---- the Atelier

def deliver_album(sale_id: str, price: int, by: str) -> dict:
    """Gives the store one copy of every piece in the album that still has a copy to give. Safe to press twice: a delivered sale is not done again."""
    _need()
    rows = db.select("store_album_sales", {"select": "*", "id": f"eq.{sale_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    sale = rows[0]
    if sale["status"] != "requested":
        raise HTTPException(status_code=409, detail="That sale is already settled.")
    store = db.select("stores", {"select": "id,status", "id": f"eq.{sale['store_id']}", "limit": "1"})
    if not store or store[0]["status"] != "partner":
        raise HTTPException(status_code=409, detail="Only a partner store can be given an album.")
    pieces = [p for p in _album_pieces(sale["category_id"]) if not p.get("sold_out")] if sale.get("category_id") else []
    given, skipped = 0, []
    for p in pieces:
        if _give_copy(p, sale):
            given += 1
        else:
            skipped.append(p["title"])
    if given == 0:
        raise HTTPException(status_code=409, detail="Every piece in that album has no copy left to give.")
    db.update("store_album_sales", {"id": f"eq.{sale_id}"}, {"status": "delivered", "price": price, "pieces": given, "delivered_at": datetime.now(timezone.utc).isoformat(), "delivered_by": by})
    return {"given": given, "skipped": skipped}


def _give_copy(piece: dict, sale: dict) -> bool:
    for _ in range(8):
        fresh = db.select("artworks", {"select": "id,edition_size", "id": f"eq.{piece['id']}", "limit": "1"})
        last = db.select("artwork_copies", {"select": "copy_no", "artwork_id": f"eq.{piece['id']}", "order": "copy_no.desc", "limit": "1"})
        number = (last[0]["copy_no"] if last else 0) + 1
        if not fresh or number > fresh[0]["edition_size"]:
            editions.refresh(piece["id"])
            return False
        try:
            db.insert("artwork_copies", {"artwork_id": piece["id"], "copy_no": number, "store_id": sale["store_id"], "album_sale_id": sale["id"]})
        except HTTPException as exc:
            if exc.status_code != 409:
                raise
            continue
        editions.refresh(piece["id"])
        return True
    return False
