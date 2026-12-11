"""Events and their tickets. The server decides what exists and how many tickets are left; the app only shows it."""

import re
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app import db
from app.catalogue import Camel

_HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
DEFAULT_COVER = "#7A4858"
SHOW_FOR_HOURS = 6  # an event stays on the Home screen until a few hours after it starts


class TicketOut(Camel):
    id: str
    name: str
    price: int  # naira
    left: int   # tickets still available (0 means sold out)


class EventOut(Camel):
    id: str
    title: str
    venue: str
    city: str
    starts_at: str
    about: str
    cover_colour: str
    image_url: str | None = None
    tickets: list[TicketOut] = []
    from_price: int | None = None  # the cheapest ticket that is not sold out


def when(value: str) -> datetime:
    """An ISO date-time from the database or the Atelier as a timezone-aware time (no zone means UTC)."""
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=422, detail="That date and time is not valid.")
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def clean_cover(value: str | None) -> str:
    colour = (value or DEFAULT_COVER).strip()
    if not _HEX.match(colour):
        raise HTTPException(status_code=422, detail="The cover colour must look like #7A4858.")
    return colour.upper()


def available() -> bool:
    return db.table_exists("events") and db.table_exists("event_tickets")


def _tickets_by_event(event_ids: list[str]) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {i: [] for i in event_ids}
    for t in db.select("event_tickets", {"select": "id,event_id,name,price,quantity,sold,position", "order": "position,name"}):
        if t["event_id"] in out:
            out[t["event_id"]].append(t)
    return out


def _shape(row: dict, tickets: list[dict]) -> EventOut:
    shaped = [TicketOut(id=t["id"], name=t["name"], price=t["price"], left=max(t["quantity"] - t["sold"], 0)) for t in tickets]
    open_prices = [t.price for t in shaped if t.left > 0]
    return EventOut(id=row["id"], title=row["title"], venue=row["venue"], city=row["city"], starts_at=row["starts_at"], about=row["about"],
                    cover_colour=row["cover_colour"], image_url=row.get("image_url"), tickets=shaped, from_price=min(open_prices) if open_prices else None)


COLUMNS = "id,title,venue,city,starts_at,about,cover_colour,image_url,published"


def list_public() -> list[EventOut]:
    """Events that are switched on and not long over, soonest first. Empty before migration 0010 is run."""
    if not available():
        return []
    cutoff = datetime.now(timezone.utc) - timedelta(hours=SHOW_FOR_HOURS)
    rows = [r for r in db.select("events", {"select": COLUMNS, "published": "eq.true"}) if when(r["starts_at"]) >= cutoff]
    rows.sort(key=lambda r: when(r["starts_at"]))
    by = _tickets_by_event([r["id"] for r in rows])
    return [_shape(r, by[r["id"]]) for r in rows]


def get_public(event_id: str) -> EventOut | None:
    return next((e for e in list_public() if e.id == event_id), None)
