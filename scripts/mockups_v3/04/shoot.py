import glob, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path('/home/chris/projects/BIBLE/mockups-v3')
URL = (ROOT / '04-pair-diff.html').as_uri()
OUT = ROOT / 'screenshots'
OUT.mkdir(exist_ok=True)
CHROME = glob.glob(str(Path.home() / '.cache/ms-playwright/chromium-*/chrome-linux*/chrome'))[0]
VIEWS = [
    ('home', '#/', None),
    ('home-numbers', '#/?k=numbers', None),
    ('article-josiah', '#/a/how-did-king-josiah-die', None),
    ('article-saul', '#/a/who-killed-saul', None),
    ('article-table', '#/a/when-was-jesus-crucified', None),
    ('article-roundup', '#/a/1-10-of-101-islamic-bible-contradictions', None),
    ('books', '#/books', None),
    ('book-matthew', '#/b/matthew', None),
    ('book-pair', '#/b/2-samuel?with=1-chronicles', None),
    ('book-haggai', '#/b/haggai', None),
    ('about', '#/about', None),
    ('search', '#/', 'search'),
]
only = set(sys.argv[1:])
report = []
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=CHROME)
    for theme in ('light', 'dark'):
        for w, h in ((1440, 900), (390, 844)):
            ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 500 else 2,
                                 color_scheme=theme, has_touch=w < 500, is_mobile=w < 500)
            page = ctx.new_page()
            errs = []
            page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.goto(URL + '#/')
            page.wait_for_load_state('networkidle')
            page.evaluate('document.fonts.ready')
            for name, hash_, act in VIEWS:
                if only and name not in only:
                    continue
                page.evaluate(f'location.hash = {json.dumps(hash_)}')
                page.wait_for_timeout(150)
                if act == 'search':
                    page.keyboard.press('Control+k')
                    page.wait_for_timeout(50)
                    page.click('#cmdInput'); page.keyboard.type('seven')
                    page.wait_for_timeout(100)
                ov = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                full = act is None
                f = OUT / f'04-{name}-{theme}-{w}.png'
                page.screenshot(path=str(f), full_page=full)
                report.append((theme, w, name, ov))
                if act == 'search':
                    page.keyboard.press('Escape')
            if w < 500:
                page.evaluate("location.hash = '#/a/who-killed-saul'")
                page.wait_for_timeout(150)
                page.click('#tab-all')
                page.screenshot(path=str(OUT / f'04-article-saul-all-{theme}-{w}.png'), full_page=True)
                page.click('#tab-2')
                page.screenshot(path=str(OUT / f'04-article-saul-tabC-{theme}-{w}.png'))
            report.append((theme, w, 'console-errors', errs))
            ctx.close()
    br.close()
for r in report:
    print(*r)
