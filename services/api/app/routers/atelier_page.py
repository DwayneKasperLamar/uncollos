"""The staff web page (a single HTML file and its scripts). It holds no secrets: it signs staff in with Supabase's
public address and public key (the same ones any web app shows its visitors), then calls /v1/atelier with the token."""

from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import FileResponse, HTMLResponse

from app.config import settings

router = APIRouter(include_in_schema=False)
STATIC = Path(__file__).resolve().parent.parent / "static"

# Only this page's own script runs (pictures and videos the AI studio made come from fal.media); it may talk to this server, to Supabase (sign-in only) and to Cloudinary (films go straight there, they are too big to pass through here), and show pictures stored in Cloudinary (and older ones in Supabase).
SECURITY = {
    "Content-Security-Policy": (
        f"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' https://res.cloudinary.com https://*.fal.media https://fal.media {settings.supabase_url} data: blob:; "
        f"media-src 'self' https://res.cloudinary.com https://*.fal.media https://fal.media blob:; "
        f"connect-src 'self' {settings.supabase_url} https://api.cloudinary.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    ),
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex",
}


@router.get("/atelier")
def atelier_page() -> HTMLResponse:
    html = (STATIC / "atelier.html").read_text(encoding="utf-8")
    html = html.replace("__SUPABASE_URL__", settings.supabase_url).replace("__SUPABASE_ANON_KEY__", settings.supabase_anon_key)
    return HTMLResponse(html, headers=SECURITY)


@router.get("/atelier/atelier.js")
def atelier_script() -> FileResponse:
    return FileResponse(STATIC / "atelier.js", media_type="text/javascript", headers=SECURITY)


@router.get("/atelier/frame3d.js")
def atelier_3d_script() -> FileResponse:
    """The app's own 3D frame maths (made from apps/mobile by scripts/build_atelier_3d.js)."""
    return FileResponse(STATIC / "frame3d.js", media_type="text/javascript", headers=SECURITY)
