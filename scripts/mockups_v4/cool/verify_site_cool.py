"""Verify Cool stuff inside the site (mockups-v4/index.html, served at /) over a local HTTP server, light and dark at 1440 and 390.

Checks: the nav reaches every page (Home, Map, Index, Book, Cool stuff, About) and every Cool stuff tab; Cool stuff is
set in the site's faces (EB Garamond, Geist) on the site's light or warm dark page; the header theme button flips Cool stuff
between light and dark in place; no console or page errors (X embed network noise listed separately); no horizontal page
overflow; no text under 12px; no failed request; the file:// fallback says how to serve the page without a console error.
Cool stuff opens straight on its tab strip (no intro block, no dev notes). Every framed map page (Ben's map, Cross references,
Space, Book chord, each version) takes the site theme and page colour, shows no theme switch of its own, and carries its
view switcher inside its header bar without overlapping the brand or search.

Run:  TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/cool/verify_site_cool.py
Screenshots: mockups-v4/screenshots/cool-<tab>-<theme>-1440.png for SHOT_TABS; every page and tab, both widths, go to
/tmp/site-review/ for review; /tmp/v4-cleanup/cool-ben-map-<theme>.png.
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
SHOT_TABS = {"ben-map", "books", "gospels", "people", "timeline", "places"}
FRAMED = {"ben-map", "xrefs", "space", "chord"}
CLEANUP = Path("/tmp/v4-cleanup")
PAGE_BG = {"light": "rgb(242, 234, 218)", "dark": "rgb(28, 26, 23)"}
FRAME_JS = """() => {
  const top = document.querySelector('header.top'), pick = document.querySelector('.proto-picker');
  const r = el => el && el.getBoundingClientRect(), hit = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const pr = r(pick), others = [...top.children].filter(c => c !== pick).map(r);
  return {theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor,
    themeSwitch: !!document.querySelector('[data-theme-seg], #theme-seg'),
    pickerInHeader: !!pick && top.contains(pick), pickerFixed: !!pick && getComputedStyle(pick).position === 'fixed',
    overlaps: others.filter(o => hit(o, pr)).length, pickerOutside: !!pr && (pr.right > innerWidth + 1 || pr.left < -1),
    pickerClipped: !!pick && pick.scrollWidth > pick.clientWidth + 1,
    wrapped: [...top.querySelectorAll('.top-jump, .top-links a')].filter(a => a.getClientRects().length > 1 || a.getBoundingClientRect().height > 48).length,
    over: document.documentElement.scrollWidth - innerWidth};
}"""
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
    """Click the visible nav for this width: the header nav or the tab row under it."""
    for sel in (f'.site-nav a[data-nav="{nav}"]', f'.site-tabs a[data-nav="{nav}"]'):
        loc = page.locator(sel)
        if loc.count() and loc.first.is_visible():
            loc.first.click()
            return sel
    problems.append(f"no visible nav link for {nav} at {width}")
    return "none"


def check_frames(page, tag, theme, tab, width):
    """Each version of a framed tab: site theme and page colour, no theme switch, the view switcher inside the header bar."""
    versions = page.locator(".cool-seg button")
    for i in range(max(1, versions.count())):
        if versions.count():
            versions.nth(i).click()
        page.frame_locator(".cool-embed iframe").locator("header.top").wait_for(timeout=30000)
        page.wait_for_timeout(1200)
        frame = page.query_selector(".cool-embed iframe").content_frame()
        st = frame.evaluate(FRAME_JS)
        name = versions.nth(i).text_content() if versions.count() else tab
        if (st["theme"] != theme or st["bg"] != PAGE_BG[theme] or st["themeSwitch"] or not st["pickerInHeader"] or st["pickerFixed"]
                or st["overlaps"] or st["pickerOutside"] or st["pickerClipped"] or st["wrapped"] or st["over"] > 0):
            problems.append(f"{tag} frame {name!r}: {st}")
        if width == 1440 and tab == "chord" and i == 0:
            page.screenshot(path=str(CLEANUP / f"cool-chord-{theme}.png"))
    if versions.count():
        versions.nth(0).click()
        page.wait_for_timeout(800)


def run(pw, theme, width):
    browser = pw.chromium.launch(executable_path=CHROME, args=GL)
    ctx = browser.new_context(viewport={"width": width, "height": 900 if width > 500 else 844}, color_scheme=theme,
                              device_scale_factor=1)
    ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{theme}')}}catch(e){{}}")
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
    page.on("response", lambda r: r.status >= 400 and (noise if X_NOISE.search(r.url) else problems).append(f"{tag} HTTP {r.status}: {r.url[:120]}"))

    page.goto(f"{BASE}/#")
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
        if not page.title().startswith(page.text_content(f"#tab-{tab}")):
            problems.append(f"{tag} {tab}: title {page.title()!r}")
        audit(page, f"{tag} cool/{tab}")
        shell = page.evaluate("""() => ({intro: !!document.querySelector('.cool-intro'), note: !!document.querySelector('.cool-note'),
          h1: (h => h && getComputedStyle(h).position)(document.querySelector('main h1')),
          firstVisible: [...document.querySelector('main').children].find(c => c.getClientRects().length && getComputedStyle(c).position !== 'absolute')?.className,
          dev: /interim|standalone|\\.html|version \\d/i.test(document.querySelector('main').innerText)})""")
        if shell["intro"] or shell["note"] or shell["h1"] != "absolute" or shell["firstVisible"] != "cool-tabs" or shell["dev"]:
            problems.append(f"{tag} {tab}: Cool stuff should open on its tab strip with no intro or dev note: {shell}")
        if tab in FRAMED:
            check_frames(page, f"{tag} {tab}", theme, tab, width)
        page.evaluate("window.scrollTo(0, 0)")
        page.screenshot(path=str(REVIEW / f"cool-{tab}-{theme}-{width}.png"), full_page=True)
        if width == 1440 and tab in SHOT_TABS:
            page.screenshot(path=str(SHOTS / f"cool-{tab}-{theme}-1440.png"), full_page=True)
        if tab == "ben-map":
            page.screenshot(path=str(CLEANUP / f"cool-ben-map-{theme}{'' if width == 1440 else '-' + str(width)}.png"))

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

    # Cool stuff wears the site's faces and theme, and the header theme button flips it in place
    tokens = json.loads((ROOT / "scripts/mockups_v4/theme.json").read_text())
    rcp = tokens["fonts"]
    page.evaluate("location.hash = '#cool/books'")
    wait_tab(page, "books")
    for step in (theme, "light" if theme == "dark" else "dark"):
        page.evaluate("document.fonts.ready")
        st = page.evaluate("""() => ({theme: document.documentElement.dataset.theme, hash: location.hash, mounted: document.querySelector('#cool-panel')?.dataset.mounted,
          h2: getComputedStyle(document.querySelector('#cool-title')).fontFamily, ui: getComputedStyle(document.querySelector('.cool-tabs [role=tab]')).fontFamily,
          bg: getComputedStyle(document.body).backgroundColor})""")
        want = tuple(int(tokens[step]["bg"][i:i + 2], 16) for i in (1, 3, 5))
        got = tuple(int(x) for x in re.findall(r"\d+", st["bg"])[:3])
        if st["theme"] != step or st["hash"] != "#cool/books" or st["mounted"] != "books" or got != want:
            problems.append(f"{tag} Cool stuff in {step}: {st}, want bg {tokens[step]['bg']}")
        if rcp["read"]["family"] not in st["h2"] or rcp["ui"]["family"] not in st["ui"]:
            problems.append(f"{tag} Cool stuff faces {st['h2']!r} / {st['ui']!r}, want {rcp['read']['family']} / {rcp['ui']['family']}")
        audit(page, f"{tag} {step} cool/books")
        if width == 1440:
            page.screenshot(path=str(REVIEW / f"cool-books-{step}-from-{theme}-{width}.png"), full_page=True)
        if step == theme:
            page.click("#themebtn")
            page.wait_for_timeout(400)
    print(f"{tag:10} nav {len(NAV)} pages, {len(TABS)} tabs, theme flip on Cool stuff: done")
    browser.close()


def file_fallback(pw):
    browser = pw.chromium.launch(executable_path=CHROME)
    page = browser.new_page()
    errs = []
    page.on("console", lambda m: m.type == "error" and errs.append(m.text))
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto((SITE / "index.html").as_uri() + "#cool/books")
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
    CLEANUP.mkdir(exist_ok=True)
    SHOTS.mkdir(exist_ok=True)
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
