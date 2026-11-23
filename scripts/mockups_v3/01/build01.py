#!/usr/bin/env python3
"""Generate mockups-v3/01-concordance.html: the archive as a scholarly concordance.

Reuses scripts/build_site.py for article rendering and passage extraction, then adds
the scripture index, cross-references and sidenotes. Run from the repo root.
"""
from __future__ import annotations

import html
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts"))
import build_site as bs  # noqa: E402
from bs4 import BeautifulSoup, NavigableString  # noqa: E402

OUT = ROOT / "mockups-v3" / "01-concordance.html"
TEMPLATE = Path(__file__).with_name("template01.html")
PFX = "@@/"

SBL = ["Gen", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1 Sam", "2 Sam", "1 Kgs", "2 Kgs", "1 Chr",
       "2 Chr", "Ezra", "Neh", "Esth", "Job", "Ps", "Prov", "Eccl", "Song", "Isa", "Jer", "Lam", "Ezek", "Dan",
       "Hos", "Joel", "Amos", "Obad", "Jonah", "Mic", "Nah", "Hab", "Zeph", "Hag", "Zech", "Mal", "Matt", "Mark",
       "Luke", "John", "Acts", "Rom", "1 Cor", "2 Cor", "Gal", "Eph", "Phil", "Col", "1 Thess", "2 Thess", "1 Tim",
       "2 Tim", "Titus", "Phlm", "Heb", "Jas", "1 Pet", "2 Pet", "1 John", "2 John", "3 John", "Jude", "Rev"]


def e(s) -> str:
    return html.escape(str(s), quote=True)


def fig(n: int) -> str:
    return f"{n:,}"


catalog = json.loads((bs.CONTENT / "index.json").read_text(encoding="utf-8"))
articles, pages = bs.load_docs(catalog)
renderer = bs.Renderer(articles, pages, catalog["categories"])
for doc in list(articles.values()) + list(pages.values()):
    bs.prepare(doc, renderer, PFX)

books = catalog["books"]
book_by_name = {b["name"]: b for b in books}
abbr = {b["name"]: SBL[i] for i, b in enumerate(books)}
book_names = sorted(book_by_name, key=len, reverse=True)

chrono = sorted(articles.values(), key=lambda d: (d.entry["date"], d.slug))
num = {d.slug: i + 1 for i, d in enumerate(chrono)}

REF = re.compile(r"^(\d+)(?::(\d+))?(?:\s*[-–]\s*(\d+)(?::(\d+))?)?")


def parse_ref(ref: str):
    """'2 Chronicles 35:20-24' -> (book, ch, v1, v2, display) ; v None means whole chapter."""
    b = next((x for x in book_names if ref == x or ref.startswith(x + " ")), None)
    if not b:
        return None
    rest = ref[len(b):].strip()
    m = REF.match(rest)
    if not m:
        return None
    ch = int(m.group(1))
    v1 = int(m.group(2)) if m.group(2) else None
    if m.group(4):  # cross-chapter range ch:v-ch2:v2
        v2 = 999
    elif m.group(3):
        v2 = int(m.group(3)) if v1 is not None else None
    else:
        v2 = v1
    return b, ch, v1, v2, rest


# ——— Scripture index ———————————————————————————————————————————————————————————
index: dict[str, dict[str, set]] = defaultdict(lambda: defaultdict(set))
fm_refs = defaultdict(list)  # book -> [(ch, v1, v2, slug)]
for d in articles.values():
    for r in d.entry["bible_references"]:
        p = parse_ref(r)
        if not p:
            continue
        b, ch, v1, v2, disp = p
        index[b][disp].add(d.slug)
        fm_refs[b].append((ch, v1, v2, d.slug))


def overlap_articles(b, ch, v1, v2, exclude):
    out = set()
    for c, a1, a2, slug in fm_refs.get(b, []):
        if slug == exclude or c != ch:
            continue
        if v1 is None or a1 is None or not (a2 < v1 or (v2 or v1) < a1):
            out.add(slug)
    return sorted(out, key=num.get)


