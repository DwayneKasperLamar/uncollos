"""Reading from Supabase (the database), with the server-only secret key.

Supabase answers plain web requests at /rest/v1/<table> (PostgREST). The service key skips row security,
so it lives only here on the server (Railway Variables) and never goes near the phone.
"""

import logging

import httpx
from fastapi import HTTPException

from app.config import settings

log = logging.getLogger("uncollos.db")

_client = httpx.Client(
    base_url=f"{settings.supabase_url}/rest/v1",
    headers={"apikey": settings.supabase_service_key, "Authorization": f"Bearer {settings.supabase_service_key}"},
    timeout=10,
)


def select(table: str, params: dict[str, str]) -> list[dict]:
    """GET rows from a table. Any failure becomes an honest 503 (our side is down), never a wrong answer."""
    try:
        resp = _client.get(f"/{table}", params=params)
    except httpx.HTTPError as exc:
        log.error("database unreachable (%s): %s", table, exc)
        raise HTTPException(status_code=503, detail="The catalogue is unavailable. Try again.")
    if resp.status_code != 200:
        log.error("database refused %s (%s): %s", table, resp.status_code, resp.text[:300])
        raise HTTPException(status_code=503, detail="The catalogue is unavailable. Try again.")
    return resp.json()


def column_exists(table: str, column: str) -> bool:
    """Does this column exist yet? Lets the server run before a new migration has been run in Supabase.
    PostgREST answers 400 for an unknown column; any other failure is a real outage and is raised, never guessed."""
    try:
        resp = _client.get(f"/{table}", params={"select": column, "limit": "1"})
    except httpx.HTTPError as exc:
        log.error("database unreachable (%s): %s", table, exc)
        raise HTTPException(status_code=503, detail="The catalogue is unavailable. Try again.")
    if resp.status_code == 200:
        return True
    if resp.status_code == 400:
        return False
    log.error("database refused %s.%s check (%s): %s", table, column, resp.status_code, resp.text[:200])
    raise HTTPException(status_code=503, detail="The catalogue is unavailable. Try again.")


def _reason(resp: httpx.Response) -> str:
    """The database's own words for why it said no (for staff pages only; the phone never sees this)."""
    try:
        body = resp.json()
        text = " ".join(str(body.get(k)) for k in ("message", "details", "hint") if body.get(k))
    except ValueError:
        text = resp.text
    return " ".join(text.split())[:240]


def _refused(what: str, resp: httpx.Response, explain: bool = False) -> HTTPException:
    log.error("database refused %s (%s): %s", what, resp.status_code, resp.text[:300])
    if explain and resp.status_code != 409:
        return HTTPException(status_code=503, detail=f"The database refused to save: {_reason(resp)}")
    if resp.status_code == 409:
        return HTTPException(status_code=409, detail="That already exists.")
    return HTTPException(status_code=503, detail="Could not save. Try again.")


def _unreachable(what: str, exc: Exception) -> HTTPException:
    log.error("database unreachable (%s): %s", what, exc)
    return HTTPException(status_code=503, detail="Could not save. Try again.")


def insert(table: str, row: dict, explain: bool = False) -> dict:
    """Add one row and return it as saved. `explain` puts the database's own reason in the error (staff pages only)."""
    try:
        resp = _client.post(f"/{table}", json=row, headers={"Prefer": "return=representation"})
    except httpx.HTTPError as exc:
        raise _unreachable(table, exc)
    if resp.status_code != 201:
        raise _refused(table, resp, explain)
    return resp.json()[0]


def update(table: str, params: dict[str, str], patch: dict) -> list[dict]:
    """Change the rows matching `params`; returns them as saved (empty if nothing matched)."""
    try:
        resp = _client.patch(f"/{table}", params=params, json=patch, headers={"Prefer": "return=representation"})
    except httpx.HTTPError as exc:
        raise _unreachable(table, exc)
    if resp.status_code != 200:
        raise _refused(table, resp)
    return resp.json()


def table_exists(table: str) -> bool:
    """Does this table exist yet? Same idea as column_exists, for a table a new migration adds."""
    try:
        resp = _client.get(f"/{table}", params={"select": "*", "limit": "1"})
    except httpx.HTTPError as exc:
        log.error("database unreachable (%s): %s", table, exc)
        raise HTTPException(status_code=503, detail="The catalogue is unavailable. Try again.")
    if resp.status_code == 200:
        return True
    if resp.status_code in (400, 404):
        return False
    log.error("database refused %s check (%s): %s", table, resp.status_code, resp.text[:200])
    raise HTTPException(status_code=503, detail="The catalogue is unavailable. Try again.")


def upsert(table: str, row: dict, on_conflict: str) -> dict:
    """Add a row, or replace the one with the same `on_conflict` column. Returns it as saved."""
    try:
        resp = _client.post(f"/{table}", params={"on_conflict": on_conflict}, json=row,
                            headers={"Prefer": "resolution=merge-duplicates,return=representation"})
    except httpx.HTTPError as exc:
        raise _unreachable(table, exc)
    if resp.status_code not in (200, 201):
        raise _refused(table, resp)
    return resp.json()[0]


def delete(table: str, params: dict[str, str]) -> None:
    """Remove the rows matching `params` (never call it without one)."""
    if not params:
        raise ValueError("delete needs a filter")
    try:
        resp = _client.delete(f"/{table}", params=params)
    except httpx.HTTPError as exc:
        raise _unreachable(table, exc)
    if resp.status_code not in (200, 204):
        raise _refused(table, resp)
