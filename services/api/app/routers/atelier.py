"""Staff-only endpoints (the Atelier): upload product photos, manage categories, publish or hide a piece.
Every route needs a signed-in staff account (see deps.auth.require_staff); everyone else gets "Not found"."""

import logging
import re
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

from app import ai_naming, catalogue, cloudinary_store, db, editions, media, photos
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_staff, require_super

log = logging.getLogger("uncollos.atelier")
router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)

PLACEHOLDER_CREATOR = "Uncollos"  # every piece comes from Uncollos itself until a real artist is named
ATELIER_COLUMNS = "*,categories(name)"  # "*" so it still works before migration 0005 adds the kind column


class AtelierArtwork(Camel):
    id: str
    title: str
    category: str
    category_id: str
    tags: list[str]
    ratio: tuple[int, int]
    image_url: str | None = None
    creator_name: str
    status: Literal["draft", "live"]
    kind: Literal["print", "example"] = "print"  # an example is a mock-up shown in the app under "In a room"
    sort_order: int
    width_px: int | None = None
    height_px: int | None = None
    created_at: str
    # How well the picture suits printing, worked out fresh every time, so a warning stays visible after the upload.
    sizes_sharp: int | None = None
    sizes_total: int | None = None
    max_sharp_cm: tuple[float, float] | None = None
    warnings: list[str] = []
    note: str | None = None  # a gentle remark that is not a problem
    code: str | None = None  # a short readable number for staff to quote (UN-000412); never shown to customers
    title_by: Literal["upload", "ai", "staff"] = "upload"  # who last set the title; AI never overwrites "staff"
    needs_name: bool = False  # the title still looks like a file name (IMG_8841) and nobody has named it
    framed: bool = False  # the frame is part of the picture: the app shows it as it is and never adds one
    priced: bool | None = None  # has a price at some size, so the app shows it (None: not known, for an example or before 0008)
    from_price: int | None = None  # the least it costs
    plain_url: str | None = None  # the art with no frame around it, when one was added
    edition_size: int = 5  # how many copies will ever be sold; 1 is a single release
    copies_sold: int = 0
    sold_out: bool = False


class AtelierCategory(Camel):
    id: str
    name: str
    sort_order: int
    is_published: bool = True  # False: the category and its pictures are not in the app
    edition_default: int = 5  # the edition size a new piece in this album starts with


def _cat(row: dict) -> AtelierCategory:
    # .get(): before migration 0004 is run there is no such column, and every category counts as published
    return AtelierCategory(id=row["id"], name=row["name"], sort_order=row["sort_order"], is_published=row.get("is_published", True), edition_default=row.get("edition_default", editions.DEFAULT_SIZE))


def _shape(row: dict) -> AtelierArtwork:
    out = _shape_plain(row)
    cfg = _config_or_none()
    if cfg and out.kind == "print":
        out.from_price = catalogue.from_price(row, cfg)
        out.priced = out.from_price is not None
    if out.width_px and out.height_px and out.kind == "print" and not out.framed:  # an example is not printed, and a framed picture is sold as it is: no print advice for either
        if not cfg:
            return out  # prices not set up: no print advice rather than wrong advice
        fit = photos.fit(out.width_px, out.height_px, out.ratio, catalogue.print_sizes_cm(cfg, out.ratio), catalogue.print_shapes(cfg))
        out.sizes_total, out.sizes_sharp, out.max_sharp_cm, out.warnings, out.note = fit.sizes_total, fit.sizes_sharp, fit.max_sharp_cm, fit.warnings, fit.note
    return out


def _config_or_none() -> "catalogue.Config | None":
    """The catalogue settings, or None when they cannot be read (prices not set up yet): staff pages still work then."""
    try:
        return catalogue.config()
    except HTTPException:
        return None


