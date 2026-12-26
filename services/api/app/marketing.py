"""The Atelier's Marketing page.

Emails: drafts and templates staff write and keep. A test goes to the person writing it. Sending to customers waits for a list of
people who said yes to news (the law asks for that yes first), so it is not here yet.

AI studio: pictures and videos for adverts, made by models on fal.ai (one key reaches many models, the same key that names artworks).
Five ways: words to video, picture to video, video to video, picture to picture and words to picture. A job is handed to fal's queue
and checked on when staff look at the list; nothing waits on it. Voice notes become words (a transcriber model) so staff can describe
an advert by talking. Model names are Atelier settings, because fal adds and renames models all the time.
"""

import logging
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Literal

import httpx
from fastapi import HTTPException
from pydantic import Field

from app import db, email_layouts, email_starters, mailer
from app.catalogue import Camel
from app.config import settings

log = logging.getLogger("uncollos.marketing")

SETTINGS_KEY = "marketing_ai"
QUEUE = "https://queue.fal.run"
NOW = "https://fal.run"
Kind = Literal["text-to-video", "image-to-video", "video-to-video", "image-to-image", "text-to-image"]
NEEDS: dict[str, str] = {"text-to-video": "", "text-to-image": "", "image-to-video": "image", "image-to-image": "image", "video-to-video": "video"}
MODEL_NAME = re.compile(r"^[a-z0-9][a-z0-9._\-/]{2,120}$")
_client = httpx.Client(timeout=60)


# ---------------- emails ----------------
class EmailIn(Camel):
    kind: Literal["draft", "template"] = "draft"
    name: str = Field("", max_length=120)
    subject: str = Field("", max_length=200)
    body: str = Field("", max_length=20_000)
    layout: Literal["letter", "announce", "newart", "offer", "event"] = "letter"
    image_url: str = Field("", max_length=500)
    button_text: str = Field("", max_length=60)
    button_url: str = Field("", max_length=500)


class EmailOut(EmailIn):
    id: str
    updated_at: str


def _ready(table: str) -> None:
    if not db.table_exists(table):
        raise HTTPException(409, "Marketing is being set up: reload in a minute.")


def _email(row: dict) -> EmailOut:
    return EmailOut(id=row["id"], kind=row["kind"], name=row["name"], subject=row["subject"], body=row["body"], updated_at=row["updated_at"],
                    layout=row.get("layout") or "letter", image_url=row.get("image_url") or "", button_text=row.get("button_text") or "",
                    button_url=row.get("button_url") or "")


def emails() -> list[EmailOut]:
    if not db.table_exists("marketing_emails"):
        return []
    return [_email(r) for r in db.select("marketing_emails", {"select": "*", "order": "updated_at.desc", "limit": "200"})]


def _one_email(email_id: str) -> dict:
    _ready("marketing_emails")
    rows = db.select("marketing_emails", {"select": "*", "id": f"eq.{email_id}", "limit": "1"}) if _uuid(email_id) else []
    if not rows:
        raise HTTPException(404, "That email is gone.")
    return rows[0]


def save_email(body: EmailIn, email_id: str | None = None) -> EmailOut:
    _ready("marketing_emails")
    row = {"kind": body.kind, "name": " ".join(body.name.split()) or "[Untitled]", "subject": body.subject.strip(), "body": body.body,
           "updated_at": _now()}
    if body.image_url.strip() and not email_layouts.safe_image(body.image_url):
        raise HTTPException(422, "Choose the picture with the button, so it comes from our photo store.")
    if body.button_url.strip() and not email_layouts.safe_link(body.button_url):
        raise HTTPException(422, "A button must lead to an address starting with https://")
    if db.column_exists("marketing_emails", "layout"):  # added by migration 0031
        row.update(layout=body.layout, image_url=body.image_url.strip(), button_text=body.button_text.strip(), button_url=body.button_url.strip())
    if email_id:
        _one_email(email_id)
        db.update("marketing_emails", {"id": f"eq.{email_id}"}, row)
        return _email(_one_email(email_id))
    return _email(db.insert("marketing_emails", row))