def sort_key(disp):
    m = REF.match(disp)
    return (int(m.group(1)), int(m.group(2) or 0), int(m.group(3) or 0), disp)


def anchor(bslug, ch, v=None):
    return f"i-{bslug}-{ch}" + (f"-{v}" if v is not None else "")


def sec(n):
    return f'<span class="ss">§</span>{n}'


def art_link(slug, cls="sx"):
    return f'<a class="{cls}" href="#/n/{num[slug]}">{num[slug]}</a>'


index_html = []
book_meta = []
total_loci = 0
for i, b in enumerate(books):
    name, slug = b["name"], b["slug"]
    entries = index.get(name, {})
    loci = sorted(entries, key=sort_key)
    total_loci += len(loci)
    key_slugs = sorted(b["article_slugs"], key=num.get)
    book_meta.append({"name": name, "slug": slug, "abbr": abbr[name], "n": len(key_slugs), "loci": len(loci),
                      "t": "ot" if b["testament"].startswith("Old") else "nt"})
    head = (f'<header class="bk-head"><h2 class="bk-name" id="b-{slug}">{e(name)}</h2>'
            f'<p class="bk-count">{"<span>" + fig(len(key_slugs)) + "</span> article" + ("s" if len(key_slugs) != 1 else "") if key_slugs else ""}'
            f'{" · <span>" + fig(len(loci)) + "</span> passage" + ("s" if len(loci) != 1 else "") if loci else ""}</p></header>')
    if not key_slugs and not loci:
        index_html.append(
            f'<section class="bk empty" data-book="{slug}" data-abbr="{abbr[name]}">{head}'
            f'<p class="bk-none">Not cited in the archive. No article discusses {e(name)}.</p></section>')
        continue
    key = "".join(f'<li><a href="#/a/{s}"><span class="kn">{num[s]}</span> <span class="kt">{e(articles[s].title)}</span></a></li>'
                  for s in key_slugs)
    rows = []
    seen_anchor = set()
    last_ch = None
    for disp in loci:
        m = REF.match(disp)
        ch, v = int(m.group(1)), (int(m.group(2)) if m.group(2) else None)
        aid = anchor(slug, ch, v)
        attrs = ""
        if aid not in seen_anchor:
            seen_anchor.add(aid)
            attrs = f' id="{aid}"'
        if ch != last_ch and anchor(slug, ch) not in seen_anchor:
            seen_anchor.add(anchor(slug, ch))
            attrs += f' data-ch="{anchor(slug, ch)}"'
        cls = ' class="cs"' if ch != last_ch else ""
        last_ch = ch
        links = ", ".join(art_link(s) for s in sorted(entries[disp], key=num.get))
        rows.append(f'<li{attrs}{cls} data-r="{abbr[name]} {e(disp)}"><span class="loc">{e(disp)}</span> {links}</li>')
    index_html.append(
        f'<section class="bk" data-book="{slug}" data-abbr="{abbr[name]}">{head}'
        f'<div class="bk-loci"><h3 class="sub">Passages</h3><ol class="loci">{"".join(rows)}</ol></div>'
        f'<div class="bk-key"><h3 class="sub">Articles on {e(name)}, by number</h3><ol class="key">{key}</ol></div></section>')

# chapter-anchor fallback ids
for i, h in enumerate(index_html):
    index_html[i] = re.sub(r' data-ch="([^"]+)"', lambda m: f' data-cid="{m.group(1)}"', h)

thumbs = "".join(
    (f'<a class="tab {bm["t"]}" href="#/index/{bm["slug"]}" data-book="{bm["slug"]}" title="{e(bm["name"])}">{bm["abbr"]}</a>'
     if bm["n"] else f'<span class="tab {bm["t"]} nil" title="{e(bm["name"])}, not cited">{bm["abbr"]}</span>')
    for bm in book_meta)

