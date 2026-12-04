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
