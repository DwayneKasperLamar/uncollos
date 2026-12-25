"""The catalogue: what art exists, the sizes it is sold in, and what each costs (the price list Dwayne sets in the Atelier).

Small settings tables (categories, sizes, prices, frame styles and colours) are read together and kept for a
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

from app import cloudinary_store, db, pricelist
from app.pricelist import PLAIN, PriceList, SizeOption, custom_price, size_label

CONFIG_SECONDS = 60
THUMB_WIDTH = 640  # px; the grid shows two columns, so this is sharp on any phone
MAX_RAW_PAGES = 6  # how many database pages one request may read while looking for pictures that have a price
ART_COLUMNS = "id,title,tags,ratio_w,ratio_h,image_url,art,creator_name,is_sample,created_at,category_id,categories(name)"
PLAIN_COLUMNS = "plain_url,plain_width_px,plain_height_px"
EDITION_COLUMNS = "edition_size,copies_sold"
# The shapes an upload is snapped to when one size list serves every piece.
PRINT_SHAPES = ((4, 5), (2, 3), (3, 4), (1, 1), (5, 4), (3, 2), (4, 3))


class Camel(BaseModel):
    """Field names go out in the phone's spelling (fromPrice, not from_price)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class PictureOut(Camel):
    """One extra picture of a piece (a side, a corner, in a room ...). Only the product page shows these; the grid shows the main picture."""

    id: str
    label: str
    image_url: str
    thumb_url: str | None = None
    ratio: tuple[int, int]  # its own shape, so the app can show it whole


class OwnSize(Camel):
    """Whether a buyer may type their own size for this piece, and between what limits."""

    framed: bool
    plain: bool
    min_in: float
    max_in: float


class Artwork(Camel):
    id: str
    title: str
    category: str
    tags: list[str]
    ratio: tuple[int, int]
    image_url: str | None = None
    thumb_url: str | None = None  # a small copy for grids and lists; the full picture is imageUrl
    art: dict | None = None
    creator_name: str
    creator_id: str | None = None  # set when a creator made it: the app links the artist's name to their page
    owner_verified: bool = False  # a claim on it was accepted: its owner showed documents. Shown as a small mark
    ai_made: bool = False  # a sample picture made by AI, tagged so nobody thinks it is a real artist's work
    from_price: int  # the least it costs, already worked out by the server
    sizes: list[tuple[float, float]]  # inches, smallest first: only the sizes that have a price
    framed: bool = False  # the frame is part of the picture: the app shows it as it is and never adds one
    pictures: list[PictureOut] | None = None  # extra pictures of this piece, only on the one-piece answer (not in lists)
    video_id: str | None = None  # a film that belongs to this piece, only on the one-piece answer
    default_size: int = 0  # which of `sizes` the app picks first
    trimmed_url: str | None = None  # a small copy of a framed photo with its blank white surround cut away; the frame stays whole
    plain_sizes: list[tuple[float, float]] = []  # sizes it is sold in with no frame; empty: not sold that way
    plain_default_size: int = 0
    plain_from_price: int | None = None
    plain_url: str | None = None  # the art with no frame around it
    plain_thumb_url: str | None = None
    plain_ratio: tuple[int, int] | None = None
    custom: OwnSize | None = None  # None: only the listed sizes
    edition_size: int | None = None  # how many copies will ever be sold (1: a single release). None: not a limited piece
    left: int | None = None  # copies not yet sold
    sold: int | None = None  # copies sold so far (to buyers and to partner stores)
    made_on: str | None = None  # the day this piece was added, as YYYY-MM-DD


class Example(Camel):
    """A mock-up picture: art in a room. Shown as an example only, with no price and nothing to buy."""

    id: str
    title: str
    image_url: str
    thumb_url: str | None = None
    ratio: tuple[int, int]


class QuoteLine(Camel):
    label: str
    amount: int


class Quote(Camel):
    size_in: tuple[float, float]
    lines: list[QuoteLine]
    total: int
    ready_in_days: int | None
    no_frame: bool = False