# ——— Body processing: cross-reference links and sidenotes ——————————————————————————
ALIASES = {"Psalm": "Psalms", "Song of Songs": "Song of Solomon", "Revelations": "Revelation"}
for n in ("Samuel", "Kings", "Chronicles", "Corinthians", "Thessalonians", "Timothy", "Peter", "John"):
    for num_word, roman in (("1", "I"), ("2", "II"), ("3", "III")):
        if f"{num_word} {n}" in book_by_name:
            ALIASES[f"{roman} {n}"] = f"{num_word} {n}"
names_re = "|".join(re.escape(n) for n in sorted(list(book_by_name) + list(ALIASES), key=len, reverse=True))
BODY_REF = re.compile(rf"(?<![\w])({names_re})\s+(\d+)(?::(\d+)(?:\s?[-–]\s?(\d+))?)?(?![\d:])")


def link_internal(soup):
    for a in soup.find_all("a", href=True):
        h = a["href"]
        m = re.match(r"^@@/articles/([^/]+)/index\.html", h)
        if m:
            a["href"] = f"#/a/{m.group(1)}"
            continue
        m = re.match(r"^@@/pages/([^/]+)/index\.html", h)
        if m:
            a["href"] = f"#/p/{m.group(1)}"
            continue
        m = re.match(r"^@@/categories/([^/]+)/index\.html", h)
        if m:
            a["href"] = f"#/subjects/{m.group(1)}"
            continue
        if h.startswith("@@/"):
            a["href"] = "../site/" + h[3:]
    for img in soup.find_all("img", src=True):
        if img["src"].startswith("@@/"):
            img["src"] = "../site/" + img["src"][3:]


def mark_refs(soup, slug):
    """Wrap scripture references in links to the index; return ordered unique refs per string node."""
    found = []
    for s in list(soup.find_all(string=True)):
        if s.find_parent("a") or not BODY_REF.search(s):
            continue
        parts, pos = [], 0
        for m in BODY_REF.finditer(s):
            b = ALIASES.get(m.group(1), m.group(1))
            ch, v1 = int(m.group(2)), (int(m.group(3)) if m.group(3) else None)
            v2 = int(m.group(4)) if m.group(4) else v1
            bslug = book_by_name[b]["slug"]
            parts.append(NavigableString(s[pos:m.start()]))
            a = soup.new_tag("a", attrs={"class": "xr", "href": f"#/index/{bslug}/{ch}" + (f"/{v1}" if v1 else "")})
            a.string = m.group(0)
            key = (b, ch, v1, v2)
            a["data-k"] = f"{b}|{ch}|{v1 or ''}|{v2 or ''}"
            parts.append(a)
            found.append((a, key))
            pos = m.end()
        parts.append(NavigableString(s[pos:]))
        s.replace_with(*[p for p in parts if not (isinstance(p, NavigableString) and p == "")])
    return found


def ref_label(b, ch, v1, v2):
    t = f"{abbr[b]} {ch}"
    if v1:
        t += f":{v1}" + (f"–{v2}" if v2 and v2 != v1 else "")
    return t


def note_html(keys, slug):
    out = []
    for b, ch, v1, v2 in keys:
        others = overlap_articles(b, ch, v1, v2, slug)
        href = f"#/index/{book_by_name[b]['slug']}/{ch}" + (f"/{v1}" if v1 else "")
        line = f'<a class="sn-ref" href="{href}">{e(ref_label(b, ch, v1, v2))}</a>'
        if others:
            shown = others[:6]
            line += (' <span class="sn-also">also</span> <span class="ss">§§</span>' if len(others) > 1
                     else ' <span class="sn-also">also</span> <span class="ss">§</span>')
            line += ", ".join(art_link(s) for s in shown)
            if len(others) > 6:
                line += f' <span class="sn-more">+{len(others) - 6}</span>'
        out.append(f"<span class=\"sn-l\">{line}</span>")
    return "".join(out)


