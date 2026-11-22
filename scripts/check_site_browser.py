#!/usr/bin/env python3
"""Headless Chromium smoke test of the generated site/, opened over file://.

Checks console and page errors, horizontal overflow at 1440px and 390px, the five
themes, three typefaces, text-size steps, persistence across pages, home search,
filters and sort, and the books quick-find.

Usage: TMPDIR=/tmp python3 scripts/check_site_browser.py [--shots DIR]
"""

from __future__ import annotations

import argparse
import glob
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
PAGES = {
    "home": "index.html",
    "side-by-side": "articles/how-did-king-josiah-die/index.html",
    "four-sides": "articles/who-killed-saul/index.html",
    "sab-long": "articles/sab-contradictions-1-25-fully-rejected/index.html",
    "table": "articles/how-old-was-jehoiachin-when-he-began-to-reign/index.html",
    "books": "books/index.html",
    "book": "books/genesis/index.html",
    "book-empty": "books/haggai/index.html",
    "themes": "categories/index.html",
    "about": "pages/about-me/index.html",
    "contact": "pages/contact/index.html",
}
THEME_BG = {"paper": "rgb(252, 252, 250)", "sepia": "rgb(245, 239, 228)", "sage": "rgb(238, 243, 238)",
            "dusk": "rgb(28, 33, 40)", "midnight": "rgb(14, 17, 22)"}
FONT_KEY = {"serif": "Literata", "sans": "Inter", "hyperlegible": "Atkinson"}
SIZES = ["16px", "17.5px", "19px", "21px", "23px"]