@dataclass(frozen=True)
class CustomRules:
    framed_per_sqft: int | None
    plain_per_sqft: int | None
    smallest_price: int | None
    min_side_in: float
    max_side_in: float


@dataclass(frozen=True)
class Config:
    categories: list[dict]  # {id, name, is_published}, every category, published or not
    sizes: dict[tuple[int, int], list[SizeOption]]  # shape -> every size (published or not), smallest first
    prices: PriceList
    styles: dict[str, str]  # frame style key -> label
    colours: dict[str, str]  # frame colour key -> label
    has_kind: bool  # False until migration 0005 is run: then every picture counts as a print and there are no examples
    has_framed: bool = False  # False until migration 0007 is run: then every picture counts as unframed
    has_owner: bool = False  # False until migration 0028 is run
    has_creator: bool = False  # False until migration 0027 is run: then no picture has a creator page to link to
    all_sizes: tuple[SizeOption, ...] = ()  # the one list every piece is sold in (0016); empty: the older list per shape
    custom: CustomRules | None = None  # None: buyers cannot type their own size
    has_plain: bool = False  # False until 0016: no piece has plain art of its own
    has_editions: bool = False  # False until 0018: no edition limits, and nothing sells out


_lock = threading.Lock()
_cached: tuple[float, Config] | None = None


def _artist(name: str | None) -> str:
    """The artist shown to buyers. Until a real name is set (or while it is still a [bracketed] placeholder) it is Uncollos."""
    cleaned = " ".join((name or "").split())
    return "Uncollos" if not cleaned or (cleaned.startswith("[") and cleaned.endswith("]")) else cleaned


def clear_cache() -> None:
    global _cached
    with _lock:
        _cached = None


def _d(value) -> Decimal:
    return Decimal(str(value))  # via text, so a stored 12000.50 is exactly 12000.50


def select_all(table: str, params: dict[str, str]) -> list[dict]:
    """Every row, a thousand at a time (the database answers with at most that many per request)."""
    rows: list[dict] = []
    while True:
        page = db.select(table, {**params, "limit": "1000", "offset": str(len(rows))})
        rows += page
        if len(page) < 1000:
            return rows


def _load_config() -> Config:
    if not db.table_exists("size_options"):
        # Migration 0008 (the price list) has not been run. Better to say so than to guess a price.
        raise HTTPException(status_code=503, detail="Prices are not set up yet.")
    # "*" and .get(): a category with no is_published yet (before 0004 is run) counts as published, so nothing breaks in between.
    cats = [{"id": c["id"], "name": c["name"], "is_published": c.get("is_published", True)}
            for c in db.select("categories", {"select": "*", "order": "sort_order,name"})]
    size_rows = select_all("size_options", {"select": "*", "order": "ratio_w,ratio_h,position,id"})
    sizes: dict[tuple[int, int], list[SizeOption]] = {}
    all_sizes: list[SizeOption] = []
    for r in size_rows:
        ratio = (r["ratio_w"] or 0, r["ratio_h"] or 0)
        option = SizeOption(r["id"], ratio, float(r["width_in"]), float(r["height_in"]), bool(r["is_default"]), bool(r["published"]), r["position"])
        if r["ratio_w"] is None:
            all_sizes.append(option)
        else:
            sizes.setdefault(ratio, []).append(option)
    starting, by_category, by_artwork = {}, {}, {}
    for r in select_all("size_prices", {"select": "*", "order": "id"}):
        price_list = PLAIN if r.get("plain") else r["framed"]
        if r["artwork_id"]:
            by_artwork[(price_list, r["size_id"], r["artwork_id"])] = r["amount"]
        elif r["category_id"]:
            by_category[(price_list, r["size_id"], r["category_id"])] = r["amount"]
        else:
            starting[(price_list, r["size_id"])] = r["amount"]
    style_rows = db.select("frame_styles", {"select": "key,label", "active": "eq.true", "order": "sort_order"})
    colour_rows = db.select("frame_colours", {"select": "key,label", "active": "eq.true", "order": "sort_order"})
    if not style_rows or not colour_rows:
        raise HTTPException(status_code=503, detail="Prices are not set up yet.")
    prices = PriceList(
        starting=starting, by_category=by_category, by_artwork=by_artwork,
        style_extra={(r["style_key"], r["size_id"]): r["amount"] for r in select_all("frame_style_prices", {"select": "*"})},
        colour_extra={r["colour_key"]: r["amount"] for r in select_all("frame_colour_prices", {"select": "*"})},
    )
    return Config(
        categories=cats, sizes=sizes, prices=prices,
        styles={r["key"]: r["label"] for r in style_rows}, colours={r["key"]: r["label"] for r in colour_rows},
        has_kind=db.column_exists("artworks", "kind"), has_framed=db.column_exists("artworks", "is_framed"),
        has_creator=db.column_exists("artworks", "creator_id"), has_owner=db.column_exists("artworks", "owner_verified"),
        all_sizes=tuple(all_sizes), custom=_custom_rules() if all_sizes else None,
        has_plain=bool(all_sizes) and db.column_exists("artworks", "plain_url"),
        has_editions=db.column_exists("artworks", "sold_out"),
    )


