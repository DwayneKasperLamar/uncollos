"""Memes, from the app's side: the shop is public; buying, your memes and downloads need you signed in."""

from fastapi import APIRouter, Depends

from app import memes
from app.deps.auth import CurrentUser, require_user

router = APIRouter(prefix="/v1", tags=["memes"])


@router.get("/memes")
def meme_shop() -> memes.MemeShop:
    return memes.shop()


@router.get("/memes/packs/{pack_id}")
def meme_pack(pack_id: str) -> memes.PackDetail:
    return memes.pack(pack_id)


@router.get("/me/memes")
def my_memes(user: CurrentUser = Depends(require_user)) -> list[memes.MemeOut]:
    return memes.mine(user.user_id)


@router.get("/me/memes/label")
def my_purchase_label(user: CurrentUser = Depends(require_user)) -> dict:
    """What the phone passes to Google as the buyer (a one-way fingerprint), so the server can match the payment to this account."""
    from app import google_play

    return {"account": google_play.account_label(user.user_id)}


@router.post("/me/memes/purchase")
def count_purchase(body: memes.PurchaseIn, user: CurrentUser = Depends(require_user)) -> memes.PurchaseResult:
    return memes.purchase(user.user_id, body)


@router.get("/me/memes/{meme_id}/file")
def meme_file(meme_id: str, user: CurrentUser = Depends(require_user)) -> memes.FileLink:
    return memes.file_link(user.user_id, meme_id)
