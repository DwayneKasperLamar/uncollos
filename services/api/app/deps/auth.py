"""Who is calling? The phone sends `Authorization: Bearer <token>` (the token Supabase gave it at
sign-in). We ask Supabase whose token it is. Nothing here trusts what the phone says about itself."""

import httpx
from fastapi import Depends, Header, HTTPException
from pydantic import BaseModel

from app import team
from app.config import settings


class CurrentUser(BaseModel):
    user_id: str
    email: str | None
    role: str | None = None  # staff only: "super_admin" or "admin"
    name: str | None = None  # the name on the account, as the sign-in service holds it


def _get_user(token: str) -> dict:
    """Ask Supabase whose token this is. Raises 401 if it is not a live sign-in."""
    try:
        resp = httpx.get(
            f"{settings.supabase_url}/auth/v1/user",
            headers={"Authorization": f"Bearer {token}", "apikey": settings.supabase_anon_key},
            timeout=10,
        )
    except httpx.HTTPError:
        # Supabase unreachable. That is our problem, not a wrong sign-in, so say so honestly.
        raise HTTPException(status_code=503, detail="Sign-in check is unavailable. Try again.")
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Sign in required")
    return resp.json()


def _bearer(authorization: str | None) -> str | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    return authorization[7:].strip() or None


def require_user(authorization: str | None = Header(default=None)) -> CurrentUser:
    """Any signed-in buyer. Use as `user: CurrentUser = Depends(require_user)`.

    A plain 401 (not a hidden 404): an ordinary buyer endpoint has nothing to hide.
    Staff-only endpoints will get their own stricter check later and answer 404 to strangers.
    """
    token = _bearer(authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Sign in required")
    user = _get_user(token)
    about = user.get("user_metadata") or {}
    return CurrentUser(user_id=user["id"], email=user.get("email"), name=about.get("full_name") or about.get("name"))


def require_staff(authorization: str | None = Header(default=None)) -> CurrentUser:
    """Staff only. Anyone else (not signed in, wrong account, unconfirmed email) is told "Not found", so a
    stranger cannot even learn that staff endpoints exist. Supabase being down is still an honest 503."""
    nothing_here = HTTPException(status_code=404, detail="Not found")
    token = _bearer(authorization)
    if not token:
        raise nothing_here
    try:
        user = _get_user(token)
    except HTTPException as exc:
        raise nothing_here if exc.status_code == 401 else exc
    email = (user.get("email") or "").lower()
    # A staff email only counts once Supabase has confirmed the person owns it.
    role = team.role_of(email) if email and user.get("email_confirmed_at") else None
    if not role:
        raise nothing_here
    return CurrentUser(user_id=user["id"], email=user.get("email"), role=role)


def require_super(user: CurrentUser = Depends(require_staff)) -> CurrentUser:
    """A super admin only: prices, shipping, deleting, who is on the team. An admin is told so plainly."""
    if user.role != team.SUPER:
        raise HTTPException(status_code=403, detail="Only a super admin can do that.")
    return user
