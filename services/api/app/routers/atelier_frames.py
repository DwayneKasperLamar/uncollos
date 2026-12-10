"""Frame colours and frame styles, and delivery areas, for staff (the Atelier's Frames and Shipping pages).
Frame extras (what a style or colour adds to the price) are set in the price list, not here."""

import re
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field

from app import catalogue, db
from app.catalogue import Camel
from app.deps.auth import require_staff, require_super

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_super)], include_in_schema=False)

_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")


# ---- frames --------------------------------------------------------------------------------------------

class ColourOut(Camel):
    key: str
    label: str
    hex: str
    published: bool
    is_default: bool


class StyleOut(Camel):
    key: str
    label: str
    width_cm: float
    published: bool


class FramesOut(Camel):
    colours: list[ColourOut]
    styles: list[StyleOut]


def _colour_rows() -> list[dict]:
    return db.select("frame_colours", {"select": "key,label,hex,sort_order,active", "order": "sort_order,key"})


def _frames() -> FramesOut:
    rows = _colour_rows()
    first = next((r["key"] for r in rows if r["active"]), None)  # the default is the first colour that is switched on
    colours = [ColourOut(key=r["key"], label=r["label"], hex=r["hex"].upper(), published=bool(r["active"]), is_default=r["key"] == first) for r in rows]
    styles = db.select("frame_styles", {"select": "key,label,width_cm,active", "order": "sort_order,key"})
    return FramesOut(colours=colours, styles=[StyleOut(key=s["key"], label=s["label"], width_cm=float(s["width_cm"]), published=bool(s["active"])) for s in styles])


@router.get("/frames")
def get_frames() -> FramesOut:
    return _frames()


def _key_for(label: str) -> str:
    key = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")[:30]
    return key if key and key[0].isalpha() else f"c_{key}"[:30]


class NewColour(Camel):
    label: str = Field(min_length=1, max_length=30)
    hex: str


@router.post("/frames/colours", status_code=201)
def add_colour(body: NewColour) -> FramesOut:
    label = " ".join(body.label.split())
    if not label:
        raise HTTPException(status_code=422, detail="Give the colour a name.")
    if not _HEX.match(body.hex.strip()):
        raise HTTPException(status_code=422, detail="The colour code must look like #C9A24B.")
    rows = _colour_rows()
    key = _key_for(label)
    if any(r["key"] == key or r["label"].lower() == label.lower() for r in rows):
        raise HTTPException(status_code=409, detail="That colour already exists.")
    # Starts switched off, so a half-finished colour never reaches the app; the staff member switches it on.
    db.insert("frame_colours", {"key": key, "label": label, "hex": body.hex.strip().upper(), "sort_order": max((r["sort_order"] for r in rows), default=-1) + 1, "active": False}, explain=True)
    catalogue.clear_cache()
    return _frames()


class ColourChange(Camel):
    published: bool | None = None
    is_default: bool | None = None
    label: str | None = Field(default=None, min_length=1, max_length=30)


@router.patch("/frames/colours/{key}")
def change_colour(key: str, body: ColourChange) -> FramesOut:
    rows = _colour_rows()
    mine = next((r for r in rows if r["key"] == key), None)
    if not mine:
        raise HTTPException(status_code=404, detail="Not found")
    published = [r for r in rows if r["active"]]
    is_default = bool(published) and published[0]["key"] == key
    patch: dict = {}
    if body.label is not None:
        label = " ".join(body.label.split())
        if any(r["key"] != key and r["label"].lower() == label.lower() for r in rows):
            raise HTTPException(status_code=409, detail="That colour already exists.")
        patch["label"] = label
    if body.published is False and mine["active"]:
        if is_default:
            raise HTTPException(status_code=409, detail="This is the default colour. Make another colour the default first, then switch this one off.")
        patch["active"] = False
    if body.published is True and not mine["active"]:
        patch["active"] = True
    if body.is_default:
        patch["active"] = True  # the default is always on
        patch["sort_order"] = min(r["sort_order"] for r in rows) - 1
    if not patch:
        if body.published is None and body.is_default is None and body.label is None:
            raise HTTPException(status_code=422, detail="Nothing to change.")
        return _frames()
    db.update("frame_colours", {"key": f"eq.{key}"}, patch)
    catalogue.clear_cache()
    return _frames()