def _custom_rules() -> CustomRules | None:
    if not db.table_exists("size_settings"):
        return None
    rows = db.select("size_settings", {"select": "*", "limit": "1"})
    r = rows[0] if rows else {}
    if not r.get("custom_on") or not (r.get("framed_per_sqft") or r.get("plain_per_sqft")):
        return None
    return CustomRules(r.get("framed_per_sqft"), r.get("plain_per_sqft"), r.get("smallest_price"), float(r["min_side_in"]), float(r["max_side_in"]))


def config() -> Config:
    global _cached
    with _lock:
        if _cached and time.monotonic() - _cached[0] < CONFIG_SECONDS:
            return _cached[1]
    fresh = _load_config()
    with _lock:
        _cached = (time.monotonic(), fresh)
    return fresh


def print_shapes(cfg: Config) -> list[tuple[int, int]]:
    """The shapes an uploaded picture is matched to."""
    if cfg.all_sizes:
        return list(PRINT_SHAPES)
    return [ratio for ratio, options in cfg.sizes.items() if any(s.published for s in options)]


def print_sizes_cm(cfg: Config, ratio: tuple[int, int]) -> list[tuple[float, float]]:
    """How big the art itself is printed, in centimetres, at each size on sale: for judging whether a picture is sharp
    enough. With one list for every piece the art is fitted whole inside the size, so white fills what it does not."""
    if not cfg.all_sizes:
        return [(round(s.width_in * 2.54, 1), round(s.height_in * 2.54, 1)) for s in cfg.sizes.get(ratio, []) if s.published]
    shape = ratio[0] / ratio[1]
    out = []
    for size in cfg.all_sizes:
        if size.published:
            turned = size.turned(ratio)
            width = min(turned.width_in, turned.height_in * shape)
            out.append((round(width * 2.54, 1), round(width / shape * 2.54, 1)))
    return out


def art_shape(row: dict) -> tuple[int, int]:
    """The shape of the art itself: its plain picture when it has one (a framed photo is often square when the art is not)."""
    if row.get("plain_url") and row.get("plain_width_px") and row.get("plain_height_px"):
        return (row["plain_width_px"], row["plain_height_px"])
    return (row["ratio_w"], row["ratio_h"])


def sizes_of(row: dict, cfg: Config) -> list[SizeOption]:
    if not cfg.all_sizes:
        return cfg.sizes.get((row["ratio_w"], row["ratio_h"]), [])
    shape = art_shape(row)
    return [s.turned(shape) for s in cfg.all_sizes]


def for_sale(row: dict, cfg: Config) -> list[SizeOption]:
    """The sizes this picture can be bought in WITH a frame: published, and priced for it."""
    return pricelist.sizes_for_sale(sizes_of(row, cfg), cfg.prices, bool(row.get("is_framed")), row["category_id"], row["id"])