def delete_email(email_id: str) -> None:
    _one_email(email_id)
    db.delete("marketing_emails", {"id": f"eq.{email_id}"})


def send_test(email_id: str, to: str | None) -> str:
    row = _one_email(email_id)
    if not mailer.configured():
        raise HTTPException(409, "Email is not set up yet: add RESEND_API_KEY in Railway.")
    if not row["subject"].strip() or not row["body"].strip():
        raise HTTPException(422, "Give the email a subject and some words first.")
    page = email_layouts.render(row.get("layout") or "letter", row["subject"], row["body"], row.get("image_url") or "", row.get("button_text") or "", row.get("button_url") or "")
    if not to or not mailer.send(to, f"[Test] {row['subject']}", row["body"], page):
        raise HTTPException(502, "The email service did not take it. Try again.")
    return to


# ---------------- AI settings ----------------
# ---------------- sending to a list ----------------
MAX_SEND = 50  # addresses in one go: Resend's free plan takes 100 a day
ADDRESS = re.compile(r"[^@\s<>,;\"']+@[^@\s<>,;\"']+\.[A-Za-z]{2,}")
LEFT_IN = re.compile(r"\[[^\]]{1,80}\]")


class Recipient(Camel):
    address: str
    name: str = ""


class SendResult(Camel):
    sent: list[str] = []
    failed: list[str] = []
    already: list[str] = []  # sent this email before, so left out (unless sent again on purpose)


def recipients(text: str) -> list[Recipient]:
    """One person a line (or split by ; ), as "Name <address>", "address, Name", "Name, address" or just the address."""
    out: dict[str, Recipient] = {}
    for line in re.split(r"[\n;]+", text or ""):
        found = ADDRESS.search(line)
        if not found:
            continue
        address = found.group(0).strip().lower()
        name = " ".join(re.sub(r"[<>,\"']", " ", line.replace(found.group(0), " ")).split())[:80]
        out.setdefault(address, Recipient(address=address, name=name))
    return list(out.values())


def placeholders_left(*texts: str) -> list[str]:
    return list(dict.fromkeys(m.group(0) for t in texts for m in LEFT_IN.finditer(t or "")))


def sent_before(email_id: str) -> set[str]:
    if not db.table_exists("email_sends"):
        return set()
    rows = db.select("email_sends", {"select": "to_address", "email_id": f"eq.{email_id}", "ok": "is.true", "limit": "5000"})
    return {r["to_address"].lower() for r in rows}


def send_to_list(email_id: str, text: str, who: str, again: bool = False) -> SendResult:
    row = _one_email(email_id)
    if not mailer.configured():
        raise HTTPException(409, "Email is not set up yet: add RESEND_API_KEY in Railway.")
    if not row["subject"].strip() or not row["body"].strip():
        raise HTTPException(422, "Give the email a subject and some words first.")
    left = placeholders_left(row["subject"], row["body"], row.get("button_text") or "")
    if left:
        raise HTTPException(422, f"Fill in or delete the words in brackets first: {', '.join(left[:4])}.")
    people = recipients(text)
    if not people:
        raise HTTPException(422, "Paste at least one email address.")
    if len(people) > MAX_SEND:
        raise HTTPException(422, f"Send to {MAX_SEND} addresses at most in one go (you pasted {len(people)}).")
    done = set() if again else sent_before(email_id)
    result = SendResult()
    for person in people:
        if person.address in done:
            result.already.append(person.address)
            continue
        subject = email_starters.fill(row["subject"], person.name)
        body = email_starters.fill(row["body"], person.name)
        page = email_layouts.render(row.get("layout") or "letter", subject, body, row.get("image_url") or "", row.get("button_text") or "", row.get("button_url") or "")
        ok = mailer.send(person.address, subject, body, page)
        (result.sent if ok else result.failed).append(person.address)
        if db.table_exists("email_sends"):
            db.insert("email_sends", {"email_id": email_id, "to_address": person.address, "to_name": person.name, "subject": subject[:200], "sent_by": who, "ok": ok})
        if len(people) > 1:
            time.sleep(0.55)  # Resend takes two a second
    return result


class SendRow(Camel):
    to_address: str
    to_name: str
    subject: str
    ok: bool
    sent_at: str
    sent_by: str


