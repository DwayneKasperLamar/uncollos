"""How Home looks: one of ten templates, chosen in the Atelier. Staff pick one, let them take turns (a new one each day, or a
different one each time the app opens), or let the clock and the calendar choose (drawing 2026-12-26): a season wins over the
weekend, the weekend wins over the hour, and the hour wins over the look picked as "otherwise".

Classic is staff's blocks (or the automatic Home); the other looks draw their own top part from the feed, then staff's blocks.
Kept in one app_settings row; without it Home is the Classic look. Times are Lagos time (UTC+1, no summer time)."""

import re
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import HTTPException
from pydantic import Field

from app import db
from app.catalogue import Camel

SETTINGS_KEY = "home_look"
LAGOS = timezone(timedelta(hours=1))
Template = Literal["classic", "cards", "mosaic", "spotlight", "gallery", "ribbon", "magazine", "night", "festive", "bento"]
TEMPLATES: dict[str, str] = {
    "classic": "Classic: the room photos up top, then rows",
    "cards": "Cards: big flat colour cards stacked one under another",
    "mosaic": "Mosaic: a two-column wall of pictures, stacks and notes",
    "spotlight": "Spotlight: one large card at a time that you swipe, on a dark glass page",
    "gallery": "Gallery wall: a painted wall with pieces hung salon-style",
    "ribbon": "Ribbon: pieces ride a band that never stops",
    "magazine": "Magazine: a cover with one piece, a big headline and the story of the week",
    "night": "Night: a dark room, spotlights on three pieces",
    "festive": "Festive: string lights and wrapped albums, for a season",
    "bento": "Bento: tiles of different sizes, a bit of everything",
}
# Phones from before the ten looks know only the first four: they are sent the nearest of those.
OLD_LOOKS = ("classic", "cards", "mosaic", "spotlight")
NEAREST_OLD = {"gallery": "mosaic", "ribbon": "spotlight", "magazine": "cards", "night": "spotlight", "festive": "cards", "bento": "mosaic"}
DAY = re.compile(r"^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$")  # MM-DD
Tone = Literal["red", "coral", "green", "yellow", "blue"]


class HourRule(Camel):
    starts: int = Field(0, ge=0, le=23)  # from this hour
    ends: int = Field(24, ge=1, le=24)  # up to (not including) this hour
    template: Template = "classic"
    on: bool = True


class SeasonRule(Camel):
    name: str = Field("", max_length=40)
    starts: str = "12-01"  # MM-DD, Lagos date
    ends: str = "12-31"  # MM-DD, the last day it shows; before `starts` means it runs over New Year
    template: Template = "festive"
    words: str = Field("", max_length=60)  # the headline the Festive look shows
    tone: Tone = "red"  # the Festive look's colour
    on: bool = True


def _hours() -> list[HourRule]:
    return [HourRule(starts=0, ends=6, template="night"), HourRule(starts=6, ends=12, template="gallery"),
            HourRule(starts=12, ends=16, template="cards"), HourRule(starts=16, ends=19, template="mosaic"),
            HourRule(starts=19, ends=24, template="night")]


def _seasons() -> list[SeasonRule]:
    return [SeasonRule(name="Love", starts="02-01", ends="02-14", template="festive", words="Love on the walls", tone="coral"),
            SeasonRule(name="Independence Day", starts="10-01", ends="10-01", template="festive", words="Happy Independence Day", tone="green"),
            SeasonRule(name="December", starts="12-01", ends="12-31", template="festive", words="Detty December picks", tone="red")]


class HomeLook(Camel):
    mode: Literal["fixed", "daily", "each_open", "schedule"] = "fixed"
    template: Template = "classic"  # used when mode is fixed, and as "otherwise" when the schedule has no rule for now
    turns: list[Template] = Field(default_factory=lambda: ["classic", "cards", "mosaic"])  # the ones that take turns
    hours: list[HourRule] = Field(default_factory=_hours, max_length=12)
    weekend: Template | Literal[""] = "magazine"  # Saturday and Sunday, from weekend_starts to weekend_ends; "" for none
    weekend_starts: int = Field(8, ge=0, le=23)
    weekend_ends: int = Field(20, ge=1, le=24)
    seasons: list[SeasonRule] = Field(default_factory=_seasons, max_length=20)


class LookForApp(Camel):
    template: Template = "classic"  # what to show now
    each_open: list[Template] = []  # when set, the phone picks one of these each time the app opens
    words: str = ""  # a season's headline, for the Festive look
    tone: Tone = "red"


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
    if look.mode in ("daily", "each_open") and len(turns) < 2:
        raise HTTPException(422, "Pick at least two templates to take turns.")
    for rule in look.hours:
        if rule.ends <= rule.starts:
            raise HTTPException(422, f"An hour rule must end after it starts ({rule.starts}:00 to {rule.ends}:00).")
    seasons = []
    for rule in look.seasons:
        if not DAY.match(rule.starts) or not DAY.match(rule.ends):
            raise HTTPException(422, f"Write the dates of {rule.name or 'a season'} as month-day, like 12-01.")
        seasons.append(rule.model_copy(update={"name": " ".join(rule.name.split()) or "[Season]", "words": " ".join(rule.words.split())}))
    if look.weekend and look.weekend_ends <= look.weekend_starts:
        raise HTTPException(422, "The weekend look must end after it starts.")
    kept = look.model_copy(update={"turns": turns or ["classic"], "seasons": seasons})
    db.upsert("app_settings", {"key": SETTINGS_KEY, "value": kept.model_dump(by_alias=True), "updated_at": datetime.now(timezone.utc).isoformat()}, "key")
    return kept


def _in_season(rule: SeasonRule, today: str) -> bool:
    if rule.starts <= rule.ends:
        return rule.starts <= today <= rule.ends
    return today >= rule.starts or today <= rule.ends  # runs over New Year, e.g. 12-20 to 01-05


def scheduled(look: HomeLook, now: datetime) -> LookForApp:
    """What the clock and the calendar choose for this moment (Lagos time)."""
    here = now.astimezone(LAGOS)
    today = here.strftime("%m-%d")
    for rule in look.seasons:
        if rule.on and _in_season(rule, today):
            return LookForApp(template=rule.template, words=rule.words, tone=rule.tone)
    if look.weekend and here.weekday() >= 5 and look.weekend_starts <= here.hour < look.weekend_ends:
        return LookForApp(template=look.weekend)
    for rule in look.hours:
        if rule.on and rule.starts <= here.hour < rule.ends:
            return LookForApp(template=rule.template)
    return LookForApp(template=look.template)


def for_app(now: datetime | None = None, knows_all: bool = True) -> LookForApp:
    """What the phone shows. `knows_all` is False for phones from before the ten looks: they get the nearest of their four."""
    look, now = load(), now or datetime.now(timezone.utc)
    if look.mode == "fixed":
        out = LookForApp(template=look.template)
    elif look.mode == "schedule":
        out = scheduled(look, now)
    else:
        today = look.turns[now.astimezone(LAGOS).toordinal() % len(look.turns)]
        out = LookForApp(template=today, each_open=list(look.turns) if look.mode == "each_open" else [])
    if not knows_all:
        def old(t: str) -> str:
            return t if t in OLD_LOOKS else NEAREST_OLD[t]
        out = LookForApp(template=old(out.template), each_open=list(dict.fromkeys(old(t) for t in out.each_open)))
    return out
