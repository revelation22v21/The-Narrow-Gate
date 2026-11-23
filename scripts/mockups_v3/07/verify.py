"""Render every view of 07-arc-map.html in both themes at 1440 and 390; report errors, overflow, interactions, pixels."""
import json, sys, glob
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path("/home/chris/projects/BIBLE/mockups-v3")
URL = (ROOT / "07-arc-map.html").as_uri()
SHOTS = ROOT / "screenshots"
CHROME = glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"))[0]
VIEWS = [("home", "#/"), ("article-josiah", "#/a/how-did-king-josiah-die"), ("article-saul", "#/a/who-killed-saul"),
         ("article-islamic", "#/a/1-10-of-101-islamic-bible-contradictions"), ("article-table", "#/a/when-was-jesus-crucified"),
         ("book-matthew", "#/b/matthew"), ("book-haggai", "#/b/haggai"), ("book-ruth", "#/b/ruth"), ("books", "#/books"), ("about", "#/p/about-me")]
only = sys.argv[1:] or None
report = {"errors": [], "overflow": [], "checks": []}

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=CHROME)
    for theme in ("light", "dark"):
        for w, h in ((1440, 900), (390, 844)):
            ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w == 390 else 1,
                                 has_touch=(w == 390), is_mobile=(w == 390))
            ctx.add_init_script(f"try{{localStorage.setItem('cbc07-theme','{theme}')}}catch(e){{}}")
            page = ctx.new_page()
            page.on("console", lambda m, t=theme, ww=w: m.type == "error" and report["errors"].append(f"{t}/{ww}: {m.text}"))
            page.on("pageerror", lambda e, t=theme, ww=w: report["errors"].append(f"{t}/{ww}: {e}"))
            page.goto(URL + "#/", wait_until="networkidle")
            page.evaluate("document.fonts.ready")
            for name, hash_ in VIEWS:
                if only and name not in only:
                    continue
                page.evaluate(f"location.hash = '{hash_}'")
                page.wait_for_timeout(250)
                ov = page.evaluate("[document.documentElement.scrollWidth, innerWidth]")
                if ov[0] > ov[1]:
                    report["overflow"].append(f"{theme}/{w}/{name}: {ov}")
                page.screenshot(path=str(SHOTS / f"07-{name}-{theme}-{w}.png"), full_page=True)
            # interactions
            page.evaluate("location.hash = '#/'"); page.wait_for_timeout(300)
            if w == 1440:
                el = page.locator('svg.map .art[data-s="7000-or-1700-horsemen"] .hit').first
                bb = el.bounding_box()
                page.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + 1)
                page.wait_for_timeout(200)
                cap = page.locator("[data-cap] h2").first.text_content() if page.locator("[data-cap] h2").count() else None
                report["checks"].append(f"{theme}/{w} hover arc -> caption: {cap!r}")
                page.screenshot(path=str(SHOTS / f"07-home-hover-{theme}-{w}.png"))
                page.mouse.move(5, 5)
            page.evaluate("document.querySelector('#q').blur(); document.activeElement && document.activeElement.blur()")
            page.focus("svg.map .art[tabindex='0']")
            first = page.evaluate("document.activeElement.dataset.s")
            page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowRight")
            third = page.evaluate("document.activeElement.dataset.s")
            capk = page.evaluate("(document.querySelector('#v-home [data-cap] h2')||{}).textContent")
            page.keyboard.press("Enter"); page.wait_for_timeout(250)
            report["checks"].append(f"{theme}/{w} keyboard: first={first} after 2x→={third} caption={capk!r} enter->{page.evaluate('location.hash')}")
            page.evaluate("location.hash = '#/'"); page.wait_for_timeout(250)
            page.fill("#q", "josiah"); page.wait_for_timeout(300)
            report["checks"].append(f"{theme}/{w} search josiah: {page.text_content('[data-count]')!r}, lit arcs={page.locator('svg.map .art.match').count()}")
            if w == 1440:
                page.screenshot(path=str(SHOTS / f"07-home-search-{theme}-{w}.png"))
            page.fill("#q", "zzzq"); page.wait_for_timeout(300)
            report["checks"].append(f"{theme}/{w} search none: empty visible={page.is_visible('[data-empty]')}")
            page.fill("#q", ""); page.wait_for_timeout(200)
            if w == 390:
                tap = page.locator('svg.map .art[data-s="who-killed-saul"] .hit').first
                tap.scroll_into_view_if_needed()
                bb = tap.bounding_box()
                page.touchscreen.tap(bb["x"] + bb["width"] - 5, bb["y"] + bb["height"] / 2)
                page.wait_for_timeout(250)
                capt = page.evaluate("(document.querySelector('#v-home [data-cap] h2')||{}).textContent")
                report["checks"].append(f"{theme}/{w} tap: hash={page.evaluate('location.hash')} caption={capt!r}")
                page.screenshot(path=str(SHOTS / f"07-home-tap-{theme}-{w}.png"))
            # measured colours + type
            page.evaluate("location.hash = '#/a/how-did-king-josiah-die'"); page.wait_for_timeout(250)
            m = page.evaluate("""() => {
              const cs = s => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return {color: c.color, bg: c.backgroundColor, size: c.fontSize, lh: c.lineHeight, w: e.getBoundingClientRect().width, ch: c.fontSize}; };
              const ps=[...document.querySelectorAll('#v-article .prose p:not(.sab-line)')]; const p = ps.sort((a,b)=>b.textContent.length-a.textContent.length)[0]; const c = getComputedStyle(p); const lines = p.getBoundingClientRect().height / parseFloat(c.lineHeight); const cpl = +(p.textContent.length / lines).toFixed(1);
              const span = document.createElement('span'); span.textContent = '0'; span.style.font = c.font; document.body.append(span); const zero = span.getBoundingClientRect().width; span.remove();
              return {body: getComputedStyle(document.body).backgroundColor, prose: {color: c.color, size: c.fontSize, lh: c.lineHeight, widthPx: p.getBoundingClientRect().width, charsPerLine: cpl},
                      quote: cs('#v-article .side blockquote'), h1: cs('#v-article h1')};
            }""")
            report["checks"].append(f"{theme}/{w} measured: {json.dumps(m)}")
            ctx.close()
    br.close()

print(json.dumps(report, indent=1))
