"""Extract arc-map data for mockup 07 from content/index.json and site/articles/*/index.html."""
import json, re, sys
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path(sys.argv[1])
OUT = Path(sys.argv[2])

CHAPTERS = [50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31, 12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4,
            28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22]
ABBR = ["Gen", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1 Sam", "2 Sam", "1 Kgs", "2 Kgs", "1 Chr", "2 Chr", "Ezra", "Neh", "Esth", "Job",
        "Ps", "Prov", "Eccl", "Song", "Isa", "Jer", "Lam", "Ezek", "Dan", "Hos", "Joel", "Amos", "Obad", "Jonah", "Mic", "Nah", "Hab", "Zeph", "Hag",
        "Zech", "Mal", "Matt", "Mark", "Luke", "John", "Acts", "Rom", "1 Cor", "2 Cor", "Gal", "Eph", "Phil", "Col", "1 Thess", "2 Thess", "1 Tim",
        "2 Tim", "Titus", "Phlm", "Heb", "Jas", "1 Pet", "2 Pet", "1 John", "2 John", "3 John", "Jude", "Rev"]
assert sum(CHAPTERS) == 1189 and len(CHAPTERS) == 66 == len(ABBR)

idx = json.loads((ROOT / "content/index.json").read_text())
books = []
start = 0
for i, b in enumerate(idx["books"]):
    books.append({"name": b["name"], "slug": b["slug"], "abbr": ABBR[i], "ch": CHAPTERS[i], "start": start,
                  "t": "OT" if b["testament"].startswith("Old") else "NT", "group": b["group"]})
    start += CHAPTERS[i]
assert len(books) == 66

ALIASES = {b["name"]: i for i, b in enumerate(books)}
ALIASES.update({"Psalm": 18, "Song of Songs": 21, "Song of Solomon": 21, "Revelations": 65, "1 Corintians": 45})
names = sorted(ALIASES, key=len, reverse=True)
REF_RE = re.compile(r"(" + "|".join(re.escape(n) for n in names) + r")\.?\s+(\d+)(?::(\d+))?")


def parse_ref(text):
    """First book chapter:verse in text -> (bookIndex, chapter, verse)."""
    m = REF_RE.search(text or "")
    if not m:
        return None
    bi = ALIASES[m.group(1)]
    ch = min(int(m.group(2)), books[bi]["ch"])
    vs = int(m.group(3)) if m.group(3) else 1
    return bi, ch, vs


def pos(r):
    bi, ch, vs = r
    return round(books[bi]["start"] + (ch - 1) + min(vs - 1, 40) / 44, 3)


def rewrite(html):
    html = re.sub(r'href="(?:\.\./)+articles/([^/"]+)/index\.html"', r'href="#/a/\1"', html)
    html = re.sub(r'href="(?:\.\./)+books/([^/"]+)/index\.html"', r'href="#/b/\1"', html)
    html = re.sub(r'href="(?:\.\./)+books/index\.html"', 'href="#/books"', html)
    html = re.sub(r'src="(?:\.\./)+(assets/[^"]+)"', r'src="../site/\1"', html)
    html = re.sub(r"\s*data-verbatim(=\"\")?", "", html)
    return html


def inner(el):
    return "".join(str(c) for c in el.contents).strip() if el else ""


articles = []
for a in idx["articles"]:
    slug = a["slug"]
    soup = BeautifulSoup((ROOT / f"site/articles/{slug}/index.html").read_text(), "html.parser")
    art = soup.select_one("article.article")
    sides = []
    for sd in art.select(".compare-card .side-q"):
        lbl = sd.select_one(".lbl")
        ref = sd.select_one(".ref")
        reftxt = ref.get_text(" ", strip=True).strip("()") if ref else ""
        r = parse_ref(reftxt)
        sides.append({"label": lbl.get_text(" ", strip=True) if lbl else "",
                      "quote": rewrite(inner(sd.select_one("blockquote"))),
                      "ref": reftxt, "p": pos(r) if r else None})
    prose = art.select_one(".prose")
    verdict = art.select_one(".verdict [class=''], .verdict .verdict-box > div:not(.eyebrow)")
    cites = []
    for rt in a["bible_references"]:
        r = parse_ref(rt)
        if r:
            cites.append([rt, pos(r)])
    located = [s for s in sides if s["p"] is not None]
    distinct = sorted({s["p"] for s in located})
    if len(located) >= 2 and len(distinct) >= 2:
        kind = "arc"
    elif not sides and a["title"].rstrip().endswith("?") and 2 <= len(cites) <= 3 and len({c[1] for c in cites}) >= 2:
        kind = "cite"  # no labelled sides; the article's own cited passages stand in
    else:
        kind = "tick"
    if kind == "arc":
        anchor = min(s["p"] for s in located)
    elif cites:
        anchor = cites[0][1]
    else:
        bi = ALIASES.get(a["books"][0]) if a["books"] else None
        anchor = books[bi]["start"] if bi is not None else None
    articles.append({
        "slug": slug, "title": a["title"], "date": a["date"], "dd": a["date_display"], "sab": a.get("sab_contradiction") or "",
        "cats": a["categories"], "books": a["books"], "words": a["word_count"], "src": a["source_url"],
        "sides": sides, "cites": cites, "kind": kind, "anchor": anchor,
        "body": rewrite(inner(prose)), "verdict": rewrite(inner(verdict)) if verdict else "",
    })

pages = {}
for p in idx["pages"]:
    f = ROOT / f"site/pages/{p['slug']}/index.html"
    if f.exists():
        s = BeautifulSoup(f.read_text(), "html.parser")
        pr = s.select_one(".prose") or s.select_one("main")
        pages[p["slug"]] = {"title": p["title"], "body": rewrite(inner(pr))}

cats = [{"name": c["name"], "slug": c["slug"]} for c in idx["categories"]]
OUT.write_text(json.dumps({"books": books, "articles": articles, "pages": pages, "cats": cats}, ensure_ascii=False, separators=(",", ":")))
from collections import Counter
print(Counter(x["kind"] for x in articles), "pages", list(pages), "bytes", OUT.stat().st_size)
print("unlocated sides", [(x["slug"], s["ref"]) for x in articles for s in x["sides"] if s["p"] is None])
print("no anchor", [x["slug"] for x in articles if x["anchor"] is None])
print("no verdict among arcs", sum(1 for x in articles if x["kind"] == "arc" and not x["verdict"]))
