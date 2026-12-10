"""The price list, for staff: one list of sizes for every piece, what each size costs with a frame and with none (starting
price, by category, by picture), frame extras, and the price per square foot for a size a buyer types.
Dwayne types every number; the server works nothing out here."""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import catalogue, db
from app.catalogue import Camel
from app.deps.auth import require_staff, require_super
from app.pricelist import PLAIN, SizeOption

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_super)], include_in_schema=False)

MAX_NAIRA = 100_000_000


def _need_ready() -> catalogue.Config:
    if not db.table_exists("size_options"):
        raise HTTPException(status_code=409, detail="The price list is not set up yet. The server sets it up when it starts.")
    cfg = catalogue.config()
    if not cfg.all_sizes:
        raise HTTPException(status_code=409, detail="The size list needs migration 0016, which the server applies when it starts.")
    return cfg


def _uuid(value: str, what: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Choose {what}.")


class SizeOut(Camel):
    id: str
    width_in: float
    height_in: float
    label: str
    is_default: bool
    published: bool


class PriceTrio(Camel):
    framed: int | None = None  # a picture that already has its frame
    unframed: int | None = None  # a picture the app frames
    plain: int | None = None  # the print with no frame


class CategoryOut(Camel):
    id: str
    name: str
    pictures: int  # pictures that are sold (prints, live or draft)
    unpriced: int  # of those, how many have no price at any size


class NameOut(Camel):
    key: str
    label: str


class OwnSizeSettings(Camel):
    on: bool = False
    framed_per_sqft: int | None = Field(default=None, gt=0, le=MAX_NAIRA)
    plain_per_sqft: int | None = Field(default=None, gt=0, le=MAX_NAIRA)
    smallest_price: int | None = Field(default=None, ge=0, le=MAX_NAIRA)
    min_side_in: float = Field(default=6, gt=0, le=200)
    max_side_in: float = Field(default=96, gt=0, le=200)


class PricesOut(Camel):
    ready: bool
    sizes: list[SizeOut] = []
    categories: list[CategoryOut] = []
    starting: dict[str, PriceTrio] = {}  # size id -> prices
    by_category: dict[str, dict[str, PriceTrio]] = {}  # category id -> size id -> prices
    styles: list[NameOut] = []
    colours: list[NameOut] = []
    style_extras: dict[str, dict[str, int]] = {}  # style key -> size id -> naira
    colour_extras: dict[str, int] = {}
    own_size: OwnSizeSettings = OwnSizeSettings()


FIELD = {True: "framed", False: "unframed", PLAIN: "plain"}  # price list -> its name on the page


def _size_out(s: SizeOption) -> SizeOut:
    return SizeOut(id=s.id, width_in=s.width_in, height_in=s.height_in, label=s.label, is_default=s.is_default, published=s.published)


def _by_size(sizes) -> list[SizeOption]:
    return sorted(sizes, key=lambda s: (s.width_in * s.height_in, s.width_in))


def _own_size_settings() -> OwnSizeSettings:
    rows = db.select("size_settings", {"select": "*", "limit": "1"}) if db.table_exists("size_settings") else []
    if not rows:
        return OwnSizeSettings()
    r = rows[0]
    return OwnSizeSettings(on=r["custom_on"], framed_per_sqft=r["framed_per_sqft"], plain_per_sqft=r["plain_per_sqft"], smallest_price=r["smallest_price"],
                           min_side_in=float(r["min_side_in"]), max_side_in=float(r["max_side_in"]))


def _sold_pictures() -> list[dict]:
    """Every picture that is sold (a print, not an example), drafts included: what the price list has to cover."""
    cfg = catalogue.config()
    params = {"select": "id,category_id,ratio_w,ratio_h,title,image_url" + (",is_framed" if cfg.has_framed else "") + (",kind" if cfg.has_kind else "")
              + (f",{catalogue.PLAIN_COLUMNS}" if cfg.has_plain else "")}
    rows = catalogue.select_all("artworks", {**params, "order": "created_at.desc,id"})
    return [r for r in rows if r.get("kind", "print") == "print"]


@router.get("/prices")
def get_prices() -> PricesOut:
    if not db.table_exists("size_options") or not catalogue.config().all_sizes:
        return PricesOut(ready=False)
    cfg = catalogue.config()
    p = cfg.prices
    size_ids = {s.id for s in cfg.all_sizes}
    counts: dict[str, list[int]] = {c["id"]: [0, 0] for c in cfg.categories}
    for r in _sold_pictures():
        if r["category_id"] in counts:
            counts[r["category_id"]][0] += 1
            counts[r["category_id"]][1] += 0 if catalogue.from_price(r, cfg) is not None else 1
    starting: dict[str, PriceTrio] = {}
    for (price_list, size_id), amount in p.starting.items():
        if size_id in size_ids:
            setattr(starting.setdefault(size_id, PriceTrio()), FIELD[price_list], amount)
    by_category: dict[str, dict[str, PriceTrio]] = {}
    for (price_list, size_id, category_id), amount in p.by_category.items():
        if size_id in size_ids:
            setattr(by_category.setdefault(category_id, {}).setdefault(size_id, PriceTrio()), FIELD[price_list], amount)
    style_extras: dict[str, dict[str, int]] = {}
    for (style, size_id), amount in p.style_extra.items():
        if size_id in size_ids:
            style_extras.setdefault(style, {})[size_id] = amount
    return PricesOut(
        ready=True, sizes=[_size_out(s) for s in _by_size(cfg.all_sizes)],
        categories=[CategoryOut(id=c["id"], name=c["name"], pictures=counts[c["id"]][0], unpriced=counts[c["id"]][1]) for c in cfg.categories],
        starting=starting, by_category=by_category,
        styles=[NameOut(key=k, label=v) for k, v in cfg.styles.items()], colours=[NameOut(key=k, label=v) for k, v in cfg.colours.items()],
        style_extras=style_extras, colour_extras=dict(p.colour_extra), own_size=_own_size_settings(),
    )


class Cell(Camel):
    size_id: str
    framed: bool = False
    plain: bool = False  # the price with no frame
    category_id: str | None = None  # neither category nor picture: the starting price
    artwork_id: str | None = None
    amount: int | None = Field(default=None, ge=0, le=MAX_NAIRA)  # empty clears the price (not for sale, or back to the one above)


class CellsIn(Camel):
    cells: list[Cell] = Field(min_length=1, max_length=300)


def _find_price(c: Cell) -> dict | None:
    params = {"select": "id", "size_id": f"eq.{c.size_id}", "framed": f"eq.{'true' if c.framed else 'false'}", "plain": f"eq.{'true' if c.plain else 'false'}",
              "category_id": f"eq.{c.category_id}" if c.category_id else "is.null",
              "artwork_id": f"eq.{c.artwork_id}" if c.artwork_id else "is.null", "limit": "1"}
    rows = db.select("size_prices", params)
    return rows[0] if rows else None


@router.put("/prices")
def set_prices(body: CellsIn) -> dict:
    cfg = _need_ready()
    size_ids = {s.id for s in cfg.all_sizes}
    categories = {c["id"] for c in cfg.categories}
    for c in body.cells:
        _uuid(c.size_id, "a size")
        if c.size_id not in size_ids:
            raise HTTPException(status_code=422, detail="That size does not exist.")
        if c.plain and c.framed:
            raise HTTPException(status_code=422, detail="A print with no frame cannot also be framed.")
        if c.category_id and c.artwork_id:
            raise HTTPException(status_code=422, detail="A price is for a category or for one picture, not both.")
        if c.category_id and c.category_id not in categories:
            raise HTTPException(status_code=422, detail="That category does not exist.")
        if c.artwork_id:
            _uuid(c.artwork_id, "a picture")
            if not db.select("artworks", {"select": "id", "id": f"eq.{c.artwork_id}", "limit": "1"}):
                raise HTTPException(status_code=422, detail="That picture does not exist.")
    for c in body.cells:
        existing = _find_price(c)
        if c.amount is None:
            if existing:
                db.delete("size_prices", {"id": f"eq.{existing['id']}"})
        elif existing:
            db.update("size_prices", {"id": f"eq.{existing['id']}"}, {"amount": c.amount})
        else:
            db.insert("size_prices", {"size_id": c.size_id, "framed": c.framed, "plain": c.plain, "category_id": c.category_id, "artwork_id": c.artwork_id, "amount": c.amount}, explain=True)
    catalogue.clear_cache()
    return {"saved": len(body.cells)}


class StyleCell(Camel):
    key: str
    size_id: str
    amount: int | None = Field(default=None, ge=0, le=MAX_NAIRA)


class ColourCell(Camel):
    key: str
    amount: int | None = Field(default=None, ge=0, le=MAX_NAIRA)


class FramePricesIn(Camel):
    styles: list[StyleCell] = Field(default=[], max_length=300)
    colours: list[ColourCell] = Field(default=[], max_length=50)


@router.put("/frame-prices")
def set_frame_prices(body: FramePricesIn) -> dict:
    cfg = _need_ready()
    size_ids = {s.id for s in cfg.all_sizes}
    for s in body.styles:
        if s.key not in cfg.styles or s.size_id not in size_ids:
            raise HTTPException(status_code=422, detail="That frame style or size does not exist.")
    for c in body.colours:
        if c.key not in cfg.colours:
            raise HTTPException(status_code=422, detail="That frame colour does not exist.")
    for s in body.styles:
        if s.amount is None:
            db.delete("frame_style_prices", {"style_key": f"eq.{s.key}", "size_id": f"eq.{s.size_id}"})
        else:
            db.upsert("frame_style_prices", {"style_key": s.key, "size_id": s.size_id, "amount": s.amount}, "style_key,size_id")
    for c in body.colours:
        if c.amount is None:
            db.delete("frame_colour_prices", {"colour_key": f"eq.{c.key}"})
        else:
            db.upsert("frame_colour_prices", {"colour_key": c.key, "amount": c.amount}, "colour_key")
    catalogue.clear_cache()
    return {"saved": len(body.styles) + len(body.colours)}


class NewSize(Camel):
    width_in: float = Field(gt=0, le=200)
    height_in: float = Field(gt=0, le=200)


def _tenths(*sides: float) -> None:
    if any(round(side, 1) != side for side in sides):
        raise HTTPException(status_code=422, detail="Use whole inches or tenths, such as 12 or 12.5.")


@router.post("/sizes", status_code=201)
def add_size(body: NewSize) -> SizeOut:
    """A new size, offered on every piece. Stored the standing way round; each piece turns it to suit its art."""
    cfg = _need_ready()
    _tenths(body.width_in, body.height_in)
    width, height = sorted((body.width_in, body.height_in))
    if any(sorted(s.inches) == [width, height] for s in cfg.all_sizes):
        raise HTTPException(status_code=409, detail="That size already exists.")
    row = db.insert("size_options", {"ratio_w": None, "ratio_h": None, "width_in": width, "height_in": height, "is_default": not cfg.all_sizes,
                                     "position": max((s.position for s in cfg.all_sizes), default=-1) + 1}, explain=True)
    catalogue.clear_cache()
    return SizeOut(id=row["id"], width_in=float(row["width_in"]), height_in=float(row["height_in"]), label=f"{width:g} × {height:g} in",
                   is_default=row["is_default"], published=row["published"])


class SizeChange(Camel):
    published: bool | None = None
    is_default: bool | None = None


def _one_size(cfg: catalogue.Config, size_id: str) -> SizeOption:
    _uuid(size_id, "a size")
    mine = next((s for s in cfg.all_sizes if s.id == size_id), None)
    if not mine:
        raise HTTPException(status_code=404, detail="Not found")
    return mine


@router.patch("/sizes/{size_id}")
def change_size(size_id: str, body: SizeChange) -> dict:
    cfg = _need_ready()
    _one_size(cfg, size_id)
    if body.published is None and body.is_default is None:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    if body.is_default:
        db.update("size_options", {"ratio_w": "is.null", "is_default": "eq.true"}, {"is_default": False})
    patch = {k: v for k, v in (("published", body.published), ("is_default", body.is_default)) if v is not None}
    db.update("size_options", {"id": f"eq.{size_id}"}, patch)
    catalogue.clear_cache()
    return {"ok": True}


@router.delete("/sizes/{size_id}")
def remove_size(size_id: str) -> dict:
    """Takes a size off the list, with its prices. The default size stays until another is made the default."""
    cfg = _need_ready()
    if _one_size(cfg, size_id).is_default:
        raise HTTPException(status_code=409, detail="That is the default size. Make another size the default first.")
    db.delete("size_options", {"id": f"eq.{size_id}"})
    catalogue.clear_cache()
    return {"ok": True}


@router.put("/own-size")
def set_own_size(body: OwnSizeSettings) -> OwnSizeSettings:
    """Whether buyers may type their own size, and what a square foot costs then."""
    _need_ready()
    if body.min_side_in >= body.max_side_in:
        raise HTTPException(status_code=422, detail="The longest side has to be longer than the shortest.")
    _tenths(body.min_side_in, body.max_side_in)
    if body.on and not (body.framed_per_sqft or body.plain_per_sqft):
        raise HTTPException(status_code=422, detail="Type a price per square foot before switching it on.")
    db.upsert("size_settings", {"id": True, "custom_on": body.on, "framed_per_sqft": body.framed_per_sqft, "plain_per_sqft": body.plain_per_sqft,
                                "smallest_price": body.smallest_price, "min_side_in": body.min_side_in, "max_side_in": body.max_side_in}, "id")
    catalogue.clear_cache()
    return _own_size_settings()


class PictureSize(Camel):
    id: str
    label: str
    published: bool
    own: int | None  # this picture's own price
    inherited: int | None  # what it would cost without its own price (its category's, else the starting price)
    inherited_from: str | None  # "category", "starting" or None
    price: int | None  # what it costs now


class PicturePrices(Camel):
    framed: bool
    category: str
    sizes: list[PictureSize]  # with a frame
    plain_sizes: list[PictureSize] | None = None  # None: it has no plain art, so it is not sold without a frame


@router.get("/artworks/{artwork_id}/prices")
def picture_prices(artwork_id: str) -> PicturePrices:
    cfg = _need_ready()
    _uuid(artwork_id, "a picture")
    cols = "id,category_id,ratio_w,ratio_h,image_url" + (",is_framed" if cfg.has_framed else "") + (f",{catalogue.PLAIN_COLUMNS}" if cfg.has_plain else "")
    rows = db.select("artworks", {"select": cols, "id": f"eq.{artwork_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    row = rows[0]
    framed, p = bool(row.get("is_framed")), cfg.prices

    def listed(price_list) -> list[PictureSize]:
        out = []
        for s in _by_size(catalogue.sizes_of(row, cfg)):
            inherited = p.by_category.get((price_list, s.id, row["category_id"]))
            source = "category" if inherited is not None else None
            if inherited is None and (price_list, s.id) in p.starting:
                inherited, source = p.starting[(price_list, s.id)], "starting"
            out.append(PictureSize(id=s.id, label=s.label, published=s.published, own=p.by_artwork.get((price_list, s.id, row["id"])), inherited=inherited,
                                   inherited_from=source, price=p.base(price_list, s.id, row["category_id"], row["id"])))
        return out

    category = next((c["name"] for c in cfg.categories if c["id"] == row["category_id"]), "")
    return PicturePrices(framed=framed, category=category, sizes=listed(framed), plain_sizes=listed(PLAIN) if catalogue.plain_art(row) else None)


class UnpricedPicture(Camel):
    id: str
    title: str
    category: str


class UnpricedOut(Camel):
    ready: bool
    sold: int = 0
    unpriced: int = 0
    categories: list[CategoryOut] = []  # only categories that have an unpriced picture
    all_unpriced: list[str] = []  # names of categories where not one picture has a price
    pictures: list[UnpricedPicture] = []  # the first 100


@router.get("/unpriced")
def unpriced() -> UnpricedOut:
    """What the app is NOT showing for lack of a price, grouped by category."""
    if not db.table_exists("size_options"):
        return UnpricedOut(ready=False)
    cfg = catalogue.config()
    names = {c["id"]: c["name"] for c in cfg.categories}
    totals: dict[str, list[int]] = {}
    pictures: list[UnpricedPicture] = []
    rows = _sold_pictures()
    for r in rows:
        t = totals.setdefault(r["category_id"], [0, 0])
        t[0] += 1
        if catalogue.from_price(r, cfg) is None:
            t[1] += 1
            if len(pictures) < 100:
                pictures.append(UnpricedPicture(id=r["id"], title=r["title"], category=names.get(r["category_id"], "")))
    cats = [CategoryOut(id=cid, name=names.get(cid, ""), pictures=t[0], unpriced=t[1]) for cid, t in totals.items() if t[1]]
    return UnpricedOut(ready=True, sold=len(rows), unpriced=sum(t[1] for t in totals.values()), categories=sorted(cats, key=lambda c: c.name),
                       all_unpriced=sorted(c.name for c in cats if c.unpriced == c.pictures), pictures=pictures)
