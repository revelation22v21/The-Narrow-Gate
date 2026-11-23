#!/usr/bin/env python3
"""Build the data blob for mockups-v3/03-verse-first.html from content/ via scripts/build_site.py.

Usage: python3 gen.py <repo root> <template.html> <out.html>
The template holds the literal token __DATA__ where the JSON goes.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(ROOT / "scripts"))
import build_site as bs  # noqa: E402

CHAPTERS = [50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31, 12, 8, 66, 52, 5, 48, 12, 14,
            3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4, 28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5,
            1, 1, 1, 22]
SHELF = {"Pentateuch": "Law", "History": "History", "Wisdom": "Wisdom", "Major Prophets": "Prophets",
         "Minor Prophets": "Prophets", "Gospels": "Gospels", "Acts": "Acts", "Pauline Epistles": "Letters",
         "General Epistles": "Letters", "Prophecy": "Revelation"}
ROUNDUP_CATS = {"SAB Contradictions", "Islamic Contradictions"}
REF = re.compile(r"^(.+?) (\d+)(?::(\d+)(?:[-–](?:(\d+):)?(\d+))?)?$")
PREFIX = "@@/"
WB = "https://web.archive.org/web/2026/"
OLD = "https://www.contradictingbiblecontradictions.com/"


def links(html: str) -> str:
    html = re.sub(r'@@/articles/([^/"#]+)/index\.html(#[^"]*)?', r"#a/\1", html)
    html = re.sub(r'@@/pages/([^/"#]+)/index\.html(#[^"]*)?', r"#p/\1", html)
    html = re.sub(r'@@/categories/([^/"#]+)/index\.html', lambda m: f"{WB}{OLD}category/{m.group(1)}/", html)
    html = html.replace('@@/assets/images/', '../site/assets/images/')
    html = html.replace(' data-verbatim=""', "").replace(" data-verbatim", "")
    return html


def parse_ref(r: str):
    m = REF.match(r)
    if not m:
        return None
    book, c1, v1, c2, v2 = m.groups()
    return book, int(c1), int(v1) if v1 else None, int(c2) if c2 else None


def norm_side_ref(text: str) -> str:
    t = re.sub(r"<[^>]+>", "", text).strip().strip("()").strip()
    return t


def ref_key(text, by_len):
    t = re.sub(r"\bPsalm\b", "Psalms", norm_side_ref(text))
    for n in by_len:
        m = re.search(r"(?<![\w])" + re.escape(n) + r"\s+(\d+):(\d+)", t)
        if m:
            return f"{n} {m.group(1)}:{m.group(2)}"
    return None


def main() -> None:
    catalog = json.loads((ROOT / "content/index.json").read_text())
    for b in catalog["books"]:
        bs.BOOK_TESTAMENT[b["name"]] = b["testament"]
    articles, pages = bs.load_docs(catalog)
    renderer = bs.Renderer(articles, pages, catalog["categories"])
    for d in list(articles.values()) + list(pages.values()):
        bs.prepare(d, renderer, PREFIX)

    names = [b["name"] for b in catalog["books"]]
    bidx = {n: i for i, n in enumerate(names)}
    by_len = sorted(names, key=len, reverse=True)
    chrono = sorted(articles.values(), key=lambda d: (d.entry["date"], d.slug))

    arts = []
    for d in chrono:
        e = d.entry
        sides = []
        for s in d.passages and re.findall(r'<div class="side-q side-[a-d]">(.*?)</div>', d.html_card, re.S) or []:
            lbl = re.search(r'<p class="lbl">(.*?)</p>', s, re.S)
            toks = re.findall(r'(<blockquote>.*?</blockquote>)|<p class="ref">(.*?)</p>', s, re.S)
            parts, used = [], set()
            for i, (bq, _) in enumerate(toks):
                if not bq:
                    continue
                ref = None
                if i + 1 < len(toks) and toks[i + 1][1] and i + 1 not in used:
                    ref = i + 1
                elif i > 0 and toks[i - 1][1] and i - 1 not in used:
                    ref = i - 1
                if ref is not None:
                    used.add(ref)
                rtxt = toks[ref][1] if ref is not None else ""
                parts.append({"q": links(bq), "r": links(re.sub(r"</?strong>", "", rtxt)), "k": ref_key(rtxt, by_len)})
            for i, (_, r) in enumerate(toks):
                if r and i not in used:
                    parts.append({"q": "", "r": links(re.sub(r"</?strong>", "", r)), "k": ref_key(r, by_len)})
            sides.append({"l": links(re.sub(r"</?strong>", "", lbl.group(1))) if lbl else "", "p": parts,
                          "k": next((x["k"] for x in parts if x["k"]), None)})
        arts.append({
            "s": d.slug, "t": d.title, "d": e.get("date_display") or "", "y": (e.get("date") or "")[:4],
            "sab": e.get("sab_contradiction") or "", "refs": e["bible_references"], "w": e.get("word_count", 0),
            "ru": bool(set(e["categories"]) & ROUNDUP_CATS) or len(e["bible_references"]) > 30,
            "sides": sides, "body": links(d.html_body), "v": links(d.html_verdict), "sabu": d.sab_url or "",
            "src": e.get("source_url") or "",
        })
    aidx = {a["s"]: i for i, a in enumerate(arts)}

    # chapter -> verse -> article indices
    heat = [dict() for _ in names]
    for i, a in enumerate(arts):
        for r in a["refs"]:
            p = parse_ref(r)
            if not p or p[0] not in bidx:
                continue
            b, c1, v1, c2 = p
            for c, v in ((c1, v1),) + (((c2, 1),) if c2 and c2 != c1 else ()):
                if c > CHAPTERS[bidx[b]]:
                    continue
                ch = heat[bidx[b]].setdefault(str(c), {})
                lst = ch.setdefault(str(v or 0), [])
                if i not in lst:
                    lst.append(i)

    emblems = json.loads((Path(__file__).resolve().parent / "book_emblems.json").read_text())
    books = []
    for i, b in enumerate(catalog["books"]):
        books.append({"n": b["name"], "s": b["slug"], "g": SHELF[b["group"]], "t": "OT" if b["testament"] == "Old Testament" else "NT",
                      "ch": CHAPTERS[i], "c": b["article_count"], "h": heat[i], "e": emblems[b["slug"]]["svg"]})

    pg = {s: {"t": d.title, "body": links(d.html_body)} for s, d in pages.items()}
    verses = [{"r": r, "t": t.replace('<span class="lord">Lord</span>', '<span class="lord">Lord</span>'), "e": bs.EMBLEMS[ic]}
              for r, t, ic in bs.VERSES]
    data = {"books": books, "arts": arts, "pages": pg, "verses": verses,
            "notice": bs.COPY_NOTICE, "total_refs": sum(len(a["refs"]) for a in arts)}
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    tpl = Path(sys.argv[2]).read_text()
    Path(sys.argv[3]).write_text(tpl.replace("__DATA__", blob))
    print(f"articles {len(arts)} refs {data['total_refs']} bytes {len(blob)}")


if __name__ == "__main__":
    main()
