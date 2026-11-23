"""Functional checks: navigation, lookup, filter, theme persistence, keyboard, worst-case views."""
import glob
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path("/home/chris/projects/BIBLE/mockups-v3")
URL = (ROOT / "01-concordance.html").as_uri()
CH = glob.glob(str(Path.home() / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"))[0]
html = (ROOT / "01-concordance.html").read_text()
css = html[html.index("<style>"):html.index("</style>")]
gate = css.index("@media (hover:hover) and (pointer:fine)")
print("hover rules outside gate:", len(re.findall(r":hover", css[:gate])))

ok = []
def check(name, cond, extra=""):
    ok.append(cond)
    print(("PASS " if cond else "FAIL ") + name, extra)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CH)
    for w, h in ((1440, 900), (390, 844)):
        pg = b.new_page(viewport={"width": w, "height": h})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.goto(URL + "#/")
        pg.wait_for_timeout(400)
        pg.click('nav.nav a[data-nav="index"]')
        pg.wait_for_timeout(200)
        check(f"{w} nav to index", pg.is_visible("#ix-title"))
        pg.fill("#lq", "mt 27:5")
        pg.press("#lq", "Enter")
        pg.wait_for_timeout(500)
        check(f"{w} lookup mt 27:5", "matthew/27/5" in pg.url and pg.locator("#i-matthew-27-5").is_visible(), pg.text_content("#lmsg"))
        rh = pg.text_content("#rh")
        check(f"{w} running head shows Matt", "Matt" in rh, rh)
        pg.fill("#lq", "haggai")
        pg.press("#lq", "Enter")
        pg.wait_for_timeout(400)
        check(f"{w} lookup empty book", "not cited" in pg.text_content("#lmsg"), pg.text_content("#lmsg"))
        pg.fill("#lq", "gen 13")
        pg.press("#lq", "Enter")
        pg.wait_for_timeout(400)
        check(f"{w} lookup nearest", "Nearest" in pg.text_content("#lmsg") or "Turned" in pg.text_content("#lmsg"), pg.text_content("#lmsg"))
        pg.fill("#lq", "zzz 4")
        pg.press("#lq", "Enter")
        pg.wait_for_timeout(200)
        check(f"{w} lookup bad book", "not a book" in pg.text_content("#lmsg"), pg.text_content("#lmsg"))
        # § link to article
        pg.locator("#i-matthew-27-5 a.sx").first.click()
        pg.wait_for_timeout(400)
        check(f"{w} § link opens article", "#/a/" in pg.url and pg.is_visible("#art-title"), pg.url.split("#")[1])
        # register filter
        pg.goto(URL + "#/register")
        pg.wait_for_timeout(300)
        pg.fill("#rq", "josiah")
        pg.wait_for_timeout(150)
        msg = pg.text_content("#rmsg")
        check(f"{w} register filter", re.match(r"\d+ of 199", msg) is not None, msg)
        pg.press("#rq", "Enter")
        pg.wait_for_timeout(300)
        check(f"{w} Enter opens first match", "#/a/" in pg.url, pg.url.split("#")[1])
        pg.goto(URL + "#/register")
        pg.fill("#rq", "qqqqq")
        pg.wait_for_timeout(150)
        check(f"{w} register empty state", pg.is_visible("#rempty"))
        # theme persistence
        pg.goto(URL + "#/")
        pg.wait_for_timeout(200)
        pg.locator('label[for="tb-dark"]').click() if w < 720 else pg.locator('label[for="ta-dark"]').click()
        pg.reload()
        pg.wait_for_timeout(300)
        check(f"{w} theme persists", pg.evaluate("document.documentElement.dataset.theme") == "dark")
        pg.evaluate("localStorage.clear()")
        # thumbs / jump
        pg.goto(URL + "#/index/ruth")
        pg.wait_for_timeout(500)
        check(f"{w} book route", pg.evaluate("document.querySelector('#b-ruth').getBoundingClientRect().top") < h, "")
        # worst-case long-slug article on phone overflow
        for slug in ("what-about-jesus-genealogy-according-to-matthew-compared-with-chronicl", "1-10-of-101-islamic-bible-contradictions", "who-killed-saul"):
            pg.goto(URL + "#/a/" + slug)
            pg.wait_for_timeout(350)
            ov = pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
            check(f"{w} no overflow {slug[:30]}", ov == 0, ov)
        # sidenotes don't overlap (desktop)
        if w > 1200:
            pg.goto(URL + "#/a/1-10-of-101-islamic-bible-contradictions")
            pg.wait_for_timeout(500)
            overl = pg.evaluate("""(()=>{const n=[...document.querySelectorAll('.prose>aside.sn')].map(e=>e.getBoundingClientRect());let c=0;for(let i=1;i<n.length;i++)if(n[i].top<n[i-1].bottom-1)c++;return [n.length,c]})()""")
            check(f"{w} sidenotes stacked without overlap", overl[1] == 0, overl)
        # keyboard: tab from top reaches skip link then brand
        pg.goto(URL + "#/")
        pg.reload()
        pg.wait_for_timeout(300)
        pg.keyboard.press("Tab")
        check(f"{w} skip link first", pg.evaluate("document.activeElement.className") == "skip")
        check(f"{w} no console errors", not errs, errs[:3])
        pg.close()
    b.close()
print("ALL PASS" if all(ok) else f"{ok.count(False)} FAILED")
