"""Who is calling? The phone sends `Authorization: Bearer <token>` (the token Supabase gave it at
sign-in). We ask Supabase whose token it is. Nothing here trusts what the phone says about itself."""

import httpx
from fastapi import Header, HTTPException
from pydantic import BaseModel

from app.config import settings


class CurrentUser(BaseModel):
    user_id: str
    email: str | None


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
    return CurrentUser(user_id=user["id"], email=user.get("email"))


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
    if not email or not user.get("email_confirmed_at") or email not in settings.staff_email_set:
        raise nothing_here
    return CurrentUser(user_id=user["id"], email=user.get("email"))
