"""Build mockups-v3/06-bound-book.html: the archive set as one bound volume, paginated in the browser."""
import base64
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path("/home/chris/projects/BIBLE")
sys.path.insert(0, str(ROOT / "scripts"))
import build_site as B  # noqa: E402
from bs4 import BeautifulSoup  # noqa: E402

OUT = ROOT / "mockups-v3" / "06-bound-book.html"
TEMPLATE = Path(__file__).with_name("template06.html")

catalog = json.loads((B.CONTENT / "index.json").read_text(encoding="utf-8"))
articles, pages = B.load_docs(catalog)
for b in catalog["books"]:
    B.BOOK_TESTAMENT[b["name"]] = b["testament"]
renderer = B.Renderer(articles, pages, catalog["categories"])
for d in list(articles.values()) + list(pages.values()):
    B.prepare(d, renderer, "")

books_by_name = {b["name"]: b for b in catalog["books"]}
canon = {b["name"]: i for i, b in enumerate(catalog["books"])}
book_names = sorted(books_by_name, key=len, reverse=True)
cat_slug = {c["name"]: c["slug"] for c in catalog["categories"]}

IMG = {img.name: "data:image/png;base64," + base64.b64encode(img.read_bytes()).decode()
       for img in (B.CONTENT / "images").iterdir()}


def ref_book(ref):
    return next((b for b in book_names if ref == b or ref.startswith(b + " ")), None)


def first_book(a):
    return next((ref_book(r) for r in a["bible_references"] if ref_book(r)), a["books"][0] if a["books"] else None)


def part_of(a):
    cats = {cat_slug.get(c, c) for c in a["categories"]}
    s = a["slug"]
    if "sab-contradictions" in cats or s.startswith("sab-contradictions") or "islamic-contradictions" in cats \
            or "islamic" in s or "shabir" in s:
        return "series"
    if cats & B.BACKGROUND_CATS:
        return "background"
    if "moral-contradictions" in cats:
        return "moral"
    fb = first_book(a)
    if fb and books_by_name[fb]["testament"] == "Old Testament":
        return "ot"
    return "nt"


def series_key(a):
    s = a["slug"]
    nums = re.findall(r"\d+", s)
    group = 0 if s.startswith("sab-") else 1 if "islamic" in s else 2
    overview = 0 if "tested-and-falsified" in s else 1
    return (group, overview, int(nums[0]) if nums else 0, a["date"])


def canon_key(a):
    fb = first_book(a)
    return (canon.get(fb, 99), a["date"], a["slug"])


def rehref(fragment):
    if not fragment:
        return ""
    soup = BeautifulSoup(fragment, "html.parser")
    for a in soup.find_all("a", href=True):
        h = a["href"]
        m = re.match(r"^(articles|pages|categories)/([^/#]+)/index\.html(#.*)?$", h)
        if m:
            kind, slug = m.group(1), m.group(2)
            a["href"] = {"articles": f"#/a/{slug}", "pages": f"#/a/{slug}", "categories": "#/contents"}[kind]
        elif h.startswith("assets/images/"):
            a["href"] = IMG.get(Path(h).name, h)
        elif h.startswith("http"):
            a["rel"] = "noopener"
            a["target"] = "_blank"
    for img in soup.find_all("img", src=True):
        name = Path(img["src"]).name
        if name in IMG:
            img["src"] = IMG[name]
        img.attrs.pop("loading", None)
    for wrap in soup.select(".table-wrap"):
        wrap.attrs.pop("tabindex", None)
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
            label = lbl.decode_contents()
            lbl.decompose()
        out.append({"l": label, "h": side.decode_contents()})
    return out


docs = {}
for d in articles.values():
    a = d.entry
    docs[d.slug] = {
        "k": "a", "t": d.title, "dd": a["date_display"], "r": a["bible_references"],
        "rb": [ref_book(r) for r in a["bible_references"]], "b": a["books"],
        "n": a.get("sab_contradiction") or "", "sab": d.sab_url or "", "src": a["source_url"],
        "sides": sides_of(d), "body": rehref(d.html_body), "v": rehref(d.html_verdict),
    }
for d in pages.values():
    docs[d.slug] = {"k": "p", "t": d.title, "dd": d.meta.get("date_display") or "", "r": [], "rb": [], "b": [],
                    "n": "", "sab": "", "src": d.meta.get("source_url", ""), "sides": [],
                    "body": rehref(d.html_body), "v": ""}

grouped = {k: [] for k in ("ot", "nt", "moral", "series", "background")}
for d in articles.values():
    grouped[part_of(d.entry)].append(d.entry)
grouped["ot"].sort(key=canon_key)
grouped["nt"].sort(key=canon_key)
grouped["moral"].sort(key=lambda a: (a["date"], a["slug"]))
grouped["series"].sort(key=series_key)
grouped["background"].sort(key=lambda a: (a["date"], a["slug"]))

parts = [
    {"k": "intro", "title": "Introduction", "ch": ["about-me"]},
    {"k": "ot", "num": "One", "title": "Old Testament", "ch": [a["slug"] for a in grouped["ot"]]},
    {"k": "nt", "num": "Two", "title": "New Testament", "ch": [a["slug"] for a in grouped["nt"]]},
    {"k": "moral", "num": "Three", "title": "Moral questions", "ch": [a["slug"] for a in grouped["moral"]]},
    {"k": "series", "num": "Four", "title": "SAB and Islamic series", "ch": [a["slug"] for a in grouped["series"]]},
    {"k": "background", "num": "Five", "title": "Jesus’ stenographers", "sub": "Background articles",
     "ch": [a["slug"] for a in grouped["background"]] + ["book-jesus-stenographers", "book-jesuss-stenographers-new-edition"]},
]
back = ["contact"]

books_out = [{"n": b["name"], "t": b["testament"], "a": [s for s in b["article_slugs"] if s in articles]}
             for b in catalog["books"]]
verses = [{"ref": ref, "text": text, "svg": B.EMBLEMS[icon]} for ref, text, icon in B.VERSES]

data = {
    "site": catalog["site"], "notice": B.COPY_NOTICE, "wayback": B.WAYBACK,
    "parts": parts, "back": back, "docs": docs, "books": books_out, "verses": verses,
    "device": B.EMBLEMS["book"],
}
assert sum(len(p["ch"]) for p in parts) + len(back) == len(articles) + len(pages), "every document placed once"
payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
template = TEMPLATE.read_text(encoding="utf-8")
# Page counts are cached in the browser per version: the template sets the type, so it is part of the key.
version = hashlib.sha1((payload + template).encode()).hexdigest()[:10]
out = template.replace("__DATA__", payload).replace("__VERSION__", version)
OUT.write_text(out, encoding="utf-8")
print(f"wrote {OUT} ({len(out) / 1e6:.2f} MB)", {p["k"]: len(p["ch"]) for p in parts})
