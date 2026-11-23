"""Verify mockups-v4 in Chromium: every view in light and dark at 1440 and 390, no console errors, no horizontal overflow,
no harsh red and no off-palette tint in dark, Ben's text and footer credit identical to v3 03, and the About page's two voices.
site.html also gets: the 66 Books drawer (closed by default, opens on Genesis 57, closes on Esc, close button and scrim), the
two-way theme button, a footer without theme switch or "Set in", and Map → Space mounting Chord in space alone.

Run under the shared lock:  TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/verify.py [NN:views ...] [site]
Default: site, 01 and 02 get every view; 03 to 07 get home and article; then the site.html checks.
Screenshots: mockups-v4/screenshots/<NN>-<view>-<theme>-<width>.png; review set in /tmp/v4-review/site-*.png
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

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "mockups-v4"
SHOTS = OUT / "screenshots"
SHOTS.mkdir(exist_ok=True)
REVIEW = Path("/tmp/v4-review")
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


def files():
    return {"site": OUT / "site.html", **{p.name[:2]: p for p in sorted(OUT.glob("[0-9][0-9]-*.html"))}}


def plan(argv):
    fs = files()
    if argv:
        out = []
        for a in argv:
            nn, _, vs = a.partition(":")
            out.append((nn, vs.split(",") if vs else ALL))
        return fs, out
    return fs, [(nn, ALL if nn in ("site", "01", "02") else ["home", "article"]) for nn in fs]


def blob(html: str, sid: str):
    m = re.search(rf'<script id="{sid}" type="application/json">(.*?)</script>', html, re.S)
    return json.loads(m.group(1))


def check_text_identity(fs):
    """Ben's text (articles, sides, verdicts, pages, verses) and the copy notice match v3 03 byte for byte."""
    ref = blob(V3_03.read_text(), "data")
    for nn, f in fs.items():
        d = blob(f.read_text(), "data")
        ra, da = {a["s"]: a for a in ref["arts"]}, {a["s"]: a for a in d["arts"]}
        bad = [s for s in ra if any(ra[s][k] != da[s][k] for k in ("t", "body", "v", "sides", "refs", "d"))]
        if bad or set(ra) != set(da):
            problems.append(f"{nn}: article text differs from v3 03: {bad[:5]}")
        if {k: (p["t"], p["body"]) for k, p in ref["pages"].items()} != {k: (p["t"], p["body"]) for k, p in d["pages"].items()}:
            problems.append(f"{nn}: page text differs from v3 03")
        if [(v["r"], v["t"]) for v in ref["verses"]] != [(v["r"], v["t"]) for v in d["verses"]] or ref["notice"] != d["notice"]:
            problems.append(f"{nn}: verses or notice differ from v3 03")
    print(f"text identity: {len(fs)} files checked against {V3_03.name}")


