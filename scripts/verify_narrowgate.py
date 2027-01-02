#!/usr/bin/env python3
"""Verify The Narrow Gate unified site (site/).

Checks:
  1. Style token linter passes (scripts/lint_style.py).
  2. Narrow Gate pages exist and have valid local links, shared navigation,
     and a link back to the homepage.
  3. site/data/sermons.json is valid and renders into /sermons/.
  4. Headless Chromium checks every page over a local HTTP server at
     desktop (1440x900) and mobile (390x844) widths for zero console/page/request errors,
     zero horizontal overflow, loaded images, and optional screenshot capture.
  5. Static HTML and rendered pages have no clickable JSON file links.
  6. Interactive asset versions match their contents, and armour selections show the matching Scripture.

Usage:
    /usr/bin/python3 scripts/verify_narrowgate.py [--shots DIR]
"""

from __future__ import annotations

import argparse
import functools
import glob
import http.server
import json
import os
import subprocess
import sys
import threading
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

from version_interactive_assets import versioned_html

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
CASE_LIST_ROUTE = "/apologetics/challenge/"
CASE_ROUTES = {f"case-{number:03}": f"{CASE_LIST_ROUTE}case-{number:03}/" for number in range(1, 12)}
CASE_001_ROUTE = CASE_ROUTES["case-001"]
CASE_009_ROUTE = CASE_ROUTES["case-009"]
MOVED_CASES = {
    "case-001": ("009", "Genesis 1:1 and Creation ex Nihilo"),
    "case-009": ("001", "Could Jesus have sinned?"),
}

PAGES = [
    ("home", "/", "index.html"),
    ("gospel", "/gospel/", "gospel/index.html"),
    ("about", "/about/", "about/index.html"),
    ("mission", "/mission/", "mission/index.html"),
    ("blog", "/blog/", "blog/index.html"),
    ("sermons", "/sermons/", "sermons/index.html"),
    ("apologetics", "/apologetics/", "apologetics/index.html"),
    ("interactive", "/interactive/", "interactive/index.html"),
    ("case-list", CASE_LIST_ROUTE, "apologetics/challenge/index.html"),
    *((key, route, f"apologetics/challenge/{key}/index.html") for key, route in CASE_ROUTES.items()),
    ("bible", "/bible/", "bible/index.html"),
    ("contact", "/contact/", "contact/index.html"),
    ("support", "/support/", "support/index.html"),
]

NAV_LINKS = [
    "/mission/",
    "/gospel/",
    "/apologetics/",
    "/sermons/",
    "/about/",
    "/contact/",
]


def is_json_link(url: str) -> bool:
    return unquote(urlsplit(url).path).rstrip("/").lower().endswith(".json")


class LinkCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.refs: list[tuple[str, str]] = []
        self.ids: set[str] = set()
        self.nav_hrefs: list[str] = []
        self.active_hrefs: list[str] = []
        self.json_links: list[str] = []
        self._in_site_nav = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        amap = {k.lower(): (v or "") for k, v in attrs}
        if "id" in amap and amap["id"]:
            self.ids.add(amap["id"])
        if tag == "nav" and "site-nav" in amap.get("class", "").split():
            self._in_site_nav = True
        if tag in ("a", "area") and is_json_link(amap.get("href", "")):
            self.json_links.append(amap["href"])
        if tag in ("a", "link") and "href" in amap:
            self.refs.append(("href", amap["href"]))
            if tag == "a" and self._in_site_nav:
                self.nav_hrefs.append(amap["href"])
                if amap.get("aria-current") in ("page", "location"):
                    self.active_hrefs.append(amap["href"])
        if tag in ("img", "script") and "src" in amap:
            self.refs.append(("src", amap["src"]))

    def handle_endtag(self, tag: str) -> None:
        if tag == "nav" and self._in_site_nav:
            self._in_site_nav = False


def check_static_json_links(fail) -> None:
    for path in sorted(SITE.rglob("*.html")):
        col = LinkCollector()
        col.feed(path.read_text(encoding="utf-8"))
        for url in col.json_links:
            fail(f"{path.relative_to(SITE)}: clickable JSON file link '{url}'")