class StyleChange(Camel):
    published: bool


@router.patch("/frames/styles/{key}")
def change_style(key: str, body: StyleChange) -> FramesOut:
    rows = db.select("frame_styles", {"select": "key,active", "order": "sort_order,key"})
    mine = next((r for r in rows if r["key"] == key), None)
    if not mine:
        raise HTTPException(status_code=404, detail="Not found")
    if not body.published and mine["active"] and sum(1 for r in rows if r["active"]) <= 1:
        raise HTTPException(status_code=409, detail="At least one frame style has to stay switched on.")
    db.update("frame_styles", {"key": f"eq.{key}"}, {"active": body.published})
    catalogue.clear_cache()
    return _frames()


# ---- shipping ------------------------------------------------------------------------------------------

MAX_FEE = 10_000_000


class AreaOut(Camel):
    id: str
    name: str
    how_long: str
    fee: int
    published: bool


def _need_shipping() -> None:
    if not db.table_exists("shipping_areas"):
        raise HTTPException(status_code=409, detail="Shipping needs migration 0009 to be run in Supabase (SQL Editor) first.")


def _areas() -> list[AreaOut]:
    rows = db.select("shipping_areas", {"select": "id,name,how_long,fee,published", "order": "position,name"})
    return [AreaOut(id=r["id"], name=r["name"], how_long=r["how_long"], fee=r["fee"], published=bool(r["published"])) for r in rows]


@router.get("/shipping")
def get_shipping() -> list[AreaOut]:
    _need_shipping()
    return _areas()


def _text(value: str, what: str, limit: int) -> str:
    cleaned = " ".join(value.split())
    if not 1 <= len(cleaned) <= limit:
        raise HTTPException(status_code=422, detail=f"{what} must be 1 to {limit} characters.")
    return cleaned


class NewArea(Camel):
    name: str
    how_long: str
    fee: int = Field(ge=0, le=MAX_FEE)


@router.post("/shipping", status_code=201)
def add_area(body: NewArea) -> list[AreaOut]:
    _need_shipping()
    name = _text(body.name, "The area", 60)
    existing = db.select("shipping_areas", {"select": "name,position"})
    if any(r["name"].lower() == name.lower() for r in existing):
        raise HTTPException(status_code=409, detail="That area already exists.")
    db.insert("shipping_areas", {"name": name, "how_long": _text(body.how_long, "How long", 60), "fee": body.fee, "published": True,
                                 "position": max((r["position"] for r in existing), default=-1) + 1}, explain=True)
    return _areas()


class AreaChange(Camel):
    name: str | None = None
    how_long: str | None = None
    fee: int | None = Field(default=None, ge=0, le=MAX_FEE)
    published: bool | None = None


@router.patch("/shipping/{area_id}")
def change_area(area_id: str, body: AreaChange) -> list[AreaOut]:
    _need_shipping()
    try:
        uuid.UUID(area_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    patch: dict = {}
    if body.name is not None:
        patch["name"] = _text(body.name, "The area", 60)
    if body.how_long is not None:
        patch["how_long"] = _text(body.how_long, "How long", 60)
    if body.fee is not None:
        patch["fee"] = body.fee
    if body.published is not None:
        patch["published"] = body.published
    if not patch:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    rows = db.select("shipping_areas", {"select": "id,name"})
    if not any(r["id"] == area_id for r in rows):
        raise HTTPException(status_code=404, detail="Not found")
    if "name" in patch and any(r["id"] != area_id and r["name"].lower() == patch["name"].lower() for r in rows):
        raise HTTPException(status_code=409, detail="That area already exists.")
    db.update("shipping_areas", {"id": f"eq.{area_id}"}, patch)
    return _areas()
