import glob, json
from pathlib import Path
from playwright.sync_api import sync_playwright
URL = Path('/home/chris/projects/BIBLE/mockups-v3/04-pair-diff.html').as_uri()
CHROME = glob.glob(str(Path.home() / '.cache/ms-playwright/chromium-*/chrome-linux*/chrome'))[0]
errs = []
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=CHROME)
    pg = br.new_page(viewport={'width': 1440, 'height': 900})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(URL + '#/a/who-killed-saul'); pg.wait_for_timeout(300)
    print('chips', pg.locator('.sidechip').count(), pg.locator('.sidechip').all_inner_texts())
    pg.locator('.sidechip').nth(2).click(); pg.wait_for_timeout(600)
    print('hash after chip', pg.evaluate('location.hash'), 'scrollY', pg.evaluate('scrollY'))
    print('band head', pg.inner_text('.band-head b'))
    # keyboard: J next, M marks, / opens search, Enter chooses
    pg.keyboard.press('m'); print('marks-off', pg.evaluate("document.getElementById('diff').classList.contains('marks-off')"))
    pg.keyboard.press('m')
    pg.keyboard.press('j'); pg.wait_for_timeout(200); print('after J', pg.evaluate('location.hash'))
    pg.keyboard.press('k'); pg.wait_for_timeout(200); print('after K', pg.evaluate('location.hash'))
    pg.keyboard.press('/'); pg.keyboard.type('haggai'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    print('search->', pg.evaluate('location.hash'), pg.inner_text('#viewTitle'), '|', pg.inner_text('.empty')[:120])
    pg.keyboard.press('Control+k'); pg.keyboard.type('theme dark'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    print('theme', pg.evaluate("document.documentElement.dataset.theme"), pg.evaluate("localStorage.getItem('cbc04-theme')"))
    pg.reload(); pg.wait_for_timeout(200); print('theme persisted', pg.evaluate("document.documentElement.dataset.theme"))
    pg.evaluate("location.hash='#/'"); pg.wait_for_timeout(100)
    pg.click('[data-kind="roundup"]'); pg.wait_for_timeout(100)
    print('roundup filter', pg.evaluate('location.hash'), pg.locator('.tile').count(), pg.locator('.row').count(), pg.inner_text('.empty')[:80])
    pg.evaluate("location.hash='#/books'"); pg.wait_for_timeout(100)
    pg.locator('.mx button').first.click(); pg.wait_for_timeout(100); print('cell->', pg.evaluate('location.hash'), pg.locator('.tile').count())
    # tab focus visible on tiles
    pg.evaluate("location.hash='#/'"); pg.wait_for_timeout(100)
    pg.keyboard.press('r'); print('shuffle ok', pg.locator('.hero').count())
    m = br.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    m.goto(URL + '#/books'); m.wait_for_timeout(300)
    print('phone matrix scrollWidth', m.evaluate("document.querySelector('.mx-scroll').scrollWidth"), 'page overflow', m.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth'))
    m.goto(URL + '#/a/how-did-king-josiah-die'); m.wait_for_timeout(200)
    m.focus('#tab-0'); m.keyboard.press('ArrowRight'); print('arrow tab', m.evaluate("document.activeElement.id"), m.evaluate("[...document.querySelectorAll('.col.on')].map(c=>c.id)"))
    m.screenshot(path='/tmp/cbc04-phone-josiah-B.png')
    print('errors', errs)
    br.close()
