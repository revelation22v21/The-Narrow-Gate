"""Verify mockups-v4 in Chromium: every view in light and dark at 1440 and 390, no console errors, no horizontal overflow,
no red pixels and neutral surfaces in dark, and Ben's text and the About copy identical to the v3 sources.

Run under the shared lock:  TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/verify.py [NN:views ...] [site]
Default: 01 and 02 get every view; 03 to 07 get home and article. Screenshots: mockups-v4/screenshots/<NN>-<view>-<theme>-<width>.png
"""
import glob
import json
import re
import sys
from collections import Counter
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "mockups-v4"
SHOTS = OUT / "screenshots"
SHOTS.mkdir(exist_ok=True)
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
    return {p.name[:2]: p for p in sorted(OUT.glob("[0-9][0-9]-*.html"))}  # site.html is checked by run_site


def plan(argv):
    fs = files()
    if argv:
        out = []
        for a in argv:
            nn, _, vs = a.partition(":")
            out.append((nn, vs.split(",") if vs else ALL))
        return fs, out
    return fs, [(nn, ALL if nn in ("01", "02") else ["home", "article"]) for nn in fs]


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
    page.wait_for_selector(".about .why")
    return page.evaluate("""() => ({prose: document.querySelector('.about .prose').innerHTML,
        why: document.querySelector('.about .why').outerHTML, head: document.querySelector('.about-head').outerHTML,
        credit: document.querySelector('#credit-h').parentElement.textContent.replace(/\\s+/g, ' ').trim()})""")


def dark_pixels(path: Path, allowed):
    im = Image.open(path).convert("RGB")
    im.thumbnail((720, 720))
    px = list(im.get_flattened_data()) if hasattr(im, "get_flattened_data") else list(im.getdata())
    red = sum(1 for r, g, b in px if r > 110 and r - max(g, b) > 45)
    common = Counter(px).most_common(6)
    tinted = [(c, n) for c, n in common if n / len(px) > 0.02 and max(c) - min(c) > 12 and c not in allowed]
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
        # About copy and footer credit rendered identically to v3 03
        pg = b.new_page()
        ref_about = rendered_about(pg, V3_03.as_uri())
        for nn, f in fs.items():
            got = rendered_about(pg, f.as_uri())
            for k in ("prose", "why", "head"):
                if got[k] != ref_about[k]:
                    problems.append(f"{nn}: rendered About {k} differs from v3 03")
            if got["credit"] != ref_about["credit"]:
                problems.append(f"{nn}: footer credit differs from v3 03")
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
                    accent_fills = page.evaluate("""() => ['--h4', '--second-fill'].map(t => { const c = getComputedStyle(document.documentElement).getPropertyValue(t).trim(); return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); })""")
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
                    rcp = json.loads(page.text_content("#recipe"))["all"][nn]
                    want = set(rcp[k]["family"] for k in ("read", "ui", "mono"))
                    missing = want - {x.strip('"') for x in fams}
                    if missing:
                        problems.append(f"{nn} {theme} {w}: fonts not loaded {missing}")
                    if errs:
                        problems.append(f"{nn} {theme} {w}: console errors {errs[:3]}")
                    print(f"{nn} {theme:5} {w:4}: errors {len(errs)}; lowest text contrast per view: {', '.join(lows)}")
                    ctx.close()
        b.close()


