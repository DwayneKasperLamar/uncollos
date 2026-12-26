"""The blocks of the app's Home. Staff arrange them in the Atelier; this turns each saved block into what the app shows.

The server picks the pieces and their prices. A block with nothing real to show is left out of the app (the Atelier says why),
and with no block switched on the app builds Home by itself."""

import re
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from pydantic import Field

from app import catalogue, db, events, furniture, media
from app.catalogue import Artwork, Camel
from app.events import EventOut
from app.furniture import FurnitureOut

KINDS = ("banner", "film", "products", "albums", "events", "words")
ALL = "all"  # "All art, never ends": always there, always last, only switched on or off
COLUMNS = "id,kind,position,published,settings,image_url,image_width_px,image_height_px,created_at"
LIMIT = {"row": 12, "two": 8, "big": 1}
LAGOS = timezone(timedelta(hours=1))
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
Animation = Literal["slide", "fade", "zoom", "toss", "reveal", "mixed"]


class Album(Camel):
    name: str
    count: int
    covers: list[str]  # small copies of its newest pictures, up to four
    is_new: bool


class Opens(Camel):
    """What a banner's button opens. `target` is a category id, piece id, furniture id or event id when saved;
    the app is sent the category's NAME for an album."""

    kind: Literal["none", "album", "piece", "furniture", "event"] = "none"
    target: str = Field("", max_length=80)


class BlockSettings(Camel):
    """What staff choose. One shape for every kind of block; each uses only its own fields."""

    heading: str = Field("", max_length=80)  # the headline of a banner or words, the title above the others
    line: str = Field("", max_length=200)
    button: str = Field("", max_length=30)
    background: Literal["wall", "photo", "film"] = "wall"
    video_id: str = Field("", max_length=40)
    opens: Opens = Opens()
    source: Literal["newest", "album", "picked", "furniture"] = "newest"
    category_id: str = Field("", max_length=40)
    ids: list[str] = Field(default=[], max_length=24)  # pieces (products, picked) or categories (albums)
    layout: Literal["row", "two", "big"] = "row"
    show: Literal["framed", "plain"] = "framed"
    # A photo banner is a slide of the Home slider: how it arrives, and the days it shows (Lagos dates, both kept; "" for always).
    animation: Animation = "mixed"
    shows_from: str = Field("", max_length=10)
    shows_until: str = Field("", max_length=10)


class Block(Camel):
    """One block as the app gets it."""

    id: str
    kind: str
    heading: str = ""
    line: str = ""
    button: str = ""
    background: str = ""
    image_url: str | None = None
    image_ratio: tuple[int, int] | None = None
    covers: list[str] = []
    film: media.VideoOut | None = None
    layout: str = "row"
    show: str = "framed"
    source: str = ""
    album: str = ""  # the album "See all" opens
    opens: Opens | None = None
    animation: str = "mixed"  # a slide's way in: slide, fade, zoom, toss, reveal, or mixed (the app takes turns)
    art: list[Artwork] = []
    furniture: list[FurnitureOut] = []
    albums: list[Album] = []
    events: list[EventOut] = []


@dataclass(frozen=True)
class Shelves:
    """What is for sale right now, read once and shared by every block."""

    cfg: catalogue.Config
    rows: list[dict]  # every priced piece, newest first
    albums: dict[str, Album]  # category id -> album, newest album first


def available() -> bool:
    return db.table_exists("home_blocks")


def saved() -> list[dict]:
    """Every saved block, top of the screen first."""
    rows = db.select("home_blocks", {"select": COLUMNS, "order": "position,created_at"})
    return sorted(rows, key=lambda r: (r["kind"] == ALL, r["position"], r.get("created_at") or ""))


def settings_of(row: dict) -> BlockSettings:
    return BlockSettings(**(row.get("settings") or {}))


def _uuid(value: str) -> bool:
    try:
        uuid.UUID(value)
        return True
    except ValueError:
        return False


def _film(video_id: str):
    return media.get_video(video_id) if video_id else None


def _opens(s: BlockSettings, shelves: Shelves) -> Opens:
    """The button's target as the app needs it, or "none" when it is no longer in the app."""
    kind, target = s.opens.kind, s.opens.target
    if kind == "album" and target in shelves.albums:
        return Opens(kind="album", target=shelves.albums[target].name)
    if kind == "piece" and any(r["id"] == target for r in shelves.rows):
        return Opens(kind="piece", target=target)
    if kind == "furniture" and _uuid(target) and furniture.get_public(target):
        return Opens(kind="furniture", target=target)
    if kind == "event" and _uuid(target) and events.get_public(target):
        return Opens(kind="event", target=target)
    return Opens()


