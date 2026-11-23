import glob, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/home/chris/projects/BIBLE/mockups-v3")
URL = (ROOT / "05-index-tool.html").as_uri()
SHOTS = ROOT / "screenshots"
SHOTS.mkdir(exist_ok=True)
CHROME = glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"))[0]
only = sys.argv[1:]

VIEWS = {
    "home": "",
    "article": "#a=how-did-king-josiah-die",
    "search": "#q=2%20Kings%2022:20&a=how-did-king-josiah-die",
    "book": "#b=matthew",
}
WORST = {
    "four-sides": "#a=who-killed-saul",
    "table": "#a=what-did-the-sign-over-jesus-head-say",
    "roundup": "#q=islamic&a=1-10-of-101-islamic-bible-contradictions",
    "empty-book": "#b=haggai",
    "search-text": "#q=three%20days",
    "no-results": "#q=xylophone",
    "mark15": "#q=Mark%2015",
}
problems = []


def overflow(page):
    return page.evaluate("""() => {
      const out = [];
      const de = document.documentElement;
      if (de.scrollWidth > innerWidth + 1) out.push('document ' + de.scrollWidth);
      for (const sel of ['.reader', '.list', '.facets', '.results', '.top', '.doc', '.home']) {
        const el = document.querySelector(sel);
        if (el && getComputedStyle(el).visibility !== 'hidden' && el.scrollWidth > el.clientWidth + 1) out.push(sel + ' ' + el.scrollWidth + '>' + el.clientWidth);
      }
      return out;
    }""")