def plain_art(row: dict) -> str | None:
    """The picture to print when there is no frame: the plain art, or the picture itself when it has no frame in it."""
    return row.get("plain_url") or (None if row.get("is_framed") else row.get("image_url"))


def plain_for_sale(row: dict, cfg: Config) -> list[SizeOption]:
    if not cfg.all_sizes or not plain_art(row):
        return []
    return pricelist.sizes_for_sale(sizes_of(row, cfg), cfg.prices, PLAIN, row["category_id"], row["id"])


def from_price(row: dict, cfg: Config) -> int | None:
    """The least this picture costs with a frame (with none if it is only sold that way), or None when it has no price
    yet (then the app does not show it)."""
    framed = bool(row.get("is_framed"))
    found = [p for s in for_sale(row, cfg) if (p := cfg.prices.cheapest(framed, s.id, row["category_id"], row["id"], list(cfg.styles), list(cfg.colours))) is not None]
    return min(found) if found else plain_from_price(row, cfg)


def plain_from_price(row: dict, cfg: Config) -> int | None:
    found = [p for s in plain_for_sale(row, cfg) if (p := cfg.prices.base(PLAIN, s.id, row["category_id"], row["id"])) is not None]
    return min(found) if found else None


def _columns(cfg: Config) -> str:
    columns = ART_COLUMNS + (",is_framed" if cfg.has_framed else "") + (",creator_id" if cfg.has_creator else "") + (",owner_verified" if cfg.has_owner else "") + (f",{EDITION_COLUMNS}" if cfg.has_editions else "")
    return f"{columns},{PLAIN_COLUMNS}" if cfg.has_plain else columns


def thumb(row: dict, width: int = THUMB_WIDTH) -> str | None:
    """A small copy for cards: a framed photo has its studio backdrop removed (see cloudinary_store.framed_thumb)."""
    url = row.get("image_url")
    if row.get("is_framed"):
        return cloudinary_store.framed_thumb(url, width)
    return cloudinary_store.sized(url, width)


def _default_at(options: list[SizeOption]) -> int:
    return next((i for i, s in enumerate(options) if s.is_default), 0)


def _own_size(row: dict, cfg: Config) -> OwnSize | None:
    rules = cfg.custom
    if not rules:
        return None
    framed, plain = bool(rules.framed_per_sqft), bool(rules.plain_per_sqft and plain_art(row))
    return OwnSize(framed=framed, plain=plain, min_in=rules.min_side_in, max_in=rules.max_side_in) if framed or plain else None


def _to_artwork(row: dict, cfg: Config) -> Artwork | None:
    options, plain_options = for_sale(row, cfg), plain_for_sale(row, cfg)
    cheapest = from_price(row, cfg)
    if cheapest is None:
        return None  # a picture with no price yet is not shown in the app (the Atelier lists it as unpriced)
    plain = plain_art(row)
    shape = art_shape(row)
    return Artwork(
        id=row["id"], title=row["title"], category=(row.get("categories") or {}).get("name", ""), tags=row["tags"] or [],
        ratio=(row["ratio_w"], row["ratio_h"]), image_url=row["image_url"], thumb_url=cloudinary_store.sized(row["image_url"], THUMB_WIDTH), art=row["art"], creator_name=_artist(row["creator_name"]), creator_id=row.get("creator_id"), owner_verified=bool(row.get("owner_verified")), ai_made=bool(row.get("is_sample")),
        from_price=cheapest, sizes=[s.inches for s in options], framed=bool(row.get("is_framed")), default_size=_default_at(options),
        trimmed_url=thumb(row) if row.get("is_framed") else None,
        plain_sizes=[s.inches for s in plain_options], plain_default_size=_default_at(plain_options), plain_from_price=plain_from_price(row, cfg),
        plain_url=plain, plain_thumb_url=cloudinary_store.sized(plain, THUMB_WIDTH), plain_ratio=shape if plain else None,
        custom=_own_size(row, cfg),
        edition_size=row.get("edition_size") if cfg.has_editions else None,
        left=max(row["edition_size"] - row.get("copies_sold", 0), 0) if cfg.has_editions and row.get("edition_size") else None,
        sold=row.get("copies_sold", 0) if cfg.has_editions and row.get("edition_size") else None,
        made_on=(row.get("created_at") or "")[:10] or None,
    )


