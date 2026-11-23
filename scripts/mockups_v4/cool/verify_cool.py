"""Verify mockups-v4/cool.html: every tab in light and dark at 1440 and 390 over a local HTTP server.

Checks: no console or page errors (X embed network noise is listed separately), no horizontal page overflow, no text
under 12px in the shell, keyboard tab switching with ?v= kept, framed pages get the theme, at most one frame alive,
the Books matrix responds to arrow keys, and the article panel opens and closes with focus returned.

Run:  TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/cool/verify_cool.py
Screenshots: mockups-v4/screenshots/cool-<tab>-<theme>-1440.png (390 shots go to /tmp/cool-shots/).
"""
import functools
import glob
import http.server
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
SITE = ROOT / "mockups-v4"
SHOTS = SITE / "screenshots"
PHONE_SHOTS = Path("/tmp/cool-shots")
CHROME = glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"))[0]
TABS = re.findall(r'\["([\w-]+)", "[^"]+"\]', (SITE / "cool/shell.js").read_text(encoding="utf-8").split("].map(")[0])
X_NOISE = re.compile(r"twitter|x\.com|twimg|syndication", re.I)
problems, noise = [], []


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(SITE))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


AUDIT = """() => {
  const over = document.documentElement.scrollWidth - innerWidth;
  const small = [];
  for (const n of document.querySelectorAll('body *:not(script):not(style)')) {
    if (n.closest('[hidden]') || n.closest('.twitter-tweet') || !n.childNodes.length) continue;
    const own = [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim());
    if (!own || !n.getClientRects().length) continue;
    const fs = parseFloat(getComputedStyle(n).fontSize);
    if (fs < 12) small.push(`${n.tagName.toLowerCase()}.${n.className} ${fs}px`);
  }
  return {over, small: [...new Set(small)].slice(0, 5), frames: document.querySelectorAll(".cool-embed iframe").length,
    hash: location.hash, search: location.search, title: document.querySelector('#cool-title').textContent};
}"""


def wait_tab(page, tab):
    page.wait_for_function("t => document.querySelector('#cool-panel').dataset.mounted === t", arg=tab, timeout=20000)
    if page.query_selector(".cool-embed iframe"):
        frame = page.frame_locator(".cool-embed iframe")
        frame.locator("body").wait_for(timeout=30000)
        page.wait_for_timeout(2500)
    elif tab == "more":
        page.wait_for_timeout(3000)
    else:
        page.wait_for_timeout(400)


