"""Furniture: what the app can show and buy. Needs migration 0015; before it there is simply none."""

import uuid

from fastapi import HTTPException

from app import catalogue, cloudinary_store, db, media
from app.catalogue import Camel

COLUMNS = "id,name,category,price,width_in,depth_in,height_in,colours,about,made_to_order,stock,published,created_at,make_time"


class Colour(Camel):
    name: str
    hex: str


class Picture(Camel):
    image_url: str
    thumb_url: str | None = None
    ratio: tuple[int, int]


class FurnitureOut(Camel):
    id: str
    name: str
    category: str
    price: int  # 0: no price yet, the app says "Asking price" and the price is agreed in a chat
    size_in: tuple[float, float, float]  # width, depth, height
    colours: list[Colour]
    about: str
    made_to_order: bool
    stock: int | None  # None when made to order
    pictures: list[Picture]  # never empty: a piece with no picture is not shown
    make_time: str = ""  # how long making takes, e.g. "3 to 4 weeks"; every piece is made once ordered
    order_by_chat: bool = True  # furniture is ordered in a chat with staff, not put in the bag


def available() -> bool:
    return db.table_exists("furniture")


def pictures_for(ids: list[str]) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {}
    for start in range(0, len(ids), 100):
        chunk = ids[start:start + 100]
        rows = db.select("furniture_pictures", {"select": "id,furniture_id,position,image_url,public_id,width_px,height_px", "furniture_id": f"in.({','.join(chunk)})", "order": "position,created_at"})
        for r in rows:
            out.setdefault(r["furniture_id"], []).append(r)
    return out


def _out(row: dict, pictures: list[dict]) -> FurnitureOut | None:
    if not pictures:
        return None
    return FurnitureOut(
        id=row["id"], name=row["name"], category=row["category"], price=row["price"],
        size_in=(float(row["width_in"]), float(row["depth_in"]), float(row["height_in"])),
        colours=[Colour(**c) for c in row["colours"] or []], about=row["about"], made_to_order=row["made_to_order"],
        stock=None if row["made_to_order"] else row["stock"],
        pictures=[Picture(image_url=p["image_url"], thumb_url=cloudinary_store.sized(p["image_url"], catalogue.THUMB_WIDTH), ratio=media.shape(p.get("width_px"), p.get("height_px"))) for p in pictures],
        make_time=row.get("make_time") or "",
    )


def list_public(limit: int = 200) -> list[FurnitureOut]:
    if not available():
        return []
    rows = db.select("furniture", {"select": COLUMNS, "published": "eq.true", "order": "created_at.desc,id", "limit": str(limit)})
    pictures = pictures_for([r["id"] for r in rows])
    return [f for f in (_out(r, pictures.get(r["id"], [])) for r in rows) if f]


def get_public(furniture_id: str) -> FurnitureOut | None:
    try:
        uuid.UUID(furniture_id)
    except ValueError:
        return None
    if not available():
        return None
    rows = db.select("furniture", {"select": COLUMNS, "id": f"eq.{furniture_id}", "published": "eq.true", "limit": "1"})
    return _out(rows[0], pictures_for([furniture_id]).get(furniture_id, [])) if rows else None


def price_line(furniture_id: str, colour: str, qty: int, wanted_in_all: int) -> catalogue.PricedLine:
    """One cart line of furniture. `wanted_in_all` counts every line of this piece, so two colours cannot take more than there is."""
    piece = get_public(furniture_id)
    if not piece:
        raise HTTPException(status_code=422, detail="Something in your cart is no longer available.")
    if piece.price <= 0:
        raise HTTPException(status_code=422, detail=f"{piece.name} is priced in a chat with us. Open it and tap Start a chat.")
    if piece.colours and colour not in [c.name for c in piece.colours]:
        raise HTTPException(status_code=422, detail=f"That colour of {piece.name} is not available.")
    if piece.stock is not None and wanted_in_all > piece.stock:
        raise HTTPException(status_code=422, detail=f"{piece.name} is sold out." if piece.stock == 0 else f"Only {piece.stock} left of {piece.name}.")
    w, d, h = piece.size_in
    detail = f"{w:g} × {d:g} × {h:g} in" + (f" · {colour}" if piece.colours else "")
    first = piece.pictures[0]
    return catalogue.PricedLine("furniture", piece.id, piece.name, detail, first.thumb_url or first.image_url, qty, piece.price)


def take(furniture_id: str, qty: int) -> bool:
    """Takes sold pieces out of stock. False if there were not enough left (staff then need to act)."""
    for _ in range(5):
        rows = db.select("furniture", {"select": "stock,made_to_order", "id": f"eq.{furniture_id}", "limit": "1"})
        if not rows or rows[0]["made_to_order"]:
            return True
        have = rows[0]["stock"]
        if have < qty:
            return False
        # Only if nobody else changed the number in between.
        if db.update("furniture", {"id": f"eq.{furniture_id}", "stock": f"eq.{have}"}, {"stock": have - qty}):
            return True
    return False
