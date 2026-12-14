"""The certificate behind the QR code on each copy.

Every copy already has a private random code (`artwork_copies.qr_token`, migration 0018). The sticker carries a web address
ending in that code; whoever scans it is told what the copy is. What it never tells: an email, a phone number or an address.
The owner's name shows only if the owner switched it on."""

import io
import re
import uuid

import segno
from fastapi import HTTPException

from app import catalogue, db
from app.catalogue import Camel
from app.config import settings

CODE = re.compile(r"[0-9a-f]{32}")
PRIVATE = "Private collector"


class Certificate(Camel):
    kind: str  # "copy": a numbered copy. "print": sold with no frame, general information only. "void": its order was cancelled.
    title: str
    artist: str
    image_url: str | None = None
    made_on: str | None = None
    edition_size: int | None = None
    copy_no: int | None = None
    sold_on: str | None = None  # None: not sold yet
    owner: str | None = None  # None: nobody owns it yet
    store_name: str | None = None  # where an unsold copy is waiting
    store_city: str | None = None


class Label(Camel):
    """One sticker to print."""

    title: str
    artist: str
    copy_no: int
    edition_size: int
    code: str
    url: str
    qr_svg: str


class MyCertificate(Camel):
    artwork_id: str
    copy_no: int
    url: str
    show_owner: bool


def url_for(code: str) -> str:
    return f"{settings.certificate_base_url.rstrip('/')}/c/{code}"


def qr_svg(text: str) -> str:
    """The square pattern as a drawing. Error level Q: still reads with a quarter of the sticker scuffed."""
    out = io.BytesIO()
    segno.make(text, error="q", micro=False).save(out, kind="svg", scale=4, border=4, dark="#000000", light="#ffffff", xmldecl=False)
    return out.getvalue().decode()


def _piece(artwork_id: str) -> dict | None:
    rows = db.select("artworks", {"select": "*", "id": f"eq.{artwork_id}", "limit": "1"})
    return rows[0] if rows else None


def find(code: str) -> Certificate:
    unknown = HTTPException(status_code=404, detail="We do not know this code.")
    if not CODE.fullmatch(code or "") or not db.table_exists("artwork_copies"):
        raise unknown
    rows = db.select("artwork_copies", {"select": "*", "qr_token": f"eq.{code}", "limit": "1"})
    if not rows:
        raise unknown
    copy = rows[0]
    piece = _piece(copy["artwork_id"])
    if not piece:
        raise unknown
    base = {"title": piece["title"], "artist": catalogue._artist(piece.get("creator_name")), "image_url": catalogue.thumb(piece) or piece.get("image_url"),
            "made_on": (piece.get("created_at") or "")[:10] or None}
    if copy.get("order_id"):
        found = db.select("orders", {"select": "id,status", "id": f"eq.{copy['order_id']}", "limit": "1"})
        if found and found[0]["status"] == "cancelled":
            return Certificate(kind="void", **base)
        sold_as = db.select("order_items", {"select": "detail", "order_id": f"eq.{copy['order_id']}", "piece_id": f"eq.{copy['artwork_id']}", "limit": "1"})
        if sold_as and "no frame" in (sold_as[0].get("detail") or "").lower():
            return Certificate(kind="print", **base)
    numbered = {**base, "edition_size": piece.get("edition_size"), "copy_no": copy["copy_no"]}
    if copy.get("store_id") and not copy.get("store_sold_at"):
        store = db.select("stores", {"select": "name,city", "id": f"eq.{copy['store_id']}", "limit": "1"})
        return Certificate(kind="copy", store_name=store[0]["name"] if store else None, store_city=store[0]["city"] if store else None, **numbered)
    sold_on = (copy.get("store_sold_at") or copy.get("sold_at") or "")[:10] or None
    owner = copy.get("owner_name") if copy.get("show_owner") and copy.get("owner_name") else PRIVATE
    return Certificate(kind="copy", sold_on=sold_on, owner=owner, **numbered)


def _my_copy(user_id: str, artwork_id: str) -> dict:
    nothing = HTTPException(status_code=404, detail="You do not own a copy of this piece.")
    try:
        uuid.UUID(artwork_id)
    except ValueError:
        raise nothing
    if not db.table_exists("artwork_copies"):
        raise nothing
    rows = db.select("artwork_copies", {"select": "*", "artwork_id": f"eq.{artwork_id}", "user_id": f"eq.{user_id}", "limit": "1"})
    if not rows:
        raise nothing
    return rows[0]


def mine(user_id: str, artwork_id: str) -> MyCertificate:
    copy = _my_copy(user_id, artwork_id)
    return MyCertificate(artwork_id=artwork_id, copy_no=copy["copy_no"], url=url_for(copy["qr_token"]), show_owner=bool(copy.get("show_owner")))


def show_name(user_id: str, artwork_id: str, show: bool, name: str | None) -> MyCertificate:
    """Puts the account's own name on the certificate, or takes it off. The name is never typed in by the caller."""
    copy = _my_copy(user_id, artwork_id)
    full = " ".join((name or "").split())[:80]
    if show and not full:
        raise HTTPException(status_code=422, detail="Your account has no name yet, so there is nothing to show.")
    db.update("artwork_copies", {"id": f"eq.{copy['id']}"}, {"show_owner": show, "owner_name": full if show else ""})
    return mine(user_id, artwork_id)


def labels(where: dict[str, str]) -> list[Label]:
    """The stickers for some copies (one order's, or everything a store holds)."""
    if not db.table_exists("artwork_copies"):
        return []
    rows = db.select("artwork_copies", {"select": "artwork_id,copy_no,qr_token", "order": "artwork_id,copy_no", "limit": "500", **where})
    out, pieces = [], {}
    for r in rows:
        if r["artwork_id"] not in pieces:
            pieces[r["artwork_id"]] = _piece(r["artwork_id"])
        piece = pieces[r["artwork_id"]]
        if not piece:
            continue
        url = url_for(r["qr_token"])
        out.append(Label(title=piece["title"], artist=catalogue._artist(piece.get("creator_name")), copy_no=r["copy_no"],
                         edition_size=piece.get("edition_size") or 0, code=r["qr_token"], url=url, qr_svg=qr_svg(url)))
    return out
