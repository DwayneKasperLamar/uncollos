"""The Atelier's activity log: who did what, and when. One write path, called by every action staff take that changes something.
It never raises into the caller (a log failure must not stop the thing being logged) and it is never edited afterwards."""

import logging

from app import db

log = logging.getLogger("uncollos.audit")
_ready: bool | None = None


def available() -> bool:
    global _ready
    if not _ready:
        _ready = db.table_exists("admin_audit")
    return bool(_ready)


def record(user, action: str, target_type: str = "", label: str = "", detail: dict | None = None) -> None:
    """`user` is the signed-in staff member (anything with an `email`)."""
    try:
        if not available():
            return
        db.insert("admin_audit", {"admin_email": (getattr(user, "email", None) or "").lower() or "unknown", "action": action[:120],
                                  "target_type": target_type[:40], "target_label": label[:160], "detail": detail or {}})
    except Exception:  # noqa: BLE001 - see the docstring
        log.warning("could not write the activity log for %s", action)


def recent(offset: int = 0, limit: int = 50, search: str = "") -> list[dict]:
    if not available():
        return []
    params = {"select": "id,admin_email,action,target_type,target_label,created_at", "order": "created_at.desc", "limit": str(limit), "offset": str(offset)}
    if search.strip():
        term = search.strip().replace(",", " ").replace("(", " ").replace(")", " ")[:60]
        params["or"] = f"(action.ilike.*{term}*,target_label.ilike.*{term}*,admin_email.ilike.*{term}*)"
    return db.select("admin_audit", params)
