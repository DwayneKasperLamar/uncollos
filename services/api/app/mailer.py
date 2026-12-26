"""Sending email through Resend. Best effort and never a reason for something else to fail: a store is also told inside the app, so a
missing key or a bounced address only means no email."""

import logging

import httpx

from app.config import settings

log = logging.getLogger("uncollos.mailer")


def configured() -> bool:
    return bool(settings.resend_api_key)


def send(to: str | None, subject: str, text: str, html: str = "") -> bool:
    """True when Resend accepted the message."""
    if not configured() or not to or "@" not in to:
        return False
    try:
        resp = httpx.post("https://api.resend.com/emails", headers={"Authorization": f"Bearer {settings.resend_api_key}"}, timeout=10,
                          json={"from": settings.mail_from, "to": [to], "subject": subject[:200], "text": text[:5000], **({"html": html} if html else {})})
    except httpx.HTTPError as exc:
        log.warning("could not reach Resend: %s", type(exc).__name__)
        return False
    if resp.status_code >= 300:
        log.warning("Resend refused an email (%s): %s", resp.status_code, resp.text[:200])
        return False
    return True
