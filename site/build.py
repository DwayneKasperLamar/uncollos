"""Makes the website's pages in site/public: one shell (header, footer, bar) round each page's own words.

  site/pages/*.html                 the home, albums, how-it-works and events pages
  services/api/app/legal/*.html     privacy, terms and delete-account
  services/api/app/static/frame3d.js the 3D frame maths, copied across

Change those, then run `python site/build.py` from the repo root and commit both. The made pages are committed,
because the web host only sees this folder.
"""

from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
API = HERE.parent / "services" / "api" / "app"
LEGAL = API / "legal"
OUT = HERE / "public"
CONTACT = "reachus@uncollos.site"

PAGES = {
    "index": ("Uncollos · Numbered, framed art", "Numbered, framed art. When every copy is sold, the piece is gone."),
    "albums": ("Albums · Uncollos", "Walk through the Uncollos albums."),
    "how": ("How it works · Uncollos", "From the app to your wall: pick, frame, delivery and proof."),
    "events": ("Events · Uncollos", "What is on at Uncollos."),
    "contact": ("Contact us · Uncollos", "Chat with Uncollos, or write to us by email."),
}
LEGAL_PAGES = {
    "privacy": ("Privacy", "What Uncollos keeps about you, why, and what you can do about it."),
    "terms": ("Terms", "The terms for buying from Uncollos."),
    "delete-account": ("Delete your account", "How to delete your Uncollos account and what goes with it."),
}
NAV = [("albums", "Albums"), ("how", "How it works"), ("events", "Events")]

SHELL = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{about}">
<link rel="icon" href="logo.png">
<link rel="stylesheet" href="style.css">
<link rel="stylesheet" href="looks.css">
<script>try{{var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t;var l=localStorage.getItem('look');if(l)document.documentElement.dataset.look=l}}catch(e){{}}</script>
</head>
<body class="on-{name}">
<header class="wrap top">
  <a class="brand" href="index.html"><img src="logo.png" alt="">Uncollos</a>
  <button type="button" class="round" id="theme" aria-label="Switch between light and dark">◐</button>
</header>

<main{main_class}>
{body}
</main>

<div class="loop" id="loop"><button type="button" class="loop-btn" data-chat data-text="writeButton">Write to us</button></div>
<footer class="wrap">
  <a class="brand" href="index.html">Uncollos</a>
  <a href="contact.html">Contact us</a>
  <a href="privacy.html">Privacy</a>
  <a href="terms.html">Terms</a>
  <a href="delete-account.html">Delete your account</a>
  <span>Write to us: <a href="mailto:{contact}" data-text="mail1Address">{contact}</a></span>
  <span>Report a picture or listing: <a href="mailto:content@uncollos.site" data-text="mail2Address">content@uncollos.site</a></span>
</footer>

<nav class="dock" aria-label="Sections">
  <a class="dock-home" href="index.html" aria-label="Home"><img src="logo.png" alt=""></a>
  {dock}
  <button type="button" class="dock-chat" data-chat>Chat</button>
  <a class="dock-app live" href="https://play.google.com/store/apps/details?id=com.blaxksheep.uncollos" target="_blank" rel="noopener">Google Play</a>
</nav>

<dialog class="viewer" id="viewer" aria-labelledby="viewer-title">
  <button type="button" class="v-close" id="v-close" aria-label="Close">✕</button>
  <button type="button" class="v-arrow prev" id="v-prev" aria-label="Previous piece">‹</button>
  <div class="stage viewer-stage" id="viewer-stage"></div>
  <button type="button" class="v-arrow next" id="v-next" aria-label="Next piece">›</button>
  <div class="v-words"><b id="viewer-title"></b><span id="viewer-album"></span></div>
</dialog>

<script src="content.js"></script>
<script src="frame3d.js"></script>
<script src="core.js"></script>
<script src="looks.js"></script>
<script src="sections.js"></script>
<script src="fx.js"></script>
<script src="chat.js"></script>
</body>
</html>
"""


def page(name: str, title: str, about: str, body: str, main_class: str = "") -> None:
    current = lambda key: ' aria-current="page"' if key == name else ""
    dock = "\n  ".join(f'<a href="{key}.html"{current(key)}>{label.split()[0]}</a>' for key, label in NAV)
    html = SHELL.format(name=name, title=title, about=about, body=body, dock=dock, main_class=main_class, contact=CONTACT)
    (OUT / f"{name}.html").write_text(html, encoding="utf-8", newline="\n")
    print("wrote", name)


def main() -> None:
    today = date.today()
    day = f"{today.day} {today:%B %Y}"
    for name, (title, about) in PAGES.items():
        page(name, title, about, (HERE / "pages" / f"{name}.html").read_text(encoding="utf-8").strip())
    for name, (title, about) in LEGAL_PAGES.items():
        words = (LEGAL / f"{name}.html").read_text(encoding="utf-8").replace("{contact}", CONTACT).strip()
        page(name, f"{title} · Uncollos", about, f'<h1>{title}</h1>\n<p class="muted">Last updated {day}</p>\n{words}', ' class="page"')
    (OUT / "frame3d.js").write_bytes((API / "static" / "frame3d.js").read_bytes())


if __name__ == "__main__":
    main()
