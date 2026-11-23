"""Verify the site (mockups-v4/index.html, served over http at /) in Chromium.

Every view in light and dark at 1440 and 390: no console errors, no failed requests (HTTP 400 and up, including images, data
JSON and frames), no horizontal overflow, no text under 12px, contrast, no harsh red and no off-palette tint in dark.
Ben's text and footer credit identical to v3 03, the About page's two voices, the 66 Books drawer, the two-way theme button,
Map → Space mounting Chord in space alone, the Index canon strip (no clipped label at 1440 to 390), the Bound book frame
following the site theme without its own switch, and the UI copy (no dev notes, proper names capitalized).

Run under the shared lock:  TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/verify.py
Screenshots: mockups-v4/screenshots/<view>-<theme>-<width>.png; review set in /tmp/v4-cleanup/
"""
import colorsys
import functools
import glob
import http.server
import json
import re
import sys
import threading
from collections import Counter
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "mockups-v4"
SHOTS = OUT / "screenshots"
SHOTS.mkdir(exist_ok=True)
REVIEW = Path("/tmp/v4-cleanup")
GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
CHROME = glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"))[0]
V3_03 = ROOT / "mockups-v3/03-verse-first.html"

VIEWS = {
    "home": "",
    "article": "#a/how-did-king-josiah-die",
    "book": "#b/matthew",
    "chapter": "#b/2-kings/22/20",
    "map": "#map",
    "index": "#index",   # then search "josiah" and open it in the reader pane
    "about": "#about",
    "page": "#p/book-jesus-stenographers",  # the one page with an image
    "bound": "#book",
}
ALL = list(VIEWS)
problems = []

AUDIT_JS = """(dark) => {
  const rgb = s => { const m = s.match(/^rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)(?:,\\s*([\\d.]+))?\\)$/); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null; };
  const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  const lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
  const small = new Set(), low = [];
  let min = 99, minAt = '';
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    if (!n.nodeValue.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('.vh,.sr,[hidden],script,style,[aria-hidden="true"] .tip')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
    const fs = parseFloat(cs.fontSize), tag = el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].join('.') : '');
    if (fs < 11.95) small.add(`${tag} ${fs.toFixed(1)}px`);
    let fg = rgb(cs.color); if (!fg || el.closest('svg')) continue;
    let a = fg[3], bg = null;
    for (let e = el; e; e = e.parentElement) {
      const st = getComputedStyle(e); a *= +st.opacity;
      const b = rgb(st.backgroundColor);
      if (b && b[3] >= .9) { bg = b; break; }
      if (!b && st.backgroundColor !== 'rgba(0, 0, 0, 0)') break;
    }
    if (!bg) continue;
    const eff = fg.slice(0, 3).map((c, i) => c * a + bg[i] * (1 - a));
    const [hi, lo] = [lum(eff), lum(bg)].sort((x, y) => y - x), ratio = (hi + .05) / (lo + .05);
    if (ratio < min) { min = ratio; minAt = `${tag} on rgb(${bg.slice(0, 3)})`; }
    const grey = Math.max(...eff) - Math.min(...eff) < 14;
    if (ratio < (dark && grey ? 7 : 4.5)) low.push(`${tag} ${ratio.toFixed(2)}:1`);
  }
  return {small: [...small].slice(0, 8), low: [...new Set(low)].slice(0, 8), min: +min.toFixed(2), minAt};
}"""


X_NOISE = re.compile(r"twitter|x\\.com|twimg|syndication", re.I)


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(OUT)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def watch_network(page, bad):
    """Collect requests that fail or answer 400 and up (X embed noise aside)."""
    page.on("response", lambda r: r.status >= 400 and not X_NOISE.search(r.url) and bad.append(f"{r.status} {r.url}"))
    page.on("requestfailed", lambda r: not X_NOISE.search(r.url) and "ERR_ABORTED" not in (r.failure or "") and bad.append(f"failed {r.url} {r.failure}"))


def blob(html: str, sid: str):
    m = re.search(rf'<script id="{sid}" type="application/json">(.*?)</script>', html, re.S)
    return json.loads(m.group(1))


