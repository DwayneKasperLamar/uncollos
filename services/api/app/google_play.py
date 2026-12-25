"""Checking a Google Play payment with Google, before anything is handed over.

The phone says "I paid, here is the purchase token". The phone is never believed: the server asks Google's own Play Developer API
what that token is (which product, paid or not, and the two labels we gave it when the purchase started), then marks it used
("consumed") so the same price product can be bought again for another meme.

It needs one secret, GOOGLE_PLAY_SERVICE_ACCOUNT: the JSON key of a Google Cloud service account that was given access in
Play Console (Users and permissions: "View financial data" and "Manage orders"). Without it, meme payments are off and the app
shows Buy greyed. The key is only ever on the server.
"""

import base64
import hashlib
import json
import logging
import threading
import time
from dataclasses import dataclass
from urllib.parse import quote

import httpx
from fastapi import HTTPException

from app.config import settings

log = logging.getLogger("uncollos.google_play")

SCOPE = "https://www.googleapis.com/auth/androidpublisher"
API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications"
PACKAGE = "com.blaxksheep.uncollos"

_client = httpx.Client(timeout=20)
_token: dict = {"value": "", "until": 0.0}
_lock = threading.Lock()


def _key() -> dict | None:
    raw = settings.google_play_service_account.strip()
    if not raw:
        return None
    try:
        key = json.loads(raw)
    except ValueError:
        log.error("GOOGLE_PLAY_SERVICE_ACCOUNT is not valid JSON")
        return None
    return key if key.get("client_email") and key.get("private_key") else None


def configured() -> bool:
    return _key() is not None


def account_label(user_id: str) -> str:
    """What the phone tells Google about who is buying (obfuscatedAccountId): a one-way fingerprint of their account, never the id itself."""
    return hashlib.sha256(f"uncollos:{user_id}".encode()).hexdigest()[:64]


def item_label(kind: str, item_id: str) -> str:
    """What the phone tells Google is being bought (obfuscatedProfileId), so a token for one meme cannot be used for another."""
    return f"{kind}:{item_id}"


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _access_token() -> str:
    """A short-lived Google access token, made from the service account key (a signed JWT, the standard Google server-to-server sign-in)."""
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding

    key = _key()
    if not key:
        raise HTTPException(status_code=503, detail="Meme payments are not switched on yet.")
    with _lock:
        if _token["value"] and time.time() < _token["until"]:
            return _token["value"]
        now = int(time.time())
        head = _b64(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
        claims = _b64(json.dumps({"iss": key["client_email"], "scope": SCOPE, "aud": key.get("token_uri", "https://oauth2.googleapis.com/token"), "iat": now, "exp": now + 3600}).encode())
        private = serialization.load_pem_private_key(key["private_key"].encode(), password=None)
        signature = _b64(private.sign(f"{head}.{claims}".encode(), padding.PKCS1v15(), hashes.SHA256()))
        try:
            res = _client.post(key.get("token_uri", "https://oauth2.googleapis.com/token"),
                               data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": f"{head}.{claims}.{signature}"})
        except httpx.HTTPError as exc:
            log.error("google sign-in unreachable: %s", exc)
            raise HTTPException(status_code=503, detail="Could not reach Google to check the payment. Try again.")
        if res.status_code != 200:
            log.error("google refused the service account (%s): %s", res.status_code, res.text[:300])
            raise HTTPException(status_code=503, detail="Could not check the payment with Google. Try again later.")
        body = res.json()
        _token["value"], _token["until"] = body["access_token"], time.time() + int(body.get("expires_in", 3600)) - 120
        return _token["value"]


@dataclass
class Checked:
    product_id: str
    order_id: str | None
    account: str
    item: str
    consumed: bool


def check(product_id: str, purchase_token: str) -> Checked:
    """What Google says about this token. Raises 402 when it is not a completed payment, 503 when Google cannot be asked."""
    url = f"{API}/{PACKAGE}/purchases/products/{quote(product_id, safe='')}/tokens/{quote(purchase_token, safe='')}"
    try:
        res = _client.get(url, headers={"Authorization": f"Bearer {_access_token()}"})
    except httpx.HTTPError as exc:
        log.error("google play unreachable: %s", exc)
        raise HTTPException(status_code=503, detail="Could not reach Google to check the payment. Try again.")
    if res.status_code in (400, 404, 410):
        raise HTTPException(status_code=402, detail="Google does not know this payment.")
    if res.status_code != 200:
        log.error("google play refused a purchase check (%s): %s", res.status_code, res.text[:300])
        raise HTTPException(status_code=503, detail="Could not check the payment with Google. Try again later.")
    body = res.json()
    if body.get("purchaseState") != 0:  # 0 paid, 1 cancelled, 2 pending (cash payments not yet made)
        raise HTTPException(status_code=402, detail="This payment is not complete yet." if body.get("purchaseState") == 2 else "This payment was cancelled.")
    return Checked(product_id=body.get("productId") or product_id, order_id=body.get("orderId"), account=body.get("obfuscatedExternalAccountId") or "",
                   item=body.get("obfuscatedExternalProfileId") or "", consumed=body.get("consumptionState") == 1)


def consume(product_id: str, purchase_token: str) -> None:
    """Mark the payment used, so the same price product can be bought again. Best effort: the phone also finishes it."""
    url = f"{API}/{PACKAGE}/purchases/products/{quote(product_id, safe='')}/tokens/{quote(purchase_token, safe='')}:consume"
    try:
        res = _client.post(url, headers={"Authorization": f"Bearer {_access_token()}"})
        if res.status_code not in (200, 204):
            log.warning("google play did not consume a purchase (%s): %s", res.status_code, res.text[:200])
    except (httpx.HTTPError, HTTPException) as exc:
        log.warning("could not consume a purchase: %s", exc)
