"""The app's Home: a feed of what is new. The server decides what is in it; nothing is picked or made up by the phone.

An "album" is a Library folder (a category) that has pieces for sale. New albums come first: the folder whose newest piece is newest."""

import threading
import time
from datetime import datetime, timedelta, timezone

from app import catalogue, cloudinary_store, events, furniture, media
from app.catalogue import Artwork, Camel

NEW_FOR_DAYS = 14
CACHE_SECONDS = 60


class Album(Camel):
    name: str
    count: int
    covers: list[str]  # small copies of its newest pictures, up to four
    is_new: bool


class Feed(Camel):
    albums: list[Album]
    art: list[Artwork]  # the newest pieces
    furniture: list[furniture.FurnitureOut]
    events: list[events.EventOut]
    film: media.VideoOut | None = None


_lock = threading.Lock()
_cached: tuple[float, list[Album], list[Artwork]] | None = None


def clear_cache() -> None:
    global _cached
    with _lock:
        _cached = None


def _shelves() -> tuple[list[Album], list[Artwork]]:
    """Reads every piece for sale (a moment's work), so it is kept for a minute."""
    global _cached
    with _lock:
        if _cached and time.monotonic() - _cached[0] < CACHE_SECONDS:
            return _cached[1], _cached[2]
    cfg = catalogue.config()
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
        covers = [cloudinary_store.sized(r["image_url"], catalogue.THUMB_WIDTH) or r["image_url"] for r in mine if r.get("image_url")][:4]
        albums.append((mine[0].get("created_at") or "", Album(name=category["name"], count=len(mine), covers=covers, is_new=(mine[0].get("created_at") or "") >= recent)))
    ordered = [a for _, a in sorted(albums, key=lambda pair: pair[0], reverse=True)]
    newest = catalogue._shape(rows[:12], cfg)
    with _lock:
        _cached = (time.monotonic(), ordered, newest)
    return ordered, newest


def list_albums() -> list[Album]:
    return _shelves()[0]


def home() -> Feed:
    albums, newest = _shelves()
    films = media.list_videos(1)
    return Feed(albums=albums, art=newest, furniture=furniture.list_public(8), events=events.list_public(), film=films[0] if films else None)