def chrome_path() -> str | None:
    hits = sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome")))
    return hits[-1] if hits else None


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", help="directory for screenshots (omit to skip)")
    args = ap.parse_args()
    failures: list[str] = []
    notes: list[str] = []
    fail = failures.append
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome_path(), headless=True)
        for width, height in ((1440, 900), (390, 844)):
            ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
            page = ctx.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))

            def on_console(msg):
                if msg.type == "error":
                    text = msg.text
                    if "fonts.g" in text or ("Failed to load resource" in text and "net::ERR" in text):
                        notes.append(f"network (fonts) {text[:120]}")
                    else:
                        errors.append(f"console: {text}")
            page.on("console", on_console)
            page.on("requestfailed", lambda r: (notes.append(f"request failed {r.url[:90]}") if "fonts.g" in r.url
                                                 else errors.append(f"request failed {r.url}")))
            for key, rel in PAGES.items():
                errors.clear()
                page.goto((SITE / rel).as_uri(), wait_until="load")
                page.wait_for_timeout(150)
                over = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                if over > 0:
                    fail(f"{key}@{width}: horizontal overflow {over}px")
                for err in errors:
                    fail(f"{key}@{width}: {err}")
                if shots:
                    page.screenshot(path=str(shots / f"{key}-{width}.png"), full_page=False)
            ctx.close()

        # Interactions at desktop width
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.on("pageerror", lambda exc: fail(f"pageerror: {exc}"))
        page.goto((SITE / PAGES["side-by-side"]).as_uri())
        for theme, bg in THEME_BG.items():
            page.click("#aaBtn")
            page.wait_for_selector("#comfort.open")
            page.click(f'#comfort [data-set-theme="{theme}"]')
            got = page.evaluate("[document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor]")
            if got[0] != theme:
                fail(f"theme {theme}: data-theme is {got[0]}")
            page.keyboard.press("Escape")
            page.wait_for_timeout(320)  # theme transition
            got_bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            if got_bg != bg:
                fail(f"theme {theme}: body background {got_bg}, expected {bg}")
            if shots:
                page.screenshot(path=str(shots / f"theme-{theme}.png"))
        # quick dots
        page.click('.dots [data-set-theme="sepia"]')
        if page.evaluate("document.documentElement.dataset.theme") != "sepia":
            fail("quick theme dot did not switch theme")
        page.click("#aaBtn")
        for font, key in FONT_KEY.items():
            page.click(f'[data-set-font="{font}"]')
            fam = page.evaluate("getComputedStyle(document.querySelector('.prose p:not(.sab-line)')).fontFamily")
            if key not in fam:
                fail(f"font {font}: prose font-family is {fam}")
        page.click("#readerReset")
        size = page.evaluate("document.documentElement.dataset.size")
        if size != "2":
            fail(f"reset: size is {size}")
        while page.is_enabled('[data-size-step="-1"]'):
            page.click('[data-size-step="-1"]')
        if page.evaluate("document.documentElement.dataset.size") != "0" or page.is_enabled('[data-size-step="-1"]'):
            fail("size: minus button still enabled at smallest step")
        seen = []
        for _ in range(5):
            seen.append(page.evaluate("getComputedStyle(document.querySelector('.prose')).fontSize"))
            if page.is_enabled('[data-size-step="1"]'):
                page.click('[data-size-step="1"]')
        if seen != SIZES:
            fail(f"size steps {seen}, expected {SIZES}")
        page.click('[data-set-width="generous"]')
        page.click('#comfort [data-set-theme="midnight"]')
        page.click('[data-set-font="hyperlegible"]')
        page.keyboard.press("Escape")
        # Persistence on another page
        page.goto((SITE / PAGES["book"]).as_uri())
        state = page.evaluate("Object.assign({}, document.documentElement.dataset)")
        want = {"theme": "midnight", "font": "hyperlegible", "size": "4", "width": "generous"}
        if any(state.get(k) != v for k, v in want.items()):
            fail(f"persistence: {state}")
        page.click("#aaBtn")
        page.click("#readerReset")
        page.keyboard.press("Escape")

        # Home search, filters, sort
        page.goto((SITE / "index.html").as_uri())
        visible = "document.querySelectorAll('#alist > li:not([hidden])').length"
        if page.evaluate(visible) != 30:
            fail(f"home: initial visible rows {page.evaluate(visible)}")
        page.click("#moreBtn")
        if page.evaluate(visible) != 199:
            fail(f"home: show all gives {page.evaluate(visible)}")
        page.keyboard.press("/")
        if page.evaluate("document.activeElement.id") != "q":
            fail("home: '/' did not focus search")
        page.keyboard.type("josiah")
        page.wait_for_timeout(200)
        n = page.evaluate(visible)
        titles = page.evaluate("[...document.querySelectorAll('#alist > li:not([hidden]) .t')].map(e => e.textContent)")
        if not n or not any("Josiah" in t for t in titles):
            fail(f"search 'josiah': {n} rows {titles[:3]}")
        notes.append(f"search 'josiah' → {n} results")
        page.fill("#q", "sab 264")
        page.wait_for_timeout(200)
        titles = page.evaluate("[...document.querySelectorAll('#alist > li:not([hidden]) .t')].map(e => e.textContent)")
        if "How did king Josiah die?" not in titles:
            fail(f"search 'sab 264': {titles}")
        page.fill("#q", "zzzzqqq")
        page.wait_for_timeout(200)
        if page.is_hidden("#empty"):
            fail("search: empty state not shown")
        page.click("#emptyClear")
        page.click('[data-filter="gospels"]')
        g = page.evaluate("document.querySelector('[data-filter=gospels] .n').textContent")
        page.click("#moreBtn") if page.is_visible("#moreBtn") else None
        if str(page.evaluate(visible)) != g:
            fail(f"filter gospels: {page.evaluate(visible)} rows vs pill count {g}")
        page.click('[data-filter="all"]')
        page.select_option("#sort", "az")
        first = page.evaluate("document.querySelector('#alist > li:not([hidden]) .t').textContent")
        page.select_option("#sort", "old")
        oldest = page.evaluate("document.querySelector('#alist > li:not([hidden]) time').getAttribute('datetime')")
        if oldest != "2010-01-04":
            fail(f"sort oldest: first date {oldest}")
        notes.append(f"A–Z first: {first!r}; oldest first date {oldest}")

        # Books quick find
        page.goto((SITE / PAGES["books"]).as_uri())
        page.fill("#bookQ", "kings")
        page.wait_for_timeout(100)
        names = page.evaluate("[...document.querySelectorAll('li[data-name]:not([hidden]) .nm')].map(e => e.textContent)")
        if names != ["1 Kings", "2 Kings"]:
            fail(f"books quick-find 'kings': {names}")
        page.fill("#bookQ", "")
        page.click('[data-tm="nt"]')
        nt = page.evaluate("document.querySelectorAll('li[data-name]:not([hidden])').length")
        if nt != 27:
            fail(f"books NT tab shows {nt}")
        ctx.close()
        browser.close()

    for n in notes:
        print("note", n)
    for f in failures:
        print("FAIL", f)
    print(f"{len(PAGES)} pages × 2 widths checked; {len(failures)} failures")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
