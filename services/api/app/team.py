"""Who is staff, and what kind. The emails in STAFF_EMAILS (Railway) are always super admins and cannot be removed from the app.
Anyone else is a member of the team table, added by a super admin: an admin (daily work) or a super admin (everything)."""

import time

from fastapi import HTTPException

from app import db
from app.config import settings

SUPER = "super_admin"
ADMIN = "admin"
_TTL = 20.0  # seconds a lookup is remembered; a change from the app clears it at once
_cached: tuple[float, dict[str, dict]] | None = None


def clear_cache() -> None:
    global _cached
    _cached = None


def _table() -> dict[str, dict]:
    """The people added in the app, by email. Empty when the table is not there yet or the database cannot be reached
    (the people in STAFF_EMAILS still work, and nobody else is let in)."""
    global _cached
    if _cached and time.monotonic() - _cached[0] < _TTL:
        return _cached[1]
    try:
        if not db.table_exists("team_members"):
            return {}
        rows = db.select("team_members", {"select": "email,role,added_by,created_at", "order": "created_at"})
    except HTTPException:
        return {}
    found = {r["email"].lower(): r for r in rows}
    _cached = (time.monotonic(), found)
    return found


def role_of(email: str | None) -> str | None:
    """super_admin, admin, or None for everyone else."""
    if not email:
        return None
    key = email.strip().lower()
    if key in settings.staff_email_set:
        return SUPER
    row = _table().get(key)
    return row["role"] if row else None


def staff_emails() -> set[str]:
    return settings.staff_email_set | set(_table())


def members() -> list[dict]:
    """Fixed super admins first, then the team table, oldest first."""
    fixed = [{"email": e, "role": SUPER, "fixed": True, "added_by": "", "created_at": None} for e in sorted(settings.staff_email_set)]
    added = [{"email": r["email"].lower(), "role": r["role"], "fixed": False, "added_by": r.get("added_by") or "", "created_at": r.get("created_at")}
             for r in _table().values() if r["email"].lower() not in settings.staff_email_set]
    return fixed + added