def _unpublished(cfg: Config) -> dict[str, str]:
    """The filter that leaves out pictures in categories staff have unpublished. Empty when every category is published."""
    ids = [c["id"] for c in cfg.categories if not c["is_published"]]
    return {"category_id": f"not.in.({','.join(ids)})"} if ids else {}


def _in_stock(cfg: Config) -> dict[str, str]:
    """A piece whose whole edition is sold leaves the shop: shelves, search and direct links no longer show it."""
    return {"sold_out": "eq.false"} if cfg.has_editions else {}


def _prints_only(cfg: Config) -> dict[str, str]:
    """Examples (mock-ups) are never on the shelves, in search, in "similar" or priced."""
    return {"kind": "eq.print"} if cfg.has_kind else {}


def _shelf(cfg: Config, extra: dict[str, str], limit: int, offset: int, inner_category: bool = False) -> list[dict]:
    cols = _columns(cfg)
    select = cols.replace("categories(name)", "categories!inner(name)") if inner_category else cols
    params = {"select": select, "status": "eq.live", "order": "sort_order,created_at.desc,id", "limit": str(limit), "offset": str(offset)}
    return db.select("artworks", {**params, **_unpublished(cfg), **_prints_only(cfg), **_in_stock(cfg), **extra})


def _shape(rows: list[dict], cfg: Config) -> list[Artwork]:
    return [a for a in (_to_artwork(r, cfg) for r in rows) if a]


def list_categories() -> list[str]:
    return [c["name"] for c in config().categories if c["is_published"]]


def _page(cfg: Config, extra: dict[str, str], limit: int, offset: int, inner_category: bool = False) -> tuple[list[Artwork], int | None]:
    """One page of pictures that are for sale, and where the next page starts (None: that was the last one).
    Pictures with no price are dropped after the database cuts its page, so a page can come back short even when more exist:
    the next offset says exactly where to go on, and a page is never empty while pictures remain (a few database pages are read to find some)."""
    found: list[Artwork] = []
    at = offset
    for _ in range(MAX_RAW_PAGES):
        rows = _shelf(cfg, extra, limit, at, inner_category=inner_category)
        found += _shape(rows, cfg)
        at += len(rows)
        if len(rows) < limit:
            return found, None
        if found:
            break
    return found, at


def page_artworks(category: str | None, limit: int, offset: int) -> tuple[list[Artwork], int | None]:
    cfg = config()
    if category and category != "All":
        return _page(cfg, {"categories.name": f"eq.{category}"}, limit, offset, inner_category=True)
    return _page(cfg, {}, limit, offset)


def list_artworks(category: str | None, limit: int, offset: int) -> list[Artwork]:
    return page_artworks(category, limit, offset)[0]


def _clean_words(text: str) -> str:
    """Letters, digits, spaces and hyphens only. Anything else could change what the database filter means."""
    return " ".join(re.sub(r"[^\w\s-]|_", " ", text).split())[:50]


def page_search(query: str, limit: int, offset: int) -> tuple[list[Artwork], int | None]:
    words = _clean_words(query).lower()
    if not words:
        return [], None
    cfg = config()
    match = [f'search_text.ilike."*{words}*"']
    in_category = [c["id"] for c in cfg.categories if c["is_published"] and words in c["name"].lower()]
    if in_category:
        match.append(f"category_id.in.({','.join(in_category)})")
    return _page(cfg, {"or": f"({','.join(match)})"}, limit, offset)


def search_artworks(query: str, limit: int, offset: int) -> list[Artwork]:
    return page_search(query, limit, offset)[0]


class FrameColourOut(Camel):
    key: str
    label: str
    hex: str


class FrameStyleOut(Camel):
    key: str
    label: str


class Frames(Camel):
    """What the app offers for pictures that come without a frame. The first colour is the default."""

    colours: list[FrameColourOut]
    styles: list[FrameStyleOut]


