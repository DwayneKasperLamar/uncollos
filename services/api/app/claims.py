"""Claims: someone says a picture in the shop is theirs, and reports.

Most pictures in the shop are found online and only framed by Uncollos (see the Terms, clauses 5.4 and 5.4A). A person who made one
may claim it in the app, with documents that show it is theirs. Staff read the documents (private files, short-lived links) and decide.
An accepted claim marks the piece "Owner verified". After that Uncollos contacts the claimant and they agree, in writing, what happens:
credit only, shown not sold, withdrawn, a royalty, or a mix. A super admin records that outcome and the agreed words in the Atelier.

This module never stores or shows an amount or a percentage to the app. What a claimant is paid is agreed with them and kept in
`agreed_terms`, which only staff read. The app shows the claimant the status, the outcome in plain words and a note from staff.

A report is the plain "this should not be here" button: a rights complaint, nudity that is not artistic, anything else. Staff hide the
piece or dismiss the report."""

import logging
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException

from app import catalogue, cloudinary_store, db, mailer, notices
from app.catalogue import Camel
from app.creators import MAX_PROOF_BYTES, MAX_PROOFS, PROOF_TYPES, Upload, _words

log = logging.getLogger("uncollos.claims")

TEAM_ADDRESS = "content@uncollos.site"  # where rights questions go (Terms, clause 5.4A)
LIVE = ("review", "more", "accepted", "agreed", "disputed")  # a claim that still counts: every state but declined
MAX_LIVE_CLAIMS = 10  # one person may hold this many open claims, so nobody can claim the whole shop
MAX_OPEN_REPORTS = 20
OUTCOMES = {"credit", "show", "withdraw", "royalty", "mix"}
REASONS = {"mine", "rights", "nudity", "other"}
OUTCOME_WORDS = {
    "credit": "Your name is shown with the piece.",
    "show": "The piece is shown with your name and not sold.",
    "withdraw": "The piece was taken out of the shop.",
    "royalty": "A royalty was agreed with you. We have it in writing.",
    "mix": "A mix of these was agreed with you. We have it in writing.",
}
STATUS_WORDS = {"review": "In review", "more": "We need a little more", "accepted": "Accepted: we will contact you", "agreed": "Agreed", "declined": "Not accepted", "disputed": "Someone else also claimed this piece"}


def ready() -> bool:
    return db.table_exists("claims") and db.column_exists("artworks", "owner_verified")


def need() -> None:
    if not ready():
        raise HTTPException(status_code=409, detail="Claims are not set up yet. The server sets them up when it starts: wait a minute and try again.")


