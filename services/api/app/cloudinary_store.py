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
import queue
import re
import threading
import time
import uuid
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException

from app.config import settings

log = logging.getLogger("uncollos.cloudinary")

ARTWORKS = "artworks"
ORIGINALS = "originals"
HOME = "home"  # photos staff put on the app's Home
EVENTS = "events"  # an event's cover picture
PROOFS = "proofs"  # the documents a creator sends to show a piece is theirs (private: only staff open them)
MEMES = "memes"  # the clean meme files (private: handed out only to people who bought them)
MEME_PREVIEWS = "meme-previews"  # the small copies with "uncollos" written faintly across (public)
MARKETING = "marketing"  # pictures, videos and voice notes staff give the AI on the Marketing page

_client = httpx.Client(timeout=90)


def configured() -> bool:
    return bool(settings.cloudinary_cloud_name and settings.cloudinary_api_key and settings.cloudinary_api_secret)


def sized(url: str | None, width: int, trim: bool = False) -> str | None:
    """A smaller copy of one of our own pictures for lists, made by Cloudinary on the fly (a 1600 px picture is far too heavy
    for a grid of small cards). Anything that is not a Cloudinary address has no smaller copy: None, and the full picture is used."""
    if url and "res.cloudinary.com" in url and "/upload/" in url:
        cut = "e_trim:12/" if trim else ""  # takes away a plain border of one colour (the white around a framed mock-up)
        return url.replace("/upload/", f"/upload/{cut}w_{width},c_limit,q_auto,f_auto/", 1)
    return None


# ---- Framed photos with their studio backdrop removed.
# A framed piece is a photo of the frame on a light, shaded backdrop. e_trim only cuts a border of ONE flat colour, so the shaded part stayed
# and showed as a grey box behind the frame on a dark screen. Cloudinary's background removal keeps the frame and its shadow and makes the
# rest see-through. It is slow the first time (Cloudinary answers 423 "still working") and costs credits once per derived picture, so:
# the server asks for each clean copy once, in the background, and hands it out only once Cloudinary has it ready. Until then, and for
# any photo it fails on, the old trimmed copy is used. Nobody ever sees a blank picture.
_clean_state: dict[str, bool] = {}  # clean address -> True ready, False failed (use the trimmed copy)
_clean_queue: "queue.Queue[str]" = queue.Queue()
_clean_worker: threading.Thread | None = None
_clean_lock = threading.Lock()
CLEAN_TRIES, CLEAN_WAIT = 15, 4.0  # about a minute of "still working" before giving up on a photo


def clean_address(url: str, width: int) -> str:
    return url.replace("/upload/", f"/upload/e_background_removal/e_trim/w_{width},c_limit,q_auto,f_auto/", 1)


def _ask_cloudinary(clean: str) -> bool:
    for _ in range(CLEAN_TRIES):
        try:
            res = _client.get(clean, headers={"Accept": "image/webp,image/*"})
        except httpx.HTTPError:
            return False
        if res.status_code == 200:
            return True
        if res.status_code != 423:  # 423: Cloudinary is still working on it
            log.warning("background removal refused (%s %s) for %s", res.status_code, res.headers.get("x-cld-error", ""), clean)
            return False
        time.sleep(CLEAN_WAIT)
    return False


def _clean_loop() -> None:
    while True:
        clean = _clean_queue.get()
        _clean_state[clean] = _ask_cloudinary(clean)


def _start_cleaning(clean: str) -> None:
    global _clean_worker
    with _clean_lock:
        if clean in _clean_state:
            return
        _clean_state[clean] = False  # until Cloudinary says it is ready, the trimmed copy is used
        _clean_queue.put(clean)
        if _clean_worker is None or not _clean_worker.is_alive():
            _clean_worker = threading.Thread(target=_clean_loop, name="clean-frames", daemon=True)
            _clean_worker.start()


def framed_thumb(url: str | None, width: int) -> str | None:
    """A framed photo for a card: the clean copy (backdrop removed) once Cloudinary has made it, the trimmed copy until then."""
    trimmed = sized(url, width, trim=True)
    if not trimmed or not url or not settings.clean_framed_photos:
        return trimmed
    clean = clean_address(url, width)
    if _clean_state.get(clean):
        return clean
    if clean not in _clean_state:
        _start_cleaning(clean)
    return trimmed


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


def upload_media(kind: str, name: str, data: bytes, content_type: str) -> dict:
    """Save a picture, video or sound (Cloudinary keeps sound as "video"). Returns {"url": ..., "public_id": ...}."""
    if not configured():
        raise _unavailable("Photo storage is not set up yet. Add the Cloudinary settings in Railway.")
    resource = "image" if content_type.startswith("image/") else "video"
    signed = {"folder": folder(kind), "overwrite": "false", "public_id": name, "timestamp": int(time.time())}
    form = {**signed, "api_key": settings.cloudinary_api_key, "signature": signature(signed, settings.cloudinary_api_secret)}
    try:
        resp = _client.post(f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/{resource}/upload", data=form,
                            files={"file": (name, data, content_type)}, timeout=180)
    except httpx.HTTPError as exc:
        log.error("cloudinary unreachable: %s", exc)
        raise _unavailable("Could not reach the photo store. Try again.")
    body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    if resp.status_code != 200:
        why = (body.get("error") or {}).get("message") or f"status {resp.status_code}"
        raise _unavailable(f"The photo store refused that file: {why}.")
    return {"url": body["secure_url"], "public_id": body["public_id"]}