def run(pw, theme, width):
    height = 900 if width > 500 else 844
    browser = pw.chromium.launch(executable_path=CHROME)
    ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme=theme,
                              device_scale_factor=1 if width > 500 else 2)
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

    page.goto(f"{BASE}/cool.html?v=01#/cool/{TABS[0]}")
    wait_tab(page, TABS[0])
    for i, tab in enumerate(TABS):
        if i:
            page.focus(f"#tab-{TABS[i - 1]}")
            page.keyboard.press("ArrowRight")
            wait_tab(page, tab)
        a = page.evaluate(AUDIT)
        sel = page.get_attribute(f"#tab-{tab}", "aria-selected")
        focused = page.evaluate("document.activeElement.id")
        if i and (sel != "true" or focused != f"tab-{tab}"):
            problems.append(f"{tag} {tab}: keyboard switch failed (selected={sel}, focus={focused})")
        if "v=01" not in a["search"]:
            problems.append(f"{tag} {tab}: ?v= lost ({a['search']})")
        if a["over"] > 0:
            problems.append(f"{tag} {tab}: horizontal overflow {a['over']}px")
        if a["small"]:
            problems.append(f"{tag} {tab}: text under 12px {a['small']}")
        if a["frames"] > 1:
            problems.append(f"{tag} {tab}: {a['frames']} frames alive")
        if page.query_selector(".cool-embed iframe"):
            ft = page.frame_locator(".cool-embed iframe").locator("html").get_attribute("data-theme")
            if ft != theme:
                problems.append(f"{tag} {tab}: framed page theme {ft}, expected {theme}")
        if tab == "books":
            before = page.text_content(".cool-readout")
            page.focus(".bx-matrix svg")
            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(150)
            if page.text_content(".cool-readout") == before:
                problems.append(f"{tag} books: arrow key did not move the matrix cursor")
            page.wait_for_selector(".cool-select .cool-arts button", timeout=5000)
            btn = page.query_selector(".cool-select .cool-arts button")
            btn.focus()
            page.keyboard.press("Enter")
            page.wait_for_selector("#cool-article:not([hidden]) #ca-title", timeout=5000)
            if not page.text_content("#ca-title").strip():
                problems.append(f"{tag} books: article panel has no title")
            if width > 500:
                page.screenshot(path=str(PHONE_SHOTS / f"cool-books-panel-{theme}-{width}.png"))
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)
            if not page.is_hidden("#cool-article"):
                problems.append(f"{tag} books: Escape did not close the panel")
            if page.evaluate("document.activeElement.closest('.cool-arts') === null"):
                problems.append(f"{tag} books: focus did not return to the article button")
            page.evaluate("window.scrollTo(0, 0)")
        if tab == "timeline":
            # Verify approximate notice is visible on screen
            if "approximate" not in (page.text_content("#cool-panel") or "").lower():
                problems.append(f"{tag} timeline: missing 'approximate' date notice on screen")
            # Verify zoom controls and era jump work
            z0 = (page.text_content(".tl-zoom-val") or "").strip()
            page.click(".tl-zoom-in")
            page.wait_for_timeout(120)
            z1 = (page.text_content(".tl-zoom-val") or "").strip()
            if z1 == z0:
                problems.append(f"{tag} timeline: zoom in button did not change zoom ({z0})")
            page.click('.tl-eras button[data-era="jesus"]')
            page.wait_for_timeout(120)
            if page.get_attribute('.tl-eras button[data-era="jesus"]', "aria-pressed") != "true":
                problems.append(f"{tag} timeline: era jump button did not activate")
            page.click(".tl-zoom-reset")
            page.wait_for_timeout(120)
            # Verify search filters and clears cleanly
            page.fill(".tl-search-input", "David")
            page.wait_for_timeout(120)
            if not (page.text_content(".tl-match") or "").strip():
                problems.append(f"{tag} timeline: search did not report matches")
            page.click(".tl-search-clear")
            page.wait_for_timeout(120)
            # Verify keyboard selection changes readout and opens Ben's article panel
            before = page.text_content(".cool-readout")
            page.focus(".tl-canvas")
            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(150)
            if page.text_content(".cool-readout") == before:
                problems.append(f"{tag} timeline: arrow key did not move selection")
            # Return to initial rich event (ArrowLeft) so Ben's articles are present
            page.keyboard.press("ArrowLeft")
            page.wait_for_timeout(150)
            page.wait_for_selector(".cool-select .cool-arts button", timeout=5000)
            btn = page.query_selector(".cool-select .cool-arts button")
            btn.focus()
            page.keyboard.press("Enter")
            page.wait_for_selector("#cool-article:not([hidden]) #ca-title", timeout=5000)
            if not page.text_content("#ca-title").strip():
                problems.append(f"{tag} timeline: article panel has no title")
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)
            if not page.is_hidden("#cool-article"):
                problems.append(f"{tag} timeline: Escape did not close article panel")
            if page.evaluate("document.activeElement.closest('.cool-arts') === null"):
                problems.append(f"{tag} timeline: focus did not return to the article button")
            # Verify list view opens and renders rows
            page.click(".cool-list > summary")
            page.wait_for_selector(".tl-lv-rows button", timeout=5000)
            page.click(".cool-list > summary")
            page.wait_for_timeout(100)
            page.evaluate("window.scrollTo(0, 0)")
        if tab == "people":
            # Save the initial Who lived when view before mutating state
            page.screenshot(path=str(SHOTS / f"cool-people-{theme}-{width}.png"), full_page=True)
            rows = page.locator(".pp-life-svg .row").count()
            if rows < 75:
                problems.append(f"{tag} people: expected >=75 dated Ben-touched rows, got {rows}")
            # Search with duplicate disambiguation ("John")
            page.fill("#pp-search-input", "John")
            page.wait_for_selector("#pp-search-list:not([hidden]) [role=option]", timeout=5000)
            opts = page.locator("#pp-search-list [role=option]").count()
            if opts < 2:
                problems.append(f"{tag} people: search for 'John' returned only {opts} option(s)")
            page.locator("#pp-search-list [role=option]").first.click()
            page.wait_for_timeout(150)
            sel_after_search = page.text_content(".cool-select h3") or ""
            if "John" not in sel_after_search:
                problems.append(f"{tag} people: selecting search hit did not update selection ({sel_after_search!r})")
            # Select directly on lifespan chart via keyboard
            before_ro = page.text_content(".cool-readout")
            page.focus(".pp-life-svg")
            page.keyboard.press("ArrowUp")
            page.wait_for_timeout(150)
            if page.text_content(".cool-readout") == before_ro:
                problems.append(f"{tag} people: ArrowUp did not move selection in lifespan chart")
            # Switch to Family tree, jump to Abraham, audit, screenshot, then recenter on a relative
            page.click('.cool-seg button[data-view="tree"]')
            page.wait_for_selector(".pp-tree-svg .node", timeout=5000)
            page.locator('.pp-jumps button', has_text="Abraham").click()
            page.wait_for_timeout(250)
            ta = page.evaluate(AUDIT)
            if ta["over"] > 0:
                problems.append(f"{tag} people-tree: horizontal overflow {ta['over']}px")
            if ta["small"]:
                problems.append(f"{tag} people-tree: text under 12px {ta['small']}")
            page.evaluate("window.scrollTo(0, 0)")
            page.screenshot(path=str(PHONE_SHOTS / f"cool-people-tree-{theme}-{width}.png"), full_page=True)
            before_tree = page.text_content(".cool-select h3") or ""
            rel_node = page.locator(".pp-tree-svg .node:not(.is-focus)").first
            rel_node.click()
            page.wait_for_timeout(200)
            after_tree = page.text_content(".cool-select h3") or ""
            if not after_tree or after_tree == before_tree:
                problems.append(f"{tag} people-tree: clicking relative did not recenter ({before_tree!r} -> {after_tree!r})")
            # Article panel opens and closes with focus returned
            page.locator('.pp-jumps button', has_text="David").click()
            page.wait_for_selector(".cool-select .cool-arts button", timeout=5000)
            pbtn = page.query_selector(".cool-select .cool-arts button")
            pbtn.focus()
            page.keyboard.press("Enter")
            page.wait_for_selector("#cool-article:not([hidden]) #ca-title", timeout=5000)
            if not (page.text_content("#ca-title") or "").strip():
                problems.append(f"{tag} people: article panel has no title")
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)
            if not page.is_hidden("#cool-article"):
                problems.append(f"{tag} people: Escape did not close the article panel")
            if page.evaluate("document.activeElement.closest('.cool-arts') === null"):
                problems.append(f"{tag} people: focus did not return to the article button")
            # Verify list view opens cleanly
            page.click(".cool-list > summary")
            page.wait_for_selector(".pp-lv-tree button", timeout=5000)
            page.click(".cool-list > summary")
            page.wait_for_timeout(100)
            page.evaluate("window.scrollTo(0, 0)")
        if tab == "places":
            # Verify zoom controls update zoom indicator
            z_before = (page.text_content(".pl-zoom-tag") or "").strip()
            page.click('.pl-zoom button[data-zoom="in"]')
            page.wait_for_timeout(150)
            z_after = (page.text_content(".pl-zoom-tag") or "").strip()
            if z_after == z_before:
                problems.append(f"{tag} places: zoom button did not change zoom ({z_before})")
            page.click('.pl-zoom button[data-zoom="reset"]')
            page.wait_for_timeout(150)
            # Search "Jerusalem", select it, verify chapters and Ben's articles
            page.fill("#pl-search", "Jerusalem")
            page.wait_for_selector("#pl-matches:not([hidden]) button", timeout=5000)
            page.locator("#pl-matches button").first.click()
            page.wait_for_timeout(200)
            sel_h3 = (page.text_content(".cool-select h3") or "").strip()
            if sel_h3 != "Jerusalem":
                problems.append(f"{tag} places: selecting Jerusalem showed {sel_h3!r}")
            # Open article panel from selection and close with Escape
            page.wait_for_selector(".cool-select .cool-arts button", timeout=5000)
            pbtn = page.query_selector(".cool-select .cool-arts button")
            pbtn.focus()
            page.keyboard.press("Enter")
            page.wait_for_selector("#cool-article:not([hidden]) #ca-title", timeout=5000)
            if not (page.text_content("#ca-title") or "").strip():
                problems.append(f"{tag} places: article panel has no title")
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)
            if not page.is_hidden("#cool-article"):
                problems.append(f"{tag} places: Escape did not close the article panel")
            if page.evaluate("document.activeElement.closest('.cool-arts') === null"):
                problems.append(f"{tag} places: focus did not return to the article button")
            # Clear search and verify list view opens and switches grouping
            page.click(".pl-clear")
            page.click('.pl-zoom button[data-zoom="reset"]')
            page.click(".cool-list > summary")
            page.wait_for_selector(".pl-rows button", timeout=5000)
            page.click('.cool-list button[data-group="type"]')
            page.wait_for_timeout(120)
            page.click(".cool-list > summary")
            page.wait_for_timeout(150)
            page.evaluate("window.scrollTo(0, 0)")
        if tab == "gospels":
            # Verify plain derived-harmony notice is visible on screen
            if "derived harmony" not in (page.text_content("#cool-panel") or "").lower():
                problems.append(f"{tag} gospels: missing 'derived harmony' notice on screen")
            # Capture default view (all parallels, the band with the most of Ben’s own articles selected) before mutating state
            page.wait_for_selector(".gp-stage svg [data-band-id]", timeout=5000)
            page.screenshot(path=str(SHOTS / f"cool-gospels-{theme}-{width}.png"), full_page=True)
            init_title = (page.text_content(".cool-select h3") or "").strip()
            if not init_title:
                problems.append(f"{tag} gospels: no initial band selected")
            # Keyboard band navigation
            before_ro = page.text_content(".cool-readout")
            page.focus(".gp-stage svg")
            page.keyboard.press("ArrowDown")
            page.wait_for_timeout(150)
            if page.text_content(".cool-readout") == before_ro:
                problems.append(f"{tag} gospels: ArrowDown did not change selected band")
            # Click a band directly in SVG
            band_els = page.query_selector_all(".gp-stage svg [data-band-id]")
            if len(band_els) < 2:
                problems.append(f"{tag} gospels: expected multiple bands, found {len(band_els)}")
            else:
                band_els[0].click(force=True)
                page.wait_for_timeout(150)
            if not page.query_selector(".gp-passages a"):
                problems.append(f"{tag} gospels: side-by-side passage links missing")
            # Test filters: triple, john, ben, back to all
            for fk, expect_sel in (("triple", ".gp-band"), ("john", ".gp-jblock"), ("ben", ".gp-band"), ("all", ".gp-band")):
                page.click(f".gp-seg button[data-filter='{fk}']")
                page.wait_for_timeout(200)
                if not page.query_selector(f".gp-stage svg {expect_sel}"):
                    problems.append(f"{tag} gospels: filter '{fk}' rendered no {expect_sel}")
                fa = page.evaluate(AUDIT)
                if fa["over"] > 0:
                    problems.append(f"{tag} gospels ({fk}): horizontal overflow {fa['over']}px")
                if fa["small"]:
                    problems.append(f"{tag} gospels ({fk}): text under 12px {fa['small']}")
            # Open Ben's article panel from the selected band and close with Escape
            page.wait_for_selector(".cool-select .cool-arts button", timeout=5000)
            gbtn = page.query_selector(".cool-select .cool-arts button")
            gbtn.focus()
            page.keyboard.press("Enter")
            page.wait_for_selector("#cool-article:not([hidden]) #ca-title", timeout=5000)
            if not (page.text_content("#ca-title") or "").strip():
                problems.append(f"{tag} gospels: article panel has no title")
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)
            if not page.is_hidden("#cool-article"):
                problems.append(f"{tag} gospels: Escape did not close article panel")
            if page.evaluate("document.activeElement.closest('.cool-arts') === null"):
                problems.append(f"{tag} gospels: focus did not return to the article button")
            # Verify list view opens cleanly
            page.click(".cool-list > summary")
            page.wait_for_selector(".gp-rows button", timeout=5000)
            page.click(".cool-list > summary")
            page.wait_for_timeout(100)
            page.evaluate("window.scrollTo(0, 0)")
        if tab not in ("people", "gospels"):
            shot = (SHOTS if (width == 1440 or tab in ("timeline", "places")) else PHONE_SHOTS) / f"cool-{tab}-{theme}-{width}.png"
            page.screenshot(path=str(shot), full_page=True)
        print(f"{tag:12} {tab:9} ok  title={a['title']!r} frames={a['frames']}")
    # wrap-around and Home/End
    page.focus(f"#tab-{TABS[-1]}")
    page.keyboard.press("ArrowRight")
    wait_tab(page, TABS[0])
    page.keyboard.press("End")
    wait_tab(page, TABS[-1])
    # theme change while a framed tab is open: the frame follows
    other = "dark" if theme == "light" else "light"
    page.focus(f"#tab-{TABS[-1]}")
    page.keyboard.press("Home")
    wait_tab(page, TABS[0])
    page.check(f"#themes input[value={other}]", force=True)
    page.wait_for_timeout(300)
    page.frame_locator(".cool-embed iframe").locator("body").wait_for(timeout=30000)
    ft = page.frame_locator(".cool-embed iframe").locator("html").get_attribute("data-theme")
    if ft != other or page.get_attribute("html", "data-theme") != other:
        problems.append(f"{tag} theme switch: page {page.get_attribute('html', 'data-theme')}, frame {ft}, expected {other}")
    browser.close()


if __name__ == "__main__":
    PHONE_SHOTS.mkdir(exist_ok=True)
    httpd = serve()
    BASE = f"http://127.0.0.1:{httpd.server_address[1]}"
    with sync_playwright() as pw:
        for theme in ("light", "dark"):
            for width in (1440, 390):
                run(pw, theme, width)
    httpd.shutdown()
    print(f"\n{len(noise)} X embed noise lines" + ("".join(f"\n  {n}" for n in noise[:8])))
    print(f"{len(problems)} problems" + ("".join(f"\n  {p}" for p in problems)))
    sys.exit(1 if problems else 0)
