"""The price list, for staff: sizes, what each size costs (starting price, by category, by picture) and frame extras.
Framed pictures and unframed pictures have separate price lists. Nothing here is worked out: Dwayne types the numbers."""

import uuid
from fractions import Fraction

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import catalogue, db
from app.catalogue import Camel
from app.deps.auth import require_staff

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)

MAX_NAIRA = 100_000_000


def _need_ready() -> catalogue.Config:
    if not db.table_exists("size_options"):
        raise HTTPException(status_code=409, detail="The price list needs migration 0008 to be run in Supabase (SQL Editor) first.")
    return catalogue.config()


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


class ShapeOut(Camel):
    ratio: tuple[int, int]
    sizes: list[SizeOut]


class PricePair(Camel):
    framed: int | None = None
    unframed: int | None = None


class CategoryOut(Camel):
    id: str
    name: str
    pictures: int  # pictures that are sold (prints, live or draft)
    unpriced: int  # of those, how many have no price at any size


class NameOut(Camel):
    key: str
    label: str


class PricesOut(Camel):
    ready: bool
    shapes: list[ShapeOut] = []
    categories: list[CategoryOut] = []
    starting: dict[str, PricePair] = {}  # size id -> prices
    by_category: dict[str, dict[str, PricePair]] = {}  # category id -> size id -> prices
    styles: list[NameOut] = []
    colours: list[NameOut] = []
    style_extras: dict[str, dict[str, int]] = {}  # style key -> size id -> naira
    colour_extras: dict[str, int] = {}


def _pair(table: dict, framed_key, unframed_key) -> PricePair:
    return PricePair(framed=table.get(framed_key), unframed=table.get(unframed_key))


def _sold_pictures() -> list[dict]:
    """Every picture that is sold (a print, not an example), drafts included: what the price list has to cover."""
    cfg = catalogue.config()
    params = {"select": "id,category_id,ratio_w,ratio_h,title" + (",is_framed" if cfg.has_framed else "") + (",kind" if cfg.has_kind else "")}
    rows = catalogue.select_all("artworks", {**params, "order": "created_at.desc,id"})
    return [r for r in rows if r.get("kind", "print") == "print"]


@router.get("/prices")
def get_prices() -> PricesOut:
    if not db.table_exists("size_options"):
        return PricesOut(ready=False)
    cfg = catalogue.config()
    p = cfg.prices
    shapes = [ShapeOut(ratio=ratio, sizes=[SizeOut(id=s.id, width_in=s.width_in, height_in=s.height_in, label=s.label, is_default=s.is_default, published=s.published)
                                           for s in sorted(options, key=lambda s: (s.width_in, s.height_in))])
              for ratio, options in sorted(cfg.sizes.items(), key=lambda kv: (kv[0][0] / kv[0][1]))]
    size_ids = [s.id for options in cfg.sizes.values() for s in options]
    counts: dict[str, list[int]] = {c["id"]: [0, 0] for c in cfg.categories}
    for r in _sold_pictures():
        if r["category_id"] in counts:
            counts[r["category_id"]][0] += 1
            counts[r["category_id"]][1] += 0 if catalogue.for_sale(r, cfg) else 1
    by_category: dict[str, dict[str, PricePair]] = {}
    for (framed, size_id, category_id), amount in p.by_category.items():
        pair = by_category.setdefault(category_id, {}).setdefault(size_id, PricePair())
        if framed:
            pair.framed = amount
        else:
            pair.unframed = amount
    style_extras: dict[str, dict[str, int]] = {}
    for (style, size_id), amount in p.style_extra.items():
        style_extras.setdefault(style, {})[size_id] = amount
    return PricesOut(
        ready=True, shapes=shapes,
        categories=[CategoryOut(id=c["id"], name=c["name"], pictures=counts[c["id"]][0], unpriced=counts[c["id"]][1]) for c in cfg.categories],
        starting={sid: _pair(p.starting, (True, sid), (False, sid)) for sid in size_ids if (True, sid) in p.starting or (False, sid) in p.starting},
        by_category=by_category,
        styles=[NameOut(key=k, label=v) for k, v in cfg.styles.items()], colours=[NameOut(key=k, label=v) for k, v in cfg.colours.items()],
        style_extras=style_extras, colour_extras=dict(p.colour_extra),
    )


class Cell(Camel):
    size_id: str
    framed: bool
    category_id: str | None = None  # neither category nor picture: the starting price
    artwork_id: str | None = None
    amount: int | None = Field(default=None, ge=0, le=MAX_NAIRA)  # empty clears the price (not for sale, or back to the one above)


class CellsIn(Camel):
    cells: list[Cell] = Field(min_length=1, max_length=300)


def _find_price(c: Cell) -> dict | None:
    params = {"select": "id", "size_id": f"eq.{c.size_id}", "framed": f"eq.{'true' if c.framed else 'false'}",
              "category_id": f"eq.{c.category_id}" if c.category_id else "is.null",
              "artwork_id": f"eq.{c.artwork_id}" if c.artwork_id else "is.null", "limit": "1"}
    rows = db.select("size_prices", params)
    return rows[0] if rows else None


