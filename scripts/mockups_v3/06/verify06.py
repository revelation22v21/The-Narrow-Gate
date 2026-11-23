"""Verify mockups-v3/06-bound-book.html in Chromium: every view, both themes, both widths, plus behaviour checks.

Run: TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v3/06/verify06.py [--views a,b] [--no-shots]
"""
import glob
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path("/home/chris/projects/BIBLE")
PAGE = (ROOT / "mockups-v3" / "06-bound-book.html").as_uri()
SHOTS = ROOT / "mockups-v3" / "screenshots"
EXE = sorted(glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome")))[-1]

VIEWS = {
    "home": "",
    "contents": "#/contents",
    "article": "#/a/how-did-king-josiah-die",
    "article4": "#/a/who-killed-saul",
    "articlelong": "#/a/1-10-of-101-islamic-bible-contradictions",
    "articletable": "#/a/when-was-jesus-crucified",
    "part": None,  # Part Two title page, via the thumb tab / contents
    "books": "#/books",
    "bookmatthew": "#/b/Matthew",
    "bookruth": "#/b/Ruth",
    "scripture": "#/scripture",
}
WIDTHS = {1440: (1440, 900), 390: (390, 844)}
EXTRA = {"1366x768": (1366, 768), "360x740": (360, 740), "768x1024": (768, 1024)}


METRICS_JS = """() => {
  const flow = [...document.querySelectorAll('.page:not(.empty):not([hidden]) .flow')].pop();
  const cs = getComputedStyle(flow);
  const m = getComputedStyle(document.getElementById('book')).transform.match(/matrix\\(([^,]+)/);
  const scale = m ? +m[1] : 1;
  const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
  flow.appendChild(probe);
  probe.textContent = '0'; const ch = probe.getBoundingClientRect().width / scale;
  const sample = [...flow.querySelectorAll('p')].map(p => p.textContent).join(' ').slice(0, 4000);
  probe.textContent = sample; const avg = probe.getBoundingClientRect().width / scale / sample.length;
  probe.remove();
  const tw = parseFloat(cs.width);
  return {fontPx: +(parseFloat(cs.fontSize) * scale).toFixed(2), lineHeight: +(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(2),
          measureCh: +(tw / ch).toFixed(1), charsPerLine: Math.round(tw / avg), scale: +scale.toFixed(3),
          mode: document.getElementById('spread').classList.contains('single') ? 'single' : 'spread', of: document.getElementById('of').textContent};
}"""

args = sys.argv[1:]
only = None
if "--views" in args:
    only = set(args[args.index("--views") + 1].split(","))
shots = "--no-shots" not in args

failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)
        print("FAIL", msg)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=EXE)
    for w, (vw, vh) in WIDTHS.items():
        for theme in ("light", "dark"):
            ctx = browser.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=2 if w == 390 else 1,
                                      color_scheme=theme, has_touch=(w == 390))
            page = ctx.new_page()
            errors = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            t0 = time.time()
            page.goto(PAGE)
            page.wait_for_function("!document.body.classList.contains('binding') && document.getElementById('of').textContent.startsWith('of')", timeout=60000)
            bind_s = time.time() - t0
            info = page.evaluate("({of: document.getElementById('of').textContent, theme: document.documentElement.dataset.theme})")
            print(f"{w} {theme}: bound in {bind_s:.1f}s, {info}")
            check(info["theme"] == theme, f"{w} {theme}: theme follows system")
            page.evaluate("location.hash='#/a/how-did-king-josiah-die'"); page.wait_for_timeout(200); page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
            print("   metrics", page.evaluate(METRICS_JS))
            for name, hash_ in VIEWS.items():
                if only and name not in only:
                    continue
                if name == "part":
                    page.evaluate("document.querySelector('.tab[data-tab=\"3\"]').click()")
                else:
                    page.evaluate(f"location.hash={json.dumps(hash_ or '#/p/i')}")
                page.wait_for_timeout(250)
                ov = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                check(ov <= 0, f"{w} {theme} {name}: horizontal overflow {ov}px")
                state = page.evaluate("""() => ({
                    pages: [...document.querySelectorAll('.page:not([hidden])')].map(p => (p.getAttribute('aria-label')||'') + ' ' + (p.querySelector('.rt')?.textContent || p.querySelector('.ch-title, h1')?.textContent || '').slice(0, 50)),
                    input: document.getElementById('gotoIn').value})""")
                print(f"   {name:13s} {state}")
                if shots:
                    page.screenshot(path=str(SHOTS / f"06-{name}-{theme}-{w}.png"))
            check(not errors, f"{w} {theme}: console errors {errors[:3]}")
            ctx.close()


    for label, (vw, vh) in EXTRA.items():
        ctx = browser.new_context(viewport={"width": vw, "height": vh})
        page = ctx.new_page()
        page.goto(PAGE + "#/a/how-did-king-josiah-die")
        page.wait_for_function("!document.body.classList.contains('binding') && document.getElementById('of').textContent.startsWith('of')", timeout=60000)
        page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
        mt = page.evaluate(METRICS_JS)
        ov = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        print(f"{label}: {mt} overflow={ov}")
        check(mt["fontPx"] >= 17 and ov <= 0, f"{label}: type {mt['fontPx']}px, overflow {ov}")
        if shots:
            page.screenshot(path=str(SHOTS / f"06-article-light-{label}.png"))
        ctx.close()
    # Theme switch keeps folios: page count identical, live switch keeps the same page.
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="light")
    page = ctx.new_page()
    page.goto(PAGE + "#/a/who-killed-saul")
    page.wait_for_function("!document.body.classList.contains('binding') && document.getElementById('of').textContent.startsWith('of')", timeout=60000)
    before = page.evaluate("[location.hash, document.getElementById('of').textContent]")
    page.click("[data-theme-set=dark]")
    page.wait_for_timeout(200)
    after = page.evaluate("[location.hash, document.getElementById('of').textContent]")
    check(before == after, f"theme switch keeps pagination: {before} vs {after}")
    FRAME_JS = """async (n) => {
      const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const out = [];
      for (let i = 0; i < n; i++) { await raf(); const t0 = performance.now(); document.getElementById('next').click();
        document.body.getBoundingClientRect(); [...document.querySelectorAll('.win')].forEach(w => w.getBoundingClientRect());
        await raf(); out.push(performance.now() - t0); }
      out.sort((a, b) => a - b); return {median: +out[out.length >> 1].toFixed(1), worst: +out[out.length - 1].toFixed(1)};
    }"""
    print("chapter turn, frame to frame (ms; includes ~2 vsyncs of waiting):", page.evaluate(FRAME_JS, 15))
    page.evaluate("location.hash='#/books'"); page.wait_for_timeout(150)
    print("index turn, frame to frame (ms):", page.evaluate(FRAME_JS, 10))
    # Inert bookkeeping: only blocks on the open pages stay live, and Tab lands on a visible link.
    page.evaluate("location.hash='#/a/who-killed-saul'"); page.wait_for_timeout(200)
    live = page.evaluate("[...document.querySelectorAll('.page:not([hidden]) .flow')].map(f => [f.children.length, [...f.children].filter(c => !c.inert).length])")
    print("blocks per page copy [total, live]:", live)
    check(all(l < t for t, l in live if t > 3), f"off-page blocks are inert: {live}")
    page.focus("#gotoIn"); page.keyboard.press("Shift+Tab")
    vis = page.evaluate("""() => { const a = document.activeElement, w = a.closest('.win'); if (!w) return 'not in page: ' + a.tagName + ' ' + a.textContent.slice(0, 30);
      const r = a.getBoundingClientRect(), q = w.getBoundingClientRect(); return r.left >= q.left - 2 && r.right <= q.right + 2 ? 'visible' : 'hidden'; }""")
    print("Shift+Tab from page field lands on:", vis)
    check(vis in ("visible",) or vis.startswith("not in page"), f"focus lands on a visible element: {vis}")
    ctx.close()

    # Behaviour: keys, folio jump, book jump, click turn, swipe, theme persistence, dark neutrality.
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="dark")
    page = ctx.new_page()
    page.goto(PAGE)
    page.wait_for_function("!document.body.classList.contains('binding') && document.getElementById('of').textContent.startsWith('of')", timeout=60000)
    page.keyboard.press("ArrowRight")
    check(page.evaluate("location.hash") == "#/p/ii", f"ArrowRight from title goes to ii: {page.evaluate('location.hash')}")
    page.fill("#gotoIn", "143")
    page.press("#gotoIn", "Enter")
    page.wait_for_timeout(100)
    check(page.evaluate("location.hash") in ("#/p/142", "#/p/143"), f"folio jump to 143: {page.evaluate('location.hash')}")
    page.fill("#gotoIn", "ruth")
    page.press("#gotoIn", "Enter")
    page.wait_for_timeout(100)
    txt = page.evaluate("[...document.querySelectorAll('.page:not([hidden]) [data-book]')].filter(e=>!e.closest('[inert]')).map(e=>e.dataset.book)")
    check("Ruth" in txt, f"book jump shows Ruth entry: {txt}")
    page.fill("#gotoIn", "9999")
    page.press("#gotoIn", "Enter")
    msg = page.evaluate("document.getElementById('gotoMsg').textContent")
    check("runs to page" in msg, f"out of range message: {msg!r}")
    page.keyboard.press("Escape")
    page.evaluate("document.activeElement.blur()")
    page.evaluate("location.hash='#/a/how-did-king-josiah-die'")
    page.wait_for_timeout(100)
    h0 = page.evaluate("location.hash")
    page.mouse.click(1100, 450)
    page.wait_for_timeout(100)
    h1 = page.evaluate("location.hash")
    check(h0 != h1, f"click on recto turns forward: {h0} -> {h1}")
    page.mouse.click(400, 450)
    page.wait_for_timeout(100)
    check(page.evaluate("location.hash") == h0, "click on verso turns back")
    # Dark surfaces are neutral: sample page, desk and gutter pixels.
    png = page.screenshot()
    from PIL import Image
    import io
    img = Image.open(io.BytesIO(png)).convert("RGB")
    for label, xy in {"desk": (20, 120), "verso": (300, 300), "recto": (1000, 300), "gutter": (721, 400), "edge": (180, 400)}.items():
        r, g, b = img.getpixel(xy)
        print(f"dark pixel {label}: {r},{g},{b}")
        check(max(r, g, b) - min(r, g, b) <= 2, f"dark {label} pixel not neutral: {(r, g, b)}")
    # Contrast, computed from rendered colours.
    contrast = page.evaluate("""() => {
      const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', {willReadFrequently: true});
      const rgb = s => { x.clearRect(0,0,1,1); x.fillStyle = s; x.fillRect(0,0,1,1); return [...x.getImageData(0,0,1,1).data].slice(0,3); };
      const lum = a => { const [r,g,b] = a.map(v => { v/=255; return v <= 0.03928 ? v/12.92 : ((v+0.055)/1.055)**2.4; }); return 0.2126*r+0.7152*g+0.0722*b; };
      const ratio = (a, b) => { const A = lum(rgb(a)), B = lum(rgb(b)); return +(((Math.max(A,B)+0.05)/(Math.min(A,B)+0.05)).toFixed(2)); };
      const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      return {ink: ratio(v('--ink'), v('--paper')), muted: ratio(v('--muted'), v('--paper')), rubric: ratio(v('--rubric'), v('--paper')),
              deskInk: ratio(v('--desk-ink'), v('--desk')), deskMuted: ratio(v('--desk-muted'), v('--desk'))};
    }""")
    print("dark contrast", contrast)
    page.click("[data-theme-set=light]")
    contrast_l = page.evaluate("""() => {
      const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', {willReadFrequently: true});
      const rgb = s => { x.clearRect(0,0,1,1); x.fillStyle = s; x.fillRect(0,0,1,1); return [...x.getImageData(0,0,1,1).data].slice(0,3); };
      const lum = a => { const [r,g,b] = a.map(v => { v/=255; return v <= 0.03928 ? v/12.92 : ((v+0.055)/1.055)**2.4; }); return 0.2126*r+0.7152*g+0.0722*b; };
      const ratio = (a, b) => { const A = lum(rgb(a)), B = lum(rgb(b)); return +(((Math.max(A,B)+0.05)/(Math.min(A,B)+0.05)).toFixed(2)); };
      const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      return {ink: ratio(v('--ink'), v('--paper')), muted: ratio(v('--muted'), v('--paper')), rubric: ratio(v('--rubric'), v('--paper')),
              deskInk: ratio(v('--desk-ink'), v('--desk')), deskMuted: ratio(v('--desk-muted'), v('--desk'))};
    }""")
    print("light contrast", contrast_l)
    for name, cset in (("dark", contrast), ("light", contrast_l)):
        for k, val in cset.items():
            check(val >= 4.5, f"{name} contrast {k} {val} < 4.5")
    page.reload()
    page.wait_for_timeout(300)
    check(page.evaluate("document.documentElement.dataset.theme") == "light", "theme choice persists across reload")
    ctx.close()

    # Swipe on a phone.
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, device_scale_factor=2)
    page = ctx.new_page()
    page.goto(PAGE + "#/a/who-killed-saul")
    page.wait_for_function("!document.body.classList.contains('binding') && document.getElementById('of').textContent.startsWith('of')", timeout=60000)
    h0 = page.evaluate("location.hash")
    cdp = ctx.new_cdp_session(page)
    def touch(kind, x, y):
        pts = [] if kind == "touchEnd" else [{"x": x, "y": y}]
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": pts})
    touch("touchStart", 320, 400)
    for x in range(320, 120, -25):
        touch("touchMove", x, 404)
    touch("touchEnd", 120, 404)
    page.wait_for_timeout(300)
    h1 = page.evaluate("location.hash")
    check(h0 != h1, f"swipe left turns forward on phone: {h0} -> {h1}")
    ctx.close()
    browser.close()

print("\nFAILURES:" if failures else "\nall checks passed")
for f in failures:
    print(" -", f)
sys.exit(1 if failures else 0)
