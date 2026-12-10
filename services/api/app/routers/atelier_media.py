"""Extra pictures of a piece, and films, for staff (the Atelier). A piece keeps its own picture as the main one; these are the others.
Films go from the staff member's browser straight to Cloudinary (they are far too big to pass through this server); the server then
checks what arrived (length, size) before it keeps the film."""

import logging
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app import catalogue, cloudinary_store, db, media, photos
from app.catalogue import Camel
from app.deps.auth import require_staff, require_super

log = logging.getLogger("uncollos.atelier.media")
router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)


def _need_pictures() -> None:
    if not media.pictures_available():
        raise HTTPException(status_code=409, detail="Extra pictures need migration 0012 to be applied first (the server does it itself once DATABASE_URL is set in Railway).")


def _need_videos() -> None:
    if not media.videos_available():
        raise HTTPException(status_code=409, detail="Videos need migration 0012 to be applied first (the server does it itself once DATABASE_URL is set in Railway).")


def _uuid(value: str) -> str:
    try:
        uuid.UUID(value)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    return value


# ---- extra pictures of one piece -------------------------------------------------------------------------

class StaffPicture(Camel):
    id: str
    label: str
    image_url: str
    position: int


def _pictures(artwork_id: str) -> list[StaffPicture]:
    rows = db.select("artwork_pictures", {"select": "id,label,image_url,position", "artwork_id": f"eq.{artwork_id}", "order": "position,created_at"})
    return [StaffPicture(id=r["id"], label=r["label"], image_url=r["image_url"], position=i) for i, r in enumerate(rows)]


def _renumber(artwork_id: str) -> None:
    """Positions 0, 1, 2 ... with no gaps, in the current order."""
    rows = db.select("artwork_pictures", {"select": "id,position", "artwork_id": f"eq.{artwork_id}", "order": "position,created_at"})
    for i, r in enumerate(rows):
        if r["position"] != i:
            db.update("artwork_pictures", {"id": f"eq.{r['id']}"}, {"position": i})


def _artwork_exists(artwork_id: str) -> None:
    _uuid(artwork_id)
    if not db.select("artworks", {"select": "id", "id": f"eq.{artwork_id}", "limit": "1"}):
        raise HTTPException(status_code=404, detail="Not found")


@router.get("/artworks/{artwork_id}/pictures")
def get_pictures(artwork_id: str) -> list[StaffPicture]:
    _artwork_exists(artwork_id)
    if not media.pictures_available():
        return []  # nothing yet; adding one says what is missing
    return _pictures(artwork_id)


@router.post("/artworks/{artwork_id}/pictures", status_code=201)
def add_picture(artwork_id: str, file: UploadFile = File(...), label: Literal["Front", "Side", "Corner", "Back", "Detail", "In a room", "Other"] = Form("Side")) -> list[StaffPicture]:
    _artwork_exists(artwork_id)
    _need_pictures()
    existing = db.select("artwork_pictures", {"select": "id,position", "artwork_id": f"eq.{artwork_id}"})
    if len(existing) >= media.MAX_EXTRA_PICTURES:
        raise HTTPException(status_code=422, detail=f"A piece can have its own picture and {media.MAX_EXTRA_PICTURES} more. Remove one first.")
    data = file.file.read(photos.MAX_UPLOAD_BYTES + 1)
    try:
        done = photos.process(data, [])
    except photos.PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    shown = cloudinary_store.upload(cloudinary_store.ARTWORKS, f"{artwork_id}-{uuid.uuid4().hex[:8]}", done.display, "image/jpeg")
    try:
        db.insert("artwork_pictures", {"artwork_id": artwork_id, "label": label, "position": max((r["position"] for r in existing), default=-1) + 1,
                                       "image_url": shown["url"], "public_id": shown["public_id"], "width_px": done.width_px, "height_px": done.height_px}, explain=True)
    except HTTPException:
        cloudinary_store.destroy(shown["public_id"])
        raise
    return _pictures(artwork_id)


class PictureChange(BaseModel):
    label: Literal["Front", "Side", "Corner", "Back", "Detail", "In a room", "Other"] | None = None
    move: Literal["up", "down"] | None = None