def check_static_structure(fail) -> None:
    for key, route, rel in PAGES:
        path = SITE / rel
        if not path.is_file():
            fail(f"missing page {rel}")
            continue
        html = path.read_text(encoding="utf-8")
        col = LinkCollector()
        col.feed(html)

        if key == "interactive":
            try:
                if html != versioned_html(html):
                    fail(f"{rel}: stale asset versions. Run python3 scripts/version_interactive_assets.py")
            except (OSError, ValueError) as error:
                fail(f"{rel}: {error}")

        if col.nav_hrefs != NAV_LINKS:
            fail(f"{rel}: nav links {col.nav_hrefs} != expected {NAV_LINKS}")
        if key in ("bible", "case-list", "interactive") or key in CASE_ROUTES:
            expected_active = "/apologetics/"
        elif key == "support":
            expected_active = "/contact/"
        else:
            expected_active = route
        if key not in ("home", "blog") and col.active_hrefs != [expected_active]:
            fail(f"{rel}: active nav {col.active_hrefs} != [{expected_active}]")
        if key == "home" and ("Matthew 7:14" not in html or "Because strait is the gate" not in html):
            fail(f"{rel}: missing Matthew 7:14 hero verse")
        if key != "home" and "Matthew 7:14" in html:
            fail(f"{rel}: Matthew 7:14 should not repeat on inner pages")
        if key != "home" and 'href="/"' not in html:
            fail(f"{rel}: missing link back to home")

        for attr, url in col.refs:
            parts = urlsplit(url)
            if parts.scheme in ("http", "https", "mailto", "data") or url.startswith("//"):
                continue
            if not parts.path:
                if parts.fragment and parts.fragment not in col.ids:
                    fail(f"{rel}: missing #{parts.fragment}")
                continue
            if parts.path.startswith("/"):
                target = SITE / unquote(parts.path.lstrip("/"))
            else:
                target = (path.parent / unquote(parts.path)).resolve()
            if parts.path.endswith("/") or (target.exists() and target.is_dir()):
                target = target / "index.html"
            if not target.is_file():
                fail(f"{rel}: broken local {attr} '{url}'")

    sermons_path = SITE / "data" / "sermons.json"
    if not sermons_path.is_file():
        fail("missing site/data/sermons.json")
    else:
        data = json.loads(sermons_path.read_text(encoding="utf-8"))
        sermons = data.get("sermons", [])
        if len(sermons) < 1:
            fail(f"expected at least 1 sermon in sermons.json, got {len(sermons)}")
        fallback_cover = SITE / "assets" / "video-cover-800.jpg"
        if not fallback_cover.is_file():
            fail(f"missing fallback sermon thumbnail {fallback_cover.relative_to(ROOT)}")
        for s in sermons:
            if not s.get("id") or not s.get("title"):
                fail(f"invalid sermon entry: {s}")
            explicit_thumb = s.get("thumb")
            if explicit_thumb and explicit_thumb.startswith("/"):
                tpath = SITE / explicit_thumb.lstrip("/")
                if not tpath.is_file():
                    fail(f"missing explicit sermon thumbnail {tpath.relative_to(ROOT)}")
            else:
                local_thumb = SITE / "assets" / "sermons" / f"{s['id']}.jpg"
                if local_thumb.exists() and local_thumb.stat().st_size == 0:
                    fail(f"empty sermon thumbnail {local_thumb.relative_to(ROOT)}")

    redirects_path = SITE / "_redirects"
    if not redirects_path.is_file():
        fail("missing site/_redirects")
    else:
        rd_text = redirects_path.read_text(encoding="utf-8")
        for required_rule in (
            "/articles/* /bible/articles/:splat 301",
            "/books/* /bible/books/:splat 301",
            "/categories/* /bible/categories/:splat 301",
            "/pages/* /bible/pages/:splat 301",
        ):
            if required_rule not in rd_text:
                fail(f"site/_redirects missing rule: {required_rule}")
        # Cloudflare Pages applies _redirects even when a matching static file
        # exists, so a leftover rewrite can hide a newly published asset.
        for line_no, line in enumerate(rd_text.splitlines(), 1):
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            parts = stripped.split()
            if len(parts) < 2:
                continue
            src = parts[0]
            if "*" in src or ":" in src:
                continue
            shadowed = SITE / src.lstrip("/")
            if shadowed.is_file():
                fail(
                    f"site/_redirects line {line_no} shadows existing file "
                    f"{shadowed.relative_to(ROOT)}: {stripped}"
                )


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        return