def private_link(public_id: str, ext: str, seconds: int = 600) -> str:
    """A short-lived address for ONE private file (a creator's proof). Cloudinary's own signed download: it stops working after `seconds`."""
    if not configured():
        raise _unavailable("Photo storage is not set up yet. Add the Cloudinary settings in Railway.")
    now = int(time.time())
    signed = {"expires_at": now + seconds, "format": ext, "public_id": public_id, "timestamp": now, "type": "private"}
    query = {**signed, "api_key": settings.cloudinary_api_key, "signature": signature(signed, settings.cloudinary_api_secret)}
    return _endpoint("download") + "?" + urlencode(query)


VIDEOS = "videos"
TRANSFORM_LIMIT_BYTES = 90 * 1024 * 1024  # bigger films are served as uploaded: Cloudinary may refuse to convert very large video on the fly


def _ext(url: str, ext: str) -> str:
    return re.sub(r"\.[A-Za-z0-9]{2,5}$", f".{ext}", url)


def video_play_url(url: str, size: int | None) -> str:
    """What the phone plays: a 720 px wide MP4 made by Cloudinary (light on data), or the file as uploaded when it is too big to convert."""
    if "res.cloudinary.com" in url and "/video/upload/" in url and size and size <= TRANSFORM_LIMIT_BYTES:
        return _ext(url, "mp4").replace("/video/upload/", "/video/upload/c_limit,w_720,q_auto,f_mp4/", 1)
    return url


def video_poster_url(url: str, width: int = 640) -> str | None:
    """A still picture of the first frame, for grids and for before the film starts. None when the address is not Cloudinary's."""
    if "res.cloudinary.com" in url and "/video/upload/" in url:
        return _ext(url, "jpg").replace("/video/upload/", f"/video/upload/so_0,c_limit,w_{width},q_auto,f_jpg/", 1)
    return None


def video_upload_ticket() -> dict:
    """Everything the Atelier page needs to send a film straight to Cloudinary (films are too big to pass through this server).
    The signature only allows our own folder and one new name; the secret never leaves the server."""
    if not configured():
        raise _unavailable("Video storage is not set up yet. Add the Cloudinary settings in Railway.")
    name = str(uuid.uuid4())
    signed = {"folder": folder(VIDEOS), "public_id": name, "timestamp": int(time.time())}
    return {"uploadUrl": f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/video/upload", "apiKey": settings.cloudinary_api_key,
            "signature": signature(signed, settings.cloudinary_api_secret), "publicId": f"{folder(VIDEOS)}/{name}", **signed}


def video_info(public_id: str) -> dict:
    """What Cloudinary says about a film we were just sent: {duration, width, height, bytes, url}. Raises 422 if it is not there."""
    if not configured():
        raise _unavailable("Video storage is not set up yet. Add the Cloudinary settings in Railway.")
    url = f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/resources/video/upload/{public_id}"
    try:
        resp = _client.get(url, auth=(settings.cloudinary_api_key, settings.cloudinary_api_secret))
    except httpx.HTTPError as exc:
        log.error("cloudinary unreachable: %s", exc)
        raise _unavailable("Could not reach the video store. Try again.")
    if resp.status_code == 404:
        raise HTTPException(status_code=422, detail="That film did not arrive. Upload it again.")
    if resp.status_code != 200:
        log.error("cloudinary refused a video lookup (%s): %s", resp.status_code, resp.text[:200])
        raise _unavailable("The video store did not answer. Try again.")
    body = resp.json()
    return {"duration": float(body.get("duration") or 0), "width": int(body.get("width") or 0), "height": int(body.get("height") or 0),
            "bytes": int(body.get("bytes") or 0), "url": body.get("secure_url", "")}


def destroy_video(public_id: str) -> None:
    """Best effort, like destroy(): only inside our own folder."""
    if not configured() or not public_id.startswith(f"{settings.cloudinary_root_folder}/{VIDEOS}/"):
        return
    signed = {"invalidate": "true", "public_id": public_id, "timestamp": int(time.time())}
    form = {**signed, "api_key": settings.cloudinary_api_key, "signature": signature(signed, settings.cloudinary_api_secret)}
    try:
        _client.post(f"https://api.cloudinary.com/v1_1/{settings.cloudinary_cloud_name}/video/destroy", data=form)
    except httpx.HTTPError as exc:
        log.warning("could not remove %s from the video store: %s", public_id, exc)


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
