"""Build mockups-v3/04-pair-diff.html from site/ extraction + content/index.json."""
import json, re, sys
from pathlib import Path
from bs4 import BeautifulSoup

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from kinds import kind, KINDS

ROOT = Path('/home/chris/projects/BIBLE')
OUT = ROOT / 'mockups-v3/04-pair-diff.html'
cat = json.load(open(ROOT / 'content/index.json'))
raw = {a['slug']: a for a in json.load(open('/tmp/cbc04-raw.json'))}
by_meta = {a['slug']: a for a in cat['articles']}

OVERRIDE_KIND = {
    'was-jesus-the-son-of-david': 'people', 'who-was-zerubbabels-father': 'people',
    'did-jesus-preach-his-first-sermon-on-a-mountain-or-a-plain': 'places',
    'does-god-encourage-to-smash-little-children-against-rocks': 'morality',
    'did-mary-magdalene-recognize-jesus-when-he-first-appeared-to-her': 'events',
    'did-the-men-with-paul-hear-the-voice-update': 'wording',
}

# Editor's marks: hand-picked phrases for showcase pairs (exact substrings of the passage text).
CURATED = {
    'how-did-king-josiah-die': [['in peace'], ['he killed him at Megiddo']],
    'who-killed-saul': [['Saul took his sword and fell on it'], ['I stood beside him and killed him'],
                        ['the Philistines struck down Saul'], ['He killed him']],
    'at-what-time-was-jesus-crucified': [['the third hour'], ['about the sixth hour']],
    'when-was-jesus-crucified': [['might eat the Passover'], ['On the first day of Unleavened Bread']],
    'how-many-sons-did-jesse-have': [['seven of his sons', 'There remains yet the youngest'], ['David the seventh']],
    'who-tempted-david-to-number-israel': [['the anger of the LORD', 'he moved David'], ['Satan stood up against Israel']],
    'where-was-jacob-buried': [['Machpelah'], ['Shechem']],
}

TENS = r'(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)'
UNITS = r'(?:one|two|three|four|five|six|seven|eight|nine)'
NUMRE = re.compile(r'\b\d[\d,]*\b|\b(?:' + TENS + r'(?:[-\s]' + UNITS + r')?|' + UNITS + r'|ten|eleven|twelve|hundred|thousand|second|third|fourth|fifth|sixth|seventh|eighth)\b', re.I)
STOP = set('that with from this there their have does only when what after before they will were been into your unto them than then also some jesus lord gods yes shall among every great people woman words father children believing judges'.split())


def text_of(html):
    return re.sub(r'<[^>]+>', '', html)


def mark(html, phrases):
    phrases = sorted({p for p in phrases if p}, key=len, reverse=True)
    if not phrases:
        return html, 0
    rx = re.compile('|'.join(re.escape(p) for p in phrases))
    n = 0
    parts = re.split(r'(<[^>]+>)', html)
    for i, p in enumerate(parts):
        if p.startswith('<'):
            continue
        def sub(m):
            nonlocal n
            n += 1
            return f'<mark class="tm">{m.group(0)}</mark>'
        parts[i] = rx.sub(sub, p)
    return ''.join(parts), n


def numeric_tokens(html):
    """Numbers in the passage text, skipping verse numbers (segment start or after sentence end)."""
    toks = []
    for seg in re.split(r'<br\s*/?>', html):
        t = text_of(seg)
        for m in NUMRE.finditer(t):
            before = t[:m.start()].rstrip()
            if m.group(0)[0].isdigit() and (before == '' or before[-1] in '.;:!?”’"…'):
                continue
            toks.append(m.group(0))
    return toks


def auto_phrases(a, k):
    sides = a['sides']
    if k in ('numbers', 'time'):
        per = [numeric_tokens(s['p']) for s in sides]
        sets = [set(x.lower() for x in p) for p in per]
        shared = set.intersection(*sets) if sets else set()
        return [[x for x in p if x.lower() not in shared] for p in per]
    out = []
    for s in sides:
        lbl = re.sub(r'\([^)]*\)', '', s['l'])
        words = [w for i, w in enumerate(re.findall(r"[A-Za-zÀ-ÿ]+", lbl))
                 if w.lower() not in STOP and ((w[0].isupper() and i > 0 and len(w) >= 4) or len(w) >= 6)]
        stems = {w[:5].lower() for w in words}
        found = [w for w in re.findall(r"[A-Za-zÀ-ÿ]+", text_of(s['p'])) if len(w) >= 4 and w[:5].lower() in stems]
        out.append(found)
    return out


BOOK_SLUG = {b['name']: b['slug'] for b in cat['books']}
CANON = {b['name']: i for i, b in enumerate(cat['books'])}
PAGES = {'about-me': '#/about'}


def links(html):
    html = re.sub(r'href="\.\./\.\./articles/([^/"]+)/index\.html(#[^"]*)?"', r'href="#/a/\1"', html)
    html = re.sub(r'href="\.\./\.\./books/([^/"]+)/index\.html"', r'href="#/b/\1"', html)
    html = re.sub(r'href="\.\./\.\./pages/about-me/index\.html"', 'href="#/about"', html)
    html = re.sub(r'href="\.\./\.\./(?:pages|categories)/([^/"]+)/index\.html"',
                  r'href="https://web.archive.org/web/2026/https://www.contradictingbiblecontradictions.com/\1/" rel="noopener"', html)
    html = re.sub(r'href="\.\./\.\./index\.html"', 'href="#/"', html)
    return html.replace(' data-verbatim', '')


arts = []
mark_count = 0
for meta in cat['articles']:
    s = meta['slug']
    a = raw[s]
    k = OVERRIDE_KIND.get(s) or kind(a)
    sides = None
    if a['sides']:
        cur = CURATED.get(s)
        ph = cur if cur else auto_phrases(a, k)
        sides = []
        for i, sd in enumerate(a['sides']):
            p, n = mark(sd['p'].replace(' data-verbatim', ''), ph[i] if i < len(ph) else [])
            mark_count += n
            sides.append({'l': sd['l'], 'p': links(p), 'ref': sd['ref'], 'm': n})
    arts.append({
        's': s, 't': meta['title'], 'd': meta['date'], 'dd': meta['date_display'],
        'b': sorted(meta['books'], key=lambda x: CANON.get(x, 99)), 'r': meta['bible_references'],
        'sab': meta.get('sab_contradiction'), 'w': meta['word_count'], 'k': k,
        'sides': sides, 'body': links(a['body']), 'v': a['verdict'], 'src': meta['source_url'],
        'cur': s in CURATED,
    })

books = [{'n': b['name'], 's': b['slug'], 't': 'OT' if b['testament'].startswith('Old') else 'NT',
          'g': b['group'], 'c': b['article_count']} for b in cat['books']]

about_soup = BeautifulSoup((ROOT / 'site/pages/about-me/index.html').read_text(), 'html.parser')
about = links(about_soup.select_one('.prose').decode_contents().strip())

data = {'articles': arts, 'books': books, 'kinds': KINDS, 'about': about,
        'site': cat['site']}
blob = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
tpl = (HERE / 'template.html').read_text()
OUT.write_text(tpl.replace('/*__DATA__*/null', blob))
pairs = [a for a in arts if a['sides']]
print('wrote', OUT, OUT.stat().st_size, 'bytes;', len(pairs), 'pairs;', mark_count, 'marks;',
      sum(1 for a in pairs if any(x['m'] for x in a['sides'])), 'pairs with marks')
from collections import Counter
print(Counter(a['k'] for a in arts))
