"""The design system (docs/design-system/tokens.json) and the code must say the same colours."""
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
TOKENS = ROOT / "docs" / "design-system" / "tokens.json"

pytestmark = pytest.mark.skipif(not TOKENS.exists(), reason="the design system is not part of this checkout")


def colours(theme: str) -> dict[str, str]:
    tokens = json.loads(TOKENS.read_text(encoding="utf-8"))["color"]["tokens"]
    return {t["name"]: t["value"][theme].lower() for t in tokens}


def pairs(block: str) -> dict[str, str]:
    """Every `--name: value` in a piece of CSS."""
    return {name: value.strip().lower() for name, value in re.findall(r"--([\w-]+):\s*([^;}]+)", block)}


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_app_colours(theme):
    source = (ROOT / "apps" / "mobile" / "src" / "lib" / "tokens.ts").read_text(encoding="utf-8")
    block = source.split(f"export const {theme}Colors", 1)[1].split("\n};", 1)[0]
    app = {name: value.lower() for name, value in re.findall(r"(\w+): '([^']+)'", block)}
    system = colours(theme)
    assert app == {name: system[name] for name in app}
    assert len(app) >= 26


@pytest.mark.parametrize("file", ["site/public/style.css", "services/api/app/static/atelier.html"])
def test_web_colours(file):
    css = (ROOT / file).read_text(encoding="utf-8")
    roots = re.findall(r":root[^{]*\{([^}]*)\}", css)
    dark_first = file.endswith("atelier.html")  # the Atelier writes dark first and light in a media query
    themes = {"dark": pairs(roots[0]), "light": {**pairs(roots[0]), **pairs(roots[1])}} if dark_first else \
        {"light": pairs(roots[0]), "dark": {**pairs(roots[0]), **pairs(roots[1])}}
    other_names = {"on": "onAccent", "on-accent": "onAccent", "glass-line": "glassLine", "glass-accent": "glassAccent", "glass-accent-line": "glassAccentLine"}
    checked = {"bg", "ink", "muted", "line", "card", "soft", "accent", "good", "bad", "onAccent", "pink", "blue", "red", "green", "lime", "ledge"}
    for theme, found in themes.items():
        system = colours(theme)
        seen = 0
        for name, value in found.items():
            key = other_names.get(name, name)
            if key in checked:
                assert value == system[key], f"{file} {theme} --{name} is {value}, the design system says {system[key]}"
                seen += 1
        assert seen >= 7, f"{file} {theme}: only {seen} colours found"
