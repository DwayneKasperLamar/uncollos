"""Creators: artists who sell or show their own art.

A person applies in the app; staff accept or decline (Atelier > Creators). An accepted creator adds pieces. Each piece comes with
proof that it is theirs (private files only staff open) and says whether the creator wants it SOLD or only SHOWN with their name.
Staff decide each piece: list it for sale, show it only, ask for more, or decline. The creator sets their own prices (one per size);
the server stores them as the picture's own price in the ordinary price list, so the shop works them out like every other price.

Nothing here decides what a creator earns. That is agreed with the creator in writing (see the Terms, clause 5) and recorded by staff
in the note that goes with the piece. Payouts are not built yet.
"""

import logging
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException

from app import catalogue, cloudinary_store, db, editions, photos
from app.catalogue import Camel

log = logging.getLogger("uncollos.creators")

ALBUM = "Artists"  # where creators' pieces live until staff move them
MAX_PROOFS, MAX_PROOF_BYTES = 5, 10 * 1024 * 1024
MAX_NAIRA = 100_000_000
PROOF_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf"}
STAGES = {"review", "more", "listed", "showcase", "declined", "withdrawn"}


def ready() -> bool:
    return db.table_exists("creators") and db.column_exists("artworks", "creator_id")


def need() -> None:
    if not ready():
        raise HTTPException(status_code=409, detail="Creators are not set up yet. The server sets them up when it starts: wait a minute and try again.")


def _words(text: str, limit: int) -> str:
    return " ".join((text or "").split())[:limit]


# ---- the creator

class CreatorOut(Camel):
    id: str
    artist_name: str
    bio: str = ""
    link: str = ""
    status: str
    decision_note: str = ""
    legal_name: str | None = None  # only the creator themself and staff are given this
    created_at: str | None = None


def out(row: dict, private: bool = False) -> CreatorOut:
    return CreatorOut(id=row["id"], artist_name=row["artist_name"], bio=row.get("bio") or "", link=row.get("link") or "", status=row["status"],
                      decision_note=row.get("decision_note") or "", legal_name=row.get("legal_name") if private else None, created_at=row.get("created_at"))


class Application(Camel):
    artist_name: str
    bio: str = ""
    link: str = ""
    legal_name: str
    accept_terms: bool = False


def apply(user_id: str, email: str | None, a: Application) -> dict:
    need()
    if not a.accept_terms:
        raise HTTPException(status_code=422, detail="Please accept the Terms of Use and Sale to apply.")
    row = {"artist_name": _words(a.artist_name, 60), "bio": (a.bio or "").strip()[:500], "link": _words(a.link, 200), "legal_name": _words(a.legal_name, 120)}
    if len(row["artist_name"]) < 2:
        raise HTTPException(status_code=422, detail="Enter the name you want shown on your pieces.")
    if len(row["legal_name"]) < 3:
        raise HTTPException(status_code=422, detail="Enter your full legal name. Only our staff see it.")
    existing = mine(user_id)
    if existing:
        if existing["status"] != "declined":
            raise HTTPException(status_code=409, detail="You have already applied. We will tell you what we decide.")
        return db.update("creators", {"user_id": f"eq.{user_id}"}, {**row, "status": "waiting", "decision_note": "", "decided_by": None, "decided_at": None, "email": email})[0]
    return db.insert("creators", {**row, "user_id": user_id, "email": email})


def mine(user_id: str) -> dict | None:
    if not ready():
        return None
    rows = db.select("creators", {"select": "*", "user_id": f"eq.{user_id}", "limit": "1"})
    return rows[0] if rows else None


def accepted(user_id: str) -> dict:
    row = mine(user_id)
    if not row or row["status"] != "accepted":
        raise HTTPException(status_code=403, detail="You can add pieces once Uncollos has accepted you as a creator.")
    return row


# ---- a creator's pieces

class PieceOut(Camel):
    id: str
    title: str
    image_url: str | None = None
    wants: str = "sell"  # what the creator asked for: "sell" or "show"
    stage: str = "review"  # review | more | listed | showcase | declined | withdrawn
    note: str = ""  # what staff wrote back
    priced: bool = False
    copies_sold: int = 0
    edition_size: int | None = None


def _piece_out(row: dict, priced: bool) -> PieceOut:
    return PieceOut(id=row["id"], title=row["title"], image_url=cloudinary_store.sized(row.get("image_url"), 480) or row.get("image_url"), wants=row.get("creator_wants") or "sell",
                    stage=row.get("creator_stage") or "review", note=row.get("creator_note") or "", priced=priced, copies_sold=row.get("copies_sold") or 0,
                    edition_size=row.get("edition_size"))


def _priced_ids(ids: list[str]) -> set[str]:
    if not ids:
        return set()
    rows = db.select("size_prices", {"select": "artwork_id", "artwork_id": f"in.({','.join(ids)})", "limit": "5000"})
    return {r["artwork_id"] for r in rows}


PIECE_COLUMNS = "id,title,image_url,status,kind,creator_id,creator_stage,creator_note,creator_wants,category_id,created_at,edition_size,copies_sold"