def sends(email_id: str | None = None, limit: int = 100) -> list[SendRow]:
    if not db.table_exists("email_sends"):
        return []
    params = {"select": "to_address,to_name,subject,ok,sent_at,sent_by", "order": "sent_at.desc", "limit": str(limit)}
    if email_id:
        params["email_id"] = f"eq.{email_id}"
    return [SendRow(**r) for r in db.select("email_sends", params)]


class AiModels(Camel):
    text_to_video: str = "fal-ai/kling-video/v2.1/master/text-to-video"
    image_to_video: str = "fal-ai/kling-video/v2.1/standard/image-to-video"
    video_to_video: str = "fal-ai/wan/v2.2-a14b/video-to-video"
    image_to_image: str = "fal-ai/flux/dev/image-to-image"
    text_to_image: str = "fal-ai/flux/schnell"
    transcribe: str = "fal-ai/whisper"

    def for_kind(self, kind: str) -> str:
        return getattr(self, kind.replace("-", "_"))


def ai_ready() -> bool:
    return bool(settings.fal_key)


def load_models() -> AiModels:
    if not db.table_exists("app_settings"):
        return AiModels()
    rows = db.select("app_settings", {"select": "value", "key": f"eq.{SETTINGS_KEY}", "limit": "1"})
    try:
        return AiModels(**(rows[0]["value"] or {})) if rows else AiModels()
    except ValueError:
        return AiModels()


def save_models(models: AiModels) -> AiModels:
    _ready("app_settings")
    clean = {}
    for name, value in models.model_dump().items():
        value = value.strip().strip("/")
        if not MODEL_NAME.fullmatch(value):
            raise HTTPException(422, f"“{value}” does not look like a fal.ai model name (like fal-ai/flux/schnell).")
        clean[name] = value
    kept = AiModels(**clean)
    db.upsert("app_settings", {"key": SETTINGS_KEY, "value": kept.model_dump(by_alias=True), "updated_at": _now()}, "key")
    return kept


# ---------------- AI jobs ----------------
class MediaOut(Camel):
    id: str
    kind: str
    model: str
    prompt: str
    input_url: str
    status: str
    output_url: str
    is_video: bool
    error: str
    created_at: str


def _media(row: dict) -> MediaOut:
    return MediaOut(id=row["id"], kind=row["kind"], model=row["model"], prompt=row["prompt"], input_url=row["input_url"], status=row["status"],
                    output_url=row["output_url"], is_video=row["kind"].endswith("to-video"), error=row["error"], created_at=row["created_at"])


def _headers() -> dict:
    return {"Authorization": f"Key {settings.fal_key}"}


def _need_ai() -> None:
    if not ai_ready():
        raise HTTPException(409, "The AI is not set up yet: add FAL_KEY in Railway.")


def start(kind: str, prompt: str, input_url: str, who: str) -> MediaOut:
    _ready("marketing_media")
    _need_ai()
    if kind not in NEEDS:
        raise HTTPException(422, "Pick what to make.")
    prompt = prompt.strip()
    need = NEEDS[kind]
    if need and not input_url:
        raise HTTPException(422, f"Add a {'picture' if need == 'image' else 'video'} to start from.")
    if not prompt and not need:
        raise HTTPException(422, "Describe what to make, in words or by voice.")
    model = load_models().for_kind(kind)
    ask: dict = {"prompt": prompt} if prompt else {}
    if need:
        ask[f"{need}_url"] = input_url
    row = db.insert("marketing_media", {"kind": kind, "model": model, "prompt": prompt[:4000], "input_url": input_url, "status": "waiting",
                                        "created_by": who or "", "created_at": _now()})
    try:
        resp = _client.post(f"{QUEUE}/{model}", json=ask, headers=_headers())
        body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    except httpx.HTTPError as exc:
        log.warning("fal unreachable: %s", type(exc).__name__)
        resp, body = None, {}
    if resp is None or resp.status_code >= 300 or not body.get("request_id"):
        why = _why(body) or ("could not reach fal.ai" if resp is None else f"fal.ai answered {resp.status_code}")
        db.update("marketing_media", {"id": f"eq.{row['id']}"}, {"status": "failed", "error": why[:500]})
        return _media({**row, "status": "failed", "error": why[:500]})
    patch = {"status": "working", "request_id": body["request_id"], "status_url": body.get("status_url") or "", "response_url": body.get("response_url") or ""}
    db.update("marketing_media", {"id": f"eq.{row['id']}"}, patch)
    return _media({**row, **patch})