def _shape_plain(row: dict) -> AtelierArtwork:
    by = row.get("title_by", "upload")
    number = row.get("staff_code")
    return AtelierArtwork(
        code=f"UN-{int(number):06d}" if number else None, title_by=by, framed=bool(row.get("is_framed", False)), needs_name=by == "upload" and ai_naming.looks_like_code(row["title"]),
        id=row["id"], title=row["title"], category=(row.get("categories") or {}).get("name", ""), category_id=row["category_id"],
        tags=row["tags"] or [], ratio=(row["ratio_w"], row["ratio_h"]), image_url=row["image_url"], creator_name=row["creator_name"],
        status=row["status"], plain_url=row.get("plain_url"), kind=row.get("kind", "print"), sort_order=row["sort_order"], width_px=row.get("width_px"), height_px=row.get("height_px"), created_at=row["created_at"],
        edition_size=row.get("edition_size", editions.DEFAULT_SIZE), copies_sold=row.get("copies_sold", 0), sold_out=bool(row.get("sold_out", False)),
    )


def _clean_title(value: str, what: str = "Title") -> str:
    cleaned = " ".join(value.split())
    if not 1 <= len(cleaned) <= 80:
        raise HTTPException(status_code=422, detail=f"{what} must be 1 to 80 characters.")
    return cleaned


_ALBUM_ENDINGS = {"album", "albums", "collection", "collections", "folder", "set", "series", "pictures", "photos", "images"}


def album_short(album: str) -> str:
    """The folder's name without a generic ending: "Bauhaus Album" becomes "Bauhaus"."""
    words = " ".join(album.split()).split()
    while len(words) > 1 and words[-1].lower() in _ALBUM_ENDINGS:
        words.pop()
    return " ".join(words)[:30]


def album_title(album: str, name: str) -> str:
    """An AI-chosen name with the folder (category) it came from in front: "Bauhaus - Yellow Circle".
    Always fits the 80-character limit. Left alone if the name already starts with the album."""
    album, name = album_short(album), " ".join(name.split())
    if not album or name.lower().startswith(album.lower()):
        return name[:80]
    return f"{album} - {name}"[:80].rstrip()


def _clean_tags(tags: list[str]) -> list[str]:
    """Plain lower-case words, at most 12. Anything else could change what a database filter means later."""
    out: list[str] = []
    for t in tags:
        t = " ".join(re.sub(r"[^\w\s-]|_", " ", t).split()).lower()[:30]
        if t and t not in out:
            out.append(t)
    return out[:12]


def _creator(value: str) -> str:
    cleaned = " ".join(value.split())[:60]
    return cleaned or PLACEHOLDER_CREATOR


def _need_framed_column() -> None:
    if not db.column_exists("artworks", "is_framed"):
        raise HTTPException(status_code=409, detail="Marking pictures as already framed needs migration 0007 to be run in Supabase (SQL Editor) first.")


def _need_editions() -> None:
    if not db.column_exists("artworks", "edition_size"):
        raise HTTPException(status_code=503, detail="Editions are being set up. Try again in a minute.")


def _edition_default(category_id: str) -> int:
    """How many copies a new piece in this album starts with (5 unless the album says otherwise)."""
    if not db.column_exists("categories", "edition_default"):
        return editions.DEFAULT_SIZE
    rows = db.select("categories", {"select": "edition_default", "id": f"eq.{category_id}", "limit": "1"})
    return rows[0].get("edition_default", editions.DEFAULT_SIZE) if rows else editions.DEFAULT_SIZE


def _remove_artworks(rows: list[dict]) -> None:
    """Delete pictures for good: their database rows first (extra pictures and prices go with them), then their files, best effort.
    A file left behind is only wasted space; a row left behind would be a picture with no file, so the rows go first."""
    if not rows:
        return
    extras: list[str] = []
    if media.pictures_available():
        ids = ",".join(r["id"] for r in rows)
        extras = [e["public_id"] for e in db.select("artwork_pictures", {"select": "public_id", "artwork_id": f"in.({ids})"}) if e.get("public_id")]
    for r in rows:
        db.delete("artworks", {"id": f"eq.{r['id']}"})
    for r in rows:
        cloudinary_store.destroy(f"{cloudinary_store.folder(cloudinary_store.ARTWORKS)}/{r['id']}")
        if r.get("original_path"):
            cloudinary_store.destroy(r["original_path"], private=True)
        _remove_plain_files(r)
    for public_id in extras:
        cloudinary_store.destroy(public_id)
    catalogue.clear_cache()


def _remove_plain_files(row: dict) -> None:
    if row.get("plain_public_id"):
        cloudinary_store.destroy(row["plain_public_id"])
    if row.get("plain_original_path"):
        cloudinary_store.destroy(row["plain_original_path"], private=True)


