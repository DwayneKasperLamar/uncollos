"""The app's Home, for staff: add blocks, fill them in, order them, switch them on. A new block starts switched off."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app import blocks, cloudinary_store, db, feed, home_look, photos
from app.blocks import ALL, BlockSettings
from app.catalogue import Camel
from app.deps.auth import require_staff, require_super

router = APIRouter(prefix="/v1/atelier/home", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)

MAX_BLOCKS = 30


class BlockRow(Camel):
    id: str
    kind: str
    published: bool
    settings: BlockSettings
    image_url: str | None = None
    problem: str | None = None  # why it would not show in the app, even switched on


class HomeOut(Camel):
    ready: bool
    blocks: list[BlockRow] = []


def _ready() -> None:
    if not blocks.available():
        raise HTTPException(status_code=409, detail="The Home page needs migration 0016, which the server applies when it starts.")


def _out() -> HomeOut:
    feed.clear_cache()  # staff just changed something, or want to see how things stand now
    on_sale = feed.shelves()
    out = []
    for row in blocks.saved():
        problem = None if row["kind"] == ALL or blocks.resolve(row, on_sale) else blocks.why_hidden(row)
        problem = problem or blocks.out_of_dates(row) or None
        out.append(BlockRow(id=row["id"], kind=row["kind"], published=row["published"], settings=blocks.settings_of(row), image_url=row.get("image_url"), problem=problem))
    return HomeOut(ready=True, blocks=out)


def _one(block_id: str) -> dict:
    _ready()
    try:
        uuid.UUID(block_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    rows = db.select("home_blocks", {"select": f"{blocks.COLUMNS},image_public_id", "id": f"eq.{block_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


def _clean(settings: BlockSettings) -> dict:
    for name in ("heading", "line", "button"):
        setattr(settings, name, " ".join(getattr(settings, name).split()))
    for name in ("shows_from", "shows_until"):
        value = getattr(settings, name).strip()
        if value and not blocks.real_date(value):
            raise HTTPException(status_code=422, detail="Write a date as year-month-day, like 2026-12-01.")
        setattr(settings, name, value)
    if settings.shows_from and settings.shows_until and settings.shows_until < settings.shows_from:
        raise HTTPException(status_code=422, detail="The last day comes before the first day.")
    return settings.model_dump()


@router.get("")
def get_home() -> HomeOut:
    if not blocks.available():
        return HomeOut(ready=False)
    return _out()


class NewBlock(Camel):
    kind: Literal["banner", "film", "products", "albums", "events", "words"]
    settings: BlockSettings = BlockSettings()
    slide: bool = False  # a banner that is a slide: a photo behind it


@router.post("", status_code=201)
def add_block(body: NewBlock) -> HomeOut:
    _ready()
    others = [r for r in blocks.saved() if r["kind"] != ALL]
    if len(others) >= MAX_BLOCKS:
        raise HTTPException(status_code=409, detail=f"Home holds {MAX_BLOCKS} blocks at most. Delete one first.")
    if body.slide and body.kind == "banner":
        body.settings.background = "photo"
    db.insert("home_blocks", {"kind": body.kind, "position": max((r["position"] for r in others), default=-1) + 1, "published": False,
                              "settings": _clean(body.settings)}, explain=True)
    return _out()


class BlockEdit(Camel):
    settings: BlockSettings


@router.put("/{block_id}")
def edit_block(block_id: str, body: BlockEdit) -> HomeOut:
    if _one(block_id)["kind"] == ALL:
        raise HTTPException(status_code=422, detail="There is nothing to fill in for that block.")
    db.update("home_blocks", {"id": f"eq.{block_id}"}, {"settings": _clean(body.settings)})
    return _out()


class BlockChange(Camel):
    published: bool | None = None
    move: Literal["up", "down"] | None = None


@router.patch("/{block_id}")
def change_block(block_id: str, body: BlockChange) -> HomeOut:
    mine = _one(block_id)
    if body.published is None and body.move is None:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    if body.published is not None:
        db.update("home_blocks", {"id": f"eq.{block_id}"}, {"published": body.published})
    if body.move and mine["kind"] != ALL:
        order = [r["id"] for r in blocks.saved() if r["kind"] != ALL]
        at = order.index(mine["id"])
        to = at - 1 if body.move == "up" else at + 1
        if 0 <= to < len(order):
            order[at], order[to] = order[to], order[at]
            for position, one_id in enumerate(order):
                db.update("home_blocks", {"id": f"eq.{one_id}"}, {"position": position})
    return _out()


@router.delete("/{block_id}", dependencies=[Depends(require_super)])
def delete_block(block_id: str) -> HomeOut:
    mine = _one(block_id)
    if mine["kind"] == ALL:
        raise HTTPException(status_code=422, detail="That block stays. Switch it off instead.")
    db.delete("home_blocks", {"id": f"eq.{block_id}"})
    if mine.get("image_public_id"):
        cloudinary_store.destroy(mine["image_public_id"])
    return _out()


@router.post("/{block_id}/photo", status_code=201)
def add_photo(block_id: str, file: UploadFile = File(...)) -> HomeOut:
    """A banner's own photo."""
    mine = _one(block_id)
    if mine["kind"] != "banner":
        raise HTTPException(status_code=422, detail="Only a banner has a photo.")
    try:
        done = photos.process(file.file.read(photos.MAX_UPLOAD_BYTES + 1), [])
    except photos.PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    shown = cloudinary_store.upload(cloudinary_store.HOME, f"{block_id}-{uuid.uuid4().hex[:8]}", done.display, "image/jpeg")
    try:
        settings = dict(mine.get("settings") or {})
        settings["background"] = "photo"  # a banner that was given a photo shows that photo
        db.update("home_blocks", {"id": f"eq.{block_id}"}, {"image_url": shown["url"], "image_public_id": shown["public_id"],
                                                            "image_width_px": done.width_px, "image_height_px": done.height_px, "settings": settings})
    except HTTPException:
        cloudinary_store.destroy(shown["public_id"])
        raise
    if mine.get("image_public_id"):
        cloudinary_store.destroy(mine["image_public_id"])
    return _out()


# The look has its own address: under /home it would be read as a block id.
look_router = APIRouter(prefix="/v1/atelier/home-look", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)


class LookPage(Camel):
    look: home_look.HomeLook
    templates: dict[str, str]
    showing_now: str


def _look_page(look: home_look.HomeLook) -> LookPage:
    return LookPage(look=look, templates=home_look.TEMPLATES, showing_now=home_look.for_app().template)


@look_router.get("")
def get_look() -> LookPage:
    return _look_page(home_look.load())


@look_router.put("", dependencies=[Depends(require_super)])
def set_look(body: home_look.HomeLook) -> LookPage:
    kept = home_look.save(body)
    feed.clear_cache()
    return _look_page(kept)