def check_text_identity():
    """Ben's text (articles, sides, verdicts, pages, verses) and the copy notice match v3 03 byte for byte (image paths aside:
    v3 points at ../site/assets/images/, the site at images/). check_text.py checks the same text against content/."""
    ref = json.loads(json.dumps(blob(V3_03.read_text(), "data")).replace("../site/assets/images/", "images/"))
    for nn, f in {"site": OUT / "index.html"}.items():
        d = blob(f.read_text(), "data")
        ra, da = {a["s"]: a for a in ref["arts"]}, {a["s"]: a for a in d["arts"]}
        bad = [s for s in ra if any(ra[s][k] != da[s][k] for k in ("t", "body", "v", "sides", "refs", "d"))]
        if bad or set(ra) != set(da):
            problems.append(f"{nn}: article text differs from v3 03: {bad[:5]}")
        if {k: (p["t"], p["body"]) for k, p in ref["pages"].items()} != {k: (p["t"], p["body"]) for k, p in d["pages"].items()}:
            problems.append(f"{nn}: page text differs from v3 03")
        if [(v["r"], v["t"]) for v in ref["verses"]] != [(v["r"], v["t"]) for v in d["verses"]] or ref["notice"] != d["notice"]:
            problems.append(f"{nn}: verses or notice differ from v3 03")
    print(f"text identity: index.html checked against {V3_03.name}")


def rendered_about(page, url):
    page.goto(url + "#p/about-me")
    page.wait_for_selector(".about .prose")
    return page.evaluate("""() => {
        const q = s => document.querySelector(s), cs = s => q(s) && getComputedStyle(q(s));
        return {prose: q('.about .prose').innerHTML, head: q('.about-head').textContent.replace(/\\s+/g, ' ').trim(),
          credit: q('#credit-h').parentElement.textContent.replace(/\\s+/g, ' ').trim(),
          why: q('.about .why') ? q('.about .why').textContent.replace(/\\s+/g, ' ') : '',
          typecard: !!q('.typecard'), themes: !!q('#themes'), setin: !!q('.setin, [data-setin]'),
          ben: q('.about-ben') ? {bg: cs('.about-ben').backgroundColor, font: cs('.about-ben .prose').fontFamily, top: cs('.about-ben').borderTopWidth, inProse: !!q('.about-ben .prose')} : null,
          note: q('.about .why') ? {bg: cs('.about .why').backgroundColor, font: cs('.about .why p').fontFamily, left: cs('.about .why').borderLeftWidth, kicker: (q('.why-kicker') || {}).textContent || ''} : null};
    }""")


def check_about(nn, got, ref):
    """Ben's words and the footer credit stay byte-identical to v3 03; our note is a separate, plainly different voice."""
    if got["prose"] != ref["prose"]:
        problems.append(f"{nn}: rendered About prose differs from v3 03")
    if got["head"] != ref["head"]:
        problems.append(f"{nn}: About heading text differs from v3 03: {got['head']!r}")
    if got["credit"] != ref["credit"]:
        problems.append(f"{nn}: footer credit differs from v3 03")
    if "please get in touch." not in got["why"] or "hand the site back" in got["why"]:
        problems.append(f"{nn}: About note should end at 'please get in touch.' without 'hand the site back': {got['why'][-120:]!r}")
    for k in ("typecard", "themes", "setin"):
        if got[k]:
            problems.append(f"{nn}: {k} should be gone")
    ben, note = got["ben"], got["note"]
    if not ben or not ben["inProse"] or not note:
        problems.append(f"{nn}: About needs .about-ben around Ben's prose and a separate .why")
        return
    if ben["bg"] in ("rgba(0, 0, 0, 0)", note["bg"]) or note["bg"] != "rgba(0, 0, 0, 0)":
        problems.append(f"{nn}: About card and note share a surface: ben {ben['bg']} note {note['bg']}")
    if ben["font"] == note["font"] or ben["top"] != "3px" or note["left"] != "3px" or "Archivist" not in note["kicker"]:
        problems.append(f"{nn}: About card and note are not distinct: {ben} {note}")


