"""Verify Cool stuff inside the one site (mockups-v4/site.html) over a local HTTP server, light and dark at 1440 and 390.

Checks: the nav reaches every page (Home, Map, Index, Book, Cool stuff, About) and every Cool stuff tab; switching the
Version while on Cool stuff keeps the tab, applies that version's reading face and dark tokens to it; no console or page
errors (X embed network noise listed separately); no horizontal page overflow; no text under 12px; the file:// fallback
says how to serve the page without a console error.

Run:  TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/cool/verify_site_cool.py
Screenshots: mockups-v4/screenshots/site-cool-<tab>-<theme>-1440.png for SHOT_TABS; every page and tab, both widths, go to
/tmp/site-review/ for review.
"""
import functools
import glob
import http.server
import json
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
SITE = ROOT / "mockups-v4"
SHOTS = SITE / "screenshots"
REVIEW = Path("/tmp/site-review")
CHROME = glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"))[0]
GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
TABS = re.findall(r'\["([\w-]+)", "[^"]+"\]', (SITE / "cool/shell.js").read_text(encoding="utf-8").split("].map(")[0])
SHOT_TABS = {"books", "gospels", "people", "timeline", "places"}
NAV = [("home", "#"), ("map", "#map"), ("index", "#index"), ("bound", "#book"), ("cool", "#cool"), ("about", "#about")]
X_NOISE = re.compile(r"twitter|x\.com|twimg|syndication", re.I)
problems, noise = [], []

