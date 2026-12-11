"""Who can use the Atelier. `/me` tells the signed-in person what they are (the phone app shows its Atelier row only to staff);
the team list and changes are for super admins only. The server decides every time: hiding a button is never the lock."""

import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from app import audit, db, team
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_staff, require_super

router = APIRouter(prefix="/v1/atelier", tags=["atelier"], include_in_schema=False)

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class Me(Camel):
    email: str
    role: Literal["admin", "super_admin"]


class Member(Camel):
    email: str
    role: Literal["admin", "super_admin"]
    fixed: bool  # kept on the server: it cannot be changed or removed here
    added_by: str = ""
    created_at: str | None = None


class TeamOut(Camel):
    ready: bool
    members: list[Member] = []


@router.get("/me")
def me(user: CurrentUser = Depends(require_staff)) -> Me:
    return Me(email=(user.email or "").lower(), role=user.role)  # type: ignore[arg-type]


def _out() -> TeamOut:
    return TeamOut(ready=True, members=[Member(**m) for m in team.members()])


def _ready() -> None:
    if not db.table_exists("team_members"):
        raise HTTPException(status_code=409, detail="The team list is not set up yet. The server sets it up when it starts: wait a minute and try again.")


@router.get("/team")
def list_team(user: CurrentUser = Depends(require_super)) -> TeamOut:
    if not db.table_exists("team_members"):
        return TeamOut(ready=False, members=[Member(**m) for m in team.members()])
    return _out()


class NewMember(Camel):
    email: str
    role: Literal["admin", "super_admin"] = "admin"


@router.post("/team", status_code=201)
def add_member(body: NewMember, user: CurrentUser = Depends(require_super)) -> TeamOut:
    """Adds someone, or changes their kind. They sign up in the app with this email and confirm it; the Atelier row appears then."""
    _ready()
    email = body.email.strip().lower()
    if len(email) > 254 or not EMAIL.match(email):
        raise HTTPException(status_code=422, detail="That does not look like an email address.")
    if email in team.settings.staff_email_set:
        raise HTTPException(status_code=409, detail="That person is a super admin kept on the server already.")
    if email == (user.email or "").lower():
        raise HTTPException(status_code=409, detail="You cannot change your own kind.")
    if email in team._table():
        db.update("team_members", {"email": f"eq.{email}"}, {"role": body.role})
    else:
        db.insert("team_members", {"email": email, "role": body.role, "added_by": (user.email or "").lower()}, explain=True)
    team.clear_cache()
    audit.record(user, f"Made someone {'a super admin' if body.role == 'super_admin' else 'an admin'}", "team", email)
    return _out()


@router.delete("/team/{email}")
def remove_member(email: str, user: CurrentUser = Depends(require_super)) -> TeamOut:
    _ready()
    key = email.strip().lower()
    if key in team.settings.staff_email_set:
        raise HTTPException(status_code=409, detail="That super admin is kept on the server and cannot be removed here.")
    if key == (user.email or "").lower():
        raise HTTPException(status_code=409, detail="You cannot remove yourself.")
    if key not in team._table():
        raise HTTPException(status_code=404, detail="Not found")
    db.delete("team_members", {"email": f"eq.{key}"})
    team.clear_cache()
    audit.record(user, "Removed someone from the team", "team", key)
    return _out()
