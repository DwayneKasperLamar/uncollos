"""The fixed looks an email can take. One place draws them, so the Atelier's preview is exactly what is sent.

Every word staff write is escaped: an email is drawn from text, never from HTML someone typed. Pictures come only from our
photo store, and a button only leads to an https address."""

import html

LAYOUTS = {
    "letter": "Letter",
    "announce": "Announcement",
    "newart": "New art",
    "offer": "Offer",
    "event": "Event",
}
LOGO = "https://api.uncollos.site/brand/logo.png"
INK, PAPER, YELLOW, MUTED = "#111113", "#F6F5F2", "#FFC83D", "#6B6B70"


def safe_image(url: str) -> str:
    url = (url or "").strip()
    return url if url.startswith("https://res.cloudinary.com/") else ""


def safe_link(url: str) -> str:
    url = (url or "").strip()
    return url if url.startswith("https://") and " " not in url and len(url) <= 500 else ""


def _paragraphs(text: str) -> str:
    parts = [p.strip() for p in (text or "").replace("\r\n", "\n").split("\n\n") if p.strip()]
    return "".join(f'<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:{INK}">{html.escape(p).replace(chr(10), "<br>")}</p>' for p in parts)


def render(layout: str, subject: str, body: str, image_url: str = "", button_text: str = "", button_url: str = "") -> str:
    """The whole email as HTML, laid out with tables and inline styles so mail apps show it the same way."""
    layout = layout if layout in LAYOUTS else "letter"
    image, link, label = safe_image(image_url), safe_link(button_url), html.escape((button_text or "").strip()[:60])
    title = html.escape(subject.strip() or "[Subject]")
    words = _paragraphs(body) or f'<p style="color:{MUTED}">[Write the message]</p>'
    button = (f'<a href="{html.escape(link)}" style="display:inline-block;background:{YELLOW};color:{INK};font-weight:800;font-size:15px;'
              f'text-decoration:none;padding:13px 26px;border-radius:999px">{label}</a>') if link and label else ""
    picture = f'<img src="{html.escape(image)}" alt="" width="560" style="display:block;width:100%;height:auto;border-radius:18px">' if image else ""
    if layout == "letter":
        middle = f'<h1 style="margin:0 0 16px;font-size:24px;color:{INK}">{title}</h1>{words}{button}'
    elif layout == "announce":
        middle = f'{picture}<h1 style="margin:22px 0 12px;font-size:30px;line-height:1.15;color:{INK}">{title}</h1>{words}{button}'
    elif layout == "newart":
        middle = (f'<div style="font-size:12px;font-weight:800;letter-spacing:2px;color:{MUTED};margin-bottom:8px">NEW ON THE WALLS</div>'
                  f'<h1 style="margin:0 0 18px;font-size:28px;color:{INK}">{title}</h1>'
                  f'<div style="background:#E9E6DF;border-radius:18px;padding:22px">{picture or "<div style=\'height:180px\'></div>"}</div>'
                  f'<div style="height:18px"></div>{words}{button}')
    elif layout == "offer":
        middle = (f'<div style="background:{YELLOW};border-radius:22px;padding:30px 24px;text-align:center">'
                  f'<h1 style="margin:0;font-size:34px;line-height:1.1;color:{INK}">{title}</h1></div>'
                  f'<div style="height:20px"></div>{picture}{"<div style=\'height:18px\'></div>" if picture else ""}{words}{button}')
    else:  # event
        middle = (f'{picture}<div style="border:2px dashed {INK};border-radius:18px;padding:20px;margin-top:{18 if picture else 0}px">'
                  f'<div style="font-size:12px;font-weight:800;letter-spacing:2px;color:{MUTED}">EVENT</div>'
                  f'<h1 style="margin:6px 0 12px;font-size:26px;color:{INK}">{title}</h1>{words}{button}</div>')
    return (f'<!doctype html><html><body style="margin:0;background:{PAPER};font-family:Helvetica,Arial,sans-serif">'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{PAPER}"><tr><td align="center" style="padding:28px 12px">'
            f'<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:24px">'
            f'<tr><td style="padding:22px 26px 0"><img src="{LOGO}" alt="Uncollos" width="36" height="36" style="vertical-align:middle">'
            f'<b style="font-size:18px;vertical-align:middle;margin-left:8px;color:{INK}">Uncollos</b></td></tr>'
            f'<tr><td style="padding:22px 26px 28px">{middle}</td></tr></table>'
            f'<p style="font-size:12px;color:{MUTED};margin:16px 0 0">Uncollos · framed art, delivered · '
            f'<a href="https://uncollos.site" style="color:{MUTED}">uncollos.site</a></p>'
            f'</td></tr></table></body></html>')
