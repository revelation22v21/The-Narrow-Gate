import json, re, sys
from pathlib import Path
from bs4 import BeautifulSoup
ROOT = Path(__file__).resolve().parents[3]
cat = json.load(open(ROOT/'content/index.json'))
out = []
for a in cat['articles']:
    html = (ROOT/'site/articles'/a['slug']/'index.html').read_text()
    soup = BeautifulSoup(html, 'html.parser')
    art = soup.select_one('article.article')
    sides = None
    card = art.select_one('.compare-card')
    if card:
        sides = []
        for sq in card.select('.side-q'):
            lbl = sq.select_one('.lbl'); bq = sq.select_one('blockquote'); ref = sq.select_one('.ref')
            sides.append({'l': lbl.get_text(' ', strip=True) if lbl else '',
                          'p': bq.decode_contents().strip() if bq else '',
                          'ref': ref.get_text(' ', strip=True) if ref else ''})
    prose = art.select_one('.prose')
    body = prose.decode_contents().strip() if prose else ''
    vt = art.select_one('.verdict-text')
    out.append({**{k: a[k] for k in ('slug','title','date','date_display','books','bible_references','sab_contradiction','word_count','categories')},
                'sides': sides, 'body': body, 'verdict': vt.get_text(' ', strip=True) if vt else None})
json.dump(out, open('/tmp/cbc04-raw.json','w'), ensure_ascii=False)
print(len(out), sum(len(json.dumps(o, ensure_ascii=False)) for o in out))
print(sum(1 for o in out if o['sides']), sum(1 for o in out if o['verdict']))