def rendered_about(page, url):
    page.goto(url + "#p/about-me")
    page.wait_for_selector(".about .prose")
    return page.evaluate("""() => {
        const q = s => document.querySelector(s), cs = s => q(s) && getComputedStyle(q(s));
        return {prose: q('.about .prose').innerHTML, head: q('.about-head').textContent.replace(/\\s+/g, ' ').trim(),
          credit: q('#credit-h').parentElement.textContent.replace(/\\s+/g, ' ').trim(),
          why: q('.about .why') ? q('.about .why').textContent.replace(/\\s+/g, ' ') : '',
          sameFace: (r => !!r && !!r.read && r.read.family === r.ui.family)(q('#recipe') && JSON.parse(q('#recipe').textContent)),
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
    if (ben["font"] == note["font"] and not got["sameFace"]) or ben["top"] != "3px" or note["left"] != "3px" or "Archivist" not in note["kicker"]:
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


def run(fs, todo):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        # Ben's About words and footer credit rendered identically to v3 03; our note and the footer per the owner's edits
        pg = b.new_page()
        ref_about = rendered_about(pg, V3_03.as_uri())
        for nn, f in fs.items():
            check_about(nn, rendered_about(pg, f.as_uri()), ref_about)
        pg.close()
        print(f"About copy: {len(fs)} files rendered against v3 03")

        for nn, views in todo:
            url = fs[nn].as_uri()
            for theme in ("light", "dark"):
                for w, h in ((1440, 900), (390, 844)):
                    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, color_scheme=theme)
                    ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{theme}')}}catch(e){{}}")
                    page = ctx.new_page()
                    errs = []
                    lows = []
                    page.on("console", lambda m: m.type == "error" and errs.append(m.text))
                    page.on("pageerror", lambda e: errs.append(str(e)))
                    page.goto(url)
                    accent_fills = page.evaluate("""() => ['--h1', '--h2', '--h3', '--h4', '--second-fill', '--rubric-fill', '--fill2', '--fill3'].map(t => getComputedStyle(document.documentElement).getPropertyValue(t).trim())
                        .filter(c => /^#[0-9a-f]{6}$/i.test(c)).map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))""")
                    accent_fills = {tuple(c) for c in accent_fills}
                    page.evaluate("document.fonts.ready")
                    for v in views:
                        page.goto(url + (VIEWS[v] or "#"))
                        page.wait_for_timeout(300)
                        if v == "index":
                            open_index_reader(page, w)
                        page.evaluate("document.fonts.ready")
                        au = page.evaluate(AUDIT_JS, theme == "dark")
                        if au["small"]:
                            problems.append(f"{nn} {v} {theme} {w}: text under 12px {au['small']}")
                        if au["low"]:
                            problems.append(f"{nn} {v} {theme} {w}: low contrast {au['low']}")
                        lows.append(f"{v} {au['min']}")
                        over = page.evaluate("document.documentElement.scrollWidth - innerWidth")
                        if over > 0:
                            problems.append(f"{nn} {v} {theme} {w}: horizontal overflow {over}px")
                        shot = SHOTS / f"{nn}-{v}-{theme}-{w}.png"
                        page.screenshot(path=str(shot))
                        if theme == "dark":
                            red, tinted = dark_pixels(shot, accent_fills)
                            if red:
                                problems.append(f"{nn} {v} dark {w}: {red} red pixels")
                            if tinted:
                                problems.append(f"{nn} {v} dark {w}: tinted surfaces {tinted}")
                    fams = page.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family)")
                    rcp = json.loads(page.text_content("#recipe"))
                    want = set(rcp[k]["family"] for k in ("read", "ui", "mono"))
                    missing = want - {x.strip('"') for x in fams}
                    if missing:
                        problems.append(f"{nn} {theme} {w}: fonts not loaded {missing}")
                    if errs:
                        problems.append(f"{nn} {theme} {w}: console errors {errs[:3]}")
                    print(f"{nn} {theme:5} {w:4}: errors {len(errs)}; lowest text contrast per view: {', '.join(lows)}")
                    ctx.close()
        b.close()


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(OUT)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


DRAWER_JS = """() => {
  const d = document.querySelector('#drawer'), r = d.getBoundingClientRect(), cs = getComputedStyle(d);
  const first = d.querySelector('[data-drawer-book]'), fr = first.getBoundingClientRect(), head = d.querySelector('.drawer-head').getBoundingClientRect();
  const hit = document.elementFromPoint(fr.left + 8, fr.top + fr.height / 2);
  return {open: 'open' in d.dataset, visible: cs.visibility === 'visible' && r.right > 1, right: Math.round(r.right), width: Math.round(r.width),
    title: d.querySelector('.drawer-head h2').textContent, first: first.textContent.replace(/\\s+/g, ' ').trim(),
    firstClear: !!hit && first.contains(hit) && fr.top >= head.bottom - 1 && fr.bottom <= innerHeight,
    expanded: document.querySelector('.site-menu').getAttribute('aria-expanded'), navShown: getComputedStyle(d.querySelector('.drawer-nav')).display !== 'none',
    menuShown: getComputedStyle(document.querySelector('.site-menu')).display !== 'none'};
}"""
SPACE_GONE = ("Cylinder", "Harrison timeline", "Sphere", "3-Axis", "Historical")


def run_site():
    """site.html over http: theme button, 66 Books drawer, Map → Space, and the review screenshots."""
    httpd = serve()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/site.html"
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
                    page.screenshot(path=str(REVIEW / f"site-home-{theme}.png"))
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
                            and st["firstClear"] and st["right"] <= min(296, w * .88) + 1 and not st["navShown"]):
                        problems.append(f"{tag}: drawer did not open cleanly on Genesis 57: {st}")
                    if close == "Escape" and w == 1440 and theme == "light":
                        page.screenshot(path=str(REVIEW / "site-home-sidebar-open.png"))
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
                        page.screenshot(path=str(REVIEW / f"site-{name}-{theme}.png"))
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
                    shot = REVIEW / "site-space-chord-dark.png"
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
    args = [a for a in sys.argv[1:] if a != "site"]
    fs, todo = plan(args)
    check_text_identity(fs)
    if args or "site" not in sys.argv[1:]:
        run(fs, todo)
    if not args or "site" in sys.argv[1:]:
        run_site()
    print("\n".join(problems) if problems else "OK: no problems")
    sys.exit(1 if problems else 0)
