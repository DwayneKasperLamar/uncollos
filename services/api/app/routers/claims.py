"""Claims and reports, from the app's side. A person only ever sees their own claims. Documents are private."""

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field

from app import claims
from app.creators import Upload
from app.deps.auth import CurrentUser, require_user

router = APIRouter(prefix="/v1", tags=["claims"])


@router.get("/me/claims")
def my_claims(user: CurrentUser = Depends(require_user)) -> list[claims.ClaimOut]:
    return claims.mine(user.user_id)


@router.get("/artworks/{piece_id}/claim")
def can_claim(piece_id: str, user: CurrentUser = Depends(require_user)) -> claims.Claimable:
    return claims.claimable(user.user_id, piece_id)


@router.post("/artworks/{piece_id}/claim", status_code=201)
async def make_claim(piece_id: str, legal_name: str = Form(..., alias="legalName"), credit_name: str = Form("", alias="creditName"), phone: str = Form(""),
                     statement: str = Form(""), owner: bool = Form(False), proofs: list[UploadFile] = File(default=[]), user: CurrentUser = Depends(require_user)) -> claims.ClaimOut:
    docs = [Upload(p.filename or "file", p.content_type or "application/octet-stream", await p.read(claims.MAX_PROOF_BYTES + 1)) for p in proofs[: claims.MAX_PROOFS + 1]]
    return claims.submit(user.user_id, user.email, piece_id, legal_name, credit_name, phone, statement, owner, docs)


class ReportBody(BaseModel):
    reason: str = Field(max_length=20)
    details: str = Field(default="", max_length=800)


@router.post("/artworks/{piece_id}/report", status_code=201)
def report_piece(piece_id: str, body: ReportBody, user: CurrentUser = Depends(require_user)) -> dict:
    return claims.report(user.user_id, piece_id, body.reason, body.details)