def pieces_of(creator_id: str) -> list[PieceOut]:
    rows = db.select("artworks", {"select": PIECE_COLUMNS, "creator_id": f"eq.{creator_id}", "order": "created_at.desc", "limit": "200"})
    priced = _priced_ids([r["id"] for r in rows])
    return [_piece_out(r, r["id"] in priced) for r in rows]


def _album_id() -> str:
    """The "Artists" album, made (unpublished) the first time a creator adds a piece. Staff publishing a piece publishes it."""
    rows = db.select("categories", {"select": "id", "name": f"eq.{ALBUM}", "limit": "1"})
    if rows:
        return rows[0]["id"]
    existing = db.select("categories", {"select": "sort_order", "order": "sort_order.desc", "limit": "1"})
    new = {"name": ALBUM, "sort_order": (existing[0]["sort_order"] + 1) if existing else 0}
    if db.column_exists("categories", "is_published"):
        new["is_published"] = False
    row = db.insert("categories", new)
    catalogue.clear_cache()
    return row["id"]


class Upload:
    """A file that came with the request, already read."""
    def __init__(self, name: str, content_type: str, data: bytes):
        self.name, self.content_type, self.data = name, content_type, data


def add_piece(creator: dict, art: Upload, title: str, wants: str, owner: bool, proofs: list[Upload]) -> PieceOut:
    need()
    if wants not in ("sell", "show"):
        raise HTTPException(status_code=422, detail="Choose whether to sell the piece or only show it.")
    if not owner:
        raise HTTPException(status_code=422, detail="Please confirm that you are the sole owner of this piece.")
    clean_title = _words(title, 80)
    if len(clean_title) < 2:
        raise HTTPException(status_code=422, detail="Give the piece a title.")
    if not proofs:
        raise HTTPException(status_code=422, detail="Add at least one document that shows the piece is yours.")
    if len(proofs) > MAX_PROOFS:
        raise HTTPException(status_code=422, detail=f"Send at most {MAX_PROOFS} documents.")
    for p in proofs:
        if p.content_type not in PROOF_TYPES:
            raise HTTPException(status_code=422, detail="Documents must be a picture (JPEG, PNG or WebP) or a PDF.")
        if not p.data or len(p.data) > MAX_PROOF_BYTES:
            raise HTTPException(status_code=422, detail=f"Each document must be under {MAX_PROOF_BYTES // (1024 * 1024)} MB.")
    try:
        cfg = catalogue.config()
        shapes = catalogue.print_shapes(cfg)
    except Exception:  # noqa: BLE001 - a piece can still be saved without print sizes
        shapes = []
    try:
        done = photos.process(art.data, shapes)
    except photos.PhotoError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    art_id = str(uuid.uuid4())
    album = _album_id()
    kept: list[tuple[str, bool]] = []  # what to tidy away if anything fails
    try:
        shown = cloudinary_store.upload(cloudinary_store.ARTWORKS, art_id, done.display, "image/jpeg")
        kept.append((shown["public_id"], False))
        original = cloudinary_store.upload(cloudinary_store.ORIGINALS, art_id, done.original, done.original_type, private=True)
        kept.append((original["public_id"], True))
        saved = []
        for p in proofs:
            ext = PROOF_TYPES[p.content_type]
            up = cloudinary_store.upload(cloudinary_store.PROOFS, uuid.uuid4().hex, p.data, p.content_type, private=True)
            kept.append((up["public_id"], True))
            saved.append({"creator_id": creator["id"], "artwork_id": art_id, "file_name": _words(p.name, 120), "public_id": up["public_id"], "ext": ext, "label": ""})
        row = db.insert("artworks", {
            "id": art_id, "title": clean_title, "category_id": album, "tags": [], "ratio_w": done.ratio[0], "ratio_h": done.ratio[1], "image_url": shown["url"],
            **{k: v for k, v in {"original_path": original["public_id"], "width_px": done.width_px, "height_px": done.height_px}.items() if db.column_exists("artworks", k)},
            "creator_name": creator["artist_name"], "status": "draft", "kind": "showcase" if wants == "show" else "print",
            "creator_id": creator["id"], "creator_stage": "review", "creator_wants": wants,
            **({"edition_size": editions.DEFAULT_SIZE} if db.column_exists("artworks", "edition_size") else {}),
        }, explain=True)
        for s in saved:
            db.insert("creator_proofs", s)
    except Exception:
        for public_id, private in kept:
            try:
                cloudinary_store.destroy(public_id, private=private)
            except Exception:  # noqa: BLE001
                log.warning("could not tidy %s", public_id)
        raise
    log.info("creator %s added piece %s", creator["id"], art_id)
    return _piece_out(row, False)