def _why(body: dict) -> str:
    detail = body.get("detail") if isinstance(body, dict) else None
    if isinstance(detail, str):
        return detail
    if isinstance(detail, list) and detail and isinstance(detail[0], dict):
        return str(detail[0].get("msg") or detail[0])
    return ""


def find_output(body) -> str:
    """The made picture or video in fal's answer: video.url, images[0].url or image.url, else the first web address in it."""
    if isinstance(body, dict):
        for key in ("video", "image"):
            if isinstance(body.get(key), dict) and body[key].get("url"):
                return body[key]["url"]
        for key in ("videos", "images"):
            if isinstance(body.get(key), list) and body[key] and isinstance(body[key][0], dict) and body[key][0].get("url"):
                return body[key][0]["url"]
        values = list(body.values())
    elif isinstance(body, list):
        values = body
    else:
        return body if isinstance(body, str) and body.startswith("https://") else ""
    for value in values:
        found = find_output(value)
        if found:
            return found
    return ""


def _check(row: dict) -> dict:
    """Asks fal how a job is going. Only fal's own addresses are ever called, never one saved from elsewhere."""
    if not row.get("status_url", "").startswith(QUEUE + "/") or not ai_ready():
        return row
    try:
        status = _client.get(row["status_url"], headers=_headers()).json()
    except (httpx.HTTPError, ValueError):
        return row
    state = status.get("status") if isinstance(status, dict) else None
    if state != "COMPLETED":
        return row
    try:
        resp = _client.get(row["response_url"], headers=_headers()) if row.get("response_url", "").startswith(QUEUE + "/") else None
        answer = resp.json() if resp is not None else {}
    except (httpx.HTTPError, ValueError):
        return row
    if resp is not None and resp.status_code >= 300:
        patch = {"status": "failed", "error": (_why(answer) or f"fal.ai answered {resp.status_code}")[:500]}
    else:
        url = find_output(answer)
        patch = {"status": "done", "output_url": url} if url else {"status": "failed", "error": "fal.ai finished but sent nothing back."}
    db.update("marketing_media", {"id": f"eq.{row['id']}"}, patch)
    return {**row, **patch}


def jobs() -> list[MediaOut]:
    if not db.table_exists("marketing_media"):
        return []
    rows = db.select("marketing_media", {"select": "*", "order": "created_at.desc", "limit": "60"})
    return [_media(_check(r) if r["status"] in ("waiting", "working") else r) for r in rows]


def delete_job(job_id: str) -> None:
    _ready("marketing_media")
    if not _uuid(job_id) or not db.select("marketing_media", {"select": "id", "id": f"eq.{job_id}", "limit": "1"}):
        raise HTTPException(404, "That one is gone.")
    db.delete("marketing_media", {"id": f"eq.{job_id}"})


def transcribe(audio_url: str) -> str:
    """Words from a voice note."""
    _need_ai()
    model = load_models().transcribe
    try:
        resp = _client.post(f"{NOW}/{model}", json={"audio_url": audio_url}, headers=_headers(), timeout=180)
        body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    except httpx.HTTPError:
        raise HTTPException(502, "Could not reach the transcriber. Try again.")
    if resp.status_code >= 300:
        raise HTTPException(502, _why(body) or f"The transcriber answered {resp.status_code}.")
    text = body.get("text") if isinstance(body, dict) else ""
    if not text and isinstance(body, dict) and isinstance(body.get("chunks"), list):
        text = " ".join(str(c.get("text", "")) for c in body["chunks"] if isinstance(c, dict))
    return " ".join((text or "").split())


def _uuid(value: str) -> bool:
    try:
        uuid.UUID(value)
        return True
    except ValueError:
        return False


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()
