"""Furniture for staff (the Atelier's Furniture page): add, edit, picture, switch on, delete."""

import re
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import Field

from app import cloudinary_store, db, furniture, photos
from app.catalogue import Camel
from app.deps.auth import require_staff, require_super

MAX_PICTURES = 6
KIND = "furniture"  # the folder in the photo store
router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)


class StaffPicture(Camel):
    id: str
    image_url: str


class StaffPiece(Camel):
    id: str
    name: str
    category: str
    price: int
    width_in: float
    depth_in: float
    height_in: float
    colours: list[furniture.Colour]
    about: str
    made_to_order: bool
    stock: int
    published: bool
    pictures: list[StaffPicture]


class Page(Camel):
    ready: bool
    items: list[StaffPiece]


class Details(Camel):
    name: str = Field(max_length=80)
    category: str = Field("Other", max_length=40)
    price: int = Field(gt=0, le=100_000_000)
    width_in: float = Field(gt=0, le=1000)
    depth_in: float = Field(gt=0, le=1000)
    height_in: float = Field(gt=0, le=1000)
    colours: list[furniture.Colour] = Field(default_factory=list, max_length=8)
    about: str = Field("", max_length=600)
    made_to_order: bool = False
    stock: int = Field(0, ge=0, le=100_000)


def _need() -> None:
    if not furniture.available():
        raise HTTPException(status_code=409, detail="Furniture is being set up: reload in a minute.")


def _row(furniture_id: str) -> dict:
    _need()
    try:
        uuid.UUID(furniture_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    rows = db.select("furniture", {"select": furniture.COLUMNS, "id": f"eq.{furniture_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


def _clean(body: Details) -> dict:
    out = body.model_dump()
    out["name"] = " ".join(body.name.split())
    out["category"] = " ".join(body.category.split()) or "Other"
    out["about"] = " ".join(body.about.split())
    if not out["name"]:
        raise HTTPException(status_code=422, detail="Give the piece a name.")
    colours = []
    for c in body.colours:
        name = " ".join(c.name.split())[:30]
        if not name or not re.fullmatch(r"#[0-9A-Fa-f]{6}", c.hex):
            raise HTTPException(status_code=422, detail="Every colour needs a name and a swatch.")
        if name.lower() in [x["name"].lower() for x in colours]:
            raise HTTPException(status_code=422, detail=f"The colour {name} is listed twice.")
        colours.append({"name": name, "hex": c.hex})
    out["colours"] = colours
    return out


@router.get("/furniture")
def list_furniture() -> Page:
    if not furniture.available():
        return Page(ready=False, items=[])
    rows = db.select("furniture", {"select": furniture.COLUMNS, "order": "created_at.desc,id", "limit": "500"})
    pictures = furniture.pictures_for([r["id"] for r in rows])
    return Page(ready=True, items=[
        StaffPiece(**{k: r[k] for k in StaffPiece.model_fields if k != "pictures"},
                   pictures=[StaffPicture(id=p["id"], image_url=p["image_url"]) for p in pictures.get(r["id"], [])])
        for r in rows])


class Added(Camel):
    id: str
    page: Page


@router.post("/furniture", status_code=201)
def add_furniture(body: Details) -> Added:
    _need()
    row = db.insert("furniture", _clean(body), explain=True)
    return Added(id=row["id"], page=list_furniture())


class Change(Details):
    pass


@router.put("/furniture/{furniture_id}")
def edit_furniture(furniture_id: str, body: Change) -> Page:
    _row(furniture_id)
    db.update("furniture", {"id": f"eq.{furniture_id}"}, _clean(body))
    return list_furniture()


class Switch(Camel):
    published: bool


@router.patch("/furniture/{furniture_id}")
def switch_furniture(furniture_id: str, body: Switch) -> Page:
    _row(furniture_id)
    if body.published and not furniture.pictures_for([furniture_id]):
        raise HTTPException(status_code=422, detail="Add a picture before switching it on.")
    db.update("furniture", {"id": f"eq.{furniture_id}"}, {"published": body.published})
    return list_furniture()


@router.delete("/furniture/{furniture_id}", dependencies=[Depends(require_super)])
def delete_furniture(furniture_id: str) -> Page:
    _row(furniture_id)
    pictures = furniture.pictures_for([furniture_id]).get(furniture_id, [])
    db.delete("furniture", {"id": f"eq.{furniture_id}"})  # its picture rows go with it
    for p in pictures:
        if p.get("public_id"):
            cloudinary_store.destroy(p["public_id"])
    return list_furniture()


@router.post("/furniture/{furniture_id}/pictures", status_code=201)
def add_picture(furniture_id: str, file: UploadFile = File(...)) -> Page:
    _row(furniture_id)
    existing = furniture.pictures_for([furniture_id]).get(furniture_id, [])
    if len(existing) >= MAX_PICTURES:
        raise HTTPException(status_code=422, detail=f"A piece can have {MAX_PICTURES} pictures. Remove one first.")
    try:
        done = photos.process(file.file.read(photos.MAX_UPLOAD_BYTES + 1), [])
    except photos.PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    shown = cloudinary_store.upload(KIND, f"{furniture_id}-{uuid.uuid4().hex[:8]}", done.display, "image/jpeg")
    try:
        db.insert("furniture_pictures", {"furniture_id": furniture_id, "position": max((p["position"] for p in existing), default=-1) + 1,
                                         "image_url": shown["url"], "public_id": shown["public_id"], "width_px": done.width_px, "height_px": done.height_px}, explain=True)
    except HTTPException:
        cloudinary_store.destroy(shown["public_id"])
        raise
    return list_furniture()


@router.delete("/furniture/{furniture_id}/pictures/{picture_id}")
def delete_picture(furniture_id: str, picture_id: str) -> Page:
    row = _row(furniture_id)
    pictures = furniture.pictures_for([furniture_id]).get(furniture_id, [])
    mine = next((p for p in pictures if p["id"] == picture_id), None)
    if not mine:
        raise HTTPException(status_code=404, detail="Not found")
    db.delete("furniture_pictures", {"id": f"eq.{picture_id}"})
    if mine.get("public_id"):
        cloudinary_store.destroy(mine["public_id"])
    if row["published"] and len(pictures) == 1:
        db.update("furniture", {"id": f"eq.{furniture_id}"}, {"published": False})  # nothing left to show
    return list_furniture()