def chrome_path() -> str | None:
    hits = sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome")))
    return hits[-1] if hits else None


def check_rendered_json_links(page, label: str, fail) -> None:
    hrefs = page.locator("a[href], area[href]").evaluate_all("links => links.map(link => link.getAttribute('href'))")
    for url in hrefs:
        if is_json_link(url):
            fail(f"{label}: clickable JSON file link '{url}'")


def check_interactive(page, label: str, fail) -> None:
    layout = page.evaluate("""() => {
        const stage = document.querySelector(".study-stage");
        return {
            enlargement: getComputedStyle(stage).getPropertyValue("--relief-enlarge").trim(),
            columns: getComputedStyle(stage).gridTemplateColumns.split(" ").length,
            plaque: document.querySelector(".relief-plaque").getBoundingClientRect().width,
            aside: getComputedStyle(document.querySelector(".study-aside")).display,
            wide: matchMedia("(min-width: 64rem)").matches,
        };
    }""")
    if layout["enlargement"] != "1.5" or layout["columns"] != 1 or layout["aside"] != "grid":
        fail(f"{label}: interactive styles are missing or stale: {layout}")
    if layout["wide"] and abs(layout["plaque"] - 936) > 1:
        fail(f"{label}: expected a 936px relief plaque, got {layout['plaque']}px")

    shield_callout = page.locator('.armor-callout[data-piece="shield"]')
    shield_item = page.locator('.piece-btn[data-piece="shield"]')
    passage = page.locator("#studyVerses .verse-item").filter(
        has=page.locator(".verse-num").get_by_text("16", exact=True)
    )
    if shield_callout.count() != 1 or shield_item.count() != 1 or passage.count() != 1:
        fail(f"{label}: the shield controls or Ephesians 6:16 did not render")
        return
    shield = shield_callout if layout["wide"] else shield_item
    shield.click(timeout=5000)

    panel = page.locator("#piecePanel")
    passage_text = passage.locator(".verse-text").evaluate("verse => verse.lastChild.textContent")
    if (
        panel.locator(".piece-kicker").text_content() != "Ephesians 6:16 (KJV)"
        or panel.locator(":scope > .piece-verse").text_content() != passage_text
        or not panel.locator('.piece-greek[lang="grc"]').text_content().strip()
        or shield_item.get_attribute("aria-pressed") != "true"
        or shield_callout.get_attribute("aria-pressed") != "true"
    ):
        fail(f"{label}: the selected shield did not show matching KJV and Greek Scripture")