def _category_exists(category_id: str) -> None:
    try:
        uuid.UUID(category_id)
    except ValueError:
        raise HTTPException(status_code=422, detail="Choose a category.")
    if not db.select("categories", {"select": "id", "id": f"eq.{category_id}", "limit": "1"}):
        raise HTTPException(status_code=422, detail="That category does not exist.")


@router.get("/artworks")
def list_artworks(limit: int = Query(200, ge=1, le=200), offset: int = Query(0, ge=0)) -> list[AtelierArtwork]:
    """Everything, drafts included, newest first. Ask again with a higher offset until fewer than `limit` come back."""
    rows = db.select("artworks", {"select": ATELIER_COLUMNS, "order": "created_at.desc,id", "limit": str(limit), "offset": str(offset)})
    return [_shape(r) for r in rows]


@router.get("/categories")
def list_categories() -> list[AtelierCategory]:
    rows = db.select("categories", {"select": "*", "order": "sort_order,name"})
    return [_cat(r) for r in rows]


class NewCategory(BaseModel):
    name: str
    is_published: bool = True  # a category made by a new folder can start unpublished


@router.post("/categories", status_code=201)
def add_category(body: NewCategory) -> AtelierCategory:
    name = _clean_title(body.name, "Category name")
    existing = db.select("categories", {"select": "id,name,sort_order", "order": "sort_order,name"})
    if any(r["name"].lower() == name.lower() for r in existing):
        raise HTTPException(status_code=409, detail="That category already exists.")
    new = {"name": name, "sort_order": max((r["sort_order"] for r in existing), default=-1) + 1}
    if not body.is_published:
        new["is_published"] = False  # only sent when needed, so a published one works even before 0004 is run
    row = db.insert("categories", new)
    catalogue.clear_cache()  # so the app sees it straight away
    return _cat(row)


class CategoryChange(BaseModel):
    name: str | None = None
    is_published: bool | None = None
    edition_default: int | None = Field(default=None, ge=1, le=editions.MAX_SIZE)  # new pieces in this album start with this many copies


@router.patch("/categories/{category_id}")
def change_category(category_id: str, body: CategoryChange) -> AtelierCategory:
    """Rename a category, and/or publish or unpublish it. Unpublished: it and all its pictures leave the app at once."""
    if body.name is None and body.is_published is None and body.edition_default is None:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    patch: dict = {}
    if body.name is not None:
        patch["name"] = _clean_title(body.name, "Category name")
    if body.is_published is not None:
        patch["is_published"] = body.is_published
    if body.edition_default is not None:
        _need_editions()
        patch["edition_default"] = body.edition_default
    existing = db.select("categories", {"select": "id,name,sort_order", "order": "sort_order,name"})
    mine = next((r for r in existing if r["id"] == category_id), None)
    if not mine:
        raise HTTPException(status_code=404, detail="Not found")
    if "name" in patch and any(r["id"] != category_id and r["name"].lower() == patch["name"].lower() for r in existing):
        raise HTTPException(status_code=409, detail="That category already exists.")
    row = db.update("categories", {"id": f"eq.{category_id}"}, patch)[0]
    catalogue.clear_cache()
    return _cat(row)


