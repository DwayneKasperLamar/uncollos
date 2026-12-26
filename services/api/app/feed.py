"""The app's Home: the blocks staff arranged in the Atelier, or (with none switched on) a feed of what is new. The server decides
what is in it; nothing is picked or made up by the phone.

An "album" is a Library folder (a category) that has pieces for sale. New albums come first: the folder whose newest piece is newest."""

import threading
import time
from datetime import datetime, timedelta, timezone

from app import blocks, catalogue, events, furniture, home_look, media
from app.blocks import Album, Block
from app.catalogue import Artwork, Camel

NEW_FOR_DAYS = 14
CACHE_SECONDS = 60


class Feed(Camel):
    albums: list[Album]
    art: list[Artwork]  # the newest pieces
    furniture: list[furniture.FurnitureOut]
    events: list[events.EventOut]
    film: media.VideoOut | None = None
    blocks: list[Block] = []  # staff's own arrangement; empty: the app builds Home from the lists above
    endless: bool = True  # all the art follows, in two columns
    look: home_look.LookForApp = home_look.LookForApp()  # which Home template to show


_lock = threading.Lock()
_cached: tuple[float, blocks.Shelves, list[Artwork], catalogue.Config] | None = None


def clear_cache() -> None:
    global _cached
    with _lock:
        _cached = None


def _shelves() -> tuple[blocks.Shelves, list[Artwork]]:
    """Reads every piece for sale (a moment's work), so it is kept for a minute."""
    global _cached
    cfg = catalogue.config()  # a new one whenever staff changed prices or art, which makes the copy below stale at once
    with _lock:
        if _cached and _cached[3] is cfg and time.monotonic() - _cached[0] < CACHE_SECONDS:
            return _cached[1], _cached[2]
    params = {"select": catalogue._columns(cfg) + ",created_at", "status": "eq.live", "order": "created_at.desc,id",
              **catalogue._unpublished(cfg), **catalogue._prints_only(cfg)}
    rows = [r for r in catalogue.select_all("artworks", params) if catalogue.from_price(r, cfg) is not None]
    by_category: dict[str, list[dict]] = {}
    for r in rows:  # newest first, so each list is too
        by_category.setdefault(r["category_id"], []).append(r)
    recent = (datetime.now(timezone.utc) - timedelta(days=NEW_FOR_DAYS)).isoformat()
    albums = []
    for category in cfg.categories:
        mine = by_category.get(category["id"])
        if not category["is_published"] or not mine:
            continue
        covers = [catalogue.thumb(r) or r["image_url"] for r in mine if r.get("image_url")][:4]
        albums.append((mine[0].get("created_at") or "", category["id"], Album(name=category["name"], count=len(mine), covers=covers, is_new=(mine[0].get("created_at") or "") >= recent)))
    ordered = {category_id: album for _, category_id, album in sorted(albums, key=lambda entry: entry[0], reverse=True)}
    shelves = blocks.Shelves(cfg, rows, ordered)
    newest = catalogue._shape(rows[:12], cfg)
    with _lock:
        _cached = (time.monotonic(), shelves, newest, cfg)
    return shelves, newest


def list_albums() -> list[Album]:
    return list(_shelves()[0].albums.values())


def shelves() -> blocks.Shelves:
    return _shelves()[0]


def home(knows_all: bool = False) -> Feed:
    """`knows_all`: the phone knows the ten looks (it asked with ?looks=10); older phones get the nearest of their four."""
    on_sale, newest = _shelves()
    films = media.list_videos(1)
    arranged, endless = blocks.home(on_sale)
    return Feed(albums=list(on_sale.albums.values()), art=newest, furniture=furniture.list_public(8), events=events.list_public(),
                film=films[0] if films else None, blocks=arranged, endless=endless, look=_look(knows_all))


def _look(knows_all: bool) -> home_look.LookForApp:
    try:
        return home_look.for_app(knows_all=knows_all)
    except Exception:  # the look is never a reason for Home not to open
        return home_look.LookForApp()
