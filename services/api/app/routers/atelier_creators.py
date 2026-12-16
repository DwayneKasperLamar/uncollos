"""The Atelier's side of creators: who applied, their pieces and proof, and the decisions. Every decision is written to the activity log and
the creator is told. Staff only (admins and super admins)."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app import audit, catalogue, cloudinary_store, creators, db, notices
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_staff

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], include_in_schema=False)


class ProofOut(Camel):
    id: str
    file_name: str
    ext: str
    piece_id: str | None = None


class AtelierPiece(creators.PieceOut):
    proofs: list[ProofOut] = []
    category: str = ""


class CreatorRow(Camel):
    id: str
    artist_name: str
    legal_name: str
    status: str
    created_at: str | None = None
    pieces: int = 0
    in_review: int = 0


class CreatorList(Camel):
    ready: bool
    creators: list[CreatorRow] = []


class CreatorDetail(Camel):
    creator: creators.CreatorOut
    email: str | None = None
    pieces: list[AtelierPiece] = []


def _uuid(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")


@router.get("/creators")
def list_creators(status: Literal["waiting", "accepted", "declined", "all"] = Query("all"), user: CurrentUser = Depends(require_staff)) -> CreatorList:
    if not creators.ready():
        return CreatorList(ready=False)
    params = {"select": "*", "order": "created_at.desc", "limit": "500"}
    if status != "all":
        params["status"] = f"eq.{status}"
    rows = db.select("creators", params)
    pieces = db.select("artworks", {"select": "id,creator_id,creator_stage", "creator_id": "not.is.null", "limit": "5000"})
    out = []
    for r in rows:
        mine = [p for p in pieces if p["creator_id"] == r["id"]]
        out.append(CreatorRow(id=r["id"], artist_name=r["artist_name"], legal_name=r["legal_name"], status=r["status"], created_at=r.get("created_at"),
                              pieces=len(mine), in_review=sum(1 for p in mine if (p.get("creator_stage") or "review") in ("review", "more"))))
    return CreatorList(ready=True, creators=out)


def _creator(creator_id: str) -> dict:
    creators.need()
    rows = db.select("creators", {"select": "*", "id": f"eq.{_uuid(creator_id)}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


@router.get("/creators/{creator_id}")
def creator_detail(creator_id: str, user: CurrentUser = Depends(require_staff)) -> CreatorDetail:
    row = _creator(creator_id)
    own = creators.pieces_of(row["id"])
    proofs = db.select("creator_proofs", {"select": "id,artwork_id,file_name,ext", "creator_id": f"eq.{row['id']}", "order": "created_at", "limit": "500"})
    cats = {c["id"]: c["name"] for c in catalogue.config().categories}
    cat_of = {a["id"]: a.get("category_id") for a in db.select("artworks", {"select": "id,category_id", "creator_id": f"eq.{row['id']}", "limit": "200"})}
    return CreatorDetail(creator=creators.out(row, private=True), email=row.get("email"), pieces=[
        AtelierPiece(**p.model_dump(), category=cats.get(cat_of.get(p.id), ""),
                     proofs=[ProofOut(id=x["id"], file_name=x["file_name"], ext=x["ext"], piece_id=x["artwork_id"]) for x in proofs if x["artwork_id"] == p.id]) for p in own])


@router.get("/creators/proofs/{proof_id}/link")
def proof_link(proof_id: str, user: CurrentUser = Depends(require_staff)) -> dict:
    """A short-lived address for one private document. It stops working after ten minutes."""
    creators.need()
    rows = db.select("creator_proofs", {"select": "id,public_id,ext,file_name,creator_id", "id": f"eq.{_uuid(proof_id)}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    audit.record(user, "Opened a creator's proof", "creator", rows[0]["file_name"])
    return {"url": cloudinary_store.private_link(rows[0]["public_id"], rows[0]["ext"])}


class Decision(BaseModel):
    decision: Literal["accept", "decline", "more"]
    note: str = Field(default="", max_length=600)


@router.post("/creators/{creator_id}/decision")
def decide(creator_id: str, body: Decision, user: CurrentUser = Depends(require_staff)) -> creators.CreatorOut:
    row = _creator(creator_id)
    note = body.note.strip()
    if body.decision != "accept" and not note:
        raise HTTPException(status_code=422, detail="Write a short note for the artist.")
    patch = {"decision_note": note, "decided_by": (user.email or "").lower(), "decided_at": _now()}
    if body.decision == "accept":
        patch["status"] = "accepted"
    elif body.decision == "decline":
        patch["status"] = "declined"
    updated = db.update("creators", {"id": f"eq.{row['id']}"}, patch)[0]
    words = {"accept": ("You are a creator", "Uncollos has accepted you as a creator. Add your first piece in the app under You."),
             "decline": ("About your application", note or "We could not accept your application."),
             "more": ("We need a little more", note)}[body.decision]
    notices.tell(row["user_id"], "creator", words[0], words[1])
    audit.record(user, f"Creator {body.decision}: {row['artist_name']}", "creator", row["artist_name"], {"note": note})
    return creators.out(updated, private=True)


class PieceDecision(BaseModel):
    decision: Literal["list", "showcase", "more", "decline"]
    note: str = Field(default="", max_length=600)  # what was agreed with the artist, or why not; the artist reads it
    category_id: str | None = None  # the album to put a listed piece in; empty: the "Artists" album, which is then published


@router.post("/creators/{creator_id}/pieces/{piece_id}/decision")
def decide_piece(creator_id: str, piece_id: str, body: PieceDecision, user: CurrentUser = Depends(require_staff)) -> AtelierPiece:
    creator = _creator(creator_id)
    pieces = db.select("artworks", {"select": creators.PIECE_COLUMNS, "id": f"eq.{_uuid(piece_id)}", "creator_id": f"eq.{creator['id']}", "limit": "1"})
    if not pieces:
        raise HTTPException(status_code=404, detail="Not found")
    piece = pieces[0]
    note = body.note.strip()
    if body.decision in ("more", "decline") and not note:
        raise HTTPException(status_code=422, detail="Write a short note for the artist.")
    if body.decision in ("list", "showcase") and creator["status"] != "accepted":
        raise HTTPException(status_code=409, detail="Accept the creator first.")
    patch: dict = {"creator_note": note}
    if body.decision in ("list", "showcase"):
        category = body.category_id
        if category:
            if category not in {c["id"] for c in catalogue.config().categories}:
                raise HTTPException(status_code=422, detail="That album does not exist.")
        else:
            category = creators._album_id()
            if db.column_exists("categories", "is_published"):
                db.update("categories", {"id": f"eq.{category}"}, {"is_published": True})
        patch.update({"category_id": category, "status": "live", "kind": "print" if body.decision == "list" else "showcase",
                      "creator_stage": "listed" if body.decision == "list" else "showcase"})
        title, text = ("Your piece is live", f"“{piece['title']}” is now for sale in the app.") if body.decision == "list" else ("Your piece is shown", f"“{piece['title']}” is now on your artist page.")
    elif body.decision == "more":
        patch["creator_stage"] = "more"
        title, text = "We need a little more", f"About “{piece['title']}”: {note}"
    else:
        patch.update({"creator_stage": "declined", "status": "draft"})
        title, text = "About your piece", f"“{piece['title']}” was not accepted. {note}"
    updated = db.update("artworks", {"id": f"eq.{piece['id']}"}, patch)
    catalogue.clear_cache()
    notices.tell(creator["user_id"], "creator", title, text)
    audit.record(user, f"Creator piece {body.decision}: {piece['title']}", "artwork", piece["title"], {"creator": creator["artist_name"], "note": note})
    priced = piece["id"] in creators._priced_ids([piece["id"]])
    return AtelierPiece(**creators._piece_out({**piece, **(updated[0] if updated else patch)}, priced).model_dump())


def _now() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()
