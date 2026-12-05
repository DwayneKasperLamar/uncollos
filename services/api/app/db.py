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


def _refused(what: str, resp: httpx.Response) -> HTTPException:
    log.error("database refused %s (%s): %s", what, resp.status_code, resp.text[:300])
    if resp.status_code == 409:
        return HTTPException(status_code=409, detail="That already exists.")
    return HTTPException(status_code=503, detail="Could not save. Try again.")


def _unreachable(what: str, exc: Exception) -> HTTPException:
    log.error("database unreachable (%s): %s", what, exc)
    return HTTPException(status_code=503, detail="Could not save. Try again.")


def insert(table: str, row: dict) -> dict:
    """Add one row and return it as saved."""
    try:
        resp = _client.post(f"/{table}", json=row, headers={"Prefer": "return=representation"})
    except httpx.HTTPError as exc:
        raise _unreachable(table, exc)
    if resp.status_code != 201:
        raise _refused(table, resp)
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


# Supabase Storage answers on its own address, with the same secret key.
_storage = httpx.Client(
    base_url=f"{settings.supabase_url}/storage/v1",
    headers={"apikey": settings.supabase_service_key, "Authorization": f"Bearer {settings.supabase_service_key}"},
    timeout=60,
)


def storage_upload(bucket: str, path: str, data: bytes, content_type: str) -> None:
    """Put a file in a bucket. Never overwrites an existing file."""
    try:
        resp = _storage.post(f"/object/{bucket}/{path}", content=data, headers={"Content-Type": content_type, "x-upsert": "false"})
    except httpx.HTTPError as exc:
        raise _unreachable(f"storage {bucket}", exc)
    if resp.status_code not in (200, 201):
        raise _refused(f"storage {bucket}", resp)


def storage_remove(bucket: str, paths: list[str]) -> None:
    """Best effort: used only to tidy up after a failed save, so it never raises."""
    try:
        _storage.request("DELETE", f"/object/{bucket}", json={"prefixes": paths})
    except httpx.HTTPError as exc:
        log.warning("could not remove %s from %s: %s", paths, bucket, exc)


def public_url(bucket: str, path: str) -> str:
    return f"{settings.supabase_url}/storage/v1/object/public/{bucket}/{path}"