def list_frames() -> Frames:
    colours = db.select("frame_colours", {"select": "key,label,hex", "active": "eq.true", "order": "sort_order,key"})
    styles = db.select("frame_styles", {"select": "key,label", "active": "eq.true", "order": "sort_order,key"})
    return Frames(colours=[FrameColourOut(**c) for c in colours], styles=[FrameStyleOut(**s) for s in styles])


class ShippingArea(Camel):
    id: str
    name: str
    how_long: str
    fee: int  # naira


def list_shipping() -> list[ShippingArea]:
    """The delivery areas that are switched on. Empty before migration 0009 is run: the app then simply shows no delivery lines."""
    if not db.table_exists("shipping_areas"):
        return []
    rows = db.select("shipping_areas", {"select": "id,name,how_long,fee", "published": "eq.true", "order": "position,name"})
    return [ShippingArea(**r) for r in rows]


class CheckoutQuote(Camel):
    items_total: int  # naira
    delivery: ShippingArea | None  # None until a state is chosen, or if no area covers it
    total: int | None  # items and delivery; None while delivery is unknown
    payments_on: bool = False  # False: Pay says Soon (no Paystack key, or ordering is not set up)


def delivery_area(state: str) -> ShippingArea | None:
    """The delivery area that covers a Nigerian state: one whose name has the state in it as a whole word
    ("Port Harcourt and Rivers State" covers Rivers), otherwise the area whose name starts with "Rest"."""
    wanted = state.strip()
    if not wanted:
        return None
    areas = list_shipping()
    named = re.compile(rf"\b{re.escape(wanted)}\b", re.IGNORECASE)
    return next((a for a in areas if named.search(a.name)), None) or next((a for a in areas if a.name.lower().startswith("rest")), None)


@dataclass(frozen=True)
class CartItem:
    """What the phone asks to buy: a recipe and how many. It carries no price."""

    artwork_id: str
    size_index: int
    style: str
    colour: str  # a frame colour key for art; the colour's name for furniture
    qty: int
    furniture_id: str = ""  # set instead of artwork_id for a piece of furniture
    no_frame: bool = False  # the print alone
    width_in: float | None = None  # the size in inches. Without it, size_index says which listed size (older app)
    height_in: float | None = None


@dataclass(frozen=True)
class PricedLine:
    """The same thing as the server sees it: words for the order, and the price right now."""

    kind: str
    piece_id: str
    title: str
    detail: str
    image_url: str | None
    qty: int
    unit_price: int


def price_cart(cart: list[CartItem]) -> list[PricedLine]:
    from app import furniture  # here, because furniture builds on this module

    lines = []
    for item in cart:
        if item.furniture_id:
            wanted = sum(i.qty for i in cart if i.furniture_id == item.furniture_id)
            lines.append(furniture.price_line(item.furniture_id, item.colour, item.qty, wanted))
            continue
        quote = make_quote(item.artwork_id, item.size_index, item.style, item.colour, item.no_frame, item.width_in, item.height_in)
        art = get_artwork(item.artwork_id) if quote else None
        if not quote or not art:
            raise HTTPException(status_code=422, detail="Something in your cart is no longer available.")
        cfg = config()
        frame = "no frame" if item.no_frame else "framed" if art.framed else f"{cfg.colours.get(item.colour, '')} {cfg.styles.get(item.style, '')} frame"
        picture = (art.plain_thumb_url or art.plain_url) if item.no_frame else (art.thumb_url or art.image_url)
        lines.append(PricedLine("art", art.id, art.title, f"{size_label(*quote.size_in)} · {frame}", picture, item.qty, quote.total))
    return lines


def checkout_quote(cart: list[CartItem], state: str | None, payments_on: bool = False) -> CheckoutQuote:
    """The whole cart priced again, plus one delivery fee."""
    items_total = sum(line.unit_price * line.qty for line in price_cart(cart))
    delivery = delivery_area(state or "")
    return CheckoutQuote(items_total=items_total, delivery=delivery, total=items_total + delivery.fee if delivery else None, payments_on=payments_on)


