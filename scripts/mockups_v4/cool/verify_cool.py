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
TABS = re.findall(r'\["([\w-]+)", "[^"]+"\]', (SITE / "cool.html").read_text(encoding="utf-8"))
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
        shot = (SHOTS if width == 1440 else PHONE_SHOTS) / f"cool-{tab}-{theme}-{width}.png"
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