@router.patch("/pictures/{picture_id}")
def change_picture(picture_id: str, body: PictureChange) -> list[StaffPicture]:
    _uuid(picture_id)
    _need_pictures()
    rows = db.select("artwork_pictures", {"select": "id,artwork_id,position", "id": f"eq.{picture_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    mine = rows[0]
    if body.label is None and body.move is None:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    if body.label is not None:
        db.update("artwork_pictures", {"id": f"eq.{picture_id}"}, {"label": body.label})
    if body.move is not None:
        _renumber(mine["artwork_id"])
        ordered = db.select("artwork_pictures", {"select": "id,position", "artwork_id": f"eq.{mine['artwork_id']}", "order": "position,created_at"})
        at = next(i for i, r in enumerate(ordered) if r["id"] == picture_id)
        other = at - 1 if body.move == "up" else at + 1
        if 0 <= other < len(ordered):
            db.update("artwork_pictures", {"id": f"eq.{ordered[at]['id']}"}, {"position": other})
            db.update("artwork_pictures", {"id": f"eq.{ordered[other]['id']}"}, {"position": at})
    return _pictures(mine["artwork_id"])


@router.delete("/pictures/{picture_id}", dependencies=[Depends(require_super)])
def delete_picture(picture_id: str) -> list[StaffPicture]:
    _uuid(picture_id)
    _need_pictures()
    rows = db.select("artwork_pictures", {"select": "id,artwork_id,public_id", "id": f"eq.{picture_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    db.delete("artwork_pictures", {"id": f"eq.{picture_id}"})
    if rows[0].get("public_id"):
        cloudinary_store.destroy(rows[0]["public_id"])
    _renumber(rows[0]["artwork_id"])
    return _pictures(rows[0]["artwork_id"])


# ---- films ------------------------------------------------------------------------------------------------

class StaffVideo(Camel):
    id: str
    title: str
    about: str
    artwork_id: str | None = None
    artwork_title: str | None = None
    poster_url: str | None = None
    duration_seconds: int
    megabytes: float
    published: bool
    created_at: str


def _videos() -> list[StaffVideo]:
    rows = db.select("videos", {"select": media.VIDEO_COLUMNS, "order": "created_at.desc,id"})
    ids = [r["artwork_id"] for r in rows if r["artwork_id"]]
    titles = {a["id"]: a["title"] for a in db.select("artworks", {"select": "id,title", "id": f"in.({','.join(ids)})"})} if ids else {}
    return [StaffVideo(id=r["id"], title=r["title"], about=r["about"], artwork_id=r["artwork_id"], artwork_title=titles.get(r["artwork_id"]),
                       poster_url=cloudinary_store.video_poster_url(r["video_url"], 240), duration_seconds=max(1, round(float(r["duration_seconds"]))),
                       megabytes=round((r.get("bytes") or 0) / (1024 * 1024), 1), published=bool(r["published"]), created_at=r["created_at"]) for r in rows]


def _text(value: str, what: str, limit: int, required: bool = True) -> str:
    cleaned = " ".join(value.split())
    if (required and not cleaned) or len(cleaned) > limit:
        raise HTTPException(status_code=422, detail=f"{what} must be {'1' if required else '0'} to {limit} characters.")
    return cleaned


def _piece_ok(artwork_id: str | None) -> None:
    if artwork_id is not None:
        _artwork_exists(artwork_id)


@router.get("/videos")
def get_videos() -> list[StaffVideo]:
    _need_videos()
    return _videos()


@router.post("/videos/upload-ticket")
def video_ticket() -> dict:
    """Permission, signed for a few minutes, to send ONE film to our own Cloudinary folder."""
    _need_videos()
    return cloudinary_store.video_upload_ticket()


class NewVideo(Camel):
    title: str
    about: str = ""
    public_id: str
    artwork_id: str | None = None
    publish: bool = False


@router.post("/videos", status_code=201)
def add_video(body: NewVideo) -> list[StaffVideo]:
    _need_videos()
    title = _text(body.title, "The title", 80)
    about = _text(body.about, "The line about it", 400, required=False)
    if not media.PUBLIC_ID.match(body.public_id) or not body.public_id.startswith(f"{cloudinary_store.folder(cloudinary_store.VIDEOS)}/"):
        raise HTTPException(status_code=422, detail="That film is not one of ours.")
    _piece_ok(body.artwork_id)
    info = cloudinary_store.video_info(body.public_id)
    if info["duration"] <= 0 or not info["width"] or not info["height"]:
        cloudinary_store.destroy_video(body.public_id)
        raise HTTPException(status_code=422, detail="That file is not a film we can play.")
    if info["duration"] > media.MAX_VIDEO_SECONDS + 1:
        cloudinary_store.destroy_video(body.public_id)
        raise HTTPException(status_code=422, detail=f"That film is {round(info['duration'])} seconds. Films can be up to 2 minutes.")
    if info["bytes"] > media.MAX_VIDEO_BYTES:
        cloudinary_store.destroy_video(body.public_id)
        raise HTTPException(status_code=422, detail="That film is larger than 200 MB.")
    try:
        db.insert("videos", {"title": title, "about": about, "artwork_id": body.artwork_id, "video_url": info["url"], "public_id": body.public_id,
                             "duration_seconds": min(info["duration"], 121), "width_px": info["width"], "height_px": info["height"], "bytes": info["bytes"] or None,
                             "published": body.publish}, explain=True)
    except HTTPException:
        cloudinary_store.destroy_video(body.public_id)
        raise
    return _videos()


class VideoChange(Camel):
    title: str | None = None
    about: str | None = None
    artwork_id: str | None = None  # send null to detach it from its piece
    published: bool | None = None


@router.patch("/videos/{video_id}")
def change_video(video_id: str, body: VideoChange) -> list[StaffVideo]:
    _uuid(video_id)
    _need_videos()
    patch: dict = {}
    if body.title is not None:
        patch["title"] = _text(body.title, "The title", 80)
    if body.about is not None:
        patch["about"] = _text(body.about, "The line about it", 400, required=False)
    if "artwork_id" in body.model_fields_set:
        _piece_ok(body.artwork_id)
        patch["artwork_id"] = body.artwork_id
    if body.published is not None:
        patch["published"] = body.published
    if not patch:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    if not db.update("videos", {"id": f"eq.{video_id}"}, patch):
        raise HTTPException(status_code=404, detail="Not found")
    return _videos()


@router.delete("/videos/{video_id}", dependencies=[Depends(require_super)])
def delete_video(video_id: str) -> list[StaffVideo]:
    _uuid(video_id)
    _need_videos()
    rows = db.select("videos", {"select": "id,public_id", "id": f"eq.{video_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    db.delete("videos", {"id": f"eq.{video_id}"})
    cloudinary_store.destroy_video(rows[0]["public_id"])
    return _videos()