def own_piece(creator: dict, piece_id: str) -> dict:
    try:
        uuid.UUID(piece_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    rows = db.select("artworks", {"select": PIECE_COLUMNS, "id": f"eq.{piece_id}", "creator_id": f"eq.{creator['id']}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


def withdraw(creator: dict, piece_id: str) -> PieceOut:
    """The creator takes a piece off sale and off view. Orders already paid for are still made."""
    row = own_piece(creator, piece_id)
    updated = db.update("artworks", {"id": f"eq.{row['id']}"}, {"status": "draft", "creator_stage": "withdrawn"})
    catalogue.clear_cache()
    return _piece_out(updated[0] if updated else {**row, "creator_stage": "withdrawn"}, row["id"] in _priced_ids([row["id"]]))


# ---- prices the creator sets

class SizePrice(Camel):
    size_id: str
    label: str
    amount: int | None = None


class PriceCell(Camel):
    size_id: str
    amount: int | None = None  # None: not sold in this size


def _sizes() -> list:
    cfg = catalogue.config()
    return sorted([s for s in cfg.all_sizes if s.published], key=lambda s: (s.width_in, s.height_in))


def prices_of(creator: dict, piece_id: str) -> list[SizePrice]:
    row = own_piece(creator, piece_id)
    have = {r["size_id"]: r["amount"] for r in db.select("size_prices", {"select": "size_id,amount", "artwork_id": f"eq.{row['id']}", "framed": "eq.false", "plain": "eq.false", "limit": "200"})}
    return [SizePrice(size_id=s.id, label=s.label, amount=have.get(s.id)) for s in _sizes()]


def set_prices(creator: dict, piece_id: str, cells: list[PriceCell]) -> list[SizePrice]:
    row = own_piece(creator, piece_id)
    if (row.get("creator_wants") or "sell") != "sell" or row.get("kind") == "showcase":
        raise HTTPException(status_code=409, detail="This piece is only shown, so it has no price.")
    if row.get("creator_stage") in ("declined", "withdrawn"):
        raise HTTPException(status_code=409, detail="This piece is no longer on offer.")
    known = {s.id for s in _sizes()}
    for c in cells:
        if c.size_id not in known:
            raise HTTPException(status_code=422, detail="That size does not exist.")
        if c.amount is not None and not 1 <= c.amount <= MAX_NAIRA:
            raise HTTPException(status_code=422, detail="Enter a price in whole naira, above zero.")
    for c in cells:
        for plain in (False, True):  # the print the app frames, and the print with no frame: the creator's price for the picture is the same
            where = {"size_id": f"eq.{c.size_id}", "framed": "eq.false", "plain": f"eq.{'true' if plain else 'false'}", "artwork_id": f"eq.{row['id']}", "category_id": "is.null"}
            found = db.select("size_prices", {"select": "id", **where, "limit": "1"})
            if c.amount is None:
                if found:
                    db.delete("size_prices", {"id": f"eq.{found[0]['id']}"})
            elif found:
                db.update("size_prices", {"id": f"eq.{found[0]['id']}"}, {"amount": c.amount})
            else:
                db.insert("size_prices", {"size_id": c.size_id, "framed": False, "plain": plain, "category_id": None, "artwork_id": row["id"], "amount": c.amount})
    catalogue.clear_cache()
    return prices_of(creator, piece_id)


# ---- the public artist page

class ArtistPiece(Camel):
    id: str
    title: str
    image_url: str | None = None
    thumb_url: str | None = None
    for_sale: bool = False


class ArtistPage(Camel):
    id: str
    artist_name: str
    bio: str = ""
    link: str = ""
    pieces: list[ArtistPiece] = []


def page_of(creator_id: str) -> ArtistPage:
    if not ready():
        raise HTTPException(status_code=404, detail="Not found")
    try:
        uuid.UUID(creator_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    rows = db.select("creators", {"select": "id,artist_name,bio,link,status", "id": f"eq.{creator_id}", "limit": "1"})
    if not rows or rows[0]["status"] != "accepted":
        raise HTTPException(status_code=404, detail="Not found")
    c = rows[0]
    shown = {cat["id"] for cat in catalogue.config().categories if cat.get("is_published", True)}
    arts = db.select("artworks", {"select": PIECE_COLUMNS, "creator_id": f"eq.{creator_id}", "status": "eq.live", "kind": "in.(print,showcase)", "order": "created_at.desc", "limit": "200"})
    pieces = [ArtistPiece(id=a["id"], title=a["title"], image_url=a.get("image_url"), thumb_url=cloudinary_store.sized(a.get("image_url"), 480), for_sale=a.get("kind") == "print")
              for a in arts if a["category_id"] in shown]
    return ArtistPage(id=c["id"], artist_name=c["artist_name"], bio=c.get("bio") or "", link=c.get("link") or "", pieces=pieces)


# ---- terms

TERMS_VERSION = 1  # raise by one whenever the Terms change in a way that matters; the app then asks everyone to accept again (app: src/lib/terms.ts)


def accept_terms(user_id: str, version: int) -> None:
    if not db.table_exists("terms_acceptances"):
        return  # not set up yet: the app keeps the acceptance on the phone and tries again next time
    if version < 1 or version > TERMS_VERSION:
        raise HTTPException(status_code=422, detail="That version of the Terms does not exist.")
    if db.select("terms_acceptances", {"select": "id", "user_id": f"eq.{user_id}", "version": f"eq.{version}", "limit": "1"}):
        return
    db.insert("terms_acceptances", {"user_id": user_id, "version": version, "accepted_at": datetime.now(timezone.utc).isoformat()})
