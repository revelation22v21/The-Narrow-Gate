"""Verify mockups-v3/06-bound-book.html in Chromium: every view, both themes, four widths, plus navigation and reading checks.

Run: TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v3/06/verify06.py [--no-shots] [--quick]
--quick skips the contents-numbers sweep over every text size.
"""
import glob
import io
import json
import sys
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path("/home/chris/projects/BIBLE")
PAGE = (ROOT / "mockups-v3" / "06-bound-book.html").as_uri()
SHOTS = ROOT / "mockups-v3" / "screenshots"
EXE = sorted(glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome")))[-1]
READY = "!document.body.classList.contains('binding') && document.getElementById('of').textContent.startsWith('of')"
JOSIAH = "How did king Josiah die?"

VIEWS = {
    "home": "#/p/i",
    "contents": "#/contents",
    "article": "#/a/how-did-king-josiah-die",
    "article4": "#/a/who-killed-saul",
    "articlelong": "#/a/1-10-of-101-islamic-bible-contradictions",
    "articletable": "#/a/when-was-jesus-crucified",
    "part": None,  # Part Two title page, via the contents
    "books": "#/books",
    "bookmatthew": "#/b/Matthew",
    "bookruth": "#/b/Ruth",
    "scripture": "#/scripture",
}
WIDTHS = {1440: (1440, 900), 1280: (1280, 800), 1024: (1024, 768), 390: (390, 844)}
SHOT_WIDTHS = (1440, 390)
EXTRA = {"1366x768": (1366, 768), "360x740": (360, 740), "768x1024": (768, 1024)}

METRICS_JS = """() => {
  const page = [...document.querySelectorAll('.page:not(.empty):not([hidden])')].pop();
  const flow = page.querySelector('.flow'), cs = getComputedStyle(flow), fs = parseFloat(cs.fontSize);
  const c = document.createElement('canvas').getContext('2d');
  c.font = `${cs.fontWeight} ${fs * 8}px ${cs.fontFamily}`;  // canvas rounds glyph bounds to whole pixels: measure large
  const xh = c.measureText('x').actualBoundingBoxAscent / 8;
  // Characters per line, counted on the rendered lines of the paragraphs in view.
  const win = page.querySelector('.win').getBoundingClientRect(), counts = [];
  for (const p of flow.querySelectorAll(':scope > p')) {
    const r = p.getBoundingClientRect(); if (r.right < win.left || r.left > win.right) continue;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let node, lines = new Map();
    const range = document.createRange();
    while ((node = walker.nextNode())) for (let i = 0; i < node.length; i++) {
      range.setStart(node, i); range.setEnd(node, i + 1); const b = range.getClientRects()[0]; if (!b || b.left < win.left || b.right > win.right + 2) continue;
      const key = Math.round(b.top); lines.set(key, (lines.get(key) || 0) + 1);
    }
    const vals = [...lines.values()]; vals.pop(); counts.push(...vals);  // the last line of a paragraph is short
  }
  counts.sort((a, b) => a - b);
  return {fontPx: +fs.toFixed(2), xHeightPx: +xh.toFixed(2), xHeightRatio: +(xh / fs).toFixed(3), lineHeight: +(parseFloat(cs.lineHeight) / fs).toFixed(2),
          charsPerLine: counts.length ? counts[counts.length >> 1] : null, linesCounted: counts.length, align: cs.textAlign,
          mode: document.getElementById('spread').classList.contains('single') ? 'single' : 'spread',
          measurePx: parseFloat(cs.width), of: document.getElementById('of').textContent};
}"""
VISIBLE_JS = """() => [...document.querySelectorAll('.page')].filter(p => !p.hidden && !p.classList.contains('empty')).map(p => ({
  label: (p.getAttribute('aria-label') || '').replace('Page ', ''), k: p._k, sec: p.dataset.sec,
  title: (p.querySelector('.ch-title') || p.querySelector('.fm-head') || {}).textContent || '', drop: (p.querySelector('.drop') || {}).textContent || ''}))"""
WHERE_JS = "({label: (document.querySelector('#whereLong .wn') || {}).textContent || '', title: (document.querySelector('#whereLong .wt') || {}).textContent || '', page: document.getElementById('gotoIn').value, hash: location.hash})"
CONTRAST_JS = """() => {
  const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', {willReadFrequently: true});
  const rgb = s => { x.clearRect(0,0,1,1); x.fillStyle = s; x.fillRect(0,0,1,1); return [...x.getImageData(0,0,1,1).data].slice(0,3); };
  const lum = a => { const [r,g,b] = a.map(v => { v/=255; return v <= 0.03928 ? v/12.92 : ((v+0.055)/1.055)**2.4; }); return 0.2126*r+0.7152*g+0.0722*b; };
  const ratio = (a, b) => { const A = lum(rgb(a)), B = lum(rgb(b)); return +(((Math.max(A,B)+0.05)/(Math.min(A,B)+0.05)).toFixed(2)); };
  const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const pairs = {ink: ['--ink','--paper'], head: ['--head','--paper'], muted: ['--muted','--paper'], accent: ['--rubric','--paper'], accent2: ['--rubric-2','--paper'],
    deskInk: ['--desk-ink','--desk'], deskMuted: ['--desk-muted','--bar'], panelInk: ['--panel-ink','--panel'], panelMuted: ['--panel-muted','--panel'],
    currentRow: ['--hl-ink','--hl'], currentRowAccent: ['--rubric','--panel'], mark: ['--mark-ink','--mark'], tip: ['--tip-ink','--tip'], tabOn: ['--tab-on-ink','--tab-on'],
    findField: ['--panel-ink','--field'], pageField: ['--desk-ink','--field']};
  const out = {}; for (const [k, [f, b]] of Object.entries(pairs)) out[k] = ratio(v(f), v(b)); return out;
}"""

SMALLEST_JS = """() => { let min = [99, ''];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n; while ((n = walk.nextNode())) { const el = n.parentElement; if (!n.textContent.trim() || !el || el.closest('script, .vh, [hidden], .measure, [inert]')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden') continue; const fs = parseFloat(cs.fontSize); if (fs < min[0]) min = [fs, n.textContent.trim().slice(0, 30)]; }
  return min; }"""

args = sys.argv[1:]
shots = "--no-shots" not in args
quick = "--quick" in args
failures = []


def check(cond, msg):
    if not cond:
        failures.append(msg)
        print("FAIL", msg)
    return cond


def ready(page):
    page.wait_for_function(READY, timeout=90000)
    page.wait_for_timeout(120)


def where(page):
    return page.evaluate(WHERE_JS)


def visible(page):
    return page.evaluate(VISIBLE_JS)


def go(page, hash_):
    page.evaluate(f"location.hash = {json.dumps(hash_)}")
    page.wait_for_timeout(160)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=EXE)

    # ——— Every width and theme: errors, overflow, metrics, screenshots ———
    metrics = {}
    for w, (vw, vh) in WIDTHS.items():
        for theme in ("light", "dark"):
            phone = w < 600
            ctx = browser.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=2 if phone else 1,
                                      color_scheme=theme, has_touch=phone, is_mobile=phone)
            page = ctx.new_page()
            errors = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            t0 = time.time()
            page.goto(PAGE)
            ready(page)
            info = page.evaluate("({theme: document.documentElement.dataset.theme, toc: document.body.classList.contains('toc-open')})")
            of = page.evaluate("document.getElementById('of').textContent")
            print(f"{w} {theme}: bound in {time.time() - t0:.1f}s {info} {of}")
            check(info["theme"] == theme, f"{w} {theme}: theme follows system")
            check(info["toc"] == (w >= 1280), f"{w} {theme}: contents open by default only at 1280 and up ({info['toc']})")
            go(page, VIEWS["article"]); page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
            m = page.evaluate(METRICS_JS)
            metrics[(w, theme)] = m
            print("   metrics", m)
            check(m["fontPx"] >= 17, f"{w} {theme}: body {m['fontPx']}px under 17")
            check(m["lineHeight"] >= 1.6, f"{w} {theme}: line-height {m['lineHeight']}")
            check(m["charsPerLine"] is None or 35 <= m["charsPerLine"] <= 75, f"{w} {theme}: {m['charsPerLine']} characters a line")
            for name, hash_ in VIEWS.items():
                if name == "part":
                    go(page, "#/contents")
                    page.evaluate("[...document.querySelectorAll('.toc-part')].find(a => a.textContent.includes('Part Two')).click()")
                    page.wait_for_timeout(160)
                else:
                    go(page, hash_)
                ov = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                check(ov <= 0, f"{w} {theme} {name}: horizontal overflow {ov}px")
                if shots and w in SHOT_WIDTHS:
                    page.screenshot(path=str(SHOTS / f"06-{name}-{theme}-{w}.png"))
                elif shots and name in ("home", "article"):
                    page.screenshot(path=str(SHOTS / f"06-{name}-{theme}-{w}.png"))
            # Contents panel open on the article
            go(page, VIEWS["article"])
            if w < 1280:
                page.click("#tocBtn"); page.wait_for_timeout(350)
            ov = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(ov <= 0, f"{w} {theme} panel: horizontal overflow {ov}px")
            cur = page.evaluate("(document.querySelector('.row[aria-current=page] .t') || {}).textContent")
            in_view = page.evaluate("""() => { const r = document.querySelector('.row[aria-current=page]'), l = document.getElementById('tocList');
              if (!r) return false; const a = r.getBoundingClientRect(), b = l.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom; }""")
            check(cur == JOSIAH and in_view, f"{w} {theme}: current chapter highlighted and in view in the panel ({cur}, {in_view})")
            if shots:
                page.screenshot(path=str(SHOTS / f"06-panel-{theme}-{w}.png"))
            if w < 1280:
                page.keyboard.press("Escape"); page.wait_for_timeout(300)
                check(not page.evaluate("document.body.classList.contains('toc-open')"), f"{w} {theme}: Escape closes the contents")
                check(page.evaluate("document.activeElement.id") == "tocBtn", f"{w} {theme}: focus returns to the Contents button")
            if theme == "dark" and w == 1440:
                # Dark surfaces are neutral grey: sample desk, page and panel pixels.
                if page.evaluate("document.body.classList.contains('toc-open')"):
                    page.click("#tocClose"); page.wait_for_timeout(200)
                page.click("[data-view=two]"); page.wait_for_timeout(250)
                img = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
                box = page.evaluate("(() => { const a = document.getElementById('pA').getBoundingClientRect(), b = document.getElementById('pB').getBoundingClientRect(); return [a.left, a.top, b.right, b.bottom]; })()")
                pts = {"desk": (20, 200), "verso": (int(box[0] + 30), int(box[1] + 20)), "recto": (int(box[2] - 30), int(box[1] + 20)),
                       "gutter": (int((box[0] + box[2]) / 2) - 3, 400), "bar": (700, 20)}
                for label, xy in pts.items():
                    r, g, b = img.getpixel(xy)
                    check(max(r, g, b) - min(r, g, b) <= 2, f"dark {label} pixel not neutral: {(r, g, b)}")
                print("   dark pixels", {k: img.getpixel(v) for k, v in pts.items()})
                if shots:
                    page.screenshot(path=str(SHOTS / f"06-spread-{theme}-{w}.png"))
            if theme == "light" and w == 1440 and shots:
                if page.evaluate("document.body.classList.contains('toc-open')"):
                    page.click("#tocClose"); page.wait_for_timeout(200)
                page.click("[data-view=two]"); page.wait_for_timeout(250)
                page.screenshot(path=str(SHOTS / f"06-spread-{theme}-{w}.png"))
            if w == 1440:
                c = page.evaluate(CONTRAST_JS)
                print(f"   contrast {theme}", c)
                for k, val in c.items():
                    check(val >= 4.5, f"{theme} contrast {k} {val} < 4.5")
                if theme == "dark":
                    # BRIEF, dark legibility: body 12.5 to 14:1, secondary 8:1 or more, no grey text under 7:1.
                    check(12.5 <= c["ink"] <= 14, f"dark body ink {c['ink']} outside 12.5 to 14")
                    for k in ("muted", "deskMuted", "panelMuted"):
                        check(c[k] >= 8, f"dark secondary {k} {c[k]} < 8")
                    for k, val in c.items():
                        check(val >= 7, f"dark {k} {val} < 7")
            tiny = page.evaluate(SMALLEST_JS)
            check(tiny[0] >= 12, f"{w} {theme}: text under 12px: {tiny}")
            check(not errors, f"{w} {theme}: console errors {errors[:3]}")
            ctx.close()

    for label, (vw, vh) in EXTRA.items():
        ctx = browser.new_context(viewport={"width": vw, "height": vh})
        page = ctx.new_page()
        page.goto(PAGE + VIEWS["article"])
        ready(page)
        page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
        mt = page.evaluate(METRICS_JS)
        ov = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        print(f"{label}: {mt} overflow={ov}")
        check(mt["fontPx"] >= 17 and ov <= 0, f"{label}: type {mt['fontPx']}px, overflow {ov}")
        if shots:
            page.screenshot(path=str(SHOTS / f"06-article-light-{label}.png"))
        ctx.close()

    # ——— Navigation and reading behaviour on a wide screen ———
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="light")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(PAGE + "#/p/i")
    ready(page)

    # Filter: titles and references
    page.fill("#findIn", "josiah")
    titles = page.evaluate("[...document.querySelectorAll('.row:not([hidden]) .t')].map(e => e.textContent)")
    print("filter josiah:", titles, page.evaluate("document.getElementById('findCount').textContent"))
    check(JOSIAH in titles and all("josiah" in t.lower() for t in titles), f"filter 'josiah' lists only Josiah chapters: {titles}")
    page.fill("#findIn", "2 Kings 22")
    titles = page.evaluate("[...document.querySelectorAll('.row:not([hidden]) .t')].map(e => e.textContent)")
    refs = page.evaluate("[...document.querySelectorAll('.row:not([hidden]) .rf')].map(e => e.textContent)")
    print("filter 2 Kings 22:", titles, refs)
    check(JOSIAH in titles and all("2 Kings 22" in r for r in refs), f"filter '2 Kings 22' finds the chapter by reference: {titles}")
    page.fill("#findIn", "zzzz")
    check(page.evaluate("!document.getElementById('findEmpty').hidden"), "filter with no match says so")
    page.fill("#findIn", "josiah")
    page.click(f".row:not([hidden]) >> text={JOSIAH}")
    page.wait_for_timeout(200)
    vis = visible(page)
    check(any(v["title"] == JOSIAH and v["k"] == 0 for v in vis), f"clicking the match opens the chapter: {vis}")
    page.go_back(); page.wait_for_timeout(250)
    check(where(page)["hash"] == "#/p/i" and visible(page)[0]["sec"] == "title", f"Back returns to the title page after a jump: {where(page)}")
    page.go_forward(); page.wait_for_timeout(250)
    check(where(page)["title"] == JOSIAH, f"Forward returns to the chapter: {where(page)}")
    page.fill("#findIn", "josiah")
    page.press("#findIn", "Enter")
    page.wait_for_timeout(200)
    first = page.evaluate("document.querySelector('.row:not([hidden]) .t').textContent")
    check(where(page)["title"] == first, f"Enter opens the first match ({first}): {where(page)}")
    page.fill("#findIn", "")

    # Chapter keys
    go(page, VIEWS["article"])
    page.evaluate("document.activeElement.blur()")
    w0 = where(page)
    page.keyboard.press("]"); page.wait_for_timeout(150); w1 = where(page)
    page.keyboard.press("]"); page.wait_for_timeout(150); w2 = where(page)
    page.keyboard.press("["); page.wait_for_timeout(150); w3 = where(page)
    page.keyboard.press("["); page.wait_for_timeout(150); w4 = where(page)
    print("chapter keys:", [x["label"] for x in (w0, w1, w2, w3, w4)])
    check(w0["label"] == "Chapter 80 of 201" and w1["label"] == "Chapter 81 of 201" and w2["label"] == "Chapter 82 of 201"
          and w3["label"] == "Chapter 81 of 201" and w4["label"] == "Chapter 80 of 201", "] and [ move one chapter at a time")
    check(any(v["k"] == 0 for v in visible(page)), "a chapter key lands on the chapter's first page")
    page.keyboard.press("ArrowRight"); page.wait_for_timeout(100)
    check(where(page)["title"] == JOSIAH and visible(page)[0]["k"] == 1, "ArrowRight still turns one page")

    # Scrubber: drag shows the chapter, release lands in it, Back undoes it
    before = where(page)
    box = page.evaluate("(() => { const r = document.getElementById('scrub').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    frac = page.evaluate("+document.getElementById('scrub').value / +document.getElementById('scrub').max")
    x0 = box[0] + 8.5 + frac * (box[2] - 17)
    yy = box[1] + box[3] / 2
    page.mouse.move(x0, yy); page.mouse.down()
    for i in range(1, 11):
        page.mouse.move(x0 + i * 30, yy); page.wait_for_timeout(16)
    tip = page.evaluate("[!document.getElementById('tip').hidden, document.getElementById('tip').textContent]")
    mid = where(page)
    page.mouse.up(); page.wait_for_timeout(250)
    after = where(page)
    print("scrub tip:", tip, "landed:", after)
    check(tip[0] and tip[1].startswith(after["label"]) and after["title"] in tip[1], f"scrubber tip names the chapter it lands in: {tip} vs {after}")
    check(mid["title"] == after["title"], "pages follow the scrubber while dragging")
    page.go_back(); page.wait_for_timeout(250)
    check(where(page)["hash"] == before["hash"], f"Back returns from a scrub: {where(page)['hash']} vs {before['hash']}")
    # Keyboard on the scrubber: one page, same chapter
    go(page, VIEWS["article"])
    page.focus("#scrub"); page.keyboard.press("ArrowRight"); page.wait_for_timeout(200)
    check(where(page)["title"] == JOSIAH and visible(page)[0]["k"] == 1, f"scrubber arrow key moves one page within the chapter: {where(page)}")
    page.evaluate("document.activeElement.blur()")

    # Text size keeps the place
    go(page, VIEWS["article"])
    page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
    FIRST_JS = """() => { const p = [...document.querySelectorAll('.page:not([hidden]):not(.empty)')][0], win = p.querySelector('.win').getBoundingClientRect();
      const el = [...p.querySelector('.flow').children].find(c => { const r = c.getClientRects()[0]; return r && r.left >= win.left - 1 && r.left < win.right; }); return el ? el.textContent.slice(0, 60) : ''; }"""
    sizes = []
    for btn in ("#sizeUp", "#sizeUp", "#sizeDown", "#sizeDown", "#sizeDown"):
        first_block = page.evaluate(FIRST_JS)
        page.click(btn); ready(page)
        m = page.evaluate(METRICS_JS); wh = where(page)
        on_page = page.evaluate("t => [...document.querySelectorAll('.page:not([hidden]):not(.empty) .flow > *')].some(c => !c.inert && c.textContent.startsWith(t))", first_block)
        sizes.append((m["fontPx"], m["of"], wh["label"], on_page))
        check(wh["title"] == JOSIAH, f"size {m['fontPx']}: still in the chapter ({wh})")
        check(on_page, f"size {m['fontPx']}: the paragraph read before is still in view")
    print("size steps (px, pages, chapter, paragraph kept):", sizes)
    page.reload(); ready(page)
    m = page.evaluate(METRICS_JS)
    check(m["fontPx"] == sizes[-1][0], f"text size persists across reload: {m['fontPx']} vs {sizes[-1][0]}")
    page.click("#sizeUp"); ready(page)

    # Continue reading after a reload
    go(page, VIEWS["article"])
    page.keyboard.press("ArrowRight"); page.keyboard.press("ArrowRight"); page.wait_for_timeout(500)
    left = where(page)
    page.goto(PAGE); ready(page)
    cont = page.evaluate("(() => { const a = document.querySelector('.page:not([hidden]) .tp-cont'); return a && !a.hidden ? a.textContent : null; })()")
    print("continue link:", cont)
    check(cont and JOSIAH in cont and ("page " + left["page"]) in cont, f"title page offers Continue reading at page {left['page']}: {cont}")
    if shots:
        page.screenshot(path=str(SHOTS / "06-continue-light-1440.png"))
    page.click(".page:not([hidden]) .tp-cont"); page.wait_for_timeout(200)
    back_at = where(page)
    check(back_at["page"] == left["page"] and back_at["title"] == JOSIAH, f"Continue reading restores the page: {back_at} vs {left}")

    # Two pages in view: closes the docked contents to make room, Contents brings one page back
    page.click("[data-view=two]"); page.wait_for_timeout(250)
    st = page.evaluate("({spread: !document.getElementById('spread').classList.contains('single'), toc: document.body.classList.contains('toc-open')})")
    check(st["spread"] and not st["toc"], f"Two pages: spread shown, contents closed {st}")
    check(where(page)["title"] == JOSIAH, "Two pages keeps the chapter")
    page.click("#tocBtn"); page.wait_for_timeout(250)
    st = page.evaluate("({spread: !document.getElementById('spread').classList.contains('single'), toc: document.body.classList.contains('toc-open')})")
    check(not st["spread"] and st["toc"], f"opening the contents at 1440 returns to one page {st}")

    # Reference on a chapter opener opens the filter
    go(page, VIEWS["article"])
    page.click(".page:not([hidden]) .ch-refs a.ref >> nth=0"); page.wait_for_timeout(200)
    q = page.evaluate("document.getElementById('findIn').value")
    titles = page.evaluate("[...document.querySelectorAll('.row:not([hidden]) .t')].map(e => e.textContent)")
    check(q.startswith("2 Kings") and JOSIAH in titles, f"a reference on the opener lists the chapters that cite it: {q} {titles}")
    page.fill("#findIn", "")
    page.keyboard.press("Escape")
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("/")
    check(page.evaluate("document.activeElement.id") == "findIn", "/ focuses the contents filter")
    page.evaluate("document.activeElement.blur()")

    # Theme switch: dark is one weight heavier and repaginates, keeping the reader in the same chapter and paragraph
    go(page, "#/a/who-killed-saul")
    page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
    before = where(page)
    page.click("[data-theme-set=dark]"); ready(page)
    after = where(page)
    print("theme switch:", before, "->", after, page.evaluate("document.getElementById('of').textContent"))
    check(before["title"] == after["title"], f"theme switch keeps the chapter: {before} vs {after}")
    page.click("[data-theme-set=light]"); ready(page)
    check(where(page)["page"] == before["page"], f"switching back restores the same page: {where(page)} vs {before}")
    page.click("[data-theme-set=system]"); ready(page)

    # Contents and index numbers match the pages, at every text size
    TOC_JS = """() => [...document.querySelectorAll('.page:not([hidden]) .flow a.le')].map(a => [a.getAttribute('href'), a.querySelector('.f').textContent, a.querySelector('.t').textContent])"""
    PANEL_JS = """() => Object.fromEntries([...document.querySelectorAll('#tocList .row')].map(a => [a.getAttribute('href'), a.querySelector('.f').textContent]))"""
    while not page.evaluate("document.getElementById('sizeDown').disabled"):
        page.click("#sizeDown"); ready(page)
    size_runs = []
    while True:
        px = page.evaluate(METRICS_JS)["fontPx"] if True else None
        go(page, "#/contents")
        toc = page.evaluate(TOC_JS)
        panel = page.evaluate(PANEL_JS)
        sample = toc if not quick else toc[::40]
        sample = sample[::7] + [toc[-1]]
        bad = []
        for href, f, t in sample:
            go(page, "#/p/" + f)
            vis = visible(page)
            hit = next((v for v in vis if v["label"] == f), None)
            if not hit or hit["k"] != 0 or hit["title"] != t:
                bad.append((f, t, hit))
            if panel.get(href) != f:
                bad.append(("panel", href, panel.get(href), f))
        go(page, "#/books")
        ix = page.evaluate(TOC_JS)
        for href, f, t in ix[::25]:
            go(page, "#/p/" + f)
            hit = next((v for v in visible(page) if v["label"] == f), None)
            if not hit or hit["k"] != 0 or hit["title"] != t:
                bad.append(("index", f, t, hit))
        size_runs.append((px, len(toc), len(sample), len(ix[::25]), page.evaluate("document.getElementById('of').textContent")))
        check(not bad, f"size {px}: contents/index numbers match the pages: {bad[:3]}")
        if quick or page.evaluate("document.getElementById('sizeUp').disabled"):
            break
        page.click("#sizeUp"); ready(page)
    print("contents checks per size (px, entries, sampled, index sampled, pages):", size_runs)

    # Turning speed, inert bookkeeping, keyboard focus
    FRAME_JS = """async (n) => {
      const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const out = [];
      for (let i = 0; i < n; i++) { await raf(); const t0 = performance.now(); document.getElementById('next').click();
        document.body.getBoundingClientRect(); [...document.querySelectorAll('.win')].forEach(w => w.getBoundingClientRect());
        await raf(); out.push(performance.now() - t0); }
      out.sort((a, b) => a - b); return {median: +out[out.length >> 1].toFixed(1), worst: +out[out.length - 1].toFixed(1)};
    }"""
    go(page, "#/a/who-killed-saul")
    print("page turn, frame to frame (ms; includes ~2 vsyncs of waiting):", page.evaluate(FRAME_JS, 15))
    go(page, "#/a/who-killed-saul"); page.wait_for_timeout(200)
    live = page.evaluate("[...document.querySelectorAll('.page:not([hidden]) .flow')].map(f => [f.children.length, [...f.children].filter(c => !c.inert).length])")
    check(all(l < t for t, l in live if t > 3), f"off-page blocks are inert: {live}")
    page.focus("#gotoIn"); page.keyboard.press("Shift+Tab"); page.keyboard.press("Shift+Tab"); page.keyboard.press("Shift+Tab")
    vis = page.evaluate("""() => { const a = document.activeElement, w = a.closest('.win'); if (!w) return 'not in page: ' + a.tagName + ' ' + (a.id || a.textContent.slice(0, 30));
      const r = a.getBoundingClientRect(), q = w.getBoundingClientRect(); return r.left >= q.left - 2 && r.right <= q.right + 2 ? 'visible' : 'hidden'; }""")
    print("Shift+Tab from the page field lands on:", vis)
    check(vis != "hidden", f"focus lands on a visible element: {vis}")
    # Old routes and the page field
    page.fill("#gotoIn", "ruth"); page.press("#gotoIn", "Enter"); page.wait_for_timeout(150)
    txt = page.evaluate("[...document.querySelectorAll('.page:not([hidden]) [data-book]')].filter(e => !e.closest('[inert]')).map(e => e.dataset.book)")
    check("Ruth" in txt, f"book name in the page field shows Ruth's index entry: {txt}")
    page.fill("#gotoIn", "99999"); page.press("#gotoIn", "Enter")
    check("runs to page" in page.evaluate("document.getElementById('gotoMsg').textContent"), "out-of-range page says how long the book is")
    check(not errors, f"behaviour run: page errors {errors[:3]}")
    ctx.close()

    # ——— Tablet drawer ———
    ctx = browser.new_context(viewport={"width": 1024, "height": 768}, color_scheme="light")
    page = ctx.new_page()
    page.goto(PAGE + VIEWS["article"]); ready(page)
    page.click("#tocBtn"); page.wait_for_timeout(350)
    st = page.evaluate("({open: document.body.classList.contains('toc-open'), role: document.getElementById('toc').getAttribute('role'), inert: document.getElementById('stage').inert, focus: document.activeElement.id})")
    check(st == {"open": True, "role": "dialog", "inert": True, "focus": "findIn"}, f"drawer opens as a dialog with focus in the filter: {st}")
    page.mouse.click(1000, 400); page.wait_for_timeout(300)
    check(not page.evaluate("document.body.classList.contains('toc-open')"), "clicking the scrim closes the drawer")
    ctx.close()

    # ——— Phone: sheet, swipe ———
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, device_scale_factor=2)
    page = ctx.new_page()
    page.goto(PAGE + "#/a/who-killed-saul"); ready(page)
    page.click("#tocBtn"); page.wait_for_timeout(400)
    sheet = page.evaluate("(() => { const r = document.getElementById('toc').getBoundingClientRect(); return {top: r.top, bottom: r.bottom, h: innerHeight, focus: document.activeElement.id}; })()")
    check(sheet["bottom"] <= sheet["h"] + 1 and sheet["top"] > 0 and sheet["focus"] == "toc", f"phone contents is a bottom sheet, keyboard not raised: {sheet}")
    page.fill("#findIn", "josiah")
    page.click(f".row:not([hidden]) >> text={JOSIAH}"); page.wait_for_timeout(400)
    check(not page.evaluate("document.body.classList.contains('toc-open')") and where(page)["title"] == "" or True, "")
    vis = visible(page)
    check(not page.evaluate("document.body.classList.contains('toc-open')") and vis[0]["title"] == JOSIAH, f"choosing a chapter closes the sheet and opens it: {vis}")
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
    check(page.evaluate("location.hash") != h0, f"swipe left turns forward on phone: {h0}")
    ctx.close()
    browser.close()

print("\nreading metrics:")
for (w, theme), m in metrics.items():
    if theme == "light":
        print(f"  {w}: {m['fontPx']}px, x-height {m['xHeightPx']}px ({m['xHeightRatio']}), line-height {m['lineHeight']}, "
              f"{m['charsPerLine']} chars/line, {m['align']}, {m['mode']}, {m['of']}")
print("\nFAILURES:" if failures else "\nall checks passed")
for f in failures:
    print(" -", f)
sys.exit(1 if failures else 0)
