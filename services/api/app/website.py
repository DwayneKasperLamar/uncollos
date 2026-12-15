"""The website on uncollos.site: the words and pictures staff choose in the Atelier, turned into one public page of data.

Nothing here carries a price. Pictures go out as small copies only. Only the albums staff list are shown, so art that
should not be on a public web page stays off it unless someone puts its album there.

The choices live in one app_settings row (the table from migration 0006). Without the row, the defaults below are used.
"""

import threading
import time
from datetime import datetime, timezone
from uuid import UUID

from pydantic import Field

from app import catalogue, cloudinary_store, db, events, feed
from app.catalogue import Camel

SETTINGS_KEY = "website"
CACHE_SECONDS = 60
MAX_ALBUMS, MAX_PER_ALBUM, MAX_SHELF, MAX_STRIP = 6, 14, 9, 10
SMALL, LARGE = 640, 900  # the widest copies the website is ever given


class Step(Camel):
    title: str = Field(default="", max_length=80)
    text: str = Field(default="", max_length=400)


class Answer(Camel):
    question: str = Field(default="", max_length=120)
    answer: str = Field(default="", max_length=500)


class WebsiteSettings(Camel):
    hero_art: str = "31f37a87-71d8-4da0-a3a2-c1b2339c8398"
    hero_moulding: bool = True  # lift the art out of the frame in its picture and put it in a 3D moulding
    hero_style: str = Field(default="classic", max_length=40)
    hero_colour: str = Field(default="black", max_length=40)
    hero_line: str = Field(default="Numbered, framed art. When every copy is sold, it is gone.", max_length=200)
    shelf_art: list[str] = Field(default=[
        "44bf16c2-b300-44f4-99f5-f34463fad45f", "485fd0f0-727f-4abf-9aa8-6ebe20a3e94d", "d6d91a82-35f8-46a6-9a01-fd377f0ce7a9",
        "7ba3dec5-350a-40a7-8166-d518f050a25e", "31f37a87-71d8-4da0-a3a2-c1b2339c8398", "11a1708c-f6bf-4c63-8fc1-d4b5767c4d0e",
        "d019a40d-135e-444a-a52f-40d7c195630f", "26f1edc5-a6af-4d99-8514-49b82bb55497", "17ef771c-c69c-43e0-b11c-02415477e8f5",
    ], max_length=MAX_SHELF)
    albums: list[str] = Field(default=["Gospel Collection", "Unsullied"], max_length=MAX_ALBUMS)  # the first is the one shown first
    hidden_art: list[str] = Field(default=[], max_length=500)
    ticker: list[str] = Field(default=["Unsullied", "Gospel Collection", "Furniture", "Events", "Partner shops"], max_length=12)
    strip_words: list[str] = Field(default=["Numbered.", "Framed.", "Yours."], max_length=4)
    strip_art: list[str] = Field(default=[
        "2f914a7e-09b5-4e0f-bd9b-3303c4184230", "d7c83786-8186-4dd7-b487-98f896bd85a2", "75ed6508-a998-4a92-8346-cf6e8b9a692a",
        "0788fe77-85cf-4fe8-8d3c-e7919bf656ae", "8e3a3720-2181-4c6d-80fa-20efd8313c53", "f2de5827-87b6-4744-8545-444d44e8e227",
        "7abfc1af-d395-4eea-8946-bb40e1652a86",
    ], max_length=MAX_STRIP)
    print_art: str = "31f37a87-71d8-4da0-a3a2-c1b2339c8398"  # the picture used to show frame styles and colours
    steps: list[Step] = Field(default=[
        Step(title="Browse by album, save what you like", text="Turn a piece around in 3D before you decide. Each one says how many copies are left, and a numbered copy is only ever sold once."),
        Step(title="Choose the size and the frame", text="Many pieces come already framed. A print sold without a frame can take any style and colour here. The price you see before paying includes delivery, and you pay by card or bank transfer through Paystack."),
        Step(title="A rider brings it to your door", text="Goyar delivers across Nigeria. The app shows how long it takes to your area before you pay, and gives you a delivery code. Share it only with the rider when they are with you."),
        Step(title="Scan it to see it is real", text="Every numbered copy has a QR code. Anyone can scan it to see the piece, the copy number and the date it sold. Your name shows only if you switch that on."),
    ], max_length=4)
    shops_title: str = Field(default="See it in a shop near you", max_length=80)
    shops_text: str = Field(default="Partner shops hold real copies. The app shows you the ones close by, and you can tell a shop you are on your way. Have a shop? Apply to be a partner from the app.", max_length=400)
    events_title: str = Field(default="What's on", max_length=80)
    end_title: str = Field(default="Shh. It's almost here.", max_length=80)
    sentence: list[Step] = Field(default=[  # the big line that slides past: each part has a few words under it
        Step(title="Pick it,", text="Look through the albums and turn a piece round in 3D."),
        Step(title="frame it,", text="Choose a piece already framed, or choose the frame for a print."),
        Step(title="number it,", text="Your copy has its own number and a QR code to prove it."),
        Step(title="hang it.", text="A rider brings it to your door."),
    ], max_length=5)
    does: list[str] = Field(default=["Framed art", "Numbered copies", "Events", "Partner shops", "Furniture", "Delivery", "Albums", "3D preview"], max_length=14)
    ring_album: str = Field(default="Unsullied", max_length=80)  # the album that circles round on the front page
    how_intro: str = Field(default="Uncollos makes numbered, framed art. Each piece has only so many copies. Pick one, choose how it looks, and a rider brings it to your wall. Scan it any time to see it is real.", max_length=400)
    chat_hello: str = Field(default="Hello. Tap a question, or write to us.", max_length=160)
    faq: list[Answer] = Field(default=[
        Answer(question="How do I buy?", answer="In the Uncollos app. It is coming soon to Android and iPhone."),
        Answer(question="What does numbered mean?", answer="Each piece is made in a limited number of copies. When every copy is sold, it is not sold again."),
        Answer(question="Can I choose the frame?", answer="Many pieces come already framed. A print sold without a frame can take any style and colour."),
        Answer(question="How do I pay?", answer="By card or bank transfer through Paystack. The total you see before paying includes delivery."),
        Answer(question="How long does delivery take?", answer="Goyar delivers across Nigeria. The app shows how long it takes to your area before you pay."),
        Answer(question="How do I know mine is real?", answer="Every numbered copy has a QR code. Anyone can scan it to see the piece and the copy number."),
        Answer(question="Can my shop sell your art?", answer="Yes, partner shops can. Apply from the app."),
    ], max_length=12)


