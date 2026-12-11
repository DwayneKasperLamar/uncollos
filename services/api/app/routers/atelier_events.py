"""Events and ticket types for staff (the Atelier's Events page). Nothing is deleted: switch an event off to take it out of the app."""

import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import Field

from app import cloudinary_store, db, events, photos
from app.catalogue import Camel
from app.deps.auth import require_staff

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)

MAX_PRICE = 10_000_000
MAX_TICKETS = 100_000


class StaffTicket(Camel):
    id: str
    name: str
    price: int
    quantity: int
    sold: int


class StaffEvent(Camel):
    id: str
    title: str
    venue: str
    city: str
    starts_at: str
    about: str
    cover_colour: str
    image_url: str | None = None
    published: bool
    tickets: list[StaffTicket]


def _need() -> None:
    if not events.available():
        raise HTTPException(status_code=409, detail="Events need migration 0010 to be run in Supabase (SQL Editor) first.")


def _all() -> list[StaffEvent]:
    rows = db.select("events", {"select": events.COLUMNS, "order": "starts_at.desc"})
    by = events._tickets_by_event([r["id"] for r in rows])
    return [StaffEvent(id=r["id"], title=r["title"], venue=r["venue"], city=r["city"], starts_at=r["starts_at"], about=r["about"], cover_colour=r["cover_colour"], image_url=r.get("image_url"),
                       published=bool(r["published"]), tickets=[StaffTicket(id=t["id"], name=t["name"], price=t["price"], quantity=t["quantity"], sold=t["sold"]) for t in by[r["id"]]]) for r in rows]


def _text(value: str, what: str, limit: int, required: bool = True) -> str:
    cleaned = " ".join(value.split())
    if (required and not cleaned) or len(cleaned) > limit:
        raise HTTPException(status_code=422, detail=f"{what} must be {'1' if required else '0'} to {limit} characters.")
    return cleaned


def _uuid(value: str) -> str:
    try:
        uuid.UUID(value)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    return value


@router.get("/events")
def get_events() -> list[StaffEvent]:
    _need()
    return _all()


class NewEvent(Camel):
    title: str
    venue: str = ""
    city: str = "Port Harcourt"
    starts_at: str
    about: str = ""
    cover_colour: str | None = None


@router.post("/events", status_code=201)
def add_event(body: NewEvent) -> list[StaffEvent]:
    _need()
    db.insert("events", {"title": _text(body.title, "The title", 80), "venue": _text(body.venue, "The venue", 80, False), "city": _text(body.city, "The city", 60),
                         "starts_at": events.when(body.starts_at).isoformat(), "about": body.about.strip()[:1000],
                         "cover_colour": events.clean_cover(body.cover_colour), "published": False}, explain=True)  # a new event starts as a draft
    return _all()


class EventChange(Camel):
    title: str | None = None
    venue: str | None = None
    city: str | None = None
    starts_at: str | None = None
    about: str | None = None
    cover_colour: str | None = None
    published: bool | None = None


@router.patch("/events/{event_id}")
def change_event(event_id: str, body: EventChange) -> list[StaffEvent]:
    _need()
    _uuid(event_id)
    patch: dict = {}
    if body.title is not None:
        patch["title"] = _text(body.title, "The title", 80)
    if body.venue is not None:
        patch["venue"] = _text(body.venue, "The venue", 80, False)
    if body.city is not None:
        patch["city"] = _text(body.city, "The city", 60)
    if body.starts_at is not None:
        patch["starts_at"] = events.when(body.starts_at).isoformat()
    if body.about is not None:
        patch["about"] = body.about.strip()[:1000]
    if body.cover_colour is not None:
        patch["cover_colour"] = events.clean_cover(body.cover_colour)
    if body.published is not None:
        patch["published"] = body.published
    if not patch:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    if not db.select("events", {"select": "id", "id": f"eq.{event_id}"}):
        raise HTTPException(status_code=404, detail="Not found")
    db.update("events", {"id": f"eq.{event_id}"}, patch)
    return _all()


class NewTicket(Camel):
    name: str
    price: int = Field(ge=0, le=MAX_PRICE)
    quantity: int = Field(ge=0, le=MAX_TICKETS)


@router.post("/events/{event_id}/tickets", status_code=201)
def add_ticket(event_id: str, body: NewTicket) -> list[StaffEvent]:
    _need()
    _uuid(event_id)
    if not db.select("events", {"select": "id", "id": f"eq.{event_id}"}):
        raise HTTPException(status_code=404, detail="Not found")
    existing = db.select("event_tickets", {"select": "name,position", "event_id": f"eq.{event_id}"})
    name = _text(body.name, "The ticket name", 40)
    if any(t["name"].lower() == name.lower() for t in existing):
        raise HTTPException(status_code=409, detail="This event already has a ticket with that name.")
    db.insert("event_tickets", {"event_id": event_id, "name": name, "price": body.price, "quantity": body.quantity, "position": max((t["position"] for t in existing), default=-1) + 1}, explain=True)
    return _all()


class TicketChange(Camel):
    name: str | None = None
    price: int | None = Field(default=None, ge=0, le=MAX_PRICE)
    quantity: int | None = Field(default=None, ge=0, le=MAX_TICKETS)


@router.patch("/event-tickets/{ticket_id}")
def change_ticket(ticket_id: str, body: TicketChange) -> list[StaffEvent]:
    _need()
    _uuid(ticket_id)
    rows = db.select("event_tickets", {"select": "id,event_id,sold", "id": f"eq.{ticket_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    patch: dict = {}
    if body.name is not None:
        patch["name"] = _text(body.name, "The ticket name", 40)
    if body.price is not None:
        patch["price"] = body.price
    if body.quantity is not None:
        if body.quantity < rows[0]["sold"]:
            raise HTTPException(status_code=409, detail=f"{rows[0]['sold']} tickets are already sold, so there cannot be fewer than that.")
        patch["quantity"] = body.quantity
    if not patch:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    db.update("event_tickets", {"id": f"eq.{ticket_id}"}, patch)
    return _all()


@router.post("/events/{event_id}/photo", status_code=201)
def add_event_photo(event_id: str, file: UploadFile = File(...)) -> list[StaffEvent]:
    """The event's cover picture, kept in our Cloudinary folder for events. A new one replaces the old."""
    _need()
    _uuid(event_id)
    rows = db.select("events", {"select": "id,image_public_id", "id": f"eq.{event_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    before = rows[0].get("image_public_id")
    try:
        done = photos.process(file.file.read(photos.MAX_UPLOAD_BYTES + 1), [])
    except photos.PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    shown = cloudinary_store.upload(cloudinary_store.EVENTS, f"{event_id}-{uuid.uuid4().hex[:8]}", done.display, "image/jpeg")
    try:
        db.update("events", {"id": f"eq.{event_id}"}, {"image_url": shown["url"], "image_public_id": shown["public_id"]})
    except HTTPException:
        cloudinary_store.destroy(shown["public_id"])
        raise
    if before:
        cloudinary_store.destroy(before)
    return _all()
