import glob, json, sys
from playwright.sync_api import sync_playwright

FILE = "file:///home/chris/projects/BIBLE/mockups-v3/03-verse-first.html"
OUT = "/home/chris/projects/BIBLE/mockups-v3/screenshots/03-{}-{}-{}.png"
EXE = glob.glob("/home/chris/.cache/ms-playwright/chromium-*/chrome-linux*/chrome")[0]
VIEWS = [
    ("home", "", True, 0),
    ("canon", "#canon", True, 0),
    ("book", "#b/matthew", True, 0),
    ("book-empty", "#b/haggai", False, 0),
    ("book-ruth", "#b/ruth", False, 0),
    ("chapter", "#b/mark/15/25", True, 0),
    ("article", "#a/how-did-king-josiah-die?from=2%20Kings%2023%3A29", False, 0),
    ("article-scrolled", "#a/how-did-king-josiah-die?from=2%20Kings%2023%3A29", False, 900),
    ("article-4side", "#a/who-killed-saul", False, 700),
    ("article-roundup", "#a/1-10-of-101-islamic-bible-contradictions?from=Genesis%2032%3A30", False, 0),
    ("article-table", "#a/when-was-king-jabin-killed", False, 1000),
    ("page", "#p/about-me", False, 0),
]
only = sys.argv[1:] or None
errors, overflow = [], []
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=EXE)
    for theme in ("light", "dark"):
        for w, h in ((1440, 900), (390, 844)):
            ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=(w == 390), is_mobile=False)
            ctx.add_init_script(f"try{{localStorage.setItem('cbc03-theme','{theme}')}}catch(e){{}}")
            page = ctx.new_page()
            page.on("console", lambda m: m.type == "error" and errors.append(m.text))
            page.on("pageerror", lambda e: errors.append(str(e)))
            for name, hash_, full, scroll in VIEWS:
                if only and name not in only:
                    continue
                page.goto(FILE + hash_)
                page.wait_for_timeout(250)
                page.evaluate("document.fonts.ready")
                if scroll:
                    page.evaluate(f"window.scrollTo(0,{scroll})")
                    page.wait_for_timeout(100)
                ov = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                if ov > 0:
                    wide = page.evaluate("""[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>document.documentElement.clientWidth+1).slice(0,5).map(e=>e.tagName+'.'+e.className)""")
                    overflow.append((name, theme, w, ov, wide))
                page.screenshot(path=OUT.format(name, theme, w), full_page=full)
            ctx.close()
    br.close()
print(json.dumps({"errors": errors, "overflow": overflow}, indent=1))

# combobox states
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=EXE)
    for w, h in ((1440, 900), (390, 844)):
        ctx = br.new_context(viewport={"width": w, "height": h}); page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        for name, q in (("bar-ref", "mk 15"), ("bar-words", "temple curtain"), ("bar-bad", "Mark 17"), ("bar-none", "zzzq")):
            page.goto(FILE + "#b/mark"); page.wait_for_timeout(150)
            page.fill("#ref", ""); page.focus("#ref"); page.keyboard.type(q); page.wait_for_timeout(100)
            page.screenshot(path=OUT.format(name, "light", w))
        page.goto(FILE); page.keyboard.press("/"); page.keyboard.type("Mark 15:2"); page.keyboard.press("Enter"); page.wait_for_timeout(200)
        print("enter ->", page.evaluate("location.hash"), page.evaluate("document.querySelector('.notice')?.textContent"))
        page.keyboard.press("/"); page.keyboard.type("1 sam 31 4"); page.keyboard.press("Enter"); page.wait_for_timeout(1500)
        print("enter ->", page.evaluate("location.hash"), page.evaluate("document.activeElement.tagName"))
        page.screenshot(path=OUT.format("chapter-landed", "light", w))
        page.click(".vrow.here a.q"); page.wait_for_timeout(200)
        print("verse->article", page.evaluate("location.hash"), page.evaluate("document.querySelector('#pin h2').textContent"))
        page.click("#against .pinbtn"); page.wait_for_timeout(100)
        print("after pin", page.evaluate("document.querySelector('#pin h2').textContent"), page.evaluate("document.querySelector('#ref').value"))
        page.goto(FILE + "#b/mark/15"); page.click("#themebtn"); page.wait_for_timeout(50)
        print("theme", page.evaluate("[document.documentElement.dataset.pref, document.documentElement.dataset.theme, localStorage.getItem('cbc03-theme')]"))
        ctx.close()
    br.close()
print("errors after combobox:", errors)

with sync_playwright() as p:
    br = p.chromium.launch(executable_path=EXE)
    for theme in ("light","dark"):
        ctx = br.new_context(); ctx.add_init_script(f"localStorage.setItem('cbc03-theme','{theme}')"); page = ctx.new_page()
        page.goto(FILE + "#b/matthew"); page.wait_for_timeout(200)
        print(theme, page.evaluate("""(()=>{const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
          const rgb=col=>{c.clearRect(0,0,1,1);c.fillStyle=col;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3)};
          const L=a=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(a[0])+.7152*f(a[1])+.0722*f(a[2])};
          const cr=(a,b)=>{const x=L(a),y=L(b);return ((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2)};
          const out={};[1,2,3,4].forEach(l=>{const e=document.querySelector('.chgrid a[data-l="'+l+'"] .cc');if(!e)return;const cs=getComputedStyle(e.parentElement);out[l]=cr(rgb(cs.backgroundColor),rgb(cs.color))});return out})()"""))
        ctx.close()
    br.close()
