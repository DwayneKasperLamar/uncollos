"""Extra pictures of one piece, and videos: what the app reads. The server decides what exists; the app only shows it.

A piece's own picture stays its main one (the only one in the grid, search and Saved). The extra pictures are only for the product page.
A film is a tile in the same grid as the art, and may belong to one piece. Both need migration 0012; before it, there are simply none.
"""

import re
import uuid
from fractions import Fraction
from typing import Literal

from app import catalogue, cloudinary_store, db
from app.catalogue import Camel, PictureOut

LABELS = ("Front", "Side", "Corner", "Back", "Detail", "In a room", "Other")
MAX_EXTRA_PICTURES = 5  # with the main picture that is six
MAX_VIDEO_SECONDS = 120
MAX_VIDEO_BYTES = 200 * 1024 * 1024
THUMB_WIDTH = catalogue.THUMB_WIDTH
VIDEO_COLUMNS = "id,title,about,artwork_id,video_url,public_id,duration_seconds,width_px,height_px,bytes,published,created_at"
PUBLIC_ID = re.compile(r"^[\w.-]+/videos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


class VideoOut(Camel):
    kind: Literal["video"] = "video"  # tells the app a tile is a film, not a picture
    id: str
    title: str
    about: str
    video_url: str  # what to play
    poster_url: str | None = None  # the first frame, for the grid and for before it starts
    ratio: tuple[int, int]
    duration_seconds: int
    artwork_id: str | None = None  # the piece it belongs to, only while that piece is in the app


def pictures_available() -> bool:
    return db.table_exists("artwork_pictures")


def videos_available() -> bool:
    return db.table_exists("videos")


def shape(width: int | None, height: int | None) -> tuple[int, int]:
    """A picture's own shape in small whole numbers (about 4:3, 9:16). Unknown size counts as square."""
    if not width or not height:
        return (1, 1)
    f = Fraction(width, height).limit_denominator(20)
    return (f.numerator, f.denominator) if f.numerator > 0 else (1, 1)


def picture_out(row: dict) -> PictureOut:
    return PictureOut(id=row["id"], label=row["label"], image_url=row["image_url"], thumb_url=cloudinary_store.sized(row["image_url"], THUMB_WIDTH),
                      ratio=shape(row.get("width_px"), row.get("height_px")))


def pictures_for(artwork_id: str) -> list[PictureOut]:
    """The extra pictures of one piece, in the order people swipe. Empty before migration 0012."""
    if not pictures_available():
        return []
    rows = db.select("artwork_pictures", {"select": "id,label,image_url,width_px,height_px,position", "artwork_id": f"eq.{artwork_id}", "order": "position,created_at"})
    return [picture_out(r) for r in rows]


def video_out(row: dict, artwork_id: str | None) -> VideoOut:
    size = row.get("bytes")
    return VideoOut(id=row["id"], title=row["title"], about=row["about"], video_url=cloudinary_store.video_play_url(row["video_url"], size),
                    poster_url=cloudinary_store.video_poster_url(row["video_url"], THUMB_WIDTH), ratio=shape(row["width_px"], row["height_px"]),
                    duration_seconds=max(1, round(float(row["duration_seconds"]))), artwork_id=artwork_id)


def _live_piece(artwork_id: str | None) -> str | None:
    """The piece a film belongs to, but only while that piece is in the app (live and priced): otherwise the film just stands alone."""
    if not artwork_id:
        return None
    found = catalogue.get_artwork(artwork_id)
    return found.id if found else None


def list_videos(limit: int = 50) -> list[VideoOut]:
    """Films that are switched on, newest first. Empty before migration 0012."""
    if not videos_available():
        return []
    rows = db.select("videos", {"select": VIDEO_COLUMNS, "published": "eq.true", "order": "created_at.desc,id", "limit": str(limit)})
    return [video_out(r, _live_piece(r["artwork_id"])) for r in rows]


def get_video(video_id: str) -> VideoOut | None:
    try:
        uuid.UUID(video_id)
    except ValueError:
        return None
    if not videos_available():
        return None
    rows = db.select("videos", {"select": VIDEO_COLUMNS, "id": f"eq.{video_id}", "published": "eq.true", "limit": "1"})
    return video_out(rows[0], _live_piece(rows[0]["artwork_id"])) if rows else None


def video_id_for(artwork_id: str) -> str | None:
    """The newest switched-on film that belongs to this piece, if any."""
    if not videos_available():
        return None
    rows = db.select("videos", {"select": "id", "artwork_id": f"eq.{artwork_id}", "published": "eq.true", "order": "created_at.desc", "limit": "1"})
    return rows[0]["id"] if rows else None
