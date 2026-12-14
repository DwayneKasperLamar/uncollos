"""Web pages people reach without the app: the certificate a scanned sticker opens, the file that lets Android open those links
inside Uncollos, and the privacy, terms and account-deletion pages Google Play asks for."""

import html
from datetime import date
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse

from app import certificates
from app.config import settings

router = APIRouter(include_in_schema=False)

ANDROID_PACKAGE = "com.blaxksheep.uncollos"
LEGAL = Path(__file__).resolve().parent.parent / "legal"
CONTACT = "privacy@uncollos.site"

STYLE = (
    ":root{--bg:#F6F6F4;--card:#fff;--ink:#0B0B0C;--muted:#6B6B73;--line:#E6E6E1;--accent:#FFC107;--on:#0B0B0C}"
    "@media(prefers-color-scheme:dark){:root{--bg:#0B0B0C;--card:#161618;--ink:#F5F5F4;--muted:#9A9AA2;--line:#2A2A2E}}"
    "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,sans-serif;padding:20px 16px 40px}"
    "main{max-width:420px;margin:0 auto}header{display:flex;align-items:center;gap:10px;margin-bottom:14px}header img{width:34px;height:34px;border-radius:50%;background:var(--accent)}"
    "header b{flex:1}.tag{font-size:11px;font-weight:800;border-radius:99px;padding:4px 10px;background:var(--accent);color:var(--on)}"
    ".card{background:var(--card);border-radius:18px;padding:16px}.art{width:100%;max-height:52vh;object-fit:contain;border-radius:12px}"
    "h1{font-size:22px;margin:12px 0 6px}h2{font-size:16px;margin:22px 0 4px}dl{margin:0}div.row{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-top:1px solid var(--line)}"
    "dt{color:var(--muted)}dd{margin:0;font-weight:700;text-align:right}.btn{display:block;margin-top:14px;padding:13px;border-radius:99px;text-align:center;font-weight:800;text-decoration:none;background:var(--accent);color:var(--on)}"
    ".soft{background:var(--card);color:var(--ink)}.off{opacity:.55}p.note{color:var(--muted);font-size:13px}a{color:inherit}"
)
SAFE = {
    "Content-Security-Policy": "default-src 'none'; img-src 'self' https://res.cloudinary.com; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
}


def _page(title: str, body: str, tag: str = "", status: int = 200, listed: bool = False) -> HTMLResponse:
    head = f'<header><img src="/brand/logo.png" alt=""><b>Uncollos</b>{f"<span class=tag>{html.escape(tag)}</span>" if tag else ""}</header>'
    robots = "" if listed else '<meta name="robots" content="noindex">'
    doc = (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">{robots}'
           f"<title>{html.escape(title)}</title><style>{STYLE}</style></head><body><main>{head}{body}</main></body></html>")
    # a certificate can change (sold, a name shown or hidden), so nothing keeps an old copy
    return HTMLResponse(doc, status_code=status, headers={**SAFE, "Cache-Control": "no-store"})


def _day(value: str | None) -> str | None:
    try:
        d = date.fromisoformat(value or "")
    except ValueError:
        return None
    return f"{d.day} {d:%B %Y}"


def _app_buttons(code: str) -> str:
    store = settings.play_store_url
    get = (f'<a class="btn" href="{html.escape(store, quote=True)}">Get the Uncollos app</a>' if store.startswith("https://play.google.com/")
           else '<div class="btn soft off">The app on Play Store · Soon</div>')
    return f'{get}<a class="btn soft" href="uncollos://c/{code}">I have the app: open it</a>'


@router.get("/c/{code}")
def certificate_page(code: str) -> HTMLResponse:
    try:
        c = certificates.find(code)
    except HTTPException as exc:
        if exc.status_code != 404:
            return _page("Try again", '<div class="card"><h1>We could not check this</h1><p class="note">Scan it again in a moment.</p></div>', status=503)
        return _page("Unknown code", '<div class="card"><h1>We do not know this code</h1><p class="note">It was not made by Uncollos, or it was typed wrongly.</p></div>', status=404)
    rows = [("Artist", c.artist)]
    if c.kind == "copy":
        if c.copy_no:
            rows.append(("Copy", "Single release" if c.edition_size == 1 else f"No. {c.copy_no} of {c.edition_size}"))
        if c.store_name:
            rows.append(("Held by", ", ".join(x for x in (c.store_name, c.store_city) if x)))
            rows.append(("Owner", "Not sold yet"))
        else:
            rows.append(("Sold", _day(c.sold_on) or "Yes"))
            rows.append(("Owner", c.owner or certificates.PRIVATE))
    elif c.kind == "print":
        if _day(c.made_on):
            rows.append(("Made", _day(c.made_on)))
        rows.append(("Kind", "Print, no frame"))
    else:
        rows.append(("Status", "The order for this was cancelled"))
    picture = f'<img class="art" src="{html.escape(c.image_url, quote=True)}" alt="">' if c.image_url else ""
    facts = "".join(f'<div class="row"><dt>{html.escape(k)}</dt><dd>{html.escape(str(v))}</dd></div>' for k, v in rows)
    body = f'<div class="card">{picture}<h1>{html.escape(c.title)}</h1><dl>{facts}</dl></div>{_app_buttons(code)}'
    return _page(c.title, body, tag="Cancelled" if c.kind == "void" else "Real copy")


@router.get("/.well-known/assetlinks.json")
def asset_links() -> JSONResponse:
    """Android reads this to agree that links to certificates may open inside our app: it names the app and the key it is signed with."""
    prints = [p.strip().upper() for p in settings.android_cert_fingerprints.split(",") if p.strip()]
    return JSONResponse([{"relation": ["delegate_permission/common.handle_all_urls"],
                          "target": {"namespace": "android_app", "package_name": ANDROID_PACKAGE, "sha256_cert_fingerprints": prints}}])


def _legal(name: str, title: str) -> HTMLResponse:
    """The words live in app/legal. They stay off the web until Dwayne has read them (LEGAL_PAGES_LIVE)."""
    if not settings.legal_pages_live:
        raise HTTPException(status_code=404, detail="Not Found")
    body = (LEGAL / f"{name}.html").read_text(encoding="utf-8").replace("{contact}", CONTACT)
    return _page(title, f"<h1>{title}</h1>{body}", listed=True)


@router.get("/privacy")
def privacy() -> HTMLResponse:
    return _legal("privacy", "Privacy")


@router.get("/terms")
def terms() -> HTMLResponse:
    return _legal("terms", "Terms")


@router.get("/delete-account")
def delete_account() -> HTMLResponse:
    return _legal("delete-account", "Delete your account")