def process_body(doc):
    soup = BeautifulSoup(doc.html_body or "", "html.parser")
    link_internal(soup)
    outline = []
    # Leads: short ones become small-caps run-in heads, long ones italic block heads.
    for strong in soup.select("strong.lead"):
        txt = strong.get_text(" ", strip=True)
        p = strong.find_parent("p")
        if len(txt) <= 44:
            p["class"] = p.get("class", []) + ["runin"]
        else:
            p["class"] = p.get("class", []) + ["longlead"]
        hid = f"h{len(outline) + 1}"
        p["id"] = hid
        outline.append((hid, txt))
    for h in soup.find_all(re.compile(r"^h[2-4]$")):
        hid = f"h{len(outline) + 1}"
        h["id"] = hid
        outline.append((hid, h.get_text(" ", strip=True)))
    found = mark_refs(soup, doc.slug)
    # Group refs by top-level block, then insert one aside after each block.
    by_block = defaultdict(list)
    for a, key in found:
        top = a
        while top.parent is not None and top.parent.name not in (None, "[document]"):
            top = top.parent
        if key not in by_block[id(top)]:
            by_block[id(top)].append(key)
        by_block[id(top), "el"] = top
    for k in list(by_block):
        if isinstance(k, tuple):
            continue
        top = by_block[(k, "el")]
        aside = BeautifulSoup(f'<aside class="sn">{note_html(by_block[k], doc.slug)}</aside>', "html.parser")
        top.insert_after(aside)
    # SAB line moves to the margin as a note of its own.
    for p in soup.select("p.sab-line"):
        p.name = "aside"
        p["class"] = ["sn", "sab"]
    return str(soup), outline


def process_card(doc):
    if not doc.html_card:
        return ""
    soup = BeautifulSoup(doc.html_card, "html.parser")
    link_internal(soup)
    return str(soup)


def loci_apparatus(doc):
    out = []
    for r in doc.entry["bible_references"]:
        p = parse_ref(r)
        if not p:
            continue
        b, ch, v1, v2, disp = p
        others = overlap_articles(b, ch, v1, None if v1 is None else (v2 if v2 != 999 else 999), doc.slug)
        item = f'<a class="lc" href="#/index/{book_by_name[b]["slug"]}/{ch}' + (f'/{v1}' if v1 else '') + f'">{e(abbr[b])} {e(disp.replace("-", "–"))}</a>'
        if others:
            item += f'<span class="lc-x"> cf. ' + ", ".join(art_link(s) for s in others[:4]) + (f' +{len(others) - 4}' if len(others) > 4 else '') + '</span>'
        out.append(f"<li>{item}</li>")
    return "".join(out)


data = {}
for d in articles.values():
    body, outline = process_body(d)
    verdict = ""
    if d.html_verdict:
        vs = BeautifulSoup(d.html_verdict, "html.parser")
        link_internal(vs)
        verdict = str(vs)
    data[d.slug] = {
        "n": num[d.slug], "t": d.title, "d": d.entry["date_display"], "y": d.entry["date"][:4],
        "b": d.entry["books"], "c": d.entry["categories"], "sab": d.entry.get("sab_contradiction") or "",
        "su": d.sab_url or "", "src": d.entry["source_url"], "card": process_card(d), "body": body,
        "v": verdict, "o": outline, "loci": loci_apparatus(d), "w": d.entry["word_count"],
        "nside": len(d.passages),
    }
page_data = {}
for d in pages.values():
    body, outline = process_body(d)
    page_data[d.slug] = {"t": d.title, "body": body, "src": d.entry["source_url"], "d": d.entry.get("date_display", "")}