def dark_pixels(path: Path, allowed):
    """Harsh red: saturated pixels with a red hue (under 18° or over 340°); amber-gold (about 30°) is the dark accent and passes.
    Tinted: a large flat area off the warm palette band (hue 15° to 55°) that isn't one of the page's own fills."""
    im = Image.open(path).convert("RGB")
    im.thumbnail((720, 720))
    px = list(im.get_flattened_data()) if hasattr(im, "get_flattened_data") else list(im.getdata())
    def hue(c):
        h, sat, v = colorsys.rgb_to_hsv(*(x / 255 for x in c))
        return h * 360, sat, v
    red = 0
    for c in px:
        h, sat, v = hue(c)
        red += (h < 18 or h > 340) and sat > .45 and v > .43
    common = Counter(px).most_common(6)
    tinted = [(c, n) for c, n in common if n / len(px) > 0.02 and max(c) - min(c) > 12 and c not in allowed and not 15 <= hue(c)[0] <= 55]
    return red, tinted


def open_index_reader(page, width):
    page.fill("#q", "josiah")
    page.wait_for_timeout(250)
    page.click("#list .row")  # first match opens in the reader pane
    page.wait_for_selector("#reader .doc h1")
    page.wait_for_timeout(400)
    title = page.text_content("#reader .doc h1")
    if "Josiah" not in title:
        problems.append(f"index reader opened {title!r} for 'josiah' at {width}")


STRIP_JS = """() => {
  const strip = document.querySelector('#canon'), sr = strip.getBoundingClientRect(), bad = [];
  let shown = 0;
  for (const b of strip.querySelectorAll('.bk')) {
    const ab = b.querySelector('.ab'), r = ab.getBoundingClientRect(), br = b.getBoundingClientRect(), cs = getComputedStyle(ab);
    const bars = b.querySelector('.bars').getBoundingClientRect(), z = b.querySelector('.z');
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    shown++;
    const why = [];
    if (ab.scrollWidth > ab.clientWidth + .5 || ab.scrollHeight > ab.clientHeight + .5) why.push('clipped');
    if (r.top < br.top - .5 || r.bottom > br.bottom + .5 || r.left < br.left - .5 || r.right > br.right + .5) why.push('outside its button');
    if (r.top < sr.top - .5 || r.bottom > sr.bottom + .5) why.push('outside the strip');
    if (bars.bottom > r.top + .5) why.push('meets the bars');
    if (getComputedStyle(z).display !== 'none' && z.getBoundingClientRect().bottom > r.top + .5) why.push('meets the zero mark');
    if (why.length) bad.push(ab.textContent + ' ' + why.join(', '));
  }
  const tl = [...strip.querySelectorAll('.tlabel')].map(t => t.getBoundingClientRect());
  if (tl.length !== 2 || Math.abs(tl[0].bottom - tl[1].bottom) > .5) bad.push('OT and NT labels are not aligned');
  return {bad, shown};
}"""

# Dev notes and stale names that must not reach a reader, and proper names that must be capitalized in our own copy
DEV_NOTES = re.compile(r"\binterim\b|\bprototype|\bvariants? (?:\d|picker|switch)|\bstandalone\b|localStorage|\bTODO\b|\.html\b|\bversion \d|\bv\d\b", re.I)
LOWER_NAMES = re.compile(r"\b(bible|josiah|jesus|matthew|genesis|kings|israel|jerusalem|moses|david|ben|openbible|harrison|"
                         r"theographic|sab|old testament|new testament|apocrypha|protestant|nasb|kjv)\b")
