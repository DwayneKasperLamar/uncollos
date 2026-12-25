"""Memes: sold one by one or in packs, for one of five fixed prices, paid with Google Play's own payment.

What the server decides (the app only asks and shows):
  * what memes and packs exist, and what each costs (one of PRICES, each a product in Play Console named meme_<price>);
  * whether a payment is real: it asks Google (google_play.check), and a token is used once only (meme_purchases.purchase_token is unique);
  * who may download what: the clean file is private in Cloudinary, and a link to it (ten minutes) goes only to someone who owns the meme.
Before buying, people see a small public copy with "uncollos" written faintly across it.
"""

import io
import logging
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from PIL import Image, ImageDraw, ImageFont, ImageOps
from pydantic import Field

from app import cloudinary_store, db, google_play
from app.catalogue import Camel

log = logging.getLogger("uncollos.memes")

PRICES = (100, 200, 300, 500, 1000)
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_FILES = 60
PREVIEW_SIDE = 560
KINDS = ("meme", "pack")
TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}

MEME_COLUMNS = "id,title,category,price,preview_url,file_public_id,file_ext,ratio_w,ratio_h,is_live,created_at"


def product_id(price: int) -> str:
    """The Play Console product for this price. One product per price, bought again and again (Google calls it consumable)."""
    return f"meme_{price}"