def check_browser(fail, shots: Path | None) -> None:
    from playwright.sync_api import sync_playwright

    handler = functools.partial(QuietHandler, directory=str(SITE))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=chrome_path(), headless=True)
            for width, height, tag in (
                (1440, 900, "desktop"),
                (768, 1024, "tablet"),
                (390, 844, "mobile"),
                (360, 800, "phone-small"),
            ):
                ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
                page = ctx.new_page()
                errors: list[str] = []
                bad_responses: list[str] = []
                ignored_api_404 = False

                page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))

                def on_response(resp):
                    nonlocal ignored_api_404
                    if resp.status >= 400:
                        if resp.status == 404 and resp.url.endswith("/api/latest"):
                            ignored_api_404 = True
                        else:
                            bad_responses.append(f"HTTP {resp.status}: {resp.url}")

                def on_console(msg):
                    if msg.type == "error":
                        if "Failed to load resource" in msg.text and "404" in msg.text:
                            return
                        errors.append(f"console: {msg.text}")

                page.on("response", on_response)
                page.on("console", on_console)
                page.on(
                    "requestfailed",
                    lambda req: errors.append(f"requestfailed: {req.url}")
                    if not req.url.endswith("/api/latest")
                    else None,
                )

                for key, route, _ in PAGES:
                    errors.clear()
                    bad_responses.clear()
                    ignored_api_404 = False
                    url = f"http://127.0.0.1:{port}{route}"
                    resp = page.goto(url, wait_until="networkidle")
                    if not resp or resp.status != 200:
                        fail(f"{key}@{tag}: HTTP status {resp.status if resp else 'none'}")
                        continue
                    page.wait_for_timeout(150)
                    check_rendered_json_links(page, f"{key}@{tag}", fail)

                    over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                    if over > 0:
                        fail(f"{key}@{tag}: horizontal overflow {over}px")

                    broken_imgs = page.evaluate(
                        """() => Array.from(document.querySelectorAll('img')).filter(
                            img => !img.complete || img.naturalWidth === 0
                        ).map(img => img.getAttribute('src'))"""
                    )
                    if broken_imgs:
                        fail(f"{key}@{tag}: broken images {broken_imgs}")

                    if key == "interactive":
                        check_interactive(page, f"{key}@{tag}", fail)

                    if key == "case-list":
                        cards = page.get_by_role("list", name="Cases").get_by_role("link")
                        hrefs = cards.evaluate_all("links => links.map(link => link.getAttribute('href'))")
                        if hrefs != list(CASE_ROUTES.values()):
                            fail(f"{key}@{tag}: case cards are missing or out of order")
                        for slot, (original_number, title) in MOVED_CASES.items():
                            card = cards.and_(page.locator(f'a[href="{CASE_ROUTES[slot]}"]'))
                            if card.get_by_role("heading", name=title, exact=True).count() != 1:
                                fail(f"{key}@{tag}: {slot} is missing its topic")
                            if not card.locator(f'img[src="/assets/case-sketches/case-{original_number}.png"]').count():
                                fail(f"{key}@{tag}: {slot} is missing its topic artwork")

                    if key in CASE_ROUTES:
                        original_number, title = MOVED_CASES.get(key, (key[-3:], None))
                        if not page.locator(f".argument-flow #case-ctb-{original_number}").count():
                            fail(f"{key}@{tag}: the correct flowchart did not render")
                        if title and page.get_by_role("heading", level=1, name=title, exact=True).count() != 1:
                            fail(f"{key}@{tag}: case page title does not match its topic")

                    if key == "sermons":
                        expected_sermons = len(
                            json.loads((SITE / "data" / "sermons.json").read_text(encoding="utf-8")).get("sermons", [])
                        )
                        lead = page.locator(".sermon-lead").count()
                        rows = page.locator(".sermon-row-item").count()
                        want_lead = 1 if expected_sermons >= 1 else 0
                        want_rows = max(0, expected_sermons - 1)
                        if lead != want_lead or rows != want_rows:
                            fail(
                                f"sermons@{tag}: expected {want_lead} lead + {want_rows} rows "
                                f"(from sermons.json), got lead={lead} rows={rows}"
                            )

                    for bad in bad_responses:
                        fail(f"{key}@{tag}: {bad}")
                    for err in errors:
                        fail(f"{key}@{tag}: {err}")

                    if shots and tag in ("desktop", "mobile"):
                        full = key in ("gospel", "mission", "sermons", "home", "bible")
                        page.screenshot(path=str(shots / f"{key}-{tag}.png"), full_page=full)

                # Also verify a representative Bible archive article (with side-by-side card) and books index
                for extra_key, extra_route in (
                    ("bible-article", "/bible/articles/how-did-king-josiah-die/"),
                    ("bible-books", "/bible/books/"),
                    ("bible-themes", "/bible/categories/"),
                ):
                    errors.clear()
                    bad_responses.clear()
                    resp = page.goto(f"http://127.0.0.1:{port}{extra_route}", wait_until="networkidle")
                    if not resp or resp.status != 200:
                        fail(f"{extra_key}@{tag}: HTTP status {resp.status if resp else 'none'}")
                        continue
                    page.wait_for_timeout(150)
                    check_rendered_json_links(page, f"{extra_key}@{tag}", fail)
                    over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                    if over > 0:
                        fail(f"{extra_key}@{tag}: horizontal overflow {over}px")
                    for bad in bad_responses:
                        fail(f"{extra_key}@{tag}: {bad}")
                    for err in errors:
                        fail(f"{extra_key}@{tag}: {err}")
                    if shots and tag in ("desktop", "mobile"):
                        page.screenshot(path=str(shots / f"{extra_key}-{tag}.png"), full_page=False)

                # Verify site-wide Light (Parchment) / Dark toggle in top-right header
                if tag == "desktop":
                    page.goto(f"http://127.0.0.1:{port}/bible/articles/how-did-king-josiah-die/", wait_until="networkidle")
                    if page.evaluate("document.documentElement.getAttribute('data-theme')") != "parchment":
                        fail("bible-article@desktop: default theme is not parchment")
                    page.click("#siteThemeToggle")
                    page.wait_for_timeout(150)
                    if page.evaluate("document.documentElement.getAttribute('data-theme')") != "dark":
                        fail("bible-article@desktop: dark theme toggle failed")
                    page.click("#siteThemeToggle")
                    page.wait_for_timeout(100)
                    if page.evaluate("document.documentElement.getAttribute('data-theme')") != "parchment":
                        fail("bible-article@desktop: parchment theme toggle failed")
                    if shots:
                        page.screenshot(path=str(shots / "bible-article-parchment-desktop.png"), full_page=False)

                    for old_route, new_route, fragment in (
                        (CASE_LIST_ROUTE, CASE_009_ROUTE, "case-b4"),
                        (CASE_001_ROUTE, CASE_009_ROUTE, "case-b4"),
                        (CASE_009_ROUTE, CASE_001_ROUTE, "case-009-quantum-cause"),
                    ):
                        page.goto(f"http://127.0.0.1:{port}{old_route}?bookmark=1#{fragment}", wait_until="networkidle")
                        page.wait_for_url(f"http://127.0.0.1:{port}{new_route}?bookmark=1#{fragment}", wait_until="networkidle")
                        if not page.locator(f"#{fragment}[open]").count():
                            fail(f"{old_route}#{fragment}: bookmark did not open the relocated argument")

                    failed_case = ctx.new_page()
                    failed_case.route(
                        lambda url: urlsplit(url).path == f"{CASE_LIST_ROUTE}case-001.json",
                        lambda route: route.fulfill(status=503),
                    )
                    failed_case.goto(f"http://127.0.0.1:{port}{CASE_009_ROUTE}", wait_until="networkidle")
                    if "The flowchart could not load." not in failed_case.locator(".case-status").inner_text():
                        fail("case-009@desktop: missing message when Case 009 data fails to load")
                    check_rendered_json_links(failed_case, "case-009@desktop with unavailable data", fail)
                    failed_case.close()

                    register_route = CASE_ROUTES["case-010"]
                    page.goto(f"http://127.0.0.1:{port}{register_route}#variant-register", wait_until="networkidle")
                    register = page.locator("#variant-register[open]")
                    if not register.locator("#variant-status").inner_text().endswith("Mark 16"):
                        fail("case-010@desktop: variant register did not open at Mark 16")
                    register.get_by_label("Book", exact=True).select_option("Acts")
                    register.get_by_label("Chapter", exact=True).select_option("8")
                    register.get_by_label("Show", exact=True).select_option("omissions")
                    omission = register.get_by_role("listitem").filter(has_text="Acts 8:37")
                    omission.wait_for(state="visible")
                    if omission.get_by_text("Absent from numbered text", exact=True).count() != 3:
                        fail("case-010@desktop: Acts 8:37 did not show the three edition absences")

                    isaiah_route = CASE_ROUTES["case-011"]
                    page.goto(f"http://127.0.0.1:{port}{isaiah_route}#case-011-isaiah-light", wait_until="networkidle")
                    witnesses = page.locator("#case-011-isaiah-light[open] figure.word-map")
                    if witnesses.locator('dd span[lang="he"][dir="rtl"]').count() != 2:
                        fail("case-011@desktop: Hebrew witness comparison did not render right to left")
                    if witnesses.locator('dd span[lang="grc"]').count() != 1:
                        fail("case-011@desktop: the Septuagint reading did not render")

                ctx.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", help="Optional directory to save desktop & mobile screenshots")
    args = ap.parse_args()

    failures: list[str] = []
    fail = failures.append

    # 1. Style lint
    lint = subprocess.run([sys.executable, str(ROOT / "scripts" / "lint_style.py")], capture_output=True, text=True)
    if lint.returncode != 0:
        fail(f"lint_style.py failed:\n{lint.stdout}{lint.stderr}")
    else:
        print(lint.stdout.strip())

    # 2. Static structure & links
    check_static_structure(fail)
    check_static_json_links(fail)

    # 3. Headless browser checks at desktop (1440px) & mobile (390px)
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    check_browser(fail, shots)

    if failures:
        for msg in failures:
            print("FAIL:", msg, file=sys.stderr)
        print(f"{len(failures)} failure(s)", file=sys.stderr)
        return 1

    print(f"Narrow Gate verify OK: {len(PAGES)} pages verified at 1440px, 768px, 390px, and 360px, 0 failures.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
