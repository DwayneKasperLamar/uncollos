"""Talking to Paystack, which takes the buyer's money. Paystack counts in kobo (100 kobo = 1 naira).

We start a payment (Paystack gives back a web page to pay on), then ASK Paystack what happened. A message from the phone or from a
browser is never proof of payment; only Paystack's own answer is."""

import hashlib
import hmac
import logging

import httpx
from fastapi import HTTPException

from app.config import settings

log = logging.getLogger("uncollos.paystack")
_client = httpx.Client(base_url="https://api.paystack.co", timeout=20)


def configured() -> bool:
    return bool(settings.paystack_secret_key)


def _headers() -> dict:
    if not configured():
        raise HTTPException(status_code=503, detail="Payment is not switched on yet.")
    return {"Authorization": f"Bearer {settings.paystack_secret_key}"}


def start(email: str, naira: int, reference: str, callback_url: str, order_number: str) -> str:
    """Begins a payment and returns the address of Paystack's page for it."""
    body = {"email": email, "amount": naira * 100, "currency": "NGN", "reference": reference, "callback_url": callback_url,
            "metadata": {"order_number": order_number}}
    headers = _headers()
    try:
        resp = _client.post("/transaction/initialize", json=body, headers=headers)
        data = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        log.error("paystack unreachable: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not reach Paystack. Nothing was charged; try again.")
    if resp.status_code != 200 or not data.get("status"):
        log.error("paystack refused to start a payment (%s): %s", resp.status_code, str(data.get("message"))[:200])
        raise HTTPException(status_code=503, detail="Paystack could not start the payment. Nothing was charged.")
    return data["data"]["authorization_url"]


def verify(reference: str) -> dict | None:
    """What Paystack says about a payment: {"status", "amount" (kobo), "currency"}. None when it has nothing for that reference."""
    headers = _headers()
    try:
        resp = _client.get(f"/transaction/verify/{reference}", headers=headers)
        data = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        log.error("paystack unreachable: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not reach Paystack to check the payment. Try again.")
    if resp.status_code in (400, 404):
        return None  # never paid on, or not a payment of ours
    if resp.status_code != 200 or not data.get("status"):
        log.error("paystack refused a check (%s)", resp.status_code)
        raise HTTPException(status_code=503, detail="Paystack did not answer. Try again.")
    found = data.get("data") or {}
    return {"status": found.get("status"), "amount": found.get("amount") or 0, "currency": found.get("currency")}


def signature_ok(body: bytes, signature: str | None) -> bool:
    """Paystack signs its messages to us with our own secret key, so a stranger cannot fake one."""
    if not configured() or not signature:
        return False
    expected = hmac.new(settings.paystack_secret_key.encode(), body, hashlib.sha512).hexdigest()
    return hmac.compare_digest(expected.encode(), signature.encode())