def _uuid(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")


def ready() -> bool:
    return db.table_exists("memes")


# ---------------- what the app is sent ----------------
class MemeOut(Camel):
    id: str
    title: str
    category: str = ""
    price: int
    product_id: str
    preview_url: str
    ratio: tuple[int, int]
    owned: bool = False


class PackOut(Camel):
    id: str
    title: str
    price: int
    product_id: str
    count: int
    singles_total: int  # what the memes in it cost one by one: the server's sum, so the app never adds prices up
    covers: list[str] = []
    meme_ids: list[str] = []
    owned: bool = False  # every meme in it is already yours


class MemeShop(Camel):
    ready: bool
    buying: bool  # False until Google Play payments are switched on (the app greys Buy and says Soon)
    memes: list[MemeOut] = []
    packs: list[PackOut] = []
    categories: list[str] = []


class PackDetail(PackOut):
    memes: list[MemeOut] = []


def _meme_out(r: dict, owned: set[str]) -> MemeOut:
    return MemeOut(id=r["id"], title=r["title"], category=r.get("category") or "", price=r["price"], product_id=product_id(r["price"]),
                   preview_url=r["preview_url"], ratio=(r.get("ratio_w") or 1, r.get("ratio_h") or 1), owned=r["id"] in owned)


def _live_memes() -> list[dict]:
    return db.select("memes", {"select": MEME_COLUMNS, "is_live": "eq.true", "order": "created_at.desc", "limit": "1000"})


def _packs(live_only: bool = True) -> list[dict]:
    params = {"select": "id,title,price,is_live,created_at", "order": "created_at.desc", "limit": "200"}
    if live_only:
        params["is_live"] = "eq.true"
    return db.select("meme_packs", params)


def _pack_items(pack_ids: list[str]) -> dict[str, list[str]]:
    if not pack_ids:
        return {}
    rows = db.select("meme_pack_items", {"select": "pack_id,meme_id,sort_order", "pack_id": f"in.({','.join(pack_ids)})", "order": "sort_order.asc", "limit": "5000"})
    out: dict[str, list[str]] = {p: [] for p in pack_ids}
    for r in rows:
        out.setdefault(r["pack_id"], []).append(r["meme_id"])
    return out


def owned_ids(user_id: str | None) -> set[str]:
    if not user_id:
        return set()
    return {r["meme_id"] for r in db.select("meme_owned", {"select": "meme_id", "user_id": f"eq.{user_id}", "limit": "5000"})}


def _pack_out(p: dict, ids: list[str], memes: dict[str, dict], owned: set[str]) -> PackOut | None:
    inside = [memes[i] for i in ids if i in memes]
    if not inside:
        return None  # an empty pack (or one whose memes are all hidden) is not offered
    return PackOut(id=p["id"], title=p["title"], price=p["price"], product_id=product_id(p["price"]), count=len(inside),
                   singles_total=sum(m["price"] for m in inside), covers=[m["preview_url"] for m in inside[:4]],
                   meme_ids=[m["id"] for m in inside], owned=all(m["id"] in owned for m in inside))


def shop(user_id: str | None = None) -> MemeShop:
    if not ready():
        return MemeShop(ready=False, buying=False)
    rows = _live_memes()
    memes = {r["id"]: r for r in rows}
    owned = owned_ids(user_id)
    packs = _packs()
    items = _pack_items([p["id"] for p in packs])
    pack_out = [x for p in packs if (x := _pack_out(p, items.get(p["id"], []), memes, owned))]
    cats = sorted({r["category"] for r in rows if r.get("category")}, key=str.lower)
    return MemeShop(ready=True, buying=google_play.configured(), memes=[_meme_out(r, owned) for r in rows], packs=pack_out, categories=cats)


def pack(pack_id: str, user_id: str | None = None) -> PackDetail:
    pack_id = _uuid(pack_id)
    found = db.select("meme_packs", {"select": "id,title,price,is_live", "id": f"eq.{pack_id}", "is_live": "eq.true"})
    if not found:
        raise HTTPException(status_code=404, detail="This pack is not available.")
    rows = _live_memes()
    memes = {r["id"]: r for r in rows}
    owned = owned_ids(user_id)
    ids = _pack_items([pack_id]).get(pack_id, [])
    out = _pack_out(found[0], ids, memes, owned)
    if not out:
        raise HTTPException(status_code=404, detail="This pack is not available.")
    return PackDetail(**out.model_dump(), memes=[_meme_out(memes[i], owned) for i in ids if i in memes])


def mine(user_id: str) -> list[MemeOut]:
    """Everything this person bought, newest first, including memes since taken out of the shop (they paid for them)."""
    if not ready():
        return []
    own = db.select("meme_owned", {"select": "meme_id,created_at", "user_id": f"eq.{user_id}", "order": "created_at.desc", "limit": "5000"})
    if not own:
        return []
    rows = {r["id"]: r for r in db.select("memes", {"select": MEME_COLUMNS, "id": f"in.({','.join(o['meme_id'] for o in own)})", "limit": "5000"})}
    ids = {o["meme_id"] for o in own}
    return [_meme_out(rows[o["meme_id"]], ids) for o in own if o["meme_id"] in rows]


# ---------------- buying ----------------
class PurchaseIn(Camel):
    kind: str = Field(max_length=10)
    item_id: str = Field(max_length=40)
    product_id: str = Field(max_length=40)
    purchase_token: str = Field(min_length=10, max_length=600)


class PurchaseResult(Camel):
    meme_ids: list[str]
    already: bool = False  # this payment was already counted (the phone sent it twice): nothing new, nothing lost


def _item(kind: str, item_id: str) -> tuple[int, list[str]]:
    """The price of what is being bought, and the memes it gives (a pack: the memes in it today)."""
    if kind == "meme":
        rows = db.select("memes", {"select": "id,price", "id": f"eq.{item_id}"})
        if not rows:
            raise HTTPException(status_code=404, detail="This meme is not available.")
        return rows[0]["price"], [rows[0]["id"]]
    rows = db.select("meme_packs", {"select": "id,price", "id": f"eq.{item_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="This pack is not available.")
    live = {r["id"] for r in _live_memes()}
    return rows[0]["price"], [m for m in _pack_items([item_id]).get(item_id, []) if m in live]


def _give(user_id: str, meme_ids: list[str], purchase_id: str | None) -> None:
    now = datetime.now(timezone.utc).isoformat()
    for m in meme_ids:
        db.upsert("meme_owned", {"user_id": user_id, "meme_id": m, "purchase_id": purchase_id, "created_at": now}, on_conflict="user_id,meme_id")


def purchase(user_id: str, body: PurchaseIn) -> PurchaseResult:
    """Count one Google Play payment. Every check is against what Google says, not what the phone says."""
    if body.kind not in KINDS:
        raise HTTPException(status_code=422, detail="Unknown kind of purchase.")
    item_id = _uuid(body.item_id)
    if not google_play.configured():
        raise HTTPException(status_code=503, detail="Meme payments are not switched on yet.")
    seen = db.select("meme_purchases", {"select": "id,user_id,kind,item_id", "purchase_token": f"eq.{body.purchase_token}"})
    if seen:
        if seen[0]["user_id"] != user_id:
            raise HTTPException(status_code=409, detail="This payment belongs to another account.")
        _, memes = _item(seen[0]["kind"], seen[0]["item_id"])
        _give(user_id, memes, seen[0]["id"])  # in case the first try stopped between counting the payment and giving the memes
        return PurchaseResult(meme_ids=memes, already=True)

    price, memes = _item(body.kind, item_id)
    expected = product_id(price)
    got = google_play.check(expected, body.purchase_token)
    if got.product_id != expected:
        raise HTTPException(status_code=402, detail="This payment was for a different price.")
    if got.item and got.item != google_play.item_label(body.kind, item_id):
        raise HTTPException(status_code=402, detail="This payment was for something else.")
    if got.account and got.account != google_play.account_label(user_id):
        raise HTTPException(status_code=409, detail="This payment belongs to another account.")
    if not memes:
        raise HTTPException(status_code=409, detail="This pack has no memes in it right now. Your payment was not used.")

    try:
        row = db.insert("meme_purchases", {"user_id": user_id, "kind": body.kind, "item_id": item_id, "product_id": expected,
                                           "purchase_token": body.purchase_token, "order_id": got.order_id, "price": price})
    except HTTPException as exc:
        if exc.status_code == 409:  # sent twice at the same moment: the other request counted it
            return PurchaseResult(meme_ids=memes, already=True)
        raise
    _give(user_id, memes, row["id"])
    if not got.consumed:
        google_play.consume(expected, body.purchase_token)
    return PurchaseResult(meme_ids=memes)


class FileLink(Camel):
    url: str
    file_name: str


def file_link(user_id: str, meme_id: str) -> FileLink:
    meme_id = _uuid(meme_id)
    if meme_id not in owned_ids(user_id):
        raise HTTPException(status_code=403, detail="Buy this meme to download it.")
    rows = db.select("memes", {"select": "id,title,file_public_id,file_ext", "id": f"eq.{meme_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    r = rows[0]
    safe = "".join(ch if ch.isalnum() or ch in " -_" else " " for ch in r["title"]).strip()[:60] or "meme"
    return FileLink(url=cloudinary_store.private_link(r["file_public_id"], r["file_ext"]), file_name=f"Uncollos {safe}.{r['file_ext']}")


# ---------------- the Atelier ----------------
def watermark(data: bytes) -> tuple[bytes, int, int]:
    """The small public copy: at most PREVIEW_SIDE px, "uncollos" written faintly across it many times. Returns (jpeg, width, height) of the ORIGINAL."""
    try:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    except Exception:  # noqa: BLE001 - anything Pillow cannot read
        raise HTTPException(status_code=422, detail="That file is not a picture we can read.")
    w, h = im.size
    small = im.convert("RGB")
    small.thumbnail((PREVIEW_SIDE, PREVIEW_SIDE))
    layer = Image.new("RGBA", (small.width * 2, small.height * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    size = max(14, small.width // 12)
    font = ImageFont.load_default(size=size)
    step_x, step_y = size * 6, size * 3
    for row, y in enumerate(range(0, layer.height, step_y)):
        for x in range(-(row % 2) * step_x // 2, layer.width, step_x):
            draw.text((x, y), "uncollos", font=font, fill=(255, 255, 255, 70), stroke_width=1, stroke_fill=(0, 0, 0, 45))
    layer = layer.rotate(24, resample=Image.BICUBIC)
    left, top = (layer.width - small.width) // 2, (layer.height - small.height) // 2
    layer = layer.crop((left, top, left + small.width, top + small.height))
    out = small.convert("RGBA")
    out.alpha_composite(layer)
    buf = io.BytesIO()
    out.convert("RGB").save(buf, "JPEG", quality=80)
    return buf.getvalue(), w, h


def _ratio(w: int, h: int) -> tuple[int, int]:
    from math import gcd

    g = gcd(w, h) or 1
    w, h = w // g, h // g
    while w > 10000 or h > 10000:
        w, h = max(1, w // 2), max(1, h // 2)
    return w, h


def _title_from(name: str) -> str:
    base = name.rsplit("/", 1)[-1].rsplit("\\", 1)[-1].rsplit(".", 1)[0]
    words = " ".join(base.replace("_", " ").replace("-", " ").split())
    return (words[:1].upper() + words[1:])[:80] or "Meme"


def add(name: str, content_type: str, data: bytes, category: str, price: int) -> dict:
    if price not in PRICES:
        raise HTTPException(status_code=422, detail="Pick one of the prices: ₦100, ₦200, ₦300, ₦500 or ₦1,000.")
    ext = TYPES.get(content_type)
    if not ext:
        raise HTTPException(status_code=422, detail=f"{name}: only JPEG, PNG, WebP or GIF pictures.")
    if not data or len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=422, detail=f"{name}: each meme must be under {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")
    preview, w, h = watermark(data)
    key = uuid.uuid4().hex
    clean = cloudinary_store.upload(cloudinary_store.MEMES, key, data, content_type, private=True)
    try:
        shown = cloudinary_store.upload(cloudinary_store.MEME_PREVIEWS, key, preview, "image/jpeg")
    except HTTPException:
        cloudinary_store.destroy(clean["public_id"], private=True)
        raise
    rw, rh = _ratio(w, h)
    try:
        return db.insert("memes", {"title": _title_from(name), "category": " ".join(category.split())[:60], "price": price,
                                   "preview_url": shown["url"], "file_public_id": clean["public_id"], "file_ext": ext, "ratio_w": rw, "ratio_h": rh}, explain=True)
    except HTTPException:
        cloudinary_store.destroy(clean["public_id"], private=True)
        cloudinary_store.destroy(shown["public_id"])
        raise


class AtelierMeme(Camel):
    id: str
    title: str
    category: str
    price: int
    preview_url: str
    live: bool
    sold: int = 0
    in_packs: int = 0


class AtelierPack(Camel):
    id: str
    title: str
    price: int
    live: bool
    meme_ids: list[str]
    sold: int = 0


class AtelierMemes(Camel):
    ready: bool
    buying: bool
    prices: list[int] = list(PRICES)
    memes: list[AtelierMeme] = []
    packs: list[AtelierPack] = []


def atelier_list() -> AtelierMemes:
    if not ready():
        return AtelierMemes(ready=False, buying=google_play.configured())
    rows = db.select("memes", {"select": MEME_COLUMNS, "order": "created_at.desc", "limit": "2000"})
    packs = _packs(live_only=False)
    items = _pack_items([p["id"] for p in packs])
    sales = db.select("meme_purchases", {"select": "kind,item_id", "limit": "100000"})
    sold: dict[str, int] = {}
    for s in sales:
        sold[s["item_id"]] = sold.get(s["item_id"], 0) + 1
    in_packs: dict[str, int] = {}
    for ids in items.values():
        for m in ids:
            in_packs[m] = in_packs.get(m, 0) + 1
    return AtelierMemes(ready=True, buying=google_play.configured(),
                        memes=[AtelierMeme(id=r["id"], title=r["title"], category=r.get("category") or "", price=r["price"], preview_url=r["preview_url"],
                                           live=r["is_live"], sold=sold.get(r["id"], 0), in_packs=in_packs.get(r["id"], 0)) for r in rows],
                        packs=[AtelierPack(id=p["id"], title=p["title"], price=p["price"], live=p["is_live"], meme_ids=items.get(p["id"], []), sold=sold.get(p["id"], 0)) for p in packs])


class MemePatch(Camel):
    title: str | None = Field(default=None, max_length=80)
    category: str | None = Field(default=None, max_length=60)
    price: int | None = None
    live: bool | None = None


def change(meme_id: str, patch: MemePatch) -> dict:
    meme_id = _uuid(meme_id)
    row: dict = {}
    if patch.title is not None:
        if not patch.title.strip():
            raise HTTPException(status_code=422, detail="A meme needs a title.")
        row["title"] = " ".join(patch.title.split())
    if patch.category is not None:
        row["category"] = " ".join(patch.category.split())
    if patch.price is not None:
        if patch.price not in PRICES:
            raise HTTPException(status_code=422, detail="Pick one of the prices: ₦100, ₦200, ₦300, ₦500 or ₦1,000.")
        row["price"] = patch.price
    if patch.live is not None:
        row["is_live"] = patch.live
    if not row:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    done = db.update("memes", {"id": f"eq.{meme_id}"}, row)
    if not done:
        raise HTTPException(status_code=404, detail="Not found")
    return done[0]


class PackIn(Camel):
    title: str = Field(max_length=80)
    price: int
    meme_ids: list[str] = Field(max_length=200)
    live: bool = True


def save_pack(body: PackIn, pack_id: str | None = None) -> dict:
    if not body.title.strip():
        raise HTTPException(status_code=422, detail="A pack needs a name.")
    if body.price not in PRICES:
        raise HTTPException(status_code=422, detail="Pick one of the prices: ₦100, ₦200, ₦300, ₦500 or ₦1,000.")
    ids = list(dict.fromkeys(_uuid(m) for m in body.meme_ids))
    if len(ids) < 2:
        raise HTTPException(status_code=422, detail="Tick at least two memes for a pack.")
    known = {r["id"] for r in db.select("memes", {"select": "id", "id": f"in.({','.join(ids)})", "limit": "500"})}
    if len(known) != len(ids):
        raise HTTPException(status_code=422, detail="Some of those memes no longer exist. Reload and try again.")
    row = {"title": " ".join(body.title.split()), "price": body.price, "is_live": body.live}
    if pack_id:
        pack_id = _uuid(pack_id)
        saved = db.update("meme_packs", {"id": f"eq.{pack_id}"}, row)
        if not saved:
            raise HTTPException(status_code=404, detail="Not found")
        saved_row = saved[0]
        db.delete("meme_pack_items", {"pack_id": f"eq.{pack_id}"})
    else:
        saved_row = db.insert("meme_packs", row, explain=True)
    for i, m in enumerate(ids):
        db.insert("meme_pack_items", {"pack_id": saved_row["id"], "meme_id": m, "sort_order": i})
    return saved_row