@router.put("/prices")
def set_prices(body: CellsIn) -> dict:
    cfg = _need_ready()
    size_ids = {s.id for options in cfg.sizes.values() for s in options}
    categories = {c["id"] for c in cfg.categories}
    for c in body.cells:
        _uuid(c.size_id, "a size")
        if c.size_id not in size_ids:
            raise HTTPException(status_code=422, detail="That size does not exist.")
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
            db.insert("size_prices", {"size_id": c.size_id, "framed": c.framed, "category_id": c.category_id, "artwork_id": c.artwork_id, "amount": c.amount}, explain=True)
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
    size_ids = {s.id for options in cfg.sizes.values() for s in options}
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
    ratio: tuple[int, int]
    width_in: float = Field(gt=0, le=200)
    height_in: float = Field(gt=0, le=200)


def _proportional(ratio: tuple[int, int], w: float, h: float) -> bool:
    return Fraction(str(w)) * ratio[1] == Fraction(str(h)) * ratio[0]


@router.post("/sizes", status_code=201)
def add_size(body: NewSize) -> SizeOut:
    cfg = _need_ready()
    if body.ratio not in cfg.sizes:
        raise HTTPException(status_code=422, detail="That shape is not one of the shapes pictures are sold in.")
    if round(body.width_in, 1) != body.width_in or round(body.height_in, 1) != body.height_in:
        raise HTTPException(status_code=422, detail="Use whole inches or tenths, such as 12 or 12.5.")
    if not _proportional(body.ratio, body.width_in, body.height_in):
        raise HTTPException(status_code=422, detail=f"{body.width_in:g} × {body.height_in:g} in is not the shape {body.ratio[0]}:{body.ratio[1]}, so the picture would be stretched.")
    options = cfg.sizes[body.ratio]
    if any(s.inches == (body.width_in, body.height_in) for s in options):
        raise HTTPException(status_code=409, detail="That size already exists.")
    row = db.insert("size_options", {"ratio_w": body.ratio[0], "ratio_h": body.ratio[1], "width_in": body.width_in, "height_in": body.height_in,
                                     "is_default": not options, "position": max((s.position for s in options), default=-1) + 1}, explain=True)
    catalogue.clear_cache()
    return SizeOut(id=row["id"], width_in=float(row["width_in"]), height_in=float(row["height_in"]), label=f"{body.width_in:g} × {body.height_in:g} in",
                   is_default=row["is_default"], published=row["published"])


class SizeChange(Camel):
    published: bool | None = None
    is_default: bool | None = None


@router.patch("/sizes/{size_id}")
def change_size(size_id: str, body: SizeChange) -> dict:
    cfg = _need_ready()
    _uuid(size_id, "a size")
    mine = next((s for options in cfg.sizes.values() for s in options if s.id == size_id), None)
    if not mine:
        raise HTTPException(status_code=404, detail="Not found")
    if body.published is None and body.is_default is None:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    if body.is_default:
        db.update("size_options", {"ratio_w": f"eq.{mine.ratio[0]}", "ratio_h": f"eq.{mine.ratio[1]}", "is_default": "eq.true"}, {"is_default": False})
    patch = {k: v for k, v in (("published", body.published), ("is_default", body.is_default)) if v is not None}
    db.update("size_options", {"id": f"eq.{size_id}"}, patch)
    catalogue.clear_cache()
    return {"ok": True}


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
    sizes: list[PictureSize]


@router.get("/artworks/{artwork_id}/prices")
def picture_prices(artwork_id: str) -> PicturePrices:
    cfg = _need_ready()
    _uuid(artwork_id, "a picture")
    cols = "id,category_id,ratio_w,ratio_h" + (",is_framed" if cfg.has_framed else "")
    rows = db.select("artworks", {"select": cols, "id": f"eq.{artwork_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    row = rows[0]
    framed, p = bool(row.get("is_framed")), cfg.prices
    sizes = sorted(cfg.sizes.get((row["ratio_w"], row["ratio_h"]), []), key=lambda s: (s.width_in, s.height_in))
    out = []
    for s in sizes:
        inherited = p.by_category.get((framed, s.id, row["category_id"]))
        source = "category" if inherited is not None else None
        if inherited is None and (framed, s.id) in p.starting:
            inherited, source = p.starting[(framed, s.id)], "starting"
        out.append(PictureSize(id=s.id, label=s.label, published=s.published, own=p.by_artwork.get((framed, s.id, row["id"])), inherited=inherited,
                               inherited_from=source, price=p.base(framed, s.id, row["category_id"], row["id"])))
    category = next((c["name"] for c in cfg.categories if c["id"] == row["category_id"]), "")
    return PicturePrices(framed=framed, category=category, sizes=out)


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
        if not catalogue.for_sale(r, cfg):
            t[1] += 1
            if len(pictures) < 100:
                pictures.append(UnpricedPicture(id=r["id"], title=r["title"], category=names.get(r["category_id"], "")))
    cats = [CategoryOut(id=cid, name=names.get(cid, ""), pictures=t[0], unpriced=t[1]) for cid, t in totals.items() if t[1]]
    return UnpricedOut(ready=True, sold=len(rows), unpriced=sum(t[1] for t in totals.values()), categories=sorted(cats, key=lambda c: c.name),
                       all_unpriced=sorted(c.name for c in cats if c.unpriced == c.pictures), pictures=pictures)