# Ben's own words (article text, titles, quotes) live inside these; everything else on the page is our copy
COPY_JS = """() => {
  const BEN = '.prose, .verdict, .side, .sides, blockquote, .scripture, .pin, .about-ben, .doc, .vrow, .title, '
    + '.cool-arts, .cool-article, .cool-select, .suggest, .shelves, .toc, .hot, .ahead, .bookhead, .lede, .foot q, '
    + '.verse, [data-art], .pl-rows, .tl-lv-rows, .gp-rows, .cool-list, svg, .tip, #list, #reader, .page, .panel, .p-list';
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.nodeValue.trim(), el = n.parentElement;
    if (!t || !el || el.closest('script,style,[hidden]') || el.closest(BEN)) continue;
    if (!el.getClientRects().length) continue;
    out.push(t);
  }
  for (const el of document.querySelectorAll('[placeholder],[aria-label],[title]'))
    for (const a of ['placeholder', 'aria-label', 'title']) if (el.hasAttribute(a) && !el.closest('.prose, blockquote, svg')) out.push(el.getAttribute(a));
  return [...new Set(out)];
}"""


def audit_copy(where, texts):
    for t in texts:
        if DEV_NOTES.search(t):
            problems.append(f"{where}: dev note in UI copy: {t[:120]!r}")
        m = LOWER_NAMES.search(t)
        if m:
            problems.append(f"{where}: lowercase proper name {m.group(0)!r} in UI copy: {t[:120]!r}")


def check_strip(page, tag):
    page.goto(page.url.split("#")[0] + "#index")
    page.wait_for_selector("#canon .bk")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(200)
    st = page.evaluate(STRIP_JS)
    if st["bad"] or st["shown"] not in (0, 66):
        problems.append(f"{tag}: Index strip labels {st}")
    return st


def check_bound(page, tag, theme):
    """#book frames book.html?embed=1: it takes the site theme and shows no theme switch of its own."""
    page.goto(page.url.split("#")[0] + "#book")
    frame = page.wait_for_selector(".bound-frame").content_frame()
    frame.wait_for_load_state("load")
    frame.wait_for_selector(".spread .page", timeout=20000)
    st = frame.evaluate("""() => ({theme: document.documentElement.dataset.theme, embed: 'embed' in document.documentElement.dataset,
      seg: [...document.querySelectorAll('.theme, .theme-cycle')].some(e => getComputedStyle(e).display !== 'none'),
      desk: getComputedStyle(document.querySelector('.stage')).backgroundColor,
      placeholder: document.querySelector('#findIn').placeholder})""")
    want_desk = "rgb(28, 26, 23)" if theme == "dark" else None
    if st["theme"] != theme or not st["embed"] or st["seg"] or (want_desk and st["desk"] != want_desk) or st["placeholder"] != "Josiah, 2 Kings 22":
        problems.append(f"{tag}: Bound book frame {st}")
    return frame