EXAMPLE_COLUMNS = "id,title,ratio_w,ratio_h,image_url"


def _to_example(row: dict) -> Example | None:
    if not row.get("image_url"):
        return None
    return Example(id=row["id"], title=row["title"], image_url=row["image_url"], thumb_url=cloudinary_store.sized(row["image_url"], THUMB_WIDTH), ratio=(row["ratio_w"], row["ratio_h"]))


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
    rows = db.select("artworks", {"select": _columns(cfg), "id": f"eq.{artwork_id}", "status": "eq.live", **_unpublished(cfg), **_prints_only(cfg), **_in_stock(cfg), "limit": "1"})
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


def _typed_size(width_in: float, height_in: float, rules: CustomRules | None, per_sqft: int | None) -> int:
    """The price of a size the buyer typed, or a 422 saying why it cannot be made."""
    if not rules or not per_sqft:
        raise HTTPException(status_code=422, detail="That size is not available for this piece.")
    for side in (width_in, height_in):
        if not rules.min_side_in <= side <= rules.max_side_in or round(side, 1) != side:
            raise HTTPException(status_code=422, detail=f"Each side can be {rules.min_side_in:g} to {rules.max_side_in:g} inches.")
    return custom_price(width_in, height_in, per_sqft, rules.smallest_price)


def make_quote(artwork_id: str, size_index: int, style_key: str, colour_key: str, no_frame: bool = False,
               width_in: float | None = None, height_in: float | None = None) -> Quote | None:
    """None if the piece does not exist or has no price. Raises 422 if the choice cannot be made (so a stale cart cannot be priced).
    A framed picture ignores the frame style and colour: its frame is already in the picture. `no_frame` is the print alone.
    A size given in inches is priced from the list when it is on it (either way round), otherwise as a typed size."""
    cfg = config()
    row = _one(artwork_id, cfg)
    if not row:
        return None
    framed = bool(row.get("is_framed"))
    price_list = PLAIN if no_frame else framed
    if no_frame and not plain_art(row):
        raise HTTPException(status_code=422, detail="This piece is not sold without a frame.")
    options = plain_for_sale(row, cfg) if no_frame else for_sale(row, cfg)
    typed = width_in is not None and height_in is not None
    if not options and (not typed or from_price(row, cfg) is None):
        return None
    if price_list is False and (style_key not in cfg.styles or colour_key not in cfg.colours):
        raise HTTPException(status_code=422, detail="That frame is not available.")
    if typed:
        wanted = sorted((width_in, height_in))
        size = next((s for s in options if sorted(s.inches) == wanted), None)
        inches = (width_in, height_in)
    else:
        if not 0 <= size_index < len(options):
            raise HTTPException(status_code=422, detail="That size is not available for this piece.")
        size = options[size_index]
        inches = size.inches
    style = style_key if price_list is False else None
    colour = colour_key if price_list is False else None
    if size:
        found = cfg.prices.total(price_list, size.id, row["category_id"], row["id"], style, colour)
        if found is None:
            raise HTTPException(status_code=422, detail="That size is not available for this piece.")
        total, lines = found
    else:
        rules = cfg.custom
        base = _typed_size(inches[0], inches[1], rules, rules and (rules.plain_per_sqft if no_frame else rules.framed_per_sqft))
        extra = cfg.prices.colour_extra.get(colour, 0) if colour else 0
        lines = [("Picture", base)] + ([("Frame colour", extra)] if extra else [])
        total = base + extra
    what = f"{'Print' if no_frame else 'Picture'}, {size_label(*inches)}"
    labels = {"Frame style": f"Frame: {cfg.styles.get(style_key, '')}", "Frame colour": f"Colour: {cfg.colours.get(colour_key, '')}", "Picture": what}
    return Quote(size_in=inches, lines=[QuoteLine(label=labels.get(l, l), amount=a) for l, a in lines], total=total, ready_in_days=None, no_frame=no_frame)