@router.delete("/categories/{category_id}", dependencies=[Depends(require_super)])
def delete_category(category_id: str, with_pictures: bool = Query(False)) -> dict:
    """Delete a folder. One with pictures in it is refused unless `with_pictures` says to delete those too (the app's Library asks first)."""
    try:
        uuid.UUID(category_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    if not db.select("categories", {"select": "id", "id": f"eq.{category_id}", "limit": "1"}):
        raise HTTPException(status_code=404, detail="Not found")
    inside = db.select("artworks", {"select": "*", "category_id": f"eq.{category_id}"})  # "*": whichever file columns exist
    if inside and not with_pictures:
        raise HTTPException(status_code=409, detail=f"This folder still has {len(inside)} {'picture' if len(inside) == 1 else 'pictures'}. Move them to another folder first, or delete them with the folder.")
    _remove_artworks(inside)
    db.delete("categories", {"id": f"eq.{category_id}"})  # its own category prices go with it (on delete cascade)
    catalogue.clear_cache()
    return {"deleted": category_id, "pictures": len(inside)}


@router.post("/artworks", status_code=201)
def upload_artwork(
    file: UploadFile = File(...),
    title: str = Form(...),
    category_id: str = Form(...),
    tags: str = Form(""),
    creator_name: str = Form(""),
    publish: bool = Form(False),
    kind: Literal["print", "example"] = Form("print"),
    framed: bool = Form(False),
    title_by: Literal["upload", "ai"] = Form("upload"),  # "ai": the title was chosen by AI while this folder was uploading
    user: CurrentUser = Depends(require_staff),
) -> AtelierArtwork:
    clean_title = _clean_title(title)
    _category_exists(category_id)
    if framed:
        _need_framed_column()
    data = file.file.read(photos.MAX_UPLOAD_BYTES + 1)

    cfg = _config_or_none()
    shapes = catalogue.print_shapes(cfg) if cfg else []
    try:
        done = photos.process(data, shapes)
    except photos.PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    art_id = str(uuid.uuid4())
    # Files first, then the row that points at them; if anything fails the files are tidied away, so no orphans.
    # Cloudinary: Uncollos/artworks/<id> (public, what the app shows) and Uncollos/originals/<id> (private, for printing).
    shown = cloudinary_store.upload(cloudinary_store.ARTWORKS, art_id, done.display, "image/jpeg")
    original = None
    try:
        original = cloudinary_store.upload(cloudinary_store.ORIGINALS, art_id, done.original, done.original_type, private=True)
        row = db.insert("artworks", {
            "id": art_id, "title": clean_title, "category_id": category_id,
            "tags": _clean_tags(tags.split(",")), "ratio_w": done.ratio[0], "ratio_h": done.ratio[1],
            "image_url": shown["url"],
            # The original's place and the picture's size are saved when the database has columns for them (migration 0003).
            # Without them the picture is still saved: an upload is never refused over bookkeeping.
            **{k: v for k, v in {"original_path": original["public_id"], "width_px": done.width_px, "height_px": done.height_px}.items()
               if db.column_exists("artworks", k)},
            "creator_name": _creator(creator_name), "status": "live" if publish else "draft",
            **({"kind": "example"} if kind == "example" else {}),  # only sent when needed, so a print works before 0005 is run
            **({"is_framed": True} if framed else {}),  # likewise before 0007
            **({"edition_size": _edition_default(category_id)} if db.column_exists("artworks", "edition_size") else {}),  # the album's number
            **({"title_by": "ai"} if title_by == "ai" and db.column_exists("artworks", "title_by") else {}),
        }, explain=True)
    except HTTPException:
        cloudinary_store.destroy(shown["public_id"])
        if original:
            cloudinary_store.destroy(original["public_id"], private=True)
        raise
    log.info("artwork %s uploaded by %s", art_id, user.email)

    row = {**row, "categories": {"name": db.select("categories", {"select": "name", "id": f"eq.{category_id}", "limit": "1"})[0]["name"]}}
    return _shape(row)  # carries the print advice and any warnings, the same as the library will show later


class ArtworkChange(BaseModel):
    status: Literal["draft", "live"] | None = None
    kind: Literal["print", "example"] | None = None
    title: str | None = None
    category_id: str | None = None
    tags: list[str] | None = Field(default=None, max_length=30)
    creator_name: str | None = None
    framed: bool | None = None
    edition_size: int | None = Field(default=None, ge=1, le=editions.MAX_SIZE)  # copies that will ever be sold; never below what has sold


@router.patch("/artworks/{artwork_id}")
def change_artwork(artwork_id: str, body: ArtworkChange) -> AtelierArtwork:
    try:
        uuid.UUID(artwork_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    patch: dict = {}
    if body.status is not None:
        patch["status"] = body.status
    if body.kind is not None:
        patch["kind"] = body.kind
    if body.framed is not None:
        _need_framed_column()
        patch["is_framed"] = body.framed
    if body.title is not None:
        patch["title"] = _clean_title(body.title)
        if db.column_exists("artworks", "title_by"):
            patch["title_by"] = "staff"  # a person typed this one, so AI leaves it alone from now on
    if body.category_id is not None:
        _category_exists(body.category_id)
        patch["category_id"] = body.category_id
    if body.tags is not None:
        patch["tags"] = _clean_tags(body.tags)
    if body.creator_name is not None:
        patch["creator_name"] = _creator(body.creator_name)
    if body.edition_size is not None:
        _need_editions()
        sold = len(db.select("artwork_copies", {"select": "id", "artwork_id": f"eq.{artwork_id}"})) if editions.available() else 0
        if body.edition_size < sold:
            raise HTTPException(status_code=422, detail=f"{sold} {'copy is' if sold == 1 else 'copies are'} already sold, so the edition cannot be smaller than {sold}.")
        patch["edition_size"] = body.edition_size
    if not patch:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    rows = db.update("artworks", {"id": f"eq.{artwork_id}", "select": ATELIER_COLUMNS}, patch)
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    if body.edition_size is not None:
        editions.refresh(artwork_id)  # a bigger edition puts a sold-out piece back on sale; the flag follows the numbers
        rows = db.select("artworks", {"select": ATELIER_COLUMNS, "id": f"eq.{artwork_id}", "limit": "1"}) or rows
    return _shape(rows[0])


@router.get("/artworks/{artwork_id}/copies")
def piece_copies(artwork_id: str) -> dict:
    """The edition of one piece: its size, how many are sold and held, and each copy with who bought it."""
    try:
        uuid.UUID(artwork_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    return editions.book_for_staff(artwork_id)


@router.delete("/artworks/{artwork_id}", dependencies=[Depends(require_super)])
def delete_artwork(artwork_id: str, user: CurrentUser = Depends(require_staff)) -> dict:
    """Delete one picture for good: the row, its prices, its extra pictures and its files. Switch it to a draft instead to keep it."""
    try:
        uuid.UUID(artwork_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    rows = db.select("artworks", {"select": "*", "id": f"eq.{artwork_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    _remove_artworks(rows)
    log.info("artwork %s deleted by %s", artwork_id, user.email)
    return {"deleted": artwork_id}


# ---- plain art: the picture with no frame around it, for pieces whose main picture is a framed photo ----
NO_PLAIN = {"plain_url": None, "plain_public_id": None, "plain_original_path": None, "plain_width_px": None, "plain_height_px": None}


def _plain_target(artwork_id: str) -> dict:
    try:
        uuid.UUID(artwork_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    if not db.column_exists("artworks", "plain_url"):
        raise HTTPException(status_code=409, detail="Plain art needs migration 0016, which the server applies when it starts.")
    rows = db.select("artworks", {"select": "*", "id": f"eq.{artwork_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


@router.post("/artworks/{artwork_id}/plain", status_code=201)
def add_plain_art(artwork_id: str, file: UploadFile = File(...)) -> AtelierArtwork:
    old = _plain_target(artwork_id)
    try:
        done = photos.process(file.file.read(photos.MAX_UPLOAD_BYTES + 1), [])
    except photos.PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    name = f"{artwork_id}-plain-{uuid.uuid4().hex[:8]}"  # a new name each time: nothing is ever overwritten
    shown = cloudinary_store.upload(cloudinary_store.ARTWORKS, name, done.display, "image/jpeg")
    original = None
    try:
        original = cloudinary_store.upload(cloudinary_store.ORIGINALS, name, done.original, done.original_type, private=True)
        rows = db.update("artworks", {"id": f"eq.{artwork_id}", "select": ATELIER_COLUMNS}, {
            "plain_url": shown["url"], "plain_public_id": shown["public_id"], "plain_original_path": original["public_id"],
            "plain_width_px": done.width_px, "plain_height_px": done.height_px})
    except HTTPException:
        cloudinary_store.destroy(shown["public_id"])
        if original:
            cloudinary_store.destroy(original["public_id"], private=True)
        raise
    _remove_plain_files(old)  # only once the new one is saved
    catalogue.clear_cache()
    return _shape(rows[0])


@router.delete("/artworks/{artwork_id}/plain", dependencies=[Depends(require_super)])
def remove_plain_art(artwork_id: str) -> AtelierArtwork:
    old = _plain_target(artwork_id)
    rows = db.update("artworks", {"id": f"eq.{artwork_id}", "select": ATELIER_COLUMNS}, NO_PLAIN)
    _remove_plain_files(old)
    catalogue.clear_cache()
    return _shape(rows[0])
