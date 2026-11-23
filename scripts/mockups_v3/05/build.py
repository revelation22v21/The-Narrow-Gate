"""Build mockups-v3/05-index-tool.html from content/index.json + site/ article HTML + template.html."""
import json, re, sys
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).parent
idx = json.loads((ROOT / "content/index.json").read_text())

books = idx["books"]
book_i = {b["name"]: i for i, b in enumerate(books)}
cats = idx["categories"]
cat_i = {c["name"]: i for i, c in enumerate(cats)}
art_slugs = {a["slug"] for a in idx["articles"]}


def fix_links(soup):
    for a in soup.find_all("a", href=True):
        h = a["href"]
        m = re.match(r"^\.\./\.\./articles/([^/]+)/index\.html(#.*)?$", h)
        if m and m.group(1) in art_slugs:
            a["href"] = "#a=" + m.group(1)
            a["data-a"] = m.group(1)
            continue
        m = re.match(r"^\.\./\.\./pages/([^/]+)/index\.html", h)
        if m:
            a["href"] = "#p=" + m.group(1)
            a["data-p"] = m.group(1)
            continue
        m = re.match(r"^\.\./\.\./(assets/.*)$", h)
        if m:
            a["href"] = "../site/" + m.group(1)
        if a["href"].startswith("http"):
            a["target"] = "_blank"
            a["rel"] = "noopener"
    for img in soup.find_all("img", src=True):
        img["src"] = re.sub(r"^\.\./\.\./", "../site/", img["src"])
    for el in soup.find_all(attrs={"data-verbatim": True}):
        del el["data-verbatim"]
    return soup


def compact(html):
    return re.sub(r">\s+<", "><", re.sub(r"\n+", "\n", html)).strip()


def sab_ranges(s):
    out = []
    for part in re.split(r",\s*", s or ""):
        m = re.match(r"^(\d+)(?:-(\d+))?$", part.strip())
        if m:
            a = int(m.group(1)); b = int(m.group(2) or a)
            out.append([a, b])
    return out


arts = []
for a in idx["articles"]:
    s = BeautifulSoup((ROOT / f"site/articles/{a['slug']}/index.html").read_text(), "html.parser")
    card = s.select_one(".compare-card")
    sides = []
    if card:
        fix_links(card)
        sides = [compact(side.decode_contents()) for side in card.select(".side-q")]
    prose = s.select_one(".prose")
    body = compact(fix_links(prose).decode_contents()) if prose else ""
    v = s.select_one(".verdict-text")
    arts.append({
        "s": a["slug"], "t": a["title"], "d": a["date"],
        "b": [book_i[b] for b in a["books"] if b in book_i],
        "r": a["bible_references"],
        "c": [cat_i[c] for c in a["categories"] if c in cat_i],
        "sab": a["sab_contradiction"] or "", "sr": sab_ranges(a["sab_contradiction"]),
        "w": a["word_count"], "n": len(sides),
        "v": v.get_text(" ", strip=True) if v else "",
        "u": a["source_url"], "sides": sides, "body": body,
    })

pages = {}
for p in idx["pages"]:
    s = BeautifulSoup((ROOT / f"site/pages/{p['slug']}/index.html").read_text(), "html.parser")
    prose = s.select_one(".prose")
    pages[p["slug"]] = {"t": p["title"], "body": compact(fix_links(prose).decode_contents()) if prose else "", "u": p["source_url"]}

# KJV verses + emblems from the site build, so the home pane reuses the owner-approved set verbatim.
sys.path.insert(0, str(ROOT / "scripts"))
src = (ROOT / "scripts/build_site.py").read_text()
ns = {}
block = src[src.index("EMBLEMS = {"):src.index("# Runs inline right after the verses")]
exec(block, ns)
verses = [{"ref": r, "text": t, "svg": ns["EMBLEMS"][i]} for r, t, i in ns["VERSES"]]

data = {
    "books": [{"n": b["name"], "t": "OT" if b["testament"].startswith("Old") else "NT", "g": b["group"]} for b in books],
    "cats": [{"n": c["name"], "g": c["group"]} for c in cats],
    "arts": arts, "pages": pages, "verses": verses,
    "site": idx["site"],
}
blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
tpl = (HERE / "template.html").read_text()
out = tpl.replace("/*__DATA__*/", blob)
dest = ROOT / "mockups-v3/05-index-tool.html"
dest.write_text(out)
print(dest, len(out.encode()) // 1024, "KB", len(arts), "articles")