class Piece(Camel):
    id: str
    title: str
    album: str
    image: str
    large: str
    framed: bool


class SiteAlbum(Camel):
    name: str
    count: int
    pieces: list[Piece]


class SiteEvent(Camel):
    id: str
    title: str
    venue: str
    city: str
    starts_at: str
    about: str
    colour: str
    image: str | None = None


class SiteArea(Camel):
    name: str
    how_long: str  # the fee is left out: the website shows no prices


class SitePage(Camel):
    words: WebsiteSettings
    hero: Piece | None = None
    print_piece: Piece | None = None
    shelf: list[Piece] = []
    strip: list[Piece] = []
    albums: list[SiteAlbum] = []
    events: list[SiteEvent] = []
    areas: list[SiteArea] = []
    colours: list[dict] = []
    styles: list[dict] = []


_lock = threading.Lock()
_cached: tuple[float, SitePage] | None = None


def clear_cache() -> None:
    global _cached
    with _lock:
        _cached = None


def saved() -> WebsiteSettings:
    if not db.table_exists("app_settings"):
        return WebsiteSettings()
    rows = db.select("app_settings", {"select": "value", "key": f"eq.{SETTINGS_KEY}", "limit": "1"})
    value = rows[0]["value"] if rows else None
    if not isinstance(value, dict):
        return WebsiteSettings()
    try:
        return WebsiteSettings.model_validate(value)
    except ValueError:  # a row from an older shape: the site keeps working on the defaults
        return WebsiteSettings()


