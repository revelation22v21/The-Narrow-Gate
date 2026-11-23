"""Build mockups-v3/02-editorial.html from content/ using the site's own extraction."""
import base64
import html
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts"))
import build_site as B  # noqa: E402
from bs4 import BeautifulSoup  # noqa: E402

OUT = ROOT / "mockups-v3" / "02-editorial.html"
TEMPLATE = Path(__file__).with_name("template02.html")

catalog = json.loads((B.CONTENT / "index.json").read_text(encoding="utf-8"))
articles, pages = B.load_docs(catalog)
for b in catalog["books"]:
    B.BOOK_TESTAMENT[b["name"]] = b["testament"]
renderer = B.Renderer(articles, pages, catalog["categories"])
for d in list(articles.values()) + list(pages.values()):
    B.prepare(d, renderer, "")

books_by_name = {b["name"]: b for b in catalog["books"]}
book_names = sorted(books_by_name, key=len, reverse=True)
cat_slug = {c["name"]: c["slug"] for c in catalog["categories"]}


def ref_book(ref):
    return next((b for b in book_names if ref == b or ref.startswith(b + " ")), None)


def dept_of(a):
    cats = {cat_slug.get(c, c) for c in a["categories"]}
    s = a["slug"]
    if "sab-contradictions" in cats or s.startswith("sab-contradictions"):
        return "sab"
    if "islamic-contradictions" in cats or "islamic" in s or "shabir" in s:
        return "islamic"
    if cats & B.BACKGROUND_CATS:
        return "background"
    if "moral-contradictions" in cats:
        return "moral"
    first = next((ref_book(r) for r in a["bible_references"] if ref_book(r)), a["books"][0] if a["books"] else None)
    if first in B.GOSPELS:
        return "gospels"
    if first and books_by_name[first]["testament"] == "Old Testament":
        return "ot"
    return "letters"


def first_book(a):
    return next((ref_book(r) for r in a["bible_references"] if ref_book(r)), a["books"][0] if a["books"] else None)


# Category pages map to the department most of their articles landed in.
cat_dept = {}
for c in catalog["categories"]:
    ds = Counter(dept_of(articles[s].entry) for s in c["article_slugs"] if s in articles)
    cat_dept[c["slug"]] = ds.most_common(1)[0][0] if ds else "ot"

IMG = {}
for img in (B.CONTENT / "images").iterdir():
    IMG[img.name] = "data:image/png;base64," + base64.b64encode(img.read_bytes()).decode()


def rehref(fragment):
    if not fragment:
        return ""
    soup = BeautifulSoup(fragment, "html.parser")
    for a in soup.find_all("a", href=True):
        h = a["href"]
        m = re.match(r"^(articles|pages|categories)/([^/#]+)/index\.html(#.*)?$", h)
        if m:
            kind, slug = m.group(1), m.group(2)
            a["href"] = {"articles": f"#/a/{slug}", "pages": f"#/p/{slug}",
                         "categories": f"#/dept/{cat_dept.get(slug, 'ot')}"}[kind]
        elif h.startswith("assets/images/"):
            a["href"] = IMG.get(Path(h).name, h)
        elif h.startswith("http"):
            a["rel"] = "noopener"
    for img in soup.find_all("img", src=True):
        name = Path(img["src"]).name
        if name in IMG:
            img["src"] = IMG[name]
    # Bold lead + line break opens a section: split it so the lead can hang in the margin.
    for p in soup.find_all("p", class_="has-lead"):
        br = p.find("br", class_="lead-br")
        if not br:
            continue
        span = soup.new_tag("span", attrs={"class": "ltext"})
        for sib in list(br.next_siblings):
            span.append(sib.extract())
        br.decompose()
        p.append(span)
    return str(soup)


def sides_of(doc):
    if not doc.html_card:
        return []
    soup = BeautifulSoup(rehref(doc.html_card), "html.parser")
    out = []
    for side in soup.select(".side-q"):
        lbl = side.find("p", class_="lbl")
        label = ""
        if lbl:
            label = lbl.get_text(" ", strip=True)
            lbl.decompose()
        out.append({"l": label, "h": side.decode_contents()})
    return out


chrono = sorted(articles.values(), key=lambda d: (d.entry["date"], d.slug))
arts = []
for d in chrono:
    a = d.entry
    arts.append({
        "s": d.slug, "t": d.title, "d": a["date"], "dd": a["date_display"], "y": int(a["date"][:4]),
        "k": dept_of(a), "fb": first_book(a), "b": a["books"], "r": a["bible_references"],
        "rb": [ref_book(r) for r in a["bible_references"]],
        "n": a.get("sab_contradiction") or "", "w": a["word_count"], "ex": a.get("excerpt", ""),
        "sides": sides_of(d), "body": rehref(d.html_body), "v": rehref(d.html_verdict),
        "sab": d.sab_url or "", "src": a["source_url"],
    })

pages_out = [{"s": d.slug, "t": d.title, "dd": d.meta.get("date_display") or "", "body": rehref(d.html_body)}
             for d in pages.values()]

books_out = [{"n": b["name"], "s": b["slug"], "t": b["testament"], "g": b["group"],
              "a": [s for s in b["article_slugs"] if s in articles]} for b in catalog["books"]]

verses = []
for ref, text, icon in B.VERSES:
    verses.append({"ref": ref, "text": text, "svg": B.EMBLEMS[icon]})

data = {
    "site": catalog["site"], "notice": B.COPY_NOTICE, "wayback": B.WAYBACK,
    "arts": arts, "pages": pages_out, "books": books_out, "verses": verses,
    "featured": B.FEATURED,
}
payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
out = TEMPLATE.read_text(encoding="utf-8").replace("__DATA__", payload)
OUT.write_text(out, encoding="utf-8")
print(f"wrote {OUT} ({len(out) / 1e6:.2f} MB)", Counter(a["k"] for a in arts))
