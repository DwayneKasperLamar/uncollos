"""The catalogue: what art exists, its sizes, and the options and rates that price it.

Small settings tables (categories, sizes, frame styles and colours, rates) are read together and kept for a
minute, so browsing does not ask the database five questions on every tap. Art itself is always read fresh.
"""

import re
import threading
import time
from dataclasses import dataclass
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from app import db, pricing

CONFIG_SECONDS = 60
ART_COLUMNS = "id,title,tags,ratio_w,ratio_h,image_url,art,creator_name,category_id,categories(name)"


class Camel(BaseModel):
    """Field names go out in the phone's spelling (fromPrice, not from_price)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Artwork(Camel):
    id: str
    title: str
    category: str
    tags: list[str]
    ratio: tuple[int, int]
    image_url: str | None = None
    art: dict | None = None
    creator_name: str
    from_price: int | None = None  # None for a framed picture until its price is set in the Atelier
    sizes: list[tuple[int, int]]
    framed: bool = False  # the frame is part of the picture: the app shows it as it is and never adds one


class Example(Camel):
    """A mock-up picture: art in a room. Shown as an example only, with no price and nothing to buy."""

    id: str
    title: str
    image_url: str
    ratio: tuple[int, int]


class QuoteLine(Camel):
    label: str
    amount: int


class Quote(Camel):
    print_cm: tuple[int, int]
    with_frame_cm: tuple[float, float]
    lines: list[QuoteLine]
    total: int
    ready_in_days: int | None


@dataclass(frozen=True)
class Config:
    categories: list[dict]  # {id, name, is_published}, every category, published or not
    sizes: dict[tuple[int, int], list[tuple[int, int]]]  # ratio -> sizes, smallest first
    styles: dict[str, pricing.Style]
    colours: dict[str, pricing.Colour]
    rates: pricing.Rates
    has_kind: bool  # False until migration 0005 is run: then every picture counts as a print and there are no examples
    has_framed: bool = False  # False until migration 0007 is run: then every picture counts as unframed


_lock = threading.Lock()
_cached: tuple[float, Config] | None = None


def clear_cache() -> None:
    global _cached
    with _lock:
        _cached = None


def _d(value) -> Decimal:
    return Decimal(str(value))  # via text, so a stored 12000.50 is exactly 12000.50


def _load_config() -> Config:
    # "*" and .get(): a category with no is_published yet (before 0004 is run) counts as published, so nothing breaks in between.
    cats = [{"id": c["id"], "name": c["name"], "is_published": c.get("is_published", True)}
            for c in db.select("categories", {"select": "*", "order": "sort_order,name"})]
    size_rows = db.select("print_sizes", {"select": "*", "order": "ratio_w,ratio_h,position"})
    style_rows = db.select("frame_styles", {"select": "*", "active": "eq.true", "order": "sort_order"})
    colour_rows = db.select("frame_colours", {"select": "*", "active": "eq.true", "order": "sort_order"})
    rate_rows = db.select("price_settings", {"select": "*"})
    if len(rate_rows) != 1 or not style_rows or not colour_rows:
        # Prices cannot be worked out. Better to say so than to guess a price.
        raise HTTPException(status_code=503, detail="Prices are not set up yet.")
    r = rate_rows[0]
    has_kind = db.column_exists("artworks", "kind")
    has_framed = db.column_exists("artworks", "is_framed")
    sizes: dict[tuple[int, int], list[tuple[int, int]]] = {}
    for s in size_rows:
        sizes.setdefault((s["ratio_w"], s["ratio_h"]), []).append((s["width_cm"], s["height_cm"]))
    return Config(
        categories=cats,
        sizes=sizes,
        styles={s["key"]: pricing.Style(s["key"], s["label"], _d(s["width_cm"]), _d(s["price_per_metre"])) for s in style_rows},
        colours={c["key"]: pricing.Colour(c["key"], c["label"], _d(c["price_multiplier"])) for c in colour_rows},
        rates=pricing.Rates(
            print_per_m2=_d(r["print_per_m2"]), mat_per_m2=_d(r["mat_per_m2"]), glass_per_m2=_d(r["glass_per_m2"]),
            depth3d_per_m2=_d(r["depth3d_per_m2"]), mat_cm=_d(r["mat_cm"]), rabbet_cm=_d(r["rabbet_cm"]),
            ready_in_days=r["ready_in_days"],
        ),
        has_kind=has_kind,
        has_framed=has_framed,
    )


def config() -> Config:
    global _cached
    with _lock:
        if _cached and time.monotonic() - _cached[0] < CONFIG_SECONDS:
            return _cached[1]
    fresh = _load_config()
    with _lock:
        _cached = (time.monotonic(), fresh)
    return fresh


def _from_price(cfg: Config, size: tuple[int, int]) -> int:
    cheapest_style = min(cfg.styles.values(), key=lambda s: s.price_per_metre)
    cheapest_colour = min(cfg.colours.values(), key=lambda c: c.price_multiplier)
    return pricing.quote(cfg.rates, cheapest_style, cheapest_colour, size, depth3d=False).total


def _columns(cfg: Config) -> str:
    return ART_COLUMNS + ",is_framed" if cfg.has_framed else ART_COLUMNS


def _to_artwork(row: dict, cfg: Config) -> Artwork | None:
    if row.get("is_framed"):
        # Already framed: shown as it is. Its price comes from the price list the Atelier will hold (not built yet), so none is shown.
        return Artwork(
            id=row["id"], title=row["title"], category=(row.get("categories") or {}).get("name", ""), tags=row["tags"] or [],
            ratio=(row["ratio_w"], row["ratio_h"]), image_url=row["image_url"], art=row["art"], creator_name=row["creator_name"],
            from_price=None, sizes=[], framed=True,
        )
    sizes = cfg.sizes.get((row["ratio_w"], row["ratio_h"]))
    if not sizes:
        return None  # a piece with no size to print it in cannot be bought, so it is not shown
    return Artwork(
        id=row["id"], title=row["title"], category=(row.get("categories") or {}).get("name", ""),
        tags=row["tags"] or [], ratio=(row["ratio_w"], row["ratio_h"]), image_url=row["image_url"], art=row["art"],
        creator_name=row["creator_name"], from_price=_from_price(cfg, sizes[0]), sizes=sizes,
    )


def _unpublished(cfg: Config) -> dict[str, str]:
    """The filter that leaves out pictures in categories staff have unpublished. Empty when every category is published."""
    ids = [c["id"] for c in cfg.categories if not c["is_published"]]
    return {"category_id": f"not.in.({','.join(ids)})"} if ids else {}


def _prints_only(cfg: Config) -> dict[str, str]:
    """Examples (mock-ups) are never on the shelves, in search, in "similar" or priced."""
    return {"kind": "eq.print"} if cfg.has_kind else {}


def _shelf(cfg: Config, extra: dict[str, str], limit: int, offset: int, inner_category: bool = False) -> list[dict]:
    cols = _columns(cfg)
    select = cols.replace("categories(name)", "categories!inner(name)") if inner_category else cols
    params = {"select": select, "status": "eq.live", "order": "sort_order,created_at.desc,id", "limit": str(limit), "offset": str(offset)}
    return db.select("artworks", {**params, **_unpublished(cfg), **_prints_only(cfg), **extra})


def _shape(rows: list[dict], cfg: Config) -> list[Artwork]:
    return [a for a in (_to_artwork(r, cfg) for r in rows) if a]


def list_categories() -> list[str]:
    return [c["name"] for c in config().categories if c["is_published"]]


def list_artworks(category: str | None, limit: int, offset: int) -> list[Artwork]:
    cfg = config()
    if category and category != "All":
        return _shape(_shelf(cfg, {"categories.name": f"eq.{category}"}, limit, offset, inner_category=True), cfg)
    return _shape(_shelf(cfg, {}, limit, offset), cfg)


def _clean_words(text: str) -> str:
    """Letters, digits, spaces and hyphens only. Anything else could change what the database filter means."""
    return " ".join(re.sub(r"[^\w\s-]|_", " ", text).split())[:50]


def search_artworks(query: str, limit: int, offset: int) -> list[Artwork]:
    words = _clean_words(query).lower()
    if not words:
        return []
    cfg = config()
    match = [f'search_text.ilike."*{words}*"']
    in_category = [c["id"] for c in cfg.categories if c["is_published"] and words in c["name"].lower()]
    if in_category:
        match.append(f"category_id.in.({','.join(in_category)})")
    return _shape(_shelf(cfg, {"or": f"({','.join(match)})"}, limit, offset), cfg)


EXAMPLE_COLUMNS = "id,title,ratio_w,ratio_h,image_url"


def _to_example(row: dict) -> Example | None:
    if not row.get("image_url"):
        return None
    return Example(id=row["id"], title=row["title"], image_url=row["image_url"], ratio=(row["ratio_w"], row["ratio_h"]))


def list_examples(limit: int, offset: int) -> list[Example]:
    cfg = config()
    if not cfg.has_kind:
        return []
    params = {"select": EXAMPLE_COLUMNS, "status": "eq.live", "kind": "eq.example", **_unpublished(cfg),
              "order": "sort_order,created_at.desc,id", "limit": str(limit), "offset": str(offset)}
    return [e for e in (_to_example(r) for r in db.select("artworks", params)) if e]


def get_example(example_id: str) -> Example | None:
    try:
        UUID(example_id)
    except ValueError:
        return None
    cfg = config()
    if not cfg.has_kind:
        return None
    params = {"select": EXAMPLE_COLUMNS, "id": f"eq.{example_id}", "status": "eq.live", "kind": "eq.example", **_unpublished(cfg), "limit": "1"}
    rows = db.select("artworks", params)
    return _to_example(rows[0]) if rows else None


def get_artwork(artwork_id: str) -> Artwork | None:
    cfg = config()
    row = _one(artwork_id, cfg)
    return _to_artwork(row, cfg) if row else None


def _one(artwork_id: str, cfg: Config) -> dict | None:
    """One live picture, or None. A picture in an unpublished category is None too, even by its direct id."""
    try:
        UUID(artwork_id)
    except ValueError:
        return None  # not even shaped like one of our ids
    rows = db.select("artworks", {"select": _columns(cfg), "id": f"eq.{artwork_id}", "status": "eq.live", **_unpublished(cfg), **_prints_only(cfg), "limit": "1"})
    return rows[0] if rows else None


def list_similar(artwork_id: str, count: int = 6) -> list[Artwork]:
    """Same category or a shared tag first, then whatever else is on the shelf."""
    cfg = config()
    me = _one(artwork_id, cfg)
    if not me:
        return []
    tags = [t for t in (me["tags"] or []) if re.fullmatch(r"[\w -]+", t)]
    like = [f"category_id.eq.{me['category_id']}"] + ([f'tags.ov."{{{",".join(tags)}}}"'] if tags else [])
    close = _shape(_shelf(cfg, {"or": f"({','.join(like)})", "id": f"neq.{artwork_id}"}, count, 0), cfg)
    if len(close) >= count:
        return close
    seen = {artwork_id, *(a.id for a in close)}
    rest = _shape(_shelf(cfg, {"id": f"not.in.({','.join(seen)})"}, count - len(close), 0), cfg)
    return close + rest


def make_quote(artwork_id: str, size_index: int, style_key: str, colour_key: str, depth3d: bool) -> Quote | None:
    """None if the piece does not exist. Raises 422 if the choice cannot be made (so a stale cart cannot be priced)."""
    cfg = config()
    row = _one(artwork_id, cfg)
    if not row:
        return None
    if row.get("is_framed"):
        raise HTTPException(status_code=422, detail="This picture is already framed. Its price is set in the Atelier, and that is not set up yet.")
    sizes = cfg.sizes.get((row["ratio_w"], row["ratio_h"])) or []
    style, colour = cfg.styles.get(style_key), cfg.colours.get(colour_key)
    if not (0 <= size_index < len(sizes)):
        raise HTTPException(status_code=422, detail="That size is not available for this piece.")
    if not style or not colour:
        raise HTTPException(status_code=422, detail="That frame is not available.")
    q = pricing.quote(cfg.rates, style, colour, sizes[size_index], depth3d)
    return Quote(
        print_cm=q.print_cm, with_frame_cm=q.with_frame_cm, lines=[QuoteLine(label=l, amount=a) for l, a in q.lines],
        total=q.total, ready_in_days=q.ready_in_days,
    )
