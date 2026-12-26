"""The Atelier's Marketing page: email drafts and templates, and the AI studio for adverts. Owner-level staff only (it spends money)."""

import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app import audit, cloudinary_store, email_layouts, email_starters, mailer, marketing, photos
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_super

router = APIRouter(prefix="/v1/atelier/marketing", tags=["atelier"], dependencies=[Depends(require_super)], include_in_schema=False)

MAX_PICTURE = 15 * 1024 * 1024
MAX_VIDEO = 90 * 1024 * 1024
MAX_VOICE = 20 * 1024 * 1024


class Overview(Camel):
    email_ready: bool
    ai_ready: bool
    emails: list[marketing.EmailOut]
    models: marketing.AiModels
    jobs: list[marketing.MediaOut]


@router.get("")
def overview() -> Overview:
    return Overview(email_ready=mailer.configured(), ai_ready=marketing.ai_ready(), emails=marketing.emails(), models=marketing.load_models(), jobs=marketing.jobs())


@router.post("/emails", status_code=201)
def add_email(body: marketing.EmailIn) -> marketing.EmailOut:
    return marketing.save_email(body)


@router.put("/emails/{email_id}")
def edit_email(email_id: str, body: marketing.EmailIn) -> marketing.EmailOut:
    return marketing.save_email(body, email_id)


@router.delete("/emails/{email_id}")
def remove_email(email_id: str) -> dict:
    marketing.delete_email(email_id)
    return {"ok": True}


@router.post("/emails/preview")
def preview_email(body: marketing.EmailIn) -> dict:
    """The email exactly as it will be sent, drawn by the server, for the Atelier to show beside the words."""
    return {"html": email_layouts.render(body.layout, body.subject, body.body, body.image_url, body.button_text, body.button_url)}


@router.post("/emails/picture")
def email_picture(file: UploadFile = File(...)) -> dict:
    """A picture for an email, kept in our photo store."""
    try:
        done = photos.process(file.file.read(photos.MAX_UPLOAD_BYTES + 1), [])
    except photos.PhotoError as exc:
        raise HTTPException(422, str(exc))
    return {"url": cloudinary_store.upload(cloudinary_store.MARKETING, f"email-{uuid.uuid4().hex[:12]}", done.display, "image/jpeg")["url"]}


@router.get("/emails/starters")
def starters() -> list[email_starters.Starter]:
    """Ready-made emails to start from: outreach to businesses and notes to customers."""
    return email_starters.STARTERS


class SendBody(Camel):
    to: str  # one address a line, with a name if you like: "Ada Events <ada@example.com>"
    again: bool = False  # also to people this email was already sent to


@router.post("/emails/{email_id}/send")
def send_email(email_id: str, body: SendBody, user: CurrentUser = Depends(require_super)) -> marketing.SendResult:
    result = marketing.send_to_list(email_id, body.to, user.email or "", body.again)
    audit.record(user, "marketing.email.send", "marketing_email", email_id, {"sent": len(result.sent), "failed": len(result.failed)})
    return result


@router.get("/emails/sends")
def all_sends() -> list[marketing.SendRow]:
    return marketing.sends()


@router.get("/emails/{email_id}/sends")
def email_sends(email_id: str) -> list[marketing.SendRow]:
    return marketing.sends(email_id)


@router.post("/emails/{email_id}/test")
def test_email(email_id: str, user: CurrentUser = Depends(require_super)) -> dict:
    return {"sentTo": marketing.send_test(email_id, user.email)}


@router.put("/models")
def set_models(body: marketing.AiModels, user: CurrentUser = Depends(require_super)) -> marketing.AiModels:
    kept = marketing.save_models(body)
    audit.record(user, "marketing.models", "settings", "AI models for adverts")
    return kept


@router.get("/jobs")
def list_jobs() -> list[marketing.MediaOut]:
    return marketing.jobs()


def _keep(file: UploadFile, most: int, allowed: tuple[str, ...]) -> str:
    kind = (file.content_type or "").split(";")[0]
    if not kind.startswith(allowed):
        raise HTTPException(422, "That kind of file cannot be used here.")
    data = file.file.read(most + 1)
    if len(data) > most:
        raise HTTPException(413, f"That file is too big (most {most // (1024 * 1024)} MB).")
    return cloudinary_store.upload_media(cloudinary_store.MARKETING, uuid.uuid4().hex[:16], data, kind)["url"]


@router.post("/jobs", status_code=201)
def make(kind: str = Form(...), prompt: str = Form(""), file: UploadFile | None = File(None), user: CurrentUser = Depends(require_super)) -> marketing.MediaOut:
    if len(prompt) > 4000:
        raise HTTPException(422, "Keep the description under 4000 letters.")
    need = marketing.NEEDS.get(kind)
    if need is None:
        raise HTTPException(422, "Pick what to make.")
    input_url = ""
    if need and file is not None:
        input_url = _keep(file, MAX_PICTURE if need == "image" else MAX_VIDEO, ("image/",) if need == "image" else ("video/",))
    job = marketing.start(kind, prompt, input_url, user.email or "")
    audit.record(user, "marketing.make", "media", kind, {"model": job.model})
    return job


@router.delete("/jobs/{job_id}")
def remove_job(job_id: str) -> dict:
    marketing.delete_job(job_id)
    return {"ok": True}


@router.post("/transcribe")
def transcribe(file: UploadFile = File(...)) -> dict:
    """A voice note in, words out, to drop into a description or an email."""
    url = _keep(file, MAX_VOICE, ("audio/", "video/"))
    return {"text": marketing.transcribe(url)}