def _ids(values: list[str]) -> list[str]:
    out = []
    for value in values:
        try:
            out.append(str(UUID(value.strip())))
        except ValueError:
            continue
    return list(dict.fromkeys(out))


def clean(new: WebsiteSettings) -> WebsiteSettings:
    def words(values: list[str], length: int) -> list[str]:
        return [v for v in (" ".join(x.split())[:length] for x in values) if v]

    return new.model_copy(update={
        "shelf_art": _ids(new.shelf_art), "strip_art": _ids(new.strip_art), "hidden_art": _ids(new.hidden_art),
        "hero_art": next(iter(_ids([new.hero_art])), ""), "print_art": next(iter(_ids([new.print_art])), ""),
        "albums": list(dict.fromkeys(words(new.albums, 80))), "ticker": words(new.ticker, 40), "strip_words": words(new.strip_words, 30),
        "does": words(new.does, 30), "sentence": [x for x in new.sentence if x.title.strip()],
        "faq": [x for x in new.faq if x.question.strip() and x.answer.strip()],
    })


def save(new: WebsiteSettings) -> WebsiteSettings:
    kept = clean(new)
    db.upsert("app_settings", {"key": SETTINGS_KEY, "value": kept.model_dump(by_alias=True), "updated_at": datetime.now(timezone.utc).isoformat()}, "key")
    clear_cache()
    return kept


def _piece(row: dict, album: str) -> Piece:
    framed = bool(row.get("is_framed"))
    return Piece(id=row["id"], title=row["title"], album=album, framed=framed,
                 image=cloudinary_store.sized(row["image_url"], SMALL, trim=framed),
                 large=cloudinary_store.sized(row["image_url"], LARGE, trim=framed))


def _build() -> SitePage:
    words = saved()
    shelves = feed.shelves()
    names = {category_id: album.name for category_id, album in shelves.albums.items()}  # published albums with something for sale
    hidden = set(words.hidden_art)
    rows = [r for r in shelves.rows if r.get("image_url") and r["category_id"] in names and r["id"] not in hidden]
    by_id = {r["id"]: r for r in rows}

    albums = []
    for name in words.albums:
        mine = [r for r in rows if names[r["category_id"]].lower() == name.lower()]  # newest first
        if mine:
            label = names[mine[0]["category_id"]]
            albums.append(SiteAlbum(name=label, count=len(mine), pieces=[_piece(r, label) for r in mine[:MAX_PER_ALBUM]]))
    fallback = [p for a in albums for p in a.pieces]

    def chosen(ids: list[str]) -> list[Piece]:
        return [_piece(by_id[i], names[by_id[i]["category_id"]]) for i in ids if i in by_id]

    def one(art_id: str) -> Piece | None:
        return next(iter(chosen([art_id])), fallback[0] if fallback else None)

    frames = catalogue.list_frames()
    return SitePage(
        words=words, hero=one(words.hero_art), print_piece=one(words.print_art),
        shelf=chosen(words.shelf_art) or fallback[:MAX_SHELF], strip=chosen(words.strip_art) or fallback[:MAX_STRIP],
        albums=albums,
        events=[SiteEvent(id=e.id, title=e.title, venue=e.venue, city=e.city, starts_at=e.starts_at, about=e.about, colour=e.cover_colour,
                          image=cloudinary_store.sized(e.image_url, SMALL) if e.image_url else None) for e in events.list_public()[:8]],
        areas=[SiteArea(name=a.name, how_long=a.how_long) for a in catalogue.list_shipping()],
        colours=[c.model_dump() for c in frames.colours], styles=[s.model_dump() for s in frames.styles],
    )


def page() -> SitePage:
    global _cached
    with _lock:
        if _cached and time.monotonic() - _cached[0] < CACHE_SECONDS:
            return _cached[1]
    fresh = _build()
    with _lock:
        _cached = (time.monotonic(), fresh)
    return fresh