def run():
    httpd = serve()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/"
    REVIEW.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=GL)
        # Ben's About words and footer credit rendered identically to v3 03; our note and the footer per the owner's edits
        pg = b.new_page()
        ref_about = rendered_about(pg, V3_03.as_uri())
        check_about("site", rendered_about(pg, url), ref_about)
        pg.close()
        print("About copy: rendered against v3 03")

        fonts = json.loads((HERE / "theme.json").read_text())["fonts"]
        want_fonts = {fonts[k]["family"] for k in ("read", "ui", "mono")}
        for theme in ("light", "dark"):
            for w, h in ((1440, 900), (390, 844)):
                ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, color_scheme=theme)
                ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{theme}')}}catch(e){{}}")
                page = ctx.new_page()
                errs, net, lows = [], [], []
                page.on("console", lambda m: m.type == "error" and errs.append(m.text))
                page.on("pageerror", lambda e: errs.append(str(e)))
                watch_network(page, net)
                tag = f"{theme} {w}"
                page.goto(url)
                accent_fills = page.evaluate("""() => ['--h1', '--h2', '--h3', '--h4', '--second-fill', '--rubric-fill'].map(t => getComputedStyle(document.documentElement).getPropertyValue(t).trim())
                    .filter(c => /^#[0-9a-f]{6}$/i.test(c)).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))""")
                accent_fills = {tuple(c) for c in accent_fills}
                page.evaluate("document.fonts.ready")
                for v in ALL:
                    if v == "bound":
                        frame = check_bound(page, tag, theme)
                        audit_copy(f"book.html {tag}", frame.evaluate(COPY_JS))
                        page.wait_for_timeout(300)
                    else:
                        page.goto(url + (VIEWS[v] or "#"))
                        page.wait_for_timeout(300)
                    if v == "index":
                        open_index_reader(page, w)
                    if v == "page":
                        page.wait_for_timeout(500)
                        if not page.evaluate("[...document.querySelectorAll('main img')].every(i => i.complete && i.naturalWidth > 0)"):
                            problems.append(f"{tag}: an image on {VIEWS[v]} did not load")
                    page.evaluate("document.fonts.ready")
                    if v != "bound":
                        au = page.evaluate(AUDIT_JS, theme == "dark")
                        if au["small"]:
                            problems.append(f"{v} {tag}: text under 12px {au['small']}")
                        if au["low"]:
                            problems.append(f"{v} {tag}: low contrast {au['low']}")
                        lows.append(f"{v} {au['min']}")
                    audit_copy(f"{v} {tag}", page.evaluate(COPY_JS))
                    over = page.evaluate("document.documentElement.scrollWidth - innerWidth")
                    if over > 0:
                        problems.append(f"{v} {tag}: horizontal overflow {over}px")
                    shot = SHOTS / f"{v}-{theme}-{w}.png"
                    page.screenshot(path=str(shot))
                    if theme == "dark" and v not in ("bound", "page"):  # page: Ben's photo of his red book cover
                        red, tinted = dark_pixels(shot, accent_fills)
                        if red:
                            problems.append(f"{v} dark {w}: {red} red pixels")
                        if tinted:
                            problems.append(f"{v} dark {w}: tinted surfaces {tinted}")
                fams = page.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family)")
                missing = want_fonts - {x.strip('"') for x in fams}
                if missing:
                    problems.append(f"{tag}: fonts not loaded {missing}")
                if errs:
                    problems.append(f"{tag}: console errors {errs[:3]}")
                if net:
                    problems.append(f"{tag}: failed requests {net[:5]}")
                print(f"site {tag}: errors {len(errs)}, failed requests {len(net)}; lowest text contrast per view: {', '.join(lows)}")
                ctx.close()

        # Index canon strip at every width, light and dark; the book in both themes; review shots
        names = {(1440, "light"): "index-strip-light", (1440, "dark"): "index-strip-dark", (1280, "light"): "index-strip-1280",
                 (390, "light"): "index-strip-390"}
        for theme in ("light", "dark"):
            for w in (1440, 1280, 1024, 768, 390):
                ctx = b.new_context(viewport={"width": w, "height": 900}, device_scale_factor=2)
                ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{theme}')}}catch(e){{}}")
                page = ctx.new_page()
                page.goto(url)
                st = check_strip(page, f"strip {theme} {w}")
                page.locator("#canon").screenshot(path=str(REVIEW / f"{names.get((w, theme), f'index-strip-{theme}-{w}')}.png"))
                if w == 1440:
                    page.click("#canon .bk[data-b='0']")
                    page.hover("#canon .bk[data-b='39']")
                    page.wait_for_timeout(500)
                    page.screenshot(path=str(REVIEW / f"index-{theme}.png"))
                    if page.evaluate(STRIP_JS)["bad"]:
                        problems.append(f"strip {theme}: labels clip with a book selected")
                    check_bound(page, f"book {theme}", theme)
                    page.wait_for_timeout(800)
                    page.screenshot(path=str(REVIEW / f"book-{theme}.png"))
                print(f"strip {theme} {w}: {st['shown']} labels shown, {len(st['bad'])} problems")
                ctx.close()
        b.close()
    httpd.shutdown()


