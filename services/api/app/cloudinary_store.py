"""Photo storage: Cloudinary, in the account shared with Dwayne's other projects.

Everything of ours lives under one root folder (default "Uncollos", set by CLOUDINARY_ROOT_FOLDER) so it never
mixes with another project's files, and inside it one subfolder per kind of thing we save:

    Uncollos/artworks/<id>   the 1600 px copy the app shows (public, served from Cloudinary's CDN)
    Uncollos/originals/<id>  the untouched original for printing (private: no public address exists for it)

More subfolders (creators, orders) are added the same way when those features exist.

Requests are "signed": a fingerprint made with the secret proves they came from us, and the secret itself is
never sent. We only ever create or remove files inside our own root folder, because the account is shared.
"""

import hashlib
import logging
import time

import httpx
from fastapi import HTTPException

from app.config import settings

log = logging.getLogger("uncollos.cloudinary")

ARTWORKS = "artworks"
ORIGINALS = "originals"

_client = httpx.Client(timeout=90)


def configured() -> bool:
    return bool(settings.cloudinary_cloud_name and settings.cloudinary_api_key and settings.cloudinary_api_secret)


def sized(url: str | None, width: int) -> str | None:
    """A smaller copy of one of our own pictures for lists, made by Cloudinary on the fly (a 1600 px picture is far too heavy
    for a grid of small cards). Anything that is not a Cloudinary address has no smaller copy: None, and the full picture is used."""
    if url and "res.cloudinary.com" in url and "/upload/" in url:
        return url.replace("/upload/", f"/upload/w_{width},c_limit,q_auto,f_auto/", 1)
    return None


def folder(kind: str) -> str:
    return f"{settings.cloudinary_root_folder}/{kind}"


def signature(params: dict, secret: str) -> str:
    """Cloudinary's rule: the parameters in name order (not the file or the key), then the secret, SHA-1."""
    text = "&".join(f"{k}={params[k]}" for k in sorted(params))
    return hashlib.sha1((text + secret).encode()).hexdigest()


def _endpoint(action: str) -> str:
    return f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/image/{action}"


def _unavailable(message: str) -> HTTPException:
    return HTTPException(status_code=503, detail=message)


def upload(kind: str, name: str, data: bytes, content_type: str, private: bool = False) -> dict:
    """Save one picture as <root>/<kind>/<name>. Returns {"url": ..., "public_id": ...}. Never overwrites."""
    if not configured():
        raise _unavailable("Photo storage is not set up yet. Add the Cloudinary settings in Railway.")
    # `folder` sets both the Media Library folder and the start of the public id, in either of Cloudinary's folder modes.
    signed = {"folder": folder(kind), "overwrite": "false", "public_id": name, "timestamp": int(time.time()), "type": "private" if private else "upload"}
    form = {**signed, "api_key": settings.cloudinary_api_key, "signature": signature(signed, settings.cloudinary_api_secret)}
    try:
        resp = _client.post(_endpoint("upload"), data=form, files={"file": (name, data, content_type)})
    except httpx.HTTPError as exc:
        log.error("cloudinary unreachable: %s", exc)
        raise _unavailable("Could not reach the photo store. Try again.")
    body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    if resp.status_code != 200:
        why = (body.get("error") or {}).get("message") or f"status {resp.status_code}"
        log.error("cloudinary refused an upload (%s): %s", resp.status_code, why)
        what = "the private original" if private else "the copy the app shows"
        hint = " Cloudinary says this API key is not allowed to do that: open Cloudinary > Settings > API Keys, check what this key may do (it must be allowed to upload), or use a key that can." if "permission" in why.lower() else ""
        raise _unavailable(f"The photo store refused {what}: {why}.{hint}")
    return {"url": body["secure_url"], "public_id": body["public_id"]}


def destroy(public_id: str, private: bool = False) -> None:
    """Best effort: used only to tidy up after a failed save, so it never raises. Refuses anything outside our folder."""
    if not configured() or not public_id.startswith(f"{settings.cloudinary_root_folder}/"):
        return
    signed = {"invalidate": "true", "public_id": public_id, "timestamp": int(time.time()), "type": "private" if private else "upload"}
    form = {**signed, "api_key": settings.cloudinary_api_key, "signature": signature(signed, settings.cloudinary_api_secret)}
    try:
        _client.post(_endpoint("destroy"), data=form)
    except httpx.HTTPError as exc:
        log.warning("could not remove %s from the photo store: %s", public_id, exc)
