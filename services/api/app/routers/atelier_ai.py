"""Staff-only: naming artworks with AI, and the Atelier settings that control it. Same door as the rest of the Atelier."""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import ai_naming, db
from app.catalogue import Camel
from app.deps.auth import require_staff
from app.routers.atelier import ATELIER_COLUMNS, AtelierArtwork, _clean_tags, _shape

log = logging.getLogger("uncollos.atelier.ai")
router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_staff)], include_in_schema=False)


class AiSettingsOut(Camel):
    provider: str = "fal.ai"
    key_found: bool  # whether the secret key is set in Railway; the key itself is never sent anywhere
    model: str
    rules: str
    default_rules: str
    per_batch: int
    auto: bool
    can_save: bool  # False until migration 0006 has been run


def _out(cfg: ai_naming.AiSettings) -> AiSettingsOut:
    return AiSettingsOut(key_found=ai_naming.configured(), model=cfg.model, rules=cfg.rules, default_rules=ai_naming.DEFAULT_RULES,
                         per_batch=cfg.per_batch, auto=cfg.auto, can_save=db.table_exists("app_settings"))


@router.get("/ai")
def get_ai_settings() -> AiSettingsOut:
    return _out(ai_naming.load_settings())


class AiSettingsChange(BaseModel):
    model: str | None = Field(default=None, max_length=120)
    rules: str | None = Field(default=None, max_length=ai_naming.MAX_RULES)
    per_batch: int | None = Field(default=None, ge=1, le=16)
    auto: bool | None = None


@router.patch("/ai")
def change_ai_settings(body: AiSettingsChange) -> AiSettingsOut:
    if body.model is None and body.rules is None and body.per_batch is None and body.auto is None:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    return _out(ai_naming.save_settings(body.model, body.rules, body.per_batch, body.auto))


def _row(artwork_id: str) -> dict:
    try:
        uuid.UUID(artwork_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    rows = db.select("artworks", {"select": ATELIER_COLUMNS, "id": f"eq.{artwork_id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    return rows[0]


class TestResult(Camel):
    title: str
    tags: list[str]
    seconds: float
    model: str
    tokens: int | None = None
    cost: float | None = None  # US dollars fal charged for this one call


@router.post("/ai/test")
def test_ai(artwork_id: str | None = None) -> TestResult:
    """Names one artwork exactly as the real thing would, and saves nothing. Defaults to the newest artwork."""
    if artwork_id:
        row = _row(artwork_id)
    else:
        rows = db.select("artworks", {"select": ATELIER_COLUMNS, "image_url": "not.is.null", "order": "created_at.desc", "limit": "1"})
        if not rows:
            raise HTTPException(status_code=422, detail="Upload an artwork first, then test.")
        row = rows[0]
    got = ai_naming.name_picture(row["image_url"], (row.get("categories") or {}).get("name", ""), ai_naming.load_settings())
    return TestResult(title=got.title, tags=got.tags, seconds=got.seconds, model=got.model, tokens=got.tokens, cost=got.cost)


class NameRequest(BaseModel):
    force: bool = False  # True: also rename an artwork whose title a person typed


class Named(Camel):
    artwork: AtelierArtwork
    named: bool
    reason: str | None = None


@router.post("/artworks/{artwork_id}/ai-name")
def ai_name(artwork_id: str, body: NameRequest | None = None) -> Named:
    """Name one artwork. The Atelier page calls this once per artwork, several at a time, saving each as it arrives."""
    force = bool(body and body.force)
    row = _row(artwork_id)
    if not row.get("image_url"):
        raise HTTPException(status_code=422, detail="This artwork has no picture to look at.")
    if row.get("title_by", "upload") == "staff" and not force:
        return Named(artwork=_shape(row), named=False, reason="A person already named this one.")

    got = ai_naming.name_picture(row["image_url"], (row.get("categories") or {}).get("name", ""), ai_naming.load_settings())
    patch: dict = {"title": got.title, "tags": _clean_tags(got.tags + list(row.get("tags") or []))}
    if db.column_exists("artworks", "title_by"):
        patch["title_by"] = "ai"
    rows = db.update("artworks", {"id": f"eq.{artwork_id}", "select": ATELIER_COLUMNS}, patch)
    if not rows:
        raise HTTPException(status_code=404, detail="Not found")
    log.info("artwork %s named by AI (%s, %.1fs)", artwork_id, got.model, got.seconds)
    return Named(artwork=_shape(rows[0]), named=True)