# ——— Register ————————————————————————————————————————————————————————————————————
reg = []
year = None
for d in chrono:
    y = d.entry["date"][:4]
    if y != year:
        reg.append(f'<li class="yr" aria-hidden="true">{y}</li>')
        year = y
    refs = d.entry["bible_references"]
    first = ""
    if refs:
        p = parse_ref(refs[0])
        first = f"{abbr[p[0]]} {p[4].replace('-', '–')}" if p else ""
        if len(refs) > 1:
            first += f" <span class='more'>+{len(refs) - 1}</span>"
    sab = f'<span class="rg-sab"><span class="sc">sab</span> {e(d.entry["sab_contradiction"])}</span>' if d.entry.get("sab_contradiction") else ""
    reg.append(f'<li class="rg" data-q="{e((d.title + " " + " ".join(refs)).lower())}" data-y="{y}">'
               f'<a href="#/a/{d.slug}"><span class="rg-n">{num[d.slug]}</span><span class="rg-t">{e(d.title)}</span></a>'
               f'<span class="rg-m"><span class="rg-l">{first}</span>{sab}</span></li>')

# ——— Subjects ————————————————————————————————————————————————————————————————————
subj = []
for c in sorted(catalog["categories"], key=lambda c: c["name"].lower().strip("‘’")):
    items = sorted(c["article_slugs"], key=lambda s: num.get(s, 9999))
    lis = "".join(
        f'<li><a href="#/a/{s}"><span class="kn">{num[s]}</span> <span class="kt">{e(articles[s].title)}</span></a></li>'
        if s in articles else
        f'<li><a href="#/p/{s}"><span class="kn">—</span> <span class="kt">{e(pages[s].title)}</span></a></li>'
        for s in items if s in articles or s in pages)
    subj.append(f'<section class="subj" id="s-{c["slug"]}"><h2 class="subj-h">{e(c["name"])} <span class="subj-c">{len(items)}</span></h2><ol class="key">{lis}</ol></section>')
categorised = sum(1 for d in articles.values() if d.entry["categories"])

# ——— Home ————————————————————————————————————————————————————————————————————————
def conspectus(t):
    rows = []
    for bm in book_meta:
        if bm["t"] != t:
            continue
        if bm["n"]:
            rows.append(f'<li><a href="#/index/{bm["slug"]}"><span class="cn">{e(bm["name"])}</span><span class="dots"></span><span class="cc">{bm["n"]}</span></a></li>')
        else:
            rows.append(f'<li class="nil"><span class="cn">{e(bm["name"])}</span><span class="dots"></span><span class="cc">—</span></li>')
    return "".join(rows)


featured = "".join(
    f'<li><a href="#/a/{s}"><span class="kn">{num[s]}</span> <span class="kt">{e(articles[s].title)}</span></a>'
    f'<span class="fl">{e(", ".join(abbr[parse_ref(r)[0]] + " " + parse_ref(r)[4].replace("-", "–") for r in articles[s].entry["bible_references"][:2]))}</span></li>'
    for s in bs.FEATURED)

verses = json.dumps([[ref, text, bs.EMBLEMS[icon]] for ref, text, icon in bs.VERSES], ensure_ascii=False)
pages_list = "".join(f'<li><a href="#/p/{p["slug"]}">{e(p["title"])}</a></li>' for p in catalog["pages"])

payload = {
    "articles": data, "pages": page_data, "books": book_meta,
    "chrono": [d.slug for d in chrono],
}

tpl = TEMPLATE.read_text(encoding="utf-8")
repl = {
    "{{INDEX}}": "".join(index_html),
    "{{THUMBS}}": thumbs,
    "{{REGISTER}}": "".join(reg),
    "{{SUBJECTS}}": "".join(subj),
    "{{OT}}": conspectus("ot"),
    "{{NT}}": conspectus("nt"),
    "{{FEATURED}}": featured,
    "{{PAGES}}": pages_list,
    "{{N_ART}}": str(len(articles)),
    "{{N_LOCI}}": fig(total_loci),
    "{{N_BOOKS_CITED}}": str(sum(1 for bm in book_meta if bm["n"])),
    "{{N_CAT}}": str(len(catalog["categories"])),
    "{{N_CATEGORISED}}": str(categorised),
    "{{VERSES}}": verses.replace("</", "<\\/"),
    "{{DATA}}": json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/"),
}
for k, v in repl.items():
    tpl = tpl.replace(k, v)
OUT.write_text(tpl, encoding="utf-8")
print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB): {len(articles)} articles, {total_loci} loci")
