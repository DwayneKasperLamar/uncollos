"""Creators, from the app's side: apply, add pieces with proof, set prices, withdraw a piece; the public artist page; the Terms.

The server decides who is a creator and what may be shown. Everything a creator does is checked to be their own: someone else's piece
answers like a missing one (404)."""

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app import creators, photos
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_user

router = APIRouter(prefix="/v1", tags=["creators"])


class MyCreator(Camel):
    creator: creators.CreatorOut | None = None
    pieces: list[creators.PieceOut] = []


def _mine(user_id: str) -> MyCreator:
    row = creators.mine(user_id)
    if not row:
        return MyCreator()
    return MyCreator(creator=creators.out(row, private=True), pieces=creators.pieces_of(row["id"]) if row["status"] == "accepted" else [])


@router.post("/creators", status_code=201)
def apply(body: creators.Application, user: CurrentUser = Depends(require_user)) -> MyCreator:
    creators.apply(user.user_id, user.email, body)
    return _mine(user.user_id)


@router.get("/me/creator")
def my_creator(user: CurrentUser = Depends(require_user)) -> MyCreator:
    return _mine(user.user_id)


async def _read(f: UploadFile, limit: int) -> creators.Upload:
    return creators.Upload(f.filename or "file", f.content_type or "application/octet-stream", await f.read(limit + 1))


@router.post("/me/creator/pieces", status_code=201)
async def add_piece(art: UploadFile = File(...), title: str = Form(...), wants: str = Form("sell"), owner: bool = Form(False),
                    proofs: list[UploadFile] = File(default=[]), user: CurrentUser = Depends(require_user)) -> creators.PieceOut:
    creator = creators.accepted(user.user_id)
    picture = await _read(art, photos.MAX_UPLOAD_BYTES)
    docs = [await _read(p, creators.MAX_PROOF_BYTES) for p in proofs[: creators.MAX_PROOFS + 1]]
    return creators.add_piece(creator, picture, title, wants, owner, docs)


@router.get("/me/creator/pieces/{piece_id}/prices")
def get_prices(piece_id: str, user: CurrentUser = Depends(require_user)) -> list[creators.SizePrice]:
    return creators.prices_of(creators.accepted(user.user_id), piece_id)


class PricesIn(BaseModel):
    prices: list[creators.PriceCell] = Field(max_length=100)


@router.put("/me/creator/pieces/{piece_id}/prices")
def put_prices(piece_id: str, body: PricesIn, user: CurrentUser = Depends(require_user)) -> list[creators.SizePrice]:
    return creators.set_prices(creators.accepted(user.user_id), piece_id, body.prices)


@router.post("/me/creator/pieces/{piece_id}/withdraw")
def withdraw(piece_id: str, user: CurrentUser = Depends(require_user)) -> creators.PieceOut:
    return creators.withdraw(creators.accepted(user.user_id), piece_id)


@router.get("/creators/{creator_id}")
def artist_page(creator_id: str) -> creators.ArtistPage:
    """What anyone may see of an artist: name, a few words, a link and their live pieces. Never their legal name or documents."""
    return creators.page_of(creator_id)


# ---- the Terms

class TermsAnswer(Camel):
    version: int = creators.TERMS_VERSION


@router.get("/terms")
def current_terms() -> TermsAnswer:
    return TermsAnswer()


class TermsIn(BaseModel):
    version: int = Field(ge=1, le=1000)


@router.post("/me/terms", status_code=201)
def accept_terms(body: TermsIn, user: CurrentUser = Depends(require_user)) -> TermsAnswer:
    """Someone accepted this version of the Terms. Saying it twice is harmless."""
    creators.accept_terms(user.user_id, body.version)
    return TermsAnswer()