def run(p):
    browser = p.chromium.launch(executable_path=CHROME)
    for theme in ("light", "dark"):
        for w, h in ((1440, 900), (390, 844)):
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1 if w > 800 else 2,
                                      has_touch=w < 800, is_mobile=w < 800)
            ctx.add_init_script(f"try{{localStorage.setItem('cbc05-theme','{theme}')}}catch(e){{}}")
            page = ctx.new_page()
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(str(e)))
            views = dict(VIEWS)
            if theme == "light":
                views.update(WORST)
            for name, frag in views.items():
                if only and name not in only:
                    continue
                page.goto("about:blank"); page.goto(URL + frag)
                page.wait_for_timeout(500)
                page.evaluate("document.fonts.ready")
                if w < 800 and name in ("article", "search", "four-sides", "table", "roundup"):
                    assert page.evaluate("document.getElementById('app').classList.contains('reading')"), name + " reader not open"
                ov = overflow(page)
                if ov:
                    problems.append(f"{name}-{theme}-{w}: overflow {ov}")
                page.screenshot(path=str(SHOTS / f"05-{name}-{theme}-{w}.png"))
            if w < 800 and theme == "light" and not only:
                page.goto(URL)
                page.wait_for_timeout(300)
                page.click("#fopen")
                page.wait_for_timeout(400)
                page.screenshot(path=str(SHOTS / f"05-facets-sheet-{theme}-{w}.png"))
                page.click("#fdone")
                page.wait_for_timeout(300)
                page.fill("#q", "josiah")
                page.wait_for_timeout(200)
                page.locator(".row").first.tap()
                page.wait_for_timeout(400)
                assert page.evaluate("document.getElementById('app').classList.contains('reading')"), "tap did not open reader"
                page.go_back()
                page.wait_for_timeout(400)
                assert not page.evaluate("document.getElementById('app').classList.contains('reading')"), "back did not close reader"
                assert "05-index-tool.html" in page.url, "back left the page"
                print("phone flow ok:", page.url.split("#")[1] if "#" in page.url else "")
            if errs:
                problems.append(f"{theme}-{w} console: {errs[:5]}")
            ctx.close()
    # Keyboard flow on desktop
    if not only:
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.goto(URL)
        page.wait_for_timeout(300)
        page.keyboard.press("/")
        page.keyboard.type("josiah")
        page.keyboard.press("ArrowDown")
        a1 = page.evaluate("window.__cbc.S.a")
        page.keyboard.press("Enter")
        in_reader = page.evaluate("document.getElementById('reader').contains(document.activeElement)")
        page.keyboard.press("Escape")
        on_list = page.evaluate("document.activeElement.id")
        page.keyboard.press("j")
        a2 = page.evaluate("window.__cbc.S.a")
        url = page.url.split("#")[1]
        page.keyboard.press("/")
        focus = page.evaluate("document.activeElement.id")
        print("keyboard:", dict(first=a1, reader_focused=in_reader, after_esc=on_list, after_j=a2, slash=focus, url=url))
        for q in ["2 Kings 22:20", "Mark 15", "SAB 264", "264", "who killed saul", "Haggai", "1 John 4:8", "#318"]:
            page.fill("#q", q)
            page.wait_for_timeout(80)
            r = page.evaluate("(() => { const v = window.__cbc.VIEW(); return [v.rows.length, v.rows.slice(0,3).map(a => a.s)]; })()")
            print(f"  {q!r}: {r[0]} → {r[1]}")
        ctx.close()
    if not only:
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        page.goto(URL)
        page.wait_for_timeout(300)
        t = page.evaluate("""() => { const q = document.getElementById('q'); const out = [];
          for (const v of ['j','jo','jos','josi','josiah','resurrection','three days','Matthew 27:5','']) {
            const t0 = performance.now(); q.value = v; q.dispatchEvent(new Event('input')); out.push([v, +(performance.now()-t0).toFixed(1)]); }
          return out; }""")
        print("keystroke ms:", t)
        page.goto("about:blank"); page.goto(URL + "#a=what-did-the-sign-over-jesus-head-say")
        page.wait_for_timeout(300)
        page.evaluate("document.querySelector('.table-wrap').scrollIntoView({block:'center'})")
        page.screenshot(path=str(SHOTS / "05-table-scrolled-light-1440.png"))
        page.goto("about:blank"); page.goto(URL + "#q=wicked%20tenants&a=did-jesus-tell-the-parable-of-the-wicked-tenants-three-times-to-the-chief-priests-in-one-day")
        page.wait_for_timeout(300)
        page.screenshot(path=str(SHOTS / "05-long-title-light-1440.png"))
        ctx.close()
        ctx = browser.new_context(viewport={"width": 1100, "height": 800})
        page = ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(URL + "#a=who-killed-saul"); page.wait_for_timeout(300)
        print("1100 overflow:", overflow(page), errs)
        page.screenshot(path=str(SHOTS / "05-four-sides-light-1100.png"))
        page.keyboard.press("f"); page.wait_for_timeout(400)
        print("1100 sheet open:", page.evaluate("document.getElementById('facets').classList.contains('open')"), "focus:", page.evaluate("document.activeElement.id"))
        page.screenshot(path=str(SHOTS / "05-facets-sheet-light-1100.png"))
        page.keyboard.press("Escape"); page.wait_for_timeout(300)
        print("1100 sheet closed:", not page.evaluate("document.getElementById('facets').classList.contains('open')"))
        ctx.close()
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
        page = ctx.new_page()
        page.goto(URL + "#a=what-did-the-sign-over-jesus-head-say"); page.wait_for_timeout(300)
        page.evaluate("document.querySelector('.table-wrap').scrollIntoView({block:'center'})")
        print("390 table overflow:", overflow(page))
        page.screenshot(path=str(SHOTS / "05-table-scrolled-light-390.png"))
        page.goto("about:blank"); page.goto(URL + "#q=wicked%20tenants"); page.wait_for_timeout(300)
        page.screenshot(path=str(SHOTS / "05-long-title-light-390.png"))
        ctx.close()
    browser.close()


with sync_playwright() as p:
    run(p)
print("PROBLEMS:" if problems else "no console errors, no overflow")
for x in problems:
    print(" ", x)