AUDIT = """() => {
  const over = document.documentElement.scrollWidth - innerWidth;
  const small = [];
  for (const n of document.querySelectorAll('main *:not(script):not(style), .site-head *, .site-tabs *')) {
    if (n.closest('[hidden]') || n.closest('.twitter-tweet') || n.closest('.vh') || !n.childNodes.length) continue;
    const own = [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
    if (!own || !n.getClientRects().length) continue;
    const fs = parseFloat(getComputedStyle(n).fontSize);
    if (fs < 11.95) small.push(`${n.tagName.toLowerCase()}.${n.className.baseVal ?? n.className} ${fs}px`);
  }
  return {over, small: [...new Set(small)].slice(0, 5)};
}"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(SITE)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def wait_tab(page, tab):
    page.wait_for_function("t => document.querySelector('#cool-panel')?.dataset.mounted === t", arg=tab, timeout=30000)
    if page.query_selector(".cool-embed iframe"):
        page.frame_locator(".cool-embed iframe").locator("body").wait_for(timeout=30000)
        page.wait_for_timeout(2500)
    else:
        page.wait_for_timeout(3000 if tab == "more" else 500)


def audit(page, tag):
    a = page.evaluate(AUDIT)
    if a["over"] > 0:
        problems.append(f"{tag}: horizontal overflow {a['over']}px")
    if a["small"]:
        problems.append(f"{tag}: text under 12px {a['small']}")


def nav_click(page, nav, width):
    """Click the visible nav for this width: the header nav, the phone tab row, or the drawer when a version uses one."""
    for sel in (f'.site-nav a[data-nav="{nav}"]', f'.site-tabs a[data-nav="{nav}"]'):
        loc = page.locator(sel)
        if loc.count() and loc.first.is_visible():
            loc.first.click()
            return sel
    page.click(".site-menu")
    page.click(f'#drawer .drawer-nav a[data-nav="{nav}"]')
    return "drawer"


def run(pw, theme, width):
    browser = pw.chromium.launch(executable_path=CHROME, args=GL)
    ctx = browser.new_context(viewport={"width": width, "height": 900 if width > 500 else 844}, color_scheme=theme,
                              device_scale_factor=1)
    ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{theme}');localStorage.removeItem('cbc-v4-version')}}catch(e){{}}")
    page = ctx.new_page()
    tag = f"{theme}@{width}"

    def on_console(m):
        if m.type != "error":
            return
        where = (m.location or {}).get("url", "")
        (noise if X_NOISE.search(m.text + where) else problems).append(f"{tag} console: {m.text[:200]} [{where}]")
    page.on("console", on_console)
    page.on("pageerror", lambda e: problems.append(f"{tag} pageerror: {e}"))
    page.on("requestfailed", lambda r: (noise if X_NOISE.search(r.url) else problems).append(f"{tag} requestfailed: {r.url[:120]}"))

    page.goto(f"{BASE}/site.html?v=01#")
    page.wait_for_selector(".shelves")
    labels = page.evaluate("[...document.querySelectorAll('.site-nav a')].map(a => a.textContent)")
    if labels != ["Home", "Map", "Index", "Book", "Cool stuff", "About"]:
        problems.append(f"{tag}: site nav reads {labels}")
    # every page from the nav
    for nav, want in NAV:
        how = nav_click(page, nav, width)
        page.wait_for_function("n => document.querySelector(`[data-nav=\"${n}\"][aria-current=page]`)", arg=nav, timeout=10000)
        if nav == "cool":
            wait_tab(page, TABS[0])
        else:
            page.wait_for_timeout(600)
        h = page.evaluate("location.hash")
        if not (h or "#").startswith(want):
            problems.append(f"{tag} nav {nav} via {how}: hash {h!r}")
        audit(page, f"{tag} {nav}")
        page.screenshot(path=str(REVIEW / f"{nav}-{theme}-{width}.png"))
    # article, book and chapter views for the review shots
    for name, hsh in (("article", "#a/how-did-king-josiah-die"), ("book-page", "#b/matthew"), ("chapter", "#b/2-kings/22/20"), ("map-space", "#map")):
        page.evaluate(f"location.hash = '{hsh}'")
        page.wait_for_timeout(700)
        if name == "map-space":
            btn = page.locator("button", has_text=re.compile(r"^Space$"))
            if btn.count() and btn.first.is_visible():
                btn.first.click()
                page.wait_for_timeout(1500)
        audit(page, f"{tag} {name}")
        page.screenshot(path=str(REVIEW / f"{name}-{theme}-{width}.png"))

    # every Cool stuff tab, by clicking the tab
    page.evaluate("location.hash = '#cool'")
    wait_tab(page, TABS[0])
    for tab in TABS:
        page.click(f"#tab-{tab}")
        wait_tab(page, tab)
        if page.evaluate("location.hash") != f"#cool/{tab}":
            problems.append(f"{tag} {tab}: hash {page.evaluate('location.hash')!r}")
        if "v=01" not in page.evaluate("location.search"):
            problems.append(f"{tag} {tab}: ?v= lost")
        if not page.title().startswith(page.text_content(f"#tab-{tab}")):
            problems.append(f"{tag} {tab}: title {page.title()!r}")
        audit(page, f"{tag} cool/{tab}")
        page.evaluate("window.scrollTo(0, 0)")
        page.screenshot(path=str(REVIEW / f"cool-{tab}-{theme}-{width}.png"), full_page=True)
        if width == 1440 and tab in SHOT_TABS:
            page.screenshot(path=str(SHOTS / f"site-cool-{tab}-{theme}-1440.png"), full_page=True)

    # the article panel's full-article link leaves Cool stuff for the reader and cleans up
    page.evaluate("location.hash = '#cool/books'")
    wait_tab(page, "books")
    page.wait_for_selector(".cool-select .cool-arts button", timeout=8000)
    page.click(".cool-select .cool-arts button")
    page.wait_for_selector("#cool-article:not([hidden]) .full")
    page.click("#cool-article .full")
    page.wait_for_selector(".v-read .prose", timeout=8000)
    if page.query_selector("#cool-article"):
        problems.append(f"{tag}: article panel left behind after leaving Cool stuff")

    # Version switch while on Cool stuff: tab stays, faces and dark tokens follow
    recipes = json.loads(page.text_content("#recipe"))["all"]
    rec_json = json.loads((ROOT / "scripts/mockups_v4/recipes.json").read_text())
    dark_bg = {r["nn"]: r["dark"]["bg"].lower() for r in rec_json["variations"]}
    page.evaluate("location.hash = '#cool/books'")
    wait_tab(page, "books")
    for nn in ("03", "07", "05", "01"):
        if page.locator(".vs-btn").is_visible():
            page.click(".vs-btn")
            page.click(f'.vs-menu [data-v="{nn}"]')
        else:
            page.evaluate(f"CBC.setVariant('{nn}')")
        page.wait_for_timeout(300)
        page.evaluate("document.fonts.ready")
        st = page.evaluate("""() => ({v: document.documentElement.dataset.variant, q: new URLSearchParams(location.search).get('v'),
          hash: location.hash, mounted: document.querySelector('#cool-panel')?.dataset.mounted,
          h2: getComputedStyle(document.querySelector('#cool-title')).fontFamily,
          ui: getComputedStyle(document.querySelector('.cool-tabs [role=tab]')).fontFamily,
          bg: getComputedStyle(document.body).backgroundColor,
          heat1: getComputedStyle(document.querySelector('.bx .s1') || document.body).fill})""")
        fam = recipes[nn]["read"]["family"]
        if st["v"] != nn or st["q"] != nn or st["hash"] != "#cool/books" or st["mounted"] != "books":
            problems.append(f"{tag} version {nn} on Cool stuff: state {st}")
        if fam not in st["h2"] or recipes[nn]["ui"]["family"] not in st["ui"]:
            problems.append(f"{tag} version {nn}: Cool stuff faces {st['h2']!r} / {st['ui']!r}, want {fam}")
        if theme == "dark":
            want = tuple(int(dark_bg[nn][i:i + 2], 16) for i in (1, 3, 5))
            got = tuple(int(x) for x in re.findall(r"\d+", st["bg"])[:3])
            if got != want:
                problems.append(f"{tag} version {nn}: dark page bg {st['bg']}, want {dark_bg[nn]}")
        if not page.evaluate("f => [...document.fonts].some(x => x.family.replace(/\"/g, '') === f && x.status === 'loaded')", fam):
            problems.append(f"{tag} version {nn}: {fam} not loaded")
        audit(page, f"{tag} v{nn} cool/books")
        if width == 1440 and nn in ("03", "07"):
            page.screenshot(path=str(REVIEW / f"cool-books-v{nn}-{theme}-{width}.png"), full_page=True)
    print(f"{tag:10} nav {len(NAV)} pages, {len(TABS)} tabs, version switch on Cool stuff: done")
    browser.close()


def file_fallback(pw):
    browser = pw.chromium.launch(executable_path=CHROME)
    page = browser.new_page()
    errs = []
    page.on("console", lambda m: m.type == "error" and errs.append(m.text))
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto((SITE / "site.html").as_uri() + "#cool/books")
    page.wait_for_selector(".cool-fallback")
    text = page.text_content(".cool-fallback")
    if "http.server" not in text:
        problems.append(f"file://: fallback text {text!r}")
    if errs:
        problems.append(f"file://: console errors {errs[:3]}")
    print("file://    fallback message shown, console errors:", len(errs))
    browser.close()


if __name__ == "__main__":
    REVIEW.mkdir(exist_ok=True)
    httpd = serve()
    BASE = f"http://127.0.0.1:{httpd.server_address[1]}"
    with sync_playwright() as pw:
        for theme in ("light", "dark"):
            for width in (1440, 390):
                run(pw, theme, width)
        file_fallback(pw)
    httpd.shutdown()
    print(f"\n{len(noise)} X embed noise lines" + "".join(f"\n  {n}" for n in noise[:6]))
    print(f"{len(problems)} problems" + "".join(f"\n  {p}" for p in problems))
    sys.exit(1 if problems else 0)