DRAWER_JS = """() => {
  const d = document.querySelector('#drawer'), r = d.getBoundingClientRect(), cs = getComputedStyle(d);
  const first = d.querySelector('[data-drawer-book]'), fr = first.getBoundingClientRect(), head = d.querySelector('.drawer-head').getBoundingClientRect();
  const hit = document.elementFromPoint(fr.left + 8, fr.top + fr.height / 2);
  return {open: 'open' in d.dataset, visible: cs.visibility === 'visible' && r.right > 1, right: Math.round(r.right), width: Math.round(r.width),
    title: d.querySelector('.drawer-head h2').textContent, first: first.textContent.replace(/\\s+/g, ' ').trim(),
    firstClear: !!hit && first.contains(hit) && fr.top >= head.bottom - 1 && fr.bottom <= innerHeight,
    expanded: document.querySelector('.site-menu').getAttribute('aria-expanded'),
    menuShown: getComputedStyle(document.querySelector('.site-menu')).display !== 'none'};
}"""
SPACE_GONE = ("Cylinder", "Harrison timeline", "Sphere", "3-Axis", "Historical")


def run_site():
    """The site over http: theme button, 66 Books drawer, Map → Space, and the review screenshots."""
    httpd = serve()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/"
    REVIEW.mkdir(exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=GL)
        # first visit with no stored theme, or a stored "system" from the old three-way switch, resolves to light or dark
        for stored, scheme in ((None, "light"), (None, "dark"), ("system", "dark"), ("system", "light")):
            ctx = b.new_context(viewport={"width": 1440, "height": 900}, color_scheme=scheme)
            if stored:
                ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{stored}')}}catch(e){{}}")
            page = ctx.new_page()
            page.goto(url)
            got = page.evaluate("[document.documentElement.dataset.pref, document.documentElement.dataset.theme]")
            if got != [scheme, scheme]:
                problems.append(f"site: stored {stored!r} with OS {scheme} gave pref/theme {got}")
            seen = [got[1]]
            for _ in range(3):
                page.click("#themebtn")
                seen.append(page.evaluate("document.documentElement.dataset.pref + '/' + document.documentElement.dataset.theme + '/' + localStorage.getItem('cbc-v4-theme')"))
            want = [scheme] + [f"{t}/{t}/{t}" for t in ([("dark" if scheme == "light" else "light"), scheme] * 2)[:3]]
            if seen != want:
                problems.append(f"site: theme button is not a two-way light/dark toggle: {seen}")
            ctx.close()

        for theme in ("light", "dark"):
            for w, h in ((1440, 900), (390, 844)):
                ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{theme}')}}catch(e){{}}")
                page = ctx.new_page()
                errs = []
                page.on("console", lambda m: m.type == "error" and errs.append(m.text))
                page.on("pageerror", lambda e: errs.append(str(e)))
                tag = f"site {theme} {w}"
                page.goto(url + "#")
                page.wait_for_selector(".shelves")
                page.evaluate("document.fonts.ready")
                if page.query_selector(".vswitch, .vs-btn, #themes, .setin"):
                    problems.append(f"{tag}: Version picker, footer theme switch or 'Set in' still present")
                fams = page.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/\"/g, ''))")
                if "EB Garamond" not in fams:
                    problems.append(f"{tag}: EB Garamond not loaded ({sorted(set(fams))})")
                if w == 1440:
                    page.screenshot(path=str(REVIEW / f"home-{theme}.png"))
                # drawer: closed by default, opens on Genesis 57, closes on Esc, the close button and the scrim
                st = page.evaluate(DRAWER_JS)
                if st["open"] or st["visible"] or not st["menuShown"]:
                    problems.append(f"{tag}: drawer should start closed with the Books button showing: {st}")
                if page.evaluate("document.documentElement.scrollWidth - innerWidth") > 0:
                    problems.append(f"{tag}: horizontal overflow with the drawer closed")
                for close in ("Escape", "button", "scrim"):
                    page.click(".site-menu")
                    page.wait_for_timeout(400)
                    st = page.evaluate(DRAWER_JS)
                    if not (st["open"] and st["visible"] and st["expanded"] == "true" and st["title"] == "66 Books" and st["first"] == "Genesis57"
                            and st["firstClear"] and st["right"] <= min(296, w * .88) + 1):
                        problems.append(f"{tag}: drawer did not open cleanly on Genesis 57: {st}")
                    if close == "Escape" and w == 1440 and theme == "light":
                        page.screenshot(path=str(REVIEW / "home-drawer-open.png"))
                    if close == "Escape":
                        page.keyboard.press("Escape")
                    elif close == "button":
                        page.click("#drawer [data-drawer-close]")
                    else:
                        page.mouse.click(w - 10, h // 2)
                    page.wait_for_timeout(400)
                    st = page.evaluate(DRAWER_JS)
                    if st["open"] or st["visible"] or st["expanded"] != "false":
                        problems.append(f"{tag}: drawer did not close on {close}: {st}")
                # the drawer marks the book you are in and opens scrolled to it
                page.evaluate("location.hash = '#b/2-kings/22/20'")
                page.wait_for_timeout(300)
                page.click(".site-menu")
                page.wait_for_timeout(400)
                cur = page.evaluate("""() => { const a = document.querySelector('#drawer [aria-current="page"]'), d = document.querySelector('#drawer');
                  if (!a) return null; const r = a.getBoundingClientRect(), dr = d.getBoundingClientRect(); return [a.dataset.drawerBook, r.top >= dr.top && r.bottom <= dr.bottom]; }""")
                if cur != ["2-kings", True]:
                    problems.append(f"{tag}: drawer does not show the current book (2 Kings) in view: {cur}")
                page.keyboard.press("Escape")
                page.wait_for_timeout(300)
                if w == 1440:
                    for name, hsh in (("article", "#a/how-did-king-josiah-die"), ("about", "#about"), ("map", "#map")):
                        page.evaluate(f"location.hash = '{hsh}'")
                        page.wait_for_timeout(500)
                        page.evaluate("document.fonts.ready")
                        page.screenshot(path=str(REVIEW / f"{name}-{theme}.png"))
                # Map → Space: Chord in space alone
                page.evaluate("location.hash = '#map/space'")
                page.wait_for_function("() => window.CBCMapSpace && CBCMapSpace._current && CBCMapSpace._current.getDebugState().engine === 'harrison'", timeout=20000)
                page.wait_for_timeout(2500)
                sp = page.evaluate("""() => ({dbg: CBCMapSpace._current.getDebugState().variantId, variants: CBCMapSpace.VARIANTS.map(v => v.id),
                  buttons: [...document.querySelectorAll('#map-space button')].map(b => b.textContent.trim()),
                  seg: !!document.querySelector('.sp-seg, [data-sp-variant]'), desc: (document.querySelector('[data-sp-desc]') || {}).textContent})""")
                gone = [n for n in SPACE_GONE if n in sp["buttons"]]
                need = [n for n in ("3/4", "Top", "Side", "Reset", "Top 10k", "Top 30k", "All 141k", "Off") if n not in sp["buttons"]]
                if sp["dbg"] != "chord" or sp["variants"] != ["chord"] or sp["seg"] or gone or need:
                    problems.append(f"{tag}: Space is not Chord in space alone: {sp['dbg']} {sp['variants']} seg={sp['seg']} extra={gone} missing={need}")
                if sp["desc"] != "66 canon books on a ring, with Ben’s bundles lifted by canon distance.":
                    problems.append(f"{tag}: Space caption {sp['desc']!r}")
                if page.evaluate("document.documentElement.scrollWidth - innerWidth") > 0:
                    problems.append(f"{tag}: horizontal overflow on Map → Space")
                if theme == "dark" and w == 1440:
                    shot = REVIEW / "map-space-dark.png"
                    page.screenshot(path=str(shot))
                    red, _ = dark_pixels(shot, set())
                    if red:
                        problems.append(f"{tag}: {red} red pixels on Chord in space")
                if errs:
                    problems.append(f"{tag}: console errors {errs[:3]}")
                print(f"{tag}: drawer, theme, Space checked; errors {len(errs)}")
                ctx.close()
        b.close()
    httpd.shutdown()


if __name__ == "__main__":
    check_text_identity()
    run()
    run_site()
    print("\n".join(problems) if problems else "OK: no problems")
    sys.exit(1 if problems else 0)
