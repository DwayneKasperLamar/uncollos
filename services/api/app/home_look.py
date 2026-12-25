"""How Home looks: one of a few templates, chosen in the Atelier. Staff pick one, or let them take turns (a new one each day, or a
different one each time the app opens). Classic is staff's blocks (or the automatic Home); the other looks draw their own top
part from the feed, then staff's blocks.

Kept in one app_settings row; without it Home is the Classic look."""

from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException
from pydantic import Field

from app import db
from app.catalogue import Camel

SETTINGS_KEY = "home_look"
Template = Literal["classic", "cards", "mosaic", "spotlight"]
TEMPLATES: dict[str, str] = {
    "classic": "Classic: the room photos up top, then rows",
    "cards": "Cards: big flat colour cards stacked one under another",
    "mosaic": "Mosaic: a two-column wall of pictures, stacks and notes",
    "spotlight": "Spotlight: one large card at a time that you swipe, on a dark glass page",
}


class HomeLook(Camel):
    mode: Literal["fixed", "daily", "each_open"] = "fixed"
    template: Template = "classic"  # used when mode is fixed
    turns: list[Template] = Field(default_factory=lambda: ["classic", "cards", "mosaic"])  # the ones that take turns


class LookForApp(Camel):
    template: Template = "classic"  # what to show now
    each_open: list[Template] = []  # when set, the phone picks one of these each time the app opens


def load() -> HomeLook:
    if not db.table_exists("app_settings"):
        return HomeLook()
    rows = db.select("app_settings", {"select": "value", "key": f"eq.{SETTINGS_KEY}", "limit": "1"})
    try:
        return HomeLook(**(rows[0]["value"] or {})) if rows else HomeLook()
    except ValueError:
        return HomeLook()


def save(look: HomeLook) -> HomeLook:
    if not db.table_exists("app_settings"):
        raise HTTPException(409, "Settings are being set up: reload in a minute.")
    turns = list(dict.fromkeys(look.turns))
    if look.mode != "fixed" and len(turns) < 2:
        raise HTTPException(422, "Pick at least two templates to take turns.")
    kept = HomeLook(mode=look.mode, template=look.template, turns=turns or ["classic"])
    db.upsert("app_settings", {"key": SETTINGS_KEY, "value": kept.model_dump(by_alias=True), "updated_at": datetime.now(timezone.utc).isoformat()}, "key")
    return kept


def for_app(now: datetime | None = None) -> LookForApp:
    look = load()
    if look.mode == "fixed":
        return LookForApp(template=look.template)
    day = (now or datetime.now(timezone.utc)).toordinal()
    today = look.turns[day % len(look.turns)]
    return LookForApp(template=today, each_open=list(look.turns) if look.mode == "each_open" else [])
