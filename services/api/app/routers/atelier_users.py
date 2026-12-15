"""Who has signed up, for super admins (the Atelier's Users page), and deleting a person.
Deleting does what the person's own "Delete my account" does (app/accounts.py): the sign-in and personal records go, paid orders are kept.
The list comes from Supabase's own sign-in records (its Admin API, with the server-only key), so there is no second copy of anyone."""

import logging
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.catalogue import Camel
from app import accounts, audit, team
from app.config import settings
from app.deps.auth import CurrentUser, require_super

log = logging.getLogger("uncollos.atelier.users")
router = APIRouter(prefix="/v1/atelier", tags=["atelier"], dependencies=[Depends(require_super)], include_in_schema=False)


class Person(Camel):
    id: str
    email: str | None = None
    name: str | None = None
    signed_up_with: str  # "email", "google" ...
    created_at: str
    last_sign_in_at: str | None = None
    email_confirmed: bool
    staff: bool


class PeoplePage(Camel):
    total: int
    page: int
    per_page: int
    new_this_week: int  # of the people on this page, so exact whenever the whole list fits on it
    people: list[Person]


def _name(meta: dict) -> str | None:
    for key in ("full_name", "name", "display_name"):
        value = meta.get(key)
        if isinstance(value, str) and value.strip():
            return " ".join(value.split())[:80]
    return None


def _when(text: str) -> datetime:
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return datetime.min.replace(tzinfo=timezone.utc)


def _person(u: dict) -> Person:
    email = u.get("email")
    provider = (u.get("app_metadata") or {}).get("provider") or "email"
    return Person(id=u["id"], email=email, name=_name(u.get("user_metadata") or {}), signed_up_with=str(provider), created_at=u.get("created_at") or "",
                  last_sign_in_at=u.get("last_sign_in_at"), email_confirmed=bool(u.get("email_confirmed_at")), staff=bool(email) and email.lower() in team.staff_emails())


@router.get("/users")
def list_people(page: int = Query(1, ge=1, le=10000), per_page: int = Query(50, ge=1, le=100)) -> PeoplePage:
    """People who have signed up, newest first."""
    try:
        resp = httpx.get(f"{settings.supabase_url}/auth/v1/admin/users", params={"page": page, "per_page": per_page},
                         headers={"apikey": settings.supabase_service_key, "Authorization": f"Bearer {settings.supabase_service_key}"}, timeout=10)
    except httpx.HTTPError as exc:
        log.error("sign-in records unreachable: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not reach the sign-in records. Try again.")
    if resp.status_code != 200:
        log.error("sign-in records refused the list (%s)", resp.status_code)
        raise HTTPException(status_code=503, detail="Could not read the list of people. Try again.")
    body = resp.json()
    raw = body.get("users", []) if isinstance(body, dict) else []
    people = sorted((_person(u) for u in raw), key=lambda p: p.created_at, reverse=True)
    try:
        total = int(resp.headers.get("x-total-count") or body.get("total") or 0)
    except (TypeError, ValueError):
        total = 0
    total = max(total, (page - 1) * per_page + len(people))
    week_ago = datetime.now(timezone.utc) - timedelta(days=7)
    return PeoplePage(total=total, page=page, per_page=per_page, new_this_week=sum(1 for p in people if _when(p.created_at) >= week_ago), people=people)


class Removal(BaseModel):
    email: str  # typed by the super admin to show they mean this person


@router.delete("/users/{user_id}", status_code=204)
def delete_person(user_id: str, body: Removal, user: CurrentUser = Depends(require_super)) -> None:
    """Deletes one person's account. The email must be typed exactly as the person has it. Team members are refused: remove them from the team first."""
    if user_id == user.user_id:
        raise HTTPException(status_code=409, detail="You cannot delete your own account here.")
    try:
        resp = httpx.get(f"{settings.supabase_url}/auth/v1/admin/users/{user_id}", timeout=10,
                         headers={"apikey": settings.supabase_service_key, "Authorization": f"Bearer {settings.supabase_service_key}"})
    except httpx.HTTPError as exc:
        log.error("sign-in records unreachable: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not reach the sign-in records. Try again.")
    if resp.status_code == 404:  # not a 404 to the page: the Atelier reads those as "you are not staff"
        raise HTTPException(status_code=409, detail="That person is not there any more. Reload the list.")
    if resp.status_code != 200:
        log.error("sign-in records refused a lookup (%s)", resp.status_code)
        raise HTTPException(status_code=503, detail="Could not read that person. Try again.")
    found = resp.json() if isinstance(resp.json(), dict) else {}
    email = (found.get("email") or "").strip().lower()
    if not email or body.email.strip().lower() != email:
        raise HTTPException(status_code=422, detail="That is not their email. Nothing was deleted.")
    accounts.delete(user_id, email, by_staff=True)
    audit.record(user, "Deleted a user account", "user", email)
