"""What uncollos.site reads, and where staff change it."""

from fastapi import APIRouter, Depends, HTTPException, Response

from app import db, website
from app.catalogue import Camel
from app.deps.auth import require_staff
from app.website import PAGE_TEXTS, SitePage, TextField, WebsiteSettings

router = APIRouter(include_in_schema=False)


class WebsiteOut(Camel):
    can_save: bool
    settings: WebsiteSettings
    fields: list[TextField] = []  # every fixed wording on the pages, with what it says now by default
    templates: dict[str, str] = website.SITE_TEMPLATES


@router.get("/v1/site")
def site(response: Response) -> SitePage:
    # Public data with no sign-in and no prices, so any origin may read it (uncollos.site, or a preview opened from disk).
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Cache-Control"] = "public, max-age=60"
    return website.page()


@router.get("/v1/atelier/website", dependencies=[Depends(require_staff)])
def read_website() -> WebsiteOut:
    return WebsiteOut(can_save=db.table_exists("app_settings"), settings=website.saved(), fields=PAGE_TEXTS)


@router.put("/v1/atelier/website", dependencies=[Depends(require_staff)])
def change_website(body: WebsiteSettings) -> WebsiteOut:
    if not db.table_exists("app_settings"):
        raise HTTPException(status_code=409, detail="The website settings need migration 0006, which the server applies when it starts.")
    return WebsiteOut(can_save=True, settings=website.save(body), fields=PAGE_TEXTS)
