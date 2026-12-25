"""The Atelier's Memes page. Memes carry prices, so only a super admin adds or changes them. Every change goes to the activity log."""

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app import audit, memes
from app.deps.auth import CurrentUser, require_super

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], include_in_schema=False)


@router.get("/memes")
def list_memes(user: CurrentUser = Depends(require_super)) -> memes.AtelierMemes:
    return memes.atelier_list()


@router.post("/memes", status_code=201)
async def upload_memes(files: list[UploadFile] = File(...), category: str = Form(""), price: int = Form(...),
                       user: CurrentUser = Depends(require_super)) -> dict:
    if not memes.ready():
        raise HTTPException(status_code=503, detail="The memes tables are not in the database yet. The server adds them on its next start.")
    if len(files) > memes.MAX_FILES:
        raise HTTPException(status_code=422, detail=f"Up to {memes.MAX_FILES} memes at a time.")
    added, failed = [], []
    for f in files:
        data = await f.read(memes.MAX_UPLOAD_BYTES + 1)
        try:
            added.append(memes.add(f.filename or "meme", f.content_type or "", data, category, price)["id"])
        except HTTPException as exc:
            failed.append({"name": f.filename or "meme", "why": exc.detail})
    if added:
        audit.record(user, "Added memes", "meme", f"{len(added)} at ₦{price}", {"ids": added, "category": category})
    return {"added": added, "failed": failed}


@router.patch("/memes/{meme_id}")
def change_meme(meme_id: str, body: memes.MemePatch, user: CurrentUser = Depends(require_super)) -> dict:
    row = memes.change(meme_id, body)
    audit.record(user, "Changed a meme", "meme", row["title"], body.model_dump(exclude_none=True))
    return {"ok": True}


@router.post("/meme-packs", status_code=201)
def add_pack(body: memes.PackIn, user: CurrentUser = Depends(require_super)) -> dict:
    row = memes.save_pack(body)
    audit.record(user, "Made a meme pack", "meme_pack", row["title"], {"price": body.price, "memes": len(body.meme_ids)})
    return {"id": row["id"]}


@router.put("/meme-packs/{pack_id}")
def change_pack(pack_id: str, body: memes.PackIn, user: CurrentUser = Depends(require_super)) -> dict:
    row = memes.save_pack(body, pack_id)
    audit.record(user, "Changed a meme pack", "meme_pack", row["title"], {"price": body.price, "memes": len(body.meme_ids), "live": body.live})
    return {"ok": True}