def _pieces(s: BlockSettings, shelves: Shelves) -> list[dict]:
    if s.source == "album":
        rows = [r for r in shelves.rows if r["category_id"] == s.category_id]
    elif s.source == "picked":
        by_id = {r["id"]: r for r in shelves.rows}
        rows = [by_id[i] for i in s.ids if i in by_id]
    else:
        rows = shelves.rows
    if s.show == "plain":
        rows = [r for r in rows if catalogue.plain_art(r)]
    return rows


def resolve(row: dict, shelves: Shelves) -> Block | None:
    """The block with its content, or None when there is nothing real to show."""
    s, kind = settings_of(row), row["kind"]
    block = Block(id=row["id"], kind=kind, heading=s.heading, line=s.line)
    if kind == "words":
        return block if s.heading else None
    if kind == "events":
        block.heading = s.heading or "Events and tickets"
        block.events = events.list_public()[:3]
        return block
    if kind == "film":
        block.film = _film(s.video_id)
        return block if block.film else None
    if kind == "albums":
        block.heading = s.heading or "Collections"
        block.albums = [shelves.albums[i] for i in s.ids if i in shelves.albums] if s.ids else list(shelves.albums.values())[:4]
        return block if block.albums else None
    if kind == "products":
        block.layout, block.show, block.source = s.layout, s.show, s.source
        if s.source == "furniture":
            block.heading = s.heading or "Furniture"
            block.furniture = furniture.list_public(LIMIT[s.layout])
            return block if block.furniture else None
        album = shelves.albums.get(s.category_id) if s.source == "album" else None
        block.heading = s.heading or (album.name if album else "Just in")
        block.album = album.name if album else ""
        block.art = catalogue._shape(_pieces(s, shelves)[: LIMIT[s.layout]], shelves.cfg)
        return block if block.art else None
    if kind == "banner":
        if not s.heading and not (s.background == "photo" and row.get("image_url")):
            return None  # words are needed, unless the banner is a photo on its own
        block.background, block.opens, block.animation = s.background, _opens(s, shelves), s.animation
        block.button = s.button if block.opens.kind != "none" else ""
        if s.background == "photo":
            if not row.get("image_url"):
                return None
            block.image_url = row["image_url"]
            block.image_ratio = media.shape(row.get("image_width_px"), row.get("image_height_px"))
        elif s.background == "film":
            block.film = _film(s.video_id)
            if not block.film:
                return None
        else:
            rows = shelves.rows
            if s.opens.kind == "album" and s.opens.target in shelves.albums:
                rows = [r for r in rows if r["category_id"] == s.opens.target]
            elif s.opens.kind == "piece" and block.opens.kind == "piece":
                rows = sorted(rows, key=lambda r: r["id"] != s.opens.target)  # that piece first, so it hangs in the middle
            block.covers = [url for url in (catalogue.thumb(r) or r.get("image_url") for r in rows) if url][:3]
            if not block.covers:
                return None
        return block
    return None


def why_hidden(row: dict) -> str:
    """For the Atelier: why a block that resolves to nothing is not in the app."""
    s, kind = settings_of(row), row["kind"]
    if kind == "banner" and not s.heading and not (s.background == "photo" and row.get("image_url")):
        return "Add a photo, or type a headline."
    if kind == "words" and not s.heading:
        return "Type a headline."
    if kind == "banner" and s.background == "photo" and not row.get("image_url"):
        return "Add a photo."
    if kind == "film" or (kind == "banner" and s.background == "film"):
        return "Choose a film that is switched on (Videos)."
    if kind == "products" and s.source == "furniture":
        return "No furniture is switched on."
    if kind == "products" and s.show == "plain":
        return "None of these pieces has plain art yet (add it in the Library)."
    if kind == "albums":
        return "No album with pieces for sale."
    return "No pieces for sale here yet."


def real_date(value: str) -> bool:
    try:
        return bool(DATE.match(value)) and bool(date.fromisoformat(value))
    except ValueError:
        return False


def today() -> str:
    return datetime.now(LAGOS).date().isoformat()


def out_of_dates(row: dict, day: str | None = None) -> str:
    """Why a dated block is not showing today, or "" when it is (or has no dates)."""
    s, day = settings_of(row), day or today()
    if s.shows_from and day < s.shows_from:
        return f"Waiting: it shows from {s.shows_from}."
    if s.shows_until and day > s.shows_until:
        return f"Its dates are over (until {s.shows_until})."
    return ""


def home(shelves: Shelves) -> tuple[list[Block], bool]:
    """The switched-on blocks that have something to show, and whether all the art follows them."""
    if not available():
        return [], True
    rows = saved()
    endless = next((r["published"] for r in rows if r["kind"] == ALL), True)
    day = today()
    found = [resolve(r, shelves) for r in rows if r["published"] and r["kind"] != ALL and not out_of_dates(r, day)]
    return [b for b in found if b], endless