def run_site():
    """site.html: switch all seven versions on Home, the article and Map, light and dark, 1440 and 390."""
    url = (OUT / "site.html").as_uri()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        for theme in ("light", "dark"):
            for w, h in ((1440, 900), (390, 844)):
                ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                ctx.add_init_script(f"try{{localStorage.setItem('cbc-v4-theme','{theme}');localStorage.removeItem('cbc-v4-version')}}catch(e){{}}")
                page = ctx.new_page()
                errs = []
                page.on("console", lambda m: m.type == "error" and errs.append(m.text))
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(url)
                page.evaluate("document.fonts.ready")
                tag = f"site {theme} {w}"
                css2 = lambda: page.evaluate("performance.getEntriesByType('resource').map(e => e.name).filter(n => n.includes('/css2?'))")
                links = lambda: page.evaluate("[...document.querySelectorAll('link[data-fonts]')].map(l => l.dataset.fonts)")
                if links() != ["01"] or len(css2()) != 1:
                    problems.append(f"{tag}: first load fetched fonts beyond 01: {links()} {css2()}")
                recipes = json.loads(page.text_content("#recipe"))["all"]
                for nn in recipes:
                    before = css2()
                    page.goto(url + "#")
                    page.click(".vs-btn")
                    page.click(f'.vs-menu [data-v="{nn}"]')
                    page.wait_for_timeout(150)
                    page.evaluate("document.fonts.ready")
                    fam = recipes[nn]["read"]["family"].replace(" ", "+")
                    new = [n for n in css2() if n not in before]
                    first_use = nn not in [l for l in links()[:-1]] and nn != "01"
                    if first_use and not any(fam in n for n in new):
                        problems.append(f"{tag} v{nn}: fonts not fetched on first selection")
                    if not first_use and new:
                        problems.append(f"{tag} v{nn}: fonts fetched again {new}")
                    for v, hsh in (("home", "#"), ("article", VIEWS["article"]), ("map", VIEWS["map"])):
                        page.evaluate(f"location.hash = '{hsh}'")
                        page.wait_for_timeout(250)
                        state = page.evaluate("[document.documentElement.dataset.variant, new URLSearchParams(location.search).get('v'), getComputedStyle(document.documentElement).getPropertyValue('--read').trim()]")
                        if state[0] != nn or state[1] != nn or recipes[nn]["read"]["family"] not in state[2]:
                            problems.append(f"{tag} v{nn} {v}: version not kept {state}")
                        over = page.evaluate("document.documentElement.scrollWidth - innerWidth")
                        if over > 0:
                            problems.append(f"{tag} v{nn} {v}: horizontal overflow {over}px")
                        if v == "home" and w == 1440:
                            page.evaluate("document.fonts.ready")
                            shot = SHOTS / f"site-v{nn}-home-{theme}-1440.png"
                            page.screenshot(path=str(shot))
                            if theme == "dark":
                                red, tinted = dark_pixels(shot, set())
                                if red:
                                    problems.append(f"{tag} v{nn}: {red} red pixels")
                # residue check: switch 01 -> 02..07 -> 01 on Home and Article without leaving variant DOM residue
                for vname, hsh, sel in (("home", "#", ".shelves"), ("article", VIEWS["article"], ".prose")):
                    page.goto(url + "?v=01" + hsh)
                    page.wait_for_timeout(200)
                    snap = lambda: page.evaluate("""(sel) => ({
                        html: (document.querySelector(sel) || {}).innerHTML || '',
                        drawerTitle: (document.querySelector('#drawer .drawer-head h2') || {}).textContent || '',
                        drawerOpen: 'open' in (document.querySelector('#drawer') || {dataset:{}}).dataset,
                        leftovers: document.querySelectorAll('[data-v03-active],[data-v04],[data-v04-orig],[data-v06],[data-v06-note],[data-v06-wrap],[data-v06-mark]').length,
                    })""", sel)
                    baseline = snap()
                    for nn in ("02", "03", "04", "05", "06", "07", "01"):
                        page.click(".vs-btn")
                        page.click(f'.vs-menu [data-v="{nn}"]')
                        page.wait_for_timeout(150)
                    after = snap()
                    if after != baseline:
                        problems.append(f"{tag} residue on {vname} after 01->07->01: leftovers={after['leftovers']} drawerTitle={after['drawerTitle']!r} drawerOpen={after['drawerOpen']} htmlMatch={after['html'] == baseline['html']}")
                # one reload keeps the version from ?v=
                page.goto(url + "?v=05#map")
                page.wait_for_timeout(200)
                if page.evaluate("document.documentElement.dataset.variant") != "05" or links() != ["05"]:
                    problems.append(f"{tag}: ?v=05 on load gave {page.evaluate('document.documentElement.dataset.variant')} {links()}")
                page.goto(url + "?v=05#book")
                page.wait_for_selector(".bound-frame")
                if errs:
                    problems.append(f"{tag}: console errors {errs[:3]}")
                print(f"{tag}: 7 versions × home, article, map; errors {len(errs)}")
                ctx.close()
        b.close()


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
