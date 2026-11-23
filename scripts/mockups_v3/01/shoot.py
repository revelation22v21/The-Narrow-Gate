"""Screenshot every view of 01-concordance.html in both themes and widths; report console errors and overflow."""
import glob
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path("/home/chris/projects/BIBLE/mockups-v3")
URL = (ROOT / "01-concordance.html").as_uri()
OUT = ROOT / "screenshots"
OUT.mkdir(exist_ok=True)
CHROME = glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"))[0]

VIEWS = [
    ("home", "#/", None),
    ("article", "#/a/how-did-king-josiah-die", None),
    ("article4", "#/a/who-killed-saul", None),
    ("articlelong", "#/a/1-10-of-101-islamic-bible-contradictions", None),
    ("articletable", "#/a/what-did-the-sign-over-jesus-head-say", None),
    ("index", "#/index", None),
    ("book", "#/index/matthew/27/5", None),
    ("bookruth", "#/index/ruth", None),
    ("register", "#/register", None),
    ("subjects", "#/subjects", None),
    ("page", "#/p/about-me", None),
]
only = set(sys.argv[1:])
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME)
    for theme in ("light", "dark"):
        for width, height in ((1440, 900), (390, 844)):
            ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme=theme,
                                      device_scale_factor=1)
            page = ctx.new_page()
            errors = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(URL + "#/")
            page.wait_for_timeout(600)
            for name, frag, _ in VIEWS:
                if only and name not in only:
                    continue
                page.evaluate(f"location.hash={json.dumps(frag)}")
                page.wait_for_timeout(450)
                ov = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                full = name in ("home", "article", "article4", "page")
                path = OUT / f"01-{name}-{theme}-{width}.png"
                page.screenshot(path=str(path), full_page=full)
                results.append((theme, width, name, ov))
            results.append((theme, width, "errors", errors[:5]))
            ctx.close()
    browser.close()
for r in results:
    print(*r)