def _uuid(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _tell_team(subject: str, text: str) -> None:
    """A phone alert for the team and an email to the rights address. Neither may stop the person's request."""
    try:
        notices.push_staff(subject, text[:140], {"kind": "claims"})
    except Exception:  # noqa: BLE001
        log.warning("could not alert the team")
    try:
        mailer.send(TEAM_ADDRESS, subject, f"{text}\n\nOpen the Atelier, under Claims.")
    except Exception:  # noqa: BLE001
        log.warning("could not email the team")


# ---- a piece, as claims see it

PIECE_COLUMNS = "id,title,image_url,status,kind,creator_id,creator_name,owner_verified"


def piece(piece_id: str) -> dict:
    rows = db.select("artworks", {"select": PIECE_COLUMNS, "id": f"eq.{_uuid(piece_id)}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


# ---- what the claimant sees

class ClaimOut(Camel):
    id: str
    piece_id: str
    piece_title: str = ""
    image_url: str | None = None
    status: str
    status_words: str = ""
    outcome: str | None = None
    outcome_words: str = ""
    note: str = ""  # a note from staff to the claimant; never an amount
    credit_name: str = ""
    created_at: str | None = None


def _out(row: dict, art: dict | None) -> ClaimOut:
    art = art or {}
    status = row["status"]
    outcome = row.get("outcome") if status == "agreed" else None
    return ClaimOut(id=row["id"], piece_id=row["artwork_id"], piece_title=art.get("title", ""), image_url=cloudinary_store.sized(art.get("image_url"), 480) or art.get("image_url"),
                    status=status, status_words=STATUS_WORDS.get(status, status), outcome=outcome, outcome_words=OUTCOME_WORDS.get(outcome or "", ""),
                    note=row.get("note") or "", credit_name=row.get("credit_name") or "", created_at=row.get("created_at"))


def mine(user_id: str) -> list[ClaimOut]:
    if not ready():
        return []
    rows = db.select("claims", {"select": "*", "user_id": f"eq.{user_id}", "order": "created_at.desc", "limit": "100"})
    if not rows:
        return []
    arts = {a["id"]: a for a in db.select("artworks", {"select": "id,title,image_url", "id": f"in.({','.join(r['artwork_id'] for r in rows)})", "limit": "100"})}
    return [_out(r, arts.get(r["artwork_id"])) for r in rows]


class Claimable(Camel):
    """What the claim screen needs to know about a piece before the person starts."""
    can_claim: bool
    why_not: str = ""
    mine: ClaimOut | None = None


def claimable(user_id: str, piece_id: str) -> Claimable:
    if not ready():
        return Claimable(can_claim=False, why_not="Claims open soon.")
    art = piece(piece_id)
    if art["status"] != "live":
        raise HTTPException(status_code=404, detail="Not found")
    if art.get("creator_id"):
        return Claimable(can_claim=False, why_not="This piece was added by an artist on Uncollos. If you think it is yours, use Report this piece.")
    if art.get("owner_verified"):
        return Claimable(can_claim=False, why_not="The owner of this piece has been verified. If you think that is wrong, use Report this piece.")
    have = db.select("claims", {"select": "*", "artwork_id": f"eq.{art['id']}", "user_id": f"eq.{user_id}", "status": f"in.({','.join(LIVE)})", "limit": "1"})
    if have:
        return Claimable(can_claim=False, why_not="You have already claimed this piece. We will tell you what we decide.", mine=_out(have[0], art))
    return Claimable(can_claim=True)


def submit(user_id: str, email: str | None, piece_id: str, legal_name: str, credit_name: str, phone: str, statement: str, owner: bool, proofs: list[Upload]) -> ClaimOut:
    need()
    if not owner:
        raise HTTPException(status_code=422, detail="Please confirm that you are the sole owner of this piece.")
    legal, credit = _words(legal_name, 120), _words(credit_name, 80)
    if len(legal) < 3:
        raise HTTPException(status_code=422, detail="Enter your full legal name. Only our staff see it.")
    text = (statement or "").strip()[:1500]
    if len(text) < 10:
        raise HTTPException(status_code=422, detail="Tell us in a few words how the piece is yours.")
    if not proofs:
        raise HTTPException(status_code=422, detail="Add at least one document that shows the piece is yours.")
    if len(proofs) > MAX_PROOFS:
        raise HTTPException(status_code=422, detail=f"Send at most {MAX_PROOFS} documents.")
    for p in proofs:
        if p.content_type not in PROOF_TYPES:
            raise HTTPException(status_code=422, detail="Documents must be a picture (JPEG, PNG or WebP) or a PDF.")
        if not p.data or len(p.data) > MAX_PROOF_BYTES:
            raise HTTPException(status_code=422, detail=f"Each document must be under {MAX_PROOF_BYTES // (1024 * 1024)} MB.")
    can = claimable(user_id, piece_id)
    if not can.can_claim:
        raise HTTPException(status_code=409, detail=can.why_not)
    art = piece(piece_id)
    held = db.select("claims", {"select": "id", "user_id": f"eq.{user_id}", "status": "in.(review,more,accepted,disputed)", "limit": str(MAX_LIVE_CLAIMS + 1)})
    if len(held) >= MAX_LIVE_CLAIMS:
        raise HTTPException(status_code=429, detail="You have several claims waiting. We will answer them before you add more.")

    claim_id = str(uuid.uuid4())
    kept: list[str] = []
    try:
        saved = []
        for p in proofs:
            up = cloudinary_store.upload(cloudinary_store.PROOFS, uuid.uuid4().hex, p.data, p.content_type, private=True)
            kept.append(up["public_id"])
            saved.append({"claim_id": claim_id, "file_name": _words(p.name, 120), "public_id": up["public_id"], "ext": PROOF_TYPES[p.content_type]})
        others = db.select("claims", {"select": "id,user_id,status", "artwork_id": f"eq.{art['id']}", "status": f"in.({','.join(LIVE)})", "limit": "50"})
        row = db.insert("claims", {"id": claim_id, "artwork_id": art["id"], "user_id": user_id, "legal_name": legal, "credit_name": credit, "phone": _words(phone, 40), "email": email,
                                   "statement": text, "status": "disputed" if others else "review"}, explain=True)
        for s in saved:
            db.insert("claim_proofs", s)
    except Exception:
        for public_id in kept:
            try:
                cloudinary_store.destroy(public_id, private=True)
            except Exception:  # noqa: BLE001
                log.warning("could not tidy %s", public_id)
        raise
    if others:  # two people say it is theirs: staff settle it, and every claimant is told only that more than one claim exists
        for o in others:
            if o["status"] in ("review", "more"):
                db.update("claims", {"id": f"eq.{o['id']}"}, {"status": "disputed"})
        for o in others:
            notices.tell(o["user_id"], "claim", "Another claim on your piece", f"Someone else has also claimed “{art['title']}”. We will look at both and contact each of you.")
    _tell_team("New claim on a piece", f"Someone claims “{art['title']}”." + (" It is disputed: another claim exists." if others else ""))
    log.info("claim %s on %s", claim_id, art["id"])
    return _out(row, art)


# ---- reports

class ReportIn(Camel):
    reason: str
    details: str = ""


def report(user_id: str, piece_id: str, reason: str, details: str) -> dict:
    need()
    if not db.table_exists("piece_reports"):
        raise HTTPException(status_code=409, detail="Reports are not set up yet. Try again in a minute.")
    if reason not in REASONS:
        raise HTTPException(status_code=422, detail="Choose what is wrong with the piece.")
    art = piece(piece_id)
    if db.select("piece_reports", {"select": "id", "artwork_id": f"eq.{art['id']}", "user_id": f"eq.{user_id}", "status": "eq.open", "limit": "1"}):
        return {"ok": True}  # already told us: saying it twice changes nothing
    if len(db.select("piece_reports", {"select": "id", "user_id": f"eq.{user_id}", "status": "eq.open", "limit": str(MAX_OPEN_REPORTS + 1)})) >= MAX_OPEN_REPORTS:
        raise HTTPException(status_code=429, detail="You have sent many reports. We will go through them first.")
    db.insert("piece_reports", {"artwork_id": art["id"], "user_id": user_id, "reason": reason, "details": (details or "").strip()[:800]})
    _tell_team("A piece was reported", f"“{art['title']}” was reported ({reason}).")
    return {"ok": True}
