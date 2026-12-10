"""What the phone needs to sign people in, and the page people land on after confirming their email.

The phone sends passwords straight to Supabase (the sign-in service), so they never pass through this server. To do that it needs
Supabase's address and PUBLIC key: the same two values every web app shows its visitors. The secret key is never sent anywhere."""

from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import FileResponse, HTMLResponse

from app.catalogue import Camel
from app.config import settings

router = APIRouter()


class AuthConfig(Camel):
    url: str
    anon_key: str


@router.get("/v1/auth/config")
def auth_config() -> AuthConfig:
    return AuthConfig(url=settings.supabase_url, anon_key=settings.supabase_anon_key)


def plain_page(title: str, line: str, extra: str = "") -> HTMLResponse:
    """A small page of our own, for the moments someone lands in a browser. Only fixed words go in: never anything from the request."""
    html = (
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        f"<meta name=\"robots\" content=\"noindex\"><title>{title}</title><style>"
        "body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B0B0C;color:#F5F5F4;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}"
        "i{display:block;width:44px;height:44px;border-radius:50%;background:#FFC107;margin:0 auto 18px}h1{font-size:22px;margin:0 0 8px}p{margin:0;color:#9A9AA2}"
        "a{display:inline-block;margin-top:20px;padding:12px 22px;border-radius:999px;background:#FFC107;color:#0B0B0C;font-weight:700;text-decoration:none}"
        f"</style></head><body><main><i></i><h1>{title}</h1><p>{line}</p>{extra}</main></body></html>"
    )
    return HTMLResponse(html, headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex"})


@router.get("/confirmed", include_in_schema=False)
def confirmed() -> HTMLResponse:
    return plain_page("Email confirmed", "Go back to Uncollos and log in.")


# The page the "reset your password" email opens: it takes the key from the address and sets the new password straight with Supabase.
STATIC = Path(__file__).resolve().parent.parent / "static"
RESET_SECURITY = {
    "Content-Security-Policy": (
        f"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self' {settings.supabase_url}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    ),
    "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store", "X-Robots-Tag": "noindex",
}


@router.get("/reset", include_in_schema=False)
def reset_page() -> HTMLResponse:
    return HTMLResponse((STATIC / "reset.html").read_text(encoding="utf-8"), headers=RESET_SECURITY)


@router.get("/reset.js", include_in_schema=False)
def reset_script() -> FileResponse:
    return FileResponse(STATIC / "reset.js", media_type="text/javascript", headers=RESET_SECURITY)


@router.get("/brand/logo.png", include_in_schema=False)
def brand_logo() -> FileResponse:
    """The Uncollos face, at an address emails can point to (an email cannot carry a file from the phone or the computer)."""
    return FileResponse(STATIC / "brand" / "logo.png", media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})
