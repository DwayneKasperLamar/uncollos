"""The Atelier's side of claims and reports. Staff read the documents and decide; only a super admin records what was agreed (the outcome
and the words), because that is where money may be involved. Every decision goes to the activity log and the claimant is told."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app import audit, catalogue, claims, cloudinary_store, creators, db, notices
from app.catalogue import Camel
from app.claims import _now, _uuid
from app.deps.auth import CurrentUser, require_staff, require_super

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], include_in_schema=False)


class ClaimRow(Camel):
    id: str
    piece_id: str
    piece_title: str
    image_url: str | None = None
    legal_name: str
    status: str
    outcome: str | None = None
    created_at: str | None = None


class ReportRow(Camel):
    id: str
    piece_id: str
    piece_title: str
    image_url: str | None = None
    piece_status: str = ""
    reason: str
    details: str = ""
    status: str
    created_at: str | None = None
    reports_on_piece: int = 1


class ClaimList(Camel):
    ready: bool
    claims: list[ClaimRow] = []
    reports: list[ReportRow] = []


class ProofOut(Camel):
    id: str
    file_name: str
    ext: str


class ClaimDetail(Camel):
    id: str
    piece_id: str
    piece_title: str
    image_url: str | None = None
    piece_status: str = ""
    owner_verified: bool = False
    creator_name: str = ""
    legal_name: str
    credit_name: str = ""
    phone: str = ""
    email: str | None = None
    statement: str = ""
    status: str
    outcome: str | None = None
    agreed_terms: str = ""
    note: str = ""
    created_at: str | None = None
    proofs: list[ProofOut] = []
    others: int = 0  # other claims on the same piece that still count


def _arts(ids: list[str]) -> dict:
    ids = sorted(set(ids))
    if not ids:
        return {}
    return {a["id"]: a for a in db.select("artworks", {"select": claims.PIECE_COLUMNS, "id": f"in.({','.join(ids)})", "limit": "500"})}


@router.get("/claims")
def list_claims(user: CurrentUser = Depends(require_staff)) -> ClaimList:
    if not claims.ready():
        return ClaimList(ready=False)
    rows = db.select("claims", {"select": "id,artwork_id,legal_name,status,outcome,created_at", "order": "created_at.desc", "limit": "500"})
    reports = db.select("piece_reports", {"select": "*", "order": "created_at.desc", "limit": "500"}) if db.table_exists("piece_reports") else []
    arts = _arts([r["artwork_id"] for r in rows] + [r["artwork_id"] for r in reports])
    per_piece: dict[str, int] = {}
    for r in reports:
        if r["status"] == "open":
            per_piece[r["artwork_id"]] = per_piece.get(r["artwork_id"], 0) + 1
    return ClaimList(
        ready=True,
        claims=[ClaimRow(id=r["id"], piece_id=r["artwork_id"], piece_title=arts.get(r["artwork_id"], {}).get("title", ""), image_url=cloudinary_store.sized(arts.get(r["artwork_id"], {}).get("image_url"), 480),
                         legal_name=r["legal_name"], status=r["status"], outcome=r.get("outcome"), created_at=r.get("created_at")) for r in rows],
        reports=[ReportRow(id=r["id"], piece_id=r["artwork_id"], piece_title=arts.get(r["artwork_id"], {}).get("title", ""), image_url=cloudinary_store.sized(arts.get(r["artwork_id"], {}).get("image_url"), 480),
                           piece_status=arts.get(r["artwork_id"], {}).get("status", ""), reason=r["reason"], details=r.get("details") or "", status=r["status"],
                           created_at=r.get("created_at"), reports_on_piece=per_piece.get(r["artwork_id"], 1)) for r in reports])


def _claim(claim_id: str) -> dict:
    claims.need()
    rows = db.select("claims", {"select": "*", "id": f"eq.{_uuid(claim_id)}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


def _detail(row: dict) -> ClaimDetail:
    art = claims.piece(row["artwork_id"])
    proofs = db.select("claim_proofs", {"select": "id,file_name,ext", "claim_id": f"eq.{row['id']}", "order": "created_at", "limit": "20"})
    others = db.select("claims", {"select": "id", "artwork_id": f"eq.{row['artwork_id']}", "id": f"neq.{row['id']}", "status": f"in.({','.join(claims.LIVE)})", "limit": "50"})
    return ClaimDetail(id=row["id"], piece_id=art["id"], piece_title=art["title"], image_url=art.get("image_url"), piece_status=art["status"], owner_verified=bool(art.get("owner_verified")),
                       creator_name=art.get("creator_name") or "", legal_name=row["legal_name"], credit_name=row.get("credit_name") or "", phone=row.get("phone") or "", email=row.get("email"),
                       statement=row.get("statement") or "", status=row["status"], outcome=row.get("outcome"), agreed_terms=row.get("agreed_terms") or "", note=row.get("note") or "",
                       created_at=row.get("created_at"), proofs=[ProofOut(**p) for p in proofs], others=len(others))


@router.get("/claims/{claim_id}")
def claim_detail(claim_id: str, user: CurrentUser = Depends(require_staff)) -> ClaimDetail:
    return _detail(_claim(claim_id))


@router.get("/claims/proofs/{proof_id}/link")
def proof_link(proof_id: str, user: CurrentUser = Depends(require_staff)) -> dict:
    """A short-lived address for one private document. It stops working after ten minutes."""
    claims.need()
    rows = db.select("claim_proofs", {"select": "id,public_id,ext,file_name", "id": f"eq.{_uuid(proof_id)}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    audit.record(user, "Opened a claimant's proof", "claim", rows[0]["file_name"])
    return {"url": cloudinary_store.private_link(rows[0]["public_id"], rows[0]["ext"])}


class Decision(BaseModel):
    decision: Literal["accept", "more", "decline"]
    note: str = Field(default="", max_length=600)


def _others(row: dict, statuses: tuple[str, ...]) -> list[dict]:
    return db.select("claims", {"select": "id,user_id,status", "artwork_id": f"eq.{row['artwork_id']}", "id": f"neq.{row['id']}", "status": f"in.({','.join(statuses)})", "limit": "50"})


@router.post("/claims/{claim_id}/decision")
def decide(claim_id: str, body: Decision, user: CurrentUser = Depends(require_staff)) -> ClaimDetail:
    row = _claim(claim_id)
    art = claims.piece(row["artwork_id"])
    note = body.note.strip()
    if body.decision != "accept" and not note:
        raise HTTPException(status_code=422, detail="Write a short note for the person.")
    if row["status"] in ("declined", "agreed"):
        raise HTTPException(status_code=409, detail="This claim is already settled.")
    patch: dict = {"note": note, "decided_by": (user.email or "").lower(), "decided_at": _now()}
    if body.decision == "accept":
        if _others(row, ("accepted", "agreed")):
            raise HTTPException(status_code=409, detail="Another claim on this piece was already accepted. Settle that one first.")
        if _others(row, ("review", "more", "disputed")):
            raise HTTPException(status_code=409, detail="Another claim is open on this piece. Decline the one that is wrong first, then accept this.")
        patch["status"] = "accepted"
        db.update("artworks", {"id": f"eq.{art['id']}"}, {"owner_verified": True})
        words = ("Your claim was accepted", f"We accepted your claim on “{art['title']}”. We will contact you to talk about what happens next.")
    elif body.decision == "more":
        patch["status"] = "more"
        words = ("We need a little more", f"About “{art['title']}”: {note}")
    else:
        patch["status"] = "declined"
        if not _others(row, ("accepted", "agreed")):
            db.update("artworks", {"id": f"eq.{art['id']}"}, {"owner_verified": False})
        words = ("About your claim", f"We could not accept your claim on “{art['title']}”. {note}")
    updated = db.update("claims", {"id": f"eq.{row['id']}"}, patch)
    catalogue.clear_cache()
    notices.tell(row["user_id"], "claim", *words)
    audit.record(user, f"Claim {body.decision}: {art['title']}", "claim", art["title"], {"claimant": row["legal_name"], "note": note})
    return _detail(updated[0] if updated else {**row, **patch})


class Agreement(BaseModel):
    outcome: Literal["credit", "show", "withdraw", "royalty", "mix"]
    terms: str = Field(max_length=2000)  # what was agreed, in words; kept private to staff
    note: str = Field(default="", max_length=600)  # what the person is told in the app: never an amount


@router.post("/claims/{claim_id}/agree")
def agree(claim_id: str, body: Agreement, user: CurrentUser = Depends(require_super)) -> ClaimDetail:
    """Record what was agreed with the claimant. Only after the claim was accepted. Credit, show and withdraw change the piece; a royalty
    or a mix is kept as words and paid by hand until payouts are built."""
    row = _claim(claim_id)
    if row["status"] != "accepted":
        raise HTTPException(status_code=409, detail="Accept the claim first.")
    terms = body.terms.strip()
    if len(terms) < 10:
        raise HTTPException(status_code=422, detail="Write down what was agreed.")
    art = claims.piece(row["artwork_id"])
    changes: dict = {}
    if body.outcome == "credit":
        changes["creator_name"] = row.get("credit_name") or row["legal_name"]
    elif body.outcome == "show":
        creator = creators.mine(row["user_id"])
        if not creator or creator["status"] != "accepted":
            raise HTTPException(status_code=409, detail="To show a piece with their name and not sell it, accept them as a creator first (Creators).")
        changes.update({"kind": "showcase", "creator_id": creator["id"], "creator_name": creator["artist_name"], "creator_stage": "showcase", "creator_wants": "show"})
    elif body.outcome == "withdraw":
        changes["status"] = "draft"
    if changes:
        db.update("artworks", {"id": f"eq.{art['id']}"}, changes)
        catalogue.clear_cache()
    updated = db.update("claims", {"id": f"eq.{row['id']}"}, {"status": "agreed", "outcome": body.outcome, "agreed_terms": terms, "note": body.note.strip(), "decided_by": (user.email or "").lower(), "decided_at": _now()})
    notices.tell(row["user_id"], "claim", "Your claim is settled", f"What we agreed about “{art['title']}”: {claims.OUTCOME_WORDS[body.outcome]}")
    audit.record(user, f"Claim agreed ({body.outcome}): {art['title']}", "claim", art["title"], {"claimant": row["legal_name"]})
    return _detail(updated[0] if updated else {**row, "status": "agreed", "outcome": body.outcome})


@router.post("/claims/{claim_id}/hide")
def hide_piece(claim_id: str, user: CurrentUser = Depends(require_staff)) -> ClaimDetail:
    """Take the piece off sale and out of view while the claim is looked at. To show it again, set it live in the Library."""
    row = _claim(claim_id)
    art = claims.piece(row["artwork_id"])
    db.update("artworks", {"id": f"eq.{art['id']}"}, {"status": "draft"})
    catalogue.clear_cache()
    audit.record(user, f"Piece hidden: {art['title']}", "artwork", art["title"], {"reason": "claim"})
    return _detail(row)


class ReportDecision(BaseModel):
    action: Literal["hide", "dismiss"]


@router.post("/reports/{report_id}")
def handle_report(report_id: str, body: ReportDecision, user: CurrentUser = Depends(require_staff)) -> ReportRow:
    claims.need()
    rows = db.select("piece_reports", {"select": "*", "id": f"eq.{_uuid(report_id)}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    r = rows[0]
    art = claims.piece(r["artwork_id"])
    if body.action == "hide":
        db.update("artworks", {"id": f"eq.{art['id']}"}, {"status": "draft"})
        catalogue.clear_cache()
    # one decision settles every open report on the piece
    db.update("piece_reports", {"artwork_id": f"eq.{art['id']}", "status": "eq.open"}, {"status": "done", "handled_by": (user.email or "").lower(), "handled_at": _now()})
    audit.record(user, f"Report {'hid the piece' if body.action == 'hide' else 'dismissed'}: {art['title']}", "artwork", art["title"], {"reason": r["reason"]})
    return ReportRow(id=r["id"], piece_id=art["id"], piece_title=art["title"], image_url=art.get("image_url"), piece_status="draft" if body.action == "hide" else art["status"],
                     reason=r["reason"], details=r.get("details") or "", status="done", created_at=r.get("created_at"))
