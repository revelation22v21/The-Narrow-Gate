#!/usr/bin/env python3
"""Generate the static site in site/ from content/.

Every page uses relative links so site/ works from file:// and from
https://contradictingbiblecontradictions.org/. The author's text is rendered with the
same markdown-it configuration verify_content.py uses, and only ever wrapped or
re-tagged, never edited: regions holding his words carry a data-verbatim attribute
so verify_site.py can compare them with the Markdown character for character.
"""

from __future__ import annotations

import html
import json
import math
import re
import shutil
import struct
import sys
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import quote

import yaml
from bs4 import BeautifulSoup
from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
SITE = ROOT / "site" / "bible"
ASSET_SRC = Path(__file__).resolve().parent / "site_assets"
SITE_URL = "https://thenarrowgate.io/bible"
OLD_HOST = "www.contradictingbiblecontradictions.com"
WAYBACK = "https://web.archive.org/web/2026/"
AUTHOR = "B.J.E. (Ben) Van Noort"
COPY_NOTICE = "Free copying permitted, announcing source prescribed. (Name of the site or the author)"
FONTS_URL = (
    "https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400;1,700"
    "&family=EB+Garamond:ital,wght@0,400..700;1,400..700"
    "&family=Inter:wght@400;500;600&display=swap"
)

MD = MarkdownIt("commonmark", {"html": True}).enable("table")
FRONTMATTER = re.compile(r"^---\n(.*?\n)---\n\n?(.*)$", re.S)
VERDICT = re.compile(r"^No (?:Bible )?Contradic\w*(?: at all)?\.?$", re.I)
GOSPELS = {"Matthew", "Mark", "Luke", "John"}
BACKGROUND_CATS = {
    "background-articles", "background-articles-more", "documentation-nt", "documentation-ot",
    "documentation-forms", "jesus-stenographers-1", "jesus-stenographers-2", "jesus-stenographers-3",
    "the-langugage-of-jesus", "stenography-in-the-roman-empire", "the-rules-of-jesus-stenographers",
    "writing-discussions",
}
FILTERS = [
    ("all", "All"),
    ("gospels", "Gospels"),
    ("ot", "Old Testament"),
    ("moral", "Moral"),
    ("sab", "SAB series"),
    ("islamic", "Islamic series"),
    ("background", "Background"),
]
FEATURED = [
    "how-did-king-josiah-die",
    "at-what-time-was-jesus-crucified",
    "who-tempted-david-to-number-israel",
    "who-killed-saul",
    "7000-or-1700-horsemen",
    "did-jesus-preach-his-first-sermon-on-a-mountain-or-a-plain",
]
THEMES = [("dark", "Dark"), ("parchment", "Parchment")]
SAB_ROUNDUP = re.compile(r"^sab-contradictions-(\d+)-(\d+)-fully-rejected$")


# ——— Loading ———————————————————————————————————————————————————————————————

@dataclass
class Doc:
    slug: str
    kind: str  # "article" | "page"
    meta: dict
    body: str
    entry: dict
    passages: list = field(default_factory=list)  # list of sides, each a list of source paragraphs
    html_card: str = ""
    html_body: str = ""
    html_verdict: str = ""
    sab_url: str | None = None

    @property
    def title(self) -> str:
        return self.meta["title"]


def load_docs(catalog: dict) -> tuple[dict[str, Doc], dict[str, Doc]]:
    out = {}
    for kind, entries in (("article", catalog["articles"]), ("page", catalog["pages"])):
        docs = {}
        for entry in entries:
            text = (CONTENT / entry["file"]).read_text(encoding="utf-8")
            m = FRONTMATTER.match(text)
            if not m:
                raise SystemExit(f"{entry['file']}: missing frontmatter")
            docs[entry["slug"]] = Doc(entry["slug"], kind, yaml.safe_load(m.group(1)), m.group(2), entry)
        out[kind] = docs
    return out["article"], out["page"]


# ——— Side-by-side passage detection ————————————————————————————————————————————

BOLD_LINE = re.compile(r"^\*\*(?!\*)(.+?)\*\*$")
ITALIC_LINE = re.compile(r"^\*{1,3}(?=\S)(.*\S)\*[.,;:]?$")
BOLD_CITED = re.compile(r"^\*\*[^*]+\*\*[\s\w.,()\-–]*$")
SHORT_NOTE = re.compile(r"^\([^()*]{1,40}\)$")
LABEL_NOTE = re.compile(r"^\*\*(?!\*)([^*]+)\*\*\s*\([^()*]{1,30}\)$")
PLAIN_VERSE = re.compile(r"^\d+\s+[^*\d]")
ITALIC_CITED = re.compile(r"^(\*(?!\*).*\S\*[.,;:]?)\s*(\([^()]*\d+:\d+[^()]*\))$")
VERSE_REF = re.compile(r"\d+:\d+")


def _line(raw: str) -> str:
    return raw[:-1].rstrip() if raw.endswith("\\") else raw.rstrip()


def _is_citation(line: str) -> bool:
    if len(line) > 90 or not VERSE_REF.search(line):
        return False
    if BOLD_LINE.match(line) or BOLD_CITED.match(line):
        return True
    plain = line.strip("()")
    return "*" not in line and not re.search(r"[.!?]\s+[A-Z]", plain)


def classify_line(line: str) -> str:
    """Q = scripture quote, C = citation, QC = quote with trailing (citation), L = bold label."""
    if ITALIC_CITED.match(line):
        return "QC"
    if ITALIC_LINE.match(line) and not BOLD_LINE.match(line):
        return "Q"
    if _is_citation(line) or SHORT_NOTE.match(line):
        return "C"
    m = BOLD_LINE.match(line) or LABEL_NOTE.match(line)
    if m and len(m.group(1)) <= 70 and not m.group(1).upper().startswith("SAB"):
        return "L"
    if PLAIN_VERSE.match(line) and "*" not in line and not VERSE_REF.search(line):
        return "Q"
    return "?"


def passage_shape(lines: list[str]) -> str | None:
    """'labelled' / 'continuation' when a paragraph is a scripture passage block, else None."""
    kinds = [classify_line(_line(l)) for l in lines]
    labelled = kinds[0] == "L" and len(kinds) > 1
    rest = kinds[1:] if labelled else kinds
    if not rest or "?" in rest or "L" in rest:
        return None
    if not any(k in ("Q", "QC") for k in rest):
        return None
    if rest[0] == "C":  # a citation before any quote reads as prose, not a passage
        return None
    return "labelled" if labelled else "continuation"


def top_blocks(src: str) -> list[dict]:
    blocks = []
    for tok in MD.parse(src):
        if tok.level == 0 and tok.nesting in (0, 1) and tok.map:
            blocks.append({"type": tok.type, "start": tok.map[0], "end": tok.map[1], "tag": tok.tag})
    return blocks


def block_text(src_lines: list[str], b: dict) -> list[str]:
    return src_lines[b["start"]:b["end"]]


def _is_sab_line(lines: list[str]) -> bool:
    first = lines[0].lstrip("[*")
    return first.lower().startswith("sab contradiction")


def detect_passages(src: str) -> tuple[list[list[list[str]]], int]:
    """Return (sides, index of first block after the passages) or ([], 0).

    Sides come only from 2–4 passage paragraphs at the very top, each a short bold
    label (or, when no paragraph has one, a bare quote + citation), followed by the
    SAB line, a heading, or a bold-headed section.
    """
    lines = src.split("\n")
    blocks = top_blocks(src)
    sides: list[list[list[str]]] = []
    shapes = []
    i = 0
    while i < len(blocks) and blocks[i]["type"] == "paragraph_open":
        para = block_text(lines, blocks[i])
        shape = passage_shape(para)
        if shape is None:
            break
        shapes.append(shape)
        if shape == "labelled" or not sides:
            sides.append([para])
        else:
            sides[-1].append(para)
        i += 1
    if not shapes:
        return [], 0
    if shapes[0] == "continuation":
        # Unlabelled openings: every paragraph must be its own side ending in a citation.
        if "labelled" in shapes:
            return [], 0
        sides = [[p] for side in sides for p in side]
        if not 2 <= len(sides) <= 4:
            return [], 0
        if not all(classify_line(_line(side[0][-1])) in ("C", "QC") for side in sides):
            return [], 0
    if not 2 <= len(sides) <= 4:
        return [], 0
    if i >= len(blocks):
        return [], 0

    def opens_analysis(b: dict) -> bool:
        if b["type"] in ("heading_open", "hr"):
            return True
        if b["type"] != "paragraph_open":
            return False
        para = block_text(lines, b)
        return _is_sab_line(para) or bool(BOLD_LINE.match(_line(para[0])))

    nxt = blocks[i]
    if opens_analysis(nxt):
        return sides, i
    # One short remark paragraph, e.g. "(Remark: we follow the KJV …)", may sit before the SAB line.
    remark = block_text(lines, nxt)
    if (nxt["type"] == "paragraph_open" and len(remark) == 1 and remark[0].startswith("(")
            and i + 1 < len(blocks) and opens_analysis(blocks[i + 1])):
        return sides, i
    return [], 0


def render_inline(text: str) -> str:
    return MD.renderInline(text)


def render_side(side: list[list[str]], idx: int) -> str:
    letter = "abcd"[idx]
    parts = [f'<div class="side-q side-{letter}">']
    for p_i, para in enumerate(side):
        lines = [_line(l) for l in para]
        if p_i == 0 and classify_line(lines[0]) == "L":
            parts.append(f'<p class="lbl">{render_inline(lines[0])}</p>')
            lines = lines[1:]
        quote: list[str] = []

        def flush():
            if quote:
                parts.append(f'<blockquote><p>{"<br>".join(quote)}</p></blockquote>')
                quote.clear()

        for line in lines:
            kind = classify_line(line)
            if kind == "QC":
                q, ref = ITALIC_CITED.match(line).groups()
                quote.append(render_inline(q))
                flush()
                parts.append(f'<p class="ref">{render_inline(ref)}</p>')
            elif kind == "Q":
                quote.append(render_inline(line))
            else:
                flush()
                parts.append(f'<p class="ref">{render_inline(line)}</p>')
        flush()
    parts.append("</div>")
    return "".join(parts)


# ——— HTML post-processing ——————————————————————————————————————————————————————

def rewrite_href(href: str, prefix: str, slugs: set[str], page_slugs: set[str], cat_slugs: set[str]) -> str:
    m = re.match(r"^\.\./(articles|pages)/([^/#]+)\.md(#.*)?$", href)
    if m:
        return f"{prefix}{m.group(1)}/{m.group(2)}/index.html{m.group(3) or ''}"
    m = re.match(r"^\.\./images/(.+)$", href)
    if m:
        return f"{prefix}assets/images/{m.group(1)}"
    m = re.match(r"^https?://(?:www\.)?contradictingbiblecontradictions\.com(/.*)?$", href)
    if m:
        path = m.group(1) or "/"
        parts = [p for p in path.split("?")[0].split("/") if p]
        if len(parts) == 1 and parts[0] in slugs and "?" not in path:
            return f"{prefix}articles/{parts[0]}/index.html"
        if len(parts) == 1 and parts[0] in page_slugs and "?" not in path:
            return f"{prefix}pages/{parts[0]}/index.html"
        if len(parts) == 2 and parts[0] == "category" and parts[1] in cat_slugs:
            return f"{prefix}categories/{parts[1]}/index.html"
        return WAYBACK + href
    return href


def png_size(path: Path) -> tuple[int, int] | None:
    data = path.read_bytes()[:24]
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", data[16:24])


class Renderer:
    def __init__(self, articles, pages, categories):
        self.slugs = set(articles)
        self.page_slugs = set(pages)
        self.cat_slugs = {c["slug"] for c in categories}

    def fragment(self, md_src: str, prefix: str, shift_headings: bool = True) -> str:
        soup = BeautifulSoup(MD.render(md_src), "html.parser")
        for a in soup.find_all("a", href=True):
            a["href"] = rewrite_href(a["href"], prefix, self.slugs, self.page_slugs, self.cat_slugs)
            if a["href"].startswith("http"):
                a["rel"] = "noopener"
        for img in soup.find_all("img", src=True):
            img["src"] = rewrite_href(img["src"], prefix, self.slugs, self.page_slugs, self.cat_slugs)
            img["loading"] = "lazy"
            img["decoding"] = "async"
            local = SITE / img["src"].replace(prefix, "", 1)
            src_img = CONTENT / "images" / Path(img["src"]).name
            size = png_size(src_img) if src_img.exists() else None
            if size and not local.suffix == ".svg":
                img["width"], img["height"] = str(size[0]), str(size[1])
        if shift_headings:
            # Body headings start at ### under the page <h1>; lift them so the outline has no gaps.
            levels = sorted({int(h.name[1]) for h in soup.find_all(re.compile(r"^h[1-6]$"))})
            if levels and levels[0] > 2:
                delta = levels[0] - 2
                for h in soup.find_all(re.compile(r"^h[1-6]$")):
                    h.name = f"h{int(h.name[1]) - delta}"
        for p in soup.find_all("p", recursive=False):
            first = next((c for c in p.children if not (isinstance(c, str) and not c.strip())), None)
            if getattr(first, "name", None) == "strong":
                sib = first.next_sibling
                if getattr(sib, "name", None) == "br" or (isinstance(sib, str) and sib == "\n" and getattr(sib.next_sibling, "name", None) == "br"):
                    br = sib if getattr(sib, "name", None) == "br" else sib.next_sibling
                    p["class"] = p.get("class", []) + ["has-lead"]
                    first["class"] = ["lead"]
                    br["class"] = ["lead-br"]
            text = p.get_text().strip()
            if text.lower().startswith("sab contradiction") and len(text) < 60:
                p["class"] = p.get("class", []) + ["sab-line"]
        for table in soup.find_all("table"):
            wrap = soup.new_tag("div", attrs={"class": "table-wrap", "tabindex": "0", "role": "region", "aria-label": "Table"})
            table.wrap(wrap)
        return str(soup)


def prepare(doc: Doc, renderer: Renderer, prefix: str) -> None:
    src = doc.body
    lines = src.split("\n")
    blocks = top_blocks(src)
    start = 0
    if doc.kind == "article":
        sides, after = detect_passages(src)
        if sides:
            doc.passages = sides
            n = len(sides)
            card = "".join(render_side(s, i) for i, s in enumerate(sides))
            soup = BeautifulSoup(card, "html.parser")
            for a in soup.find_all("a", href=True):
                a["href"] = rewrite_href(a["href"], prefix, renderer.slugs, renderer.page_slugs, renderer.cat_slugs)
            doc.html_card = f'<div class="compare-card n{n}" data-verbatim>{soup}</div>'
            start = blocks[after]["start"]
    end = len(lines)
    if blocks:
        last = blocks[-1]
        last_lines = block_text(lines, last)
        text = " ".join(last_lines).strip()
        inner = re.sub(r"^#{1,6}\s+", "", text).strip()
        bare = inner[2:-2] if inner.startswith("**") and inner.endswith("**") and inner.count("**") == 2 else inner
        is_block = last["type"] in ("paragraph_open", "heading_open") and len(last_lines) == 1
        if is_block and VERDICT.match(bare) and (bare != inner or last["type"] == "heading_open") and last["start"] >= start:
            doc.html_verdict = renderer.fragment("\n".join(last_lines), prefix, shift_headings=False)
            # Keep the original element but present it as a quiet paragraph inside the callout.
            vsoup = BeautifulSoup(doc.html_verdict, "html.parser")
            el = vsoup.find(re.compile(r"^(p|h[1-6])$"))
            el.name = "p"
            el["class"] = ["verdict-text"]
            doc.html_verdict = str(vsoup)
            end = last["start"]
    body_src = "\n".join(lines[start:end])
    doc.html_body = renderer.fragment(body_src, prefix) if body_src.strip() else ""
    m = re.search(r"\[\*\*SAB Contradiction[^\]]*\*\*\]\((https?://[^)]+)\)", src)
    doc.sab_url = m.group(1) if m else None


# ——— Templates ————————————————————————————————————————————————————————————————

def e(s) -> str:
    return html.escape(str(s), quote=True)


# Home-page verses (KJV, public domain), one shown at random per visit, each with a line-drawn emblem.
# Inner SVG markup for a 48x48 viewBox, stroked in currentColor.
EMBLEMS = {
    "lamp": '<path d="M7 30q0 6 13 6h8q8 0 14-8h-8q-4-2-10-2-13 0-17 4z"/><path d="M8 29q-5-2-3-6 2-3 5 0"/><path d="M19 36l-2 4h14l-2-4"/>'
            '<path d="M41 25c-2-3-1-7 1-11 2 4 3 8-1 11z"/>',
    "candle": '<rect x="19" y="22" width="10" height="19" rx="1"/><path d="M15 41h18M24 22v-3"/>'
              '<path d="M24 18c-3-3-2-7 0-11 2 4 3 8 0 11z"/><path d="M13 12l3 2M35 12l-3 2"/>',
    "flower": '<path d="M17 11c0 8 3 13 7 13s7-5 7-13l-3.5 3.5L24 9l-3.5 5.5z"/><path d="M24 24v20"/>'
              '<path d="M24 37c-6 0-9-4-9-8 5 0 9 3 9 8zM24 33c5 0 8-3 8-7-4 0-8 3-8 7"/><path d="M8 44c2-4 3-8 2-12M13 44c0-3 1-5 2-7M40 44c-2-4-3-8-2-12M35 44c0-3-1-5-2-7"/>',
    "crook": '<path d="M20 44V17a8 8 0 1 1 16 0v3"/><path d="M14 44h12"/>',
    "vine": '<path d="M24 4c0 4 3 6 6 6M24 8c-6 0-12 2-14 8 5 1 10-1 14-8z"/>'
            '<circle cx="20" cy="18" r="3.5"/><circle cx="28" cy="18" r="3.5"/><circle cx="16" cy="25" r="3.5"/><circle cx="24" cy="25" r="3.5"/>'
            '<circle cx="32" cy="25" r="3.5"/><circle cx="20" cy="32" r="3.5"/><circle cx="28" cy="32" r="3.5"/><circle cx="24" cy="39" r="3.5"/>',
    "bread": '<path d="M6 32c0-10 9-15 18-15s18 5 18 15v4a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M15 23l4 6M23 20l4 7M31 22l4 6"/>',
    "hills": '<path d="M3 40l13-17 8 10 8-13 13 20z"/><path d="M12 28l4-5 3 4"/><circle cx="38" cy="10" r="4"/>',
    "shield": '<path d="M24 5l15 5v11c0 11-6 18-15 22-9-4-15-11-15-22V10z"/><path d="M24 14v20M17 21h14"/>',
    "book": '<path d="M24 13c-6-4-13-4-18-2v27c5-2 12-2 18 2 6-4 13-4 18-2V11c-5-2-12-2-18 2z"/><path d="M24 13v27"/>'
            '<path d="M10 18c3-1 6-1 9 1M10 24c3-1 6-1 9 1M29 19c3-2 6-2 9-1M29 25c3-2 6-2 9-1"/>',
    "stars": '<path d="M30 8a12 12 0 1 0 10 18 10 10 0 0 1-10-18z"/><path d="M12 8v6M9 11h6M10 30v4M8 32h4M38 6v4M36 8h4"/>',
    "sunrise": '<path d="M4 36h40M12 36a12 12 0 0 1 24 0"/><path d="M24 14v4M10 20l3 3M38 20l-3 3M4 28h4M40 28h4M12 42h24"/>',
    "tower": '<path d="M14 44V18h20v26M10 44h28M14 18v-6h4v3h4v-3h4v3h4v-3h4v6"/><path d="M21 44v-8a3 3 0 0 1 6 0v8M22 25h4"/>',
    "waves": '<path d="M4 18c5-4 8-4 12 0s8 4 12 0 8-4 12 0 6 3 4 2"/><path d="M4 27c5-4 8-4 12 0s8 4 12 0 8-4 12 0 6 3 4 2"/>'
             '<path d="M4 36c5-4 8-4 12 0s8 4 12 0 8-4 12 0 6 3 4 2"/>',
    "hourglass": '<path d="M12 5h24M12 43h24M15 5c0 10 9 13 9 19s-9 9-9 19M33 5c0 10-9 13-9 19s9 9 9 19"/><path d="M19 38c2-3 8-3 10 0z"/>',
}
LORD = '<span class="lord">Lord</span>'
VERSES = [
    ("Psalm 119:105", "Thy word is a lamp unto my feet, and a light unto my path.", "lamp"),
    ("John 1:5", "And the light shineth in darkness; and the darkness comprehended it not.", "candle"),
    ("Isaiah 40:8", "The grass withereth, the flower fadeth: but the word of our God shall stand for ever.", "flower"),
    ("Psalm 23:1", f"The {LORD} is my shepherd; I shall not want.", "crook"),
    ("John 15:5", "I am the vine, ye are the branches: He that abideth in me, and I in him, the same bringeth forth much fruit: "
                  "for without me ye can do nothing.", "vine"),
    ("John 6:35", "And Jesus said unto them, I am the bread of life: he that cometh to me shall never hunger; "
                  "and he that believeth on me shall never thirst.", "bread"),
    ("Psalm 121:1", "I will lift up mine eyes unto the hills, from whence cometh my help.", "hills"),
    ("Proverbs 30:5", "Every word of God is pure: he is a shield unto them that put their trust in him.", "shield"),
    ("Psalm 119:160", "Thy word is true from the beginning: and every one of thy righteous judgments endureth for ever.", "book"),
    ("Psalm 19:1", "The heavens declare the glory of God; and the firmament sheweth his handywork.", "stars"),
    ("Lamentations 3:22–23", f"It is of the {LORD}’s mercies that we are not consumed, because his compassions fail not. "
                              "They are new every morning: great is thy faithfulness.", "sunrise"),
    ("Psalm 46:1", "God is our refuge and strength, a very present help in trouble.", "tower"),
    ("Psalm 46:10", "Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.", "waves"),
    ("Matthew 24:35", "Heaven and earth shall pass away, but my words shall not pass away.", "hourglass"),
]
# Runs inline right after the verses so the chosen one is visible before first paint.
VERSE_SCRIPT = ("(function(){var v=document.querySelectorAll('#verses .verse'),i=Math.floor(Math.random()*v.length);"
                "v[0].hidden=true;v[i].hidden=false})();")


def verses_html() -> str:
    figs = "".join(
        f'<figure class="verse"{"" if i == 0 else " hidden"}>'
        f'<blockquote><p>{text}</p></blockquote><figcaption>{ref} <span class="tr">(KJV)</span></figcaption></figure>'
        for i, (ref, text, _icon) in enumerate(VERSES))
    return f'<div class="verses" id="verses">{figs}</div><script>{VERSE_SCRIPT}</script>'


def read_minutes(words: int) -> int:
    return max(1, math.ceil(words / 230))


HEAD_SCRIPT = (
    "(function(){var d=document.documentElement,p={};"
    "try{p=JSON.parse(localStorage.getItem('cbc-reader')||'{}')||{}}catch(e){}"
    "var T=['dark','parchment'],F=['serif','sans','hyperlegible'],W=['comfortable','generous'];"
    "var raw=p.theme==='candlelight'?'dark':p.theme;"
    "var t=T.indexOf(raw)>-1?raw:'dark';"
    "var s=(p.size>=0&&p.size<=4)?p.size:2;"
    "d.setAttribute('data-theme',t);d.setAttribute('data-font',F.indexOf(p.font)>-1?p.font:'serif');"
    "d.setAttribute('data-size',String(s));d.setAttribute('data-width',W.indexOf(p.width)>-1?p.width:'comfortable');"
    "d.classList.add('js')})();"
)

ICON_SEARCH = ('<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
               'stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>')
ICON_SEAL = ('<svg class="seal" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" '
             'stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="m8.2 12.3 2.6 2.6 5-5.6"/></svg>')


def header(prefix: str, active: str) -> str:
    def nav(key, href, label):
        cur = ' aria-current="page"' if key == active else ""
        return f'<a href="{prefix}{href}"{cur}>{label}</a>'

    dots = "".join(
        f'<button type="button" class="dot dot-{k}" data-set-theme="{k}" aria-pressed="false" '
        f'aria-label="{v} theme" title="{v}"></button>' for k, v in THEMES)
    theme_opts = "".join(
        f'<button type="button" class="t-opt" data-set-theme="{k}" aria-pressed="false">'
        f'<span class="t-sw t-sw-{k}" aria-hidden="true"><span class="t-aa">Aa</span><span class="t-bar"></span></span>'
        f'<span class="t-name">{v}</span></button>' for k, v in THEMES)
    ticks = "".join(f'<i data-tick="{i}"></i>' for i in range(5))
    return f"""<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="topbar">
    <a class="brand" href="/" aria-label="The Narrow Gate — home">
      <img src="/assets/mark-flat-transparent.svg" width="134" height="424" alt="">
      <span class="brand-name">The Narrow Gate</span>
    </a>
    <nav class="site-nav" aria-label="Site pages">
      <ul class="site-nav-list">
        <li><a href="/gospel/">Gospel</a></li>
        <li><a href="/about/">About Me</a></li>
        <li><a href="/mission/">Mission Statement</a></li>
        <li><a href="/blog/">Blog</a></li>
        <li class="nav-break" aria-hidden="true"></li>
        <li><a href="/sermons/">Sermon Archive</a></li>
        <li><a href="/bible/" aria-current="page">Bible Archive</a></li>
        <li><a href="/contact/">Contact</a></li>
        <li><a href="/support/">Support</a></li>
      </ul>
    </nav>
    <nav class="social-nav" aria-label="Social links">
      <ul class="topbar-social">
        <li><a class="icon-link" href="https://www.youtube.com/@scripture.sentinel" target="_blank" rel="noopener" aria-label="The Narrow Gate on YouTube (Scripture Sentinel, opens in a new tab)"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6z"/></svg></a></li>
        <li><a class="icon-link" href="https://www.twitch.tv/riggnaros_gg" target="_blank" rel="noopener" aria-label="The Narrow Gate on Twitch (riggnaros_gg, opens in a new tab)"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2.1 0 .8 3.4v17.2h5.6V24h3.1l3.3-3.4h5.1L24 14.5V0H2.1zm19.8 13.5-3.5 3.5h-5.6l-3.3 3.3V17H4.9V2.1h17v11.4zM17.9 6h-2.1v6.2h2.1V6zm-5.7 0H10v6.2h2.2V6z"/></svg></a></li>
        <li><a class="icon-link" href="https://x.com/riggnaros" target="_blank" rel="noopener" aria-label="The Narrow Gate on X (@riggnaros, opens in a new tab)"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9 6.1-6.9zm-1.3 19.4h2L6.5 3.3H4.3l13.3 17.3z"/></svg></a></li>
      </ul>
    </nav>
  </div>
  <div class="verse-strip">
    <blockquote class="strip-verse">
      <p>&ldquo;Because strait is the gate, and narrow is the way, which leadeth unto life, and few there be that find it.&rdquo;</p>
      <footer><cite>Matthew 7:14</cite> <span class="translation">(KJV)</span></footer>
    </blockquote>
  </div>
</header>
<div class="cbc-bar">
  <div class="cbc-bar-inner">
    <a class="wordmark" href="{prefix}index.html" aria-label="Contradicting Bible Contradictions archive home">
      <span class="mark" aria-hidden="true">C</span>
      <span class="full">Contradicting Bible Contradictions</span>
      <span class="short" aria-hidden="true">Archive</span>
    </a>
    <nav class="cbc-nav" aria-label="Bible archive sections">
      {nav("articles", "index.html#articles", "Articles")}{nav("books", "books/index.html", "Books")}{nav("themes", "categories/index.html", "Themes")}{nav("about", "pages/about-me/index.html", "About Ben")}
    </nav>
    <div class="reader">
      <div class="dots" role="group" aria-label="Quick theme">{dots}</div>
      <button type="button" class="aa" id="aaBtn" aria-expanded="false" aria-controls="comfort" aria-label="Reading settings">Aa</button>
      <div class="comfort" id="comfort" role="dialog" aria-label="Reading settings">
        <div class="c-sec">
          <div class="c-lbl">Theme</div>
          <div class="c-themes" role="group" aria-label="Theme">{theme_opts}</div>
        </div>
        <div class="c-sec">
          <div class="c-lbl"><span id="sizeLbl">Text size</span><output class="c-val" id="sizeVal" aria-live="polite">100%</output></div>
          <div class="stepper" role="group" aria-labelledby="sizeLbl">
            <button type="button" class="st-btn" data-size-step="-1" aria-label="Smaller text"><span class="sm">A</span></button>
            <div class="ticks" aria-hidden="true">{ticks}</div>
            <button type="button" class="st-btn" data-size-step="1" aria-label="Larger text"><span class="lg">A</span></button>
          </div>
        </div>
        <div class="c-sec">
          <div class="c-lbl">Typeface</div>
          <div class="seg seg-3" role="group" aria-label="Typeface">
            <button type="button" data-set-font="serif" aria-pressed="false"><span class="f-serif">Serif</span></button>
            <button type="button" data-set-font="sans" aria-pressed="false"><span class="f-sans">Sans</span></button>
            <button type="button" data-set-font="hyperlegible" aria-pressed="false"><span class="f-hyper">Hyperlegible</span></button>
          </div>
        </div>
        <div class="c-sec">
          <div class="c-lbl">Line width &amp; spacing</div>
          <div class="seg seg-2" role="group" aria-label="Line width and spacing">
            <button type="button" data-set-width="comfortable" aria-pressed="false">Comfortable <span class="n">65ch</span></button>
            <button type="button" data-set-width="generous" aria-pressed="false">Generous <span class="n">76ch</span></button>
          </div>
        </div>
        <button type="button" class="c-reset" id="readerReset">Reset to defaults</button>
      </div>
    </div>
  </div>
</div>"""


def footer(prefix: str) -> str:
    return f"""<p class="page-back cbc-back"><a class="subpage-home" href="/">&larr; Back to home</a></p>
<footer class="foot">
  <div class="foot-inner">
    <div>
      <p class="cbc-brand">Contradicting Bible Contradictions</p>
      <p>Every article here was written by <strong>{AUTHOR}</strong> and first published at <strong>contradictingbiblecontradictions.com</strong>. The Narrow Gate preserves them with the author’s wording unchanged.</p>
    </div>
    <div>
      <p>From the original site:</p>
      <blockquote>“{COPY_NOTICE}”</blockquote>
      <p>Source: <a href="{WAYBACK}https://{OLD_HOST}/" rel="noopener">contradictingbiblecontradictions.com</a> · <a href="{prefix}pages/about-me/index.html">About Ben Van Noort</a></p>
    </div>
  </div>
</footer>"""


def layout(*, title: str, description: str, prefix: str, path: str, body: str, active: str = "",
           view: str = "page", extra_scripts: str = "") -> str:
    canonical = f"{SITE_URL}/{path}"
    full_title = (
        "Contradicting Bible Contradictions — The Narrow Gate"
        if title == "Contradicting Bible Contradictions"
        else f"{title} — Bible Archive — The Narrow Gate"
    )
    progress = '<div class="progress" id="progress" aria-hidden="true"></div>' if view == "article" else ""
    return f"""<!doctype html>
<html lang="en" class="cbc-html" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(full_title)}</title>
<meta name="description" content="{e(description)}">
<meta name="author" content="{e(AUTHOR)}">
<link rel="canonical" href="{e(canonical)}">
<meta property="og:type" content="{'article' if view == 'article' else 'website'}">
<meta property="og:title" content="{e(full_title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:url" content="{e(canonical)}">
<meta property="og:site_name" content="The Narrow Gate">
<meta property="og:image" content="https://thenarrowgate.io/assets/share-1200x630.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Narrow Gate logo beside a narrow, warmly lit opening in a dark stone wall.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@riggnaros">
<meta name="theme-color" content="#0a0a0a">
<script>{HEAD_SCRIPT}</script>
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="{prefix}assets/style.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
{extra_scripts}<script src="{prefix}assets/app.js" defer></script>
</head>
<body class="cbc-body" data-view="{view}">
{progress}{header(prefix, active)}
<div class="cbc-canvas">
<main id="main" class="cbc-main" tabindex="-1">
{body}
</main>
{footer(prefix)}
</div>
</body>
</html>
"""


# ——— Shared components —————————————————————————————————————————————————————————

def sab_badge(a: dict) -> str:
    return f'<span class="sab">SAB {e(a["sab_contradiction"])}</span>' if a.get("sab_contradiction") else ""


def article_row(a: dict, prefix: str, *, excerpt: bool = False, book: str | None = None, data: str = "") -> str:
    meta = [f'<time datetime="{e(a["date"])}">{e(a["date_display"])}</time>']
    if book:
        refs = [r for r in a["bible_references"] if r == book or r.startswith(book + " ")]
        if refs:
            meta.append(f'<span class="bk">{e(", ".join(refs))}</span>')
    elif a["books"]:
        shown = a["books"][:4]
        more = f" +{len(a['books']) - 4}" if len(a["books"]) > 4 else ""
        meta.append(f'<span class="bk">{e(", ".join(shown))}{more}</span>')
    ex = f'<span class="ex">{e(a["excerpt"])}</span>' if excerpt and a.get("excerpt") else ""
    return (f'<li{data}><a class="arow" href="{prefix}articles/{a["slug"]}/index.html">'
            f'<span class="t">{e(a["title"])}</span><span class="meta">{"".join(meta)}</span>{ex}'
            f'<span class="side">{sab_badge(a)}</span></a></li>')


def filter_keys(a: dict, cat_slugs_by_name: dict) -> list[str]:
    keys = []
    books = set(a["books"])
    cats = {cat_slugs_by_name.get(c, c) for c in a["categories"]}
    if books & GOSPELS:
        keys.append("gospels")
    if any(BOOK_TESTAMENT.get(b) == "Old Testament" for b in books):
        keys.append("ot")
    if "moral-contradictions" in cats:
        keys.append("moral")
    if "sab-contradictions" in cats or SAB_ROUNDUP.match(a["slug"]):
        keys.append("sab")
    if "islamic-contradictions" in cats or "islamic" in a["slug"]:
        keys.append("islamic")
    if cats & BACKGROUND_CATS:
        keys.append("background")
    return keys


BOOK_TESTAMENT: dict[str, str] = {}


def sab_roundup_for(num: str | None, articles: dict[str, Doc]) -> str | None:
    if not num or not num.isdigit():
        return None
    n = int(num)
    for slug in articles:
        m = SAB_ROUNDUP.match(slug)
        if m and int(m.group(1)) <= n <= int(m.group(2)):
            return slug
    return None


# ——— Page builders —————————————————————————————————————————————————————————————

def build_article(doc: Doc, ctx: dict) -> str:
    p = "../../"
    a = doc.entry
    book_slug = ctx["book_slug"]
    cat_slug = ctx["cat_slug"]
    crumbs = [f'<li><a href="{p}index.html">Archive</a></li>', f'<li><a href="{p}books/index.html">Books</a></li>']
    if a["books"]:
        crumbs.append(f'<li><a href="{p}books/{book_slug[a["books"][0]]}/index.html">{e(a["books"][0])}</a></li>')
    crumbs.append(f'<li aria-current="page"><span>{e(doc.title)}</span></li>')

    shown_books = a["books"] if len(a["books"]) <= 7 else a["books"][:5]
    pills = [f'<a class="pill-tag" href="{p}books/{book_slug[b]}/index.html">{e(b)}</a>' for b in shown_books]
    if len(shown_books) < len(a["books"]):
        pills.append(f'<a class="pill-tag more" href="#cited">+{len(a["books"]) - len(shown_books)} more books</a>')
    pills += [f'<a class="pill-tag cat" href="{p}categories/{cat_slug[c]}/index.html">{e(c)}</a>'
              for c in a["categories"] if c in cat_slug]
    sab = ""
    if a.get("sab_contradiction"):
        label = f'SAB Contradiction {e(a["sab_contradiction"])}'
        sab = (f'<a class="sab-tag" href="{e(doc.sab_url)}" rel="noopener">{label} <span aria-hidden="true">↗</span></a>'
               if doc.sab_url else f'<span class="sab-tag">{label}</span>')
    tags = "".join(pills) + sab

    card = ""
    if doc.html_card:
        card = f"""<section class="compare" aria-label="The passages side by side">
  <p class="compare-eyebrow eyebrow" aria-hidden="true">The passages</p>
  {doc.html_card}
</section>"""
    verdict = ""
    if doc.html_verdict:
        verdict = f"""<div class="verdict" role="note" aria-label="Verdict">
  <div class="verdict-box">{ICON_SEAL}<div class="eyebrow">Verdict</div><div data-verbatim>{doc.html_verdict}</div></div>
</div>"""

    refs = "".join(
        f'<a class="chip" href="{p}books/{book_slug[ctx["ref_book"](r)]}/index.html">{e(r)}</a>' if ctx["ref_book"](r)
        else f'<span class="chip">{e(r)}</span>'
        for r in a["bible_references"])
    refs_block = f'<h2 class="eyebrow" id="cited">Passages cited</h2><div class="chips">{refs}</div>' if refs else ""
    roundup = sab_roundup_for(a.get("sab_contradiction"), ctx["articles"])
    roundup_note = ""
    if roundup and roundup != doc.slug:
        rtitle = ctx["articles"][roundup].title
        roundup_note = (f'<p class="source-note">Also answered in the series roundup '
                        f'<a href="{p}articles/{roundup}/index.html">{e(rtitle)}</a>.</p>')
    source = (f'<p class="source-note">Originally published {e(a["date_display"])} at '
              f'<a href="{WAYBACK}{e(a["source_url"])}" rel="noopener">contradictingbiblecontradictions.com/{e(doc.slug)}/</a>. '
              f'Recovered from the Internet Archive; the author’s wording is unchanged.</p>')

    related = ctx["related"](doc)
    related_block = ""
    if related:
        shared = " &amp; ".join(e(b) for b in a["books"][:2]) or "the same series"
        related_block = (f'<section class="continue" aria-labelledby="cont-title"><h2 class="eyebrow" id="cont-title">'
                         f'Related studies · {shared}</h2><ul class="alist">'
                         + "".join(article_row(r.entry, p) for r in related) + "</ul></section>")
    prev_doc, next_doc = ctx["neighbours"](doc)
    pager = '<nav class="pager" aria-label="More articles">'
    pager += (f'<a class="pg prev" href="{p}articles/{prev_doc.slug}/index.html"><span class="eyebrow">← Older</span>'
              f'<span class="pg-t">{e(prev_doc.title)}</span></a>') if prev_doc else "<span></span>"
    pager += (f'<a class="pg next" href="{p}articles/{next_doc.slug}/index.html"><span class="eyebrow">Newer →</span>'
              f'<span class="pg-t">{e(next_doc.title)}</span></a>') if next_doc else "<span></span>"
    pager += "</nav>"

    body = f"""<article class="article" aria-labelledby="art-title">
  <header class="art-head">
    <nav class="crumbs" aria-label="Breadcrumb"><ol>{"".join(crumbs)}</ol></nav>
    <h1 id="art-title">{e(doc.title)}</h1>
    <div class="meta"><span>{e(AUTHOR)}</span><time datetime="{e(a["date"])}">{e(a["date_display"])}</time><span class="num">{read_minutes(a["word_count"])} min read</span></div>
    {f'<div class="tags">{tags}</div>' if tags else ''}
  </header>
  {card}
  <div class="prose{' after-card' if card else ''}" data-verbatim>
{doc.html_body}
  </div>
  {verdict}
  <footer class="art-foot">
    {refs_block}
    {roundup_note}
    {source}
  </footer>
  {related_block}
  {pager}
</article>"""
    desc = a.get("excerpt") or doc.title
    return layout(title=doc.title, description=desc[:200], prefix=p, path=f"articles/{doc.slug}/", body=body,
                  active="articles", view="article")


def build_page(doc: Doc, ctx: dict) -> str:
    p = "../../"
    meta = f'<div class="meta"><span>{e(AUTHOR)}</span>' + (
        f'<time datetime="{e(doc.meta["date"])}">{e(doc.meta["date_display"])}</time>' if doc.meta.get("date") else "") + "</div>"
    notice = ""
    if doc.slug == "contact":
        notice = (f'<aside class="notice" role="note"><strong>Archival note.</strong> The original domain, '
                  f'contradictingbiblecontradictions.com, lapsed in 2026. This page is preserved from the Internet Archive; '
                  f'the original contact form no longer works and messages cannot be delivered through this site.</aside>')
    body = f"""<article class="article page-doc" aria-labelledby="art-title">
  <header class="art-head">
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="{p}index.html">Archive</a></li><li aria-current="page"><span>{e(doc.title)}</span></li></ol></nav>
    <h1 id="art-title">{e(doc.title)}</h1>
    {meta}
  </header>
  {notice}
  <div class="prose" data-verbatim>
{doc.html_body}
  </div>
  <footer class="art-foot">
    <p class="source-note">Originally published at <a href="{WAYBACK}{e(doc.meta["source_url"])}" rel="noopener">contradictingbiblecontradictions.com/{e(doc.slug)}/</a>. Recovered from the Internet Archive; the author’s wording is unchanged.</p>
  </footer>
</article>"""
    active = "about" if doc.slug == "about-me" else ""
    return layout(title=doc.title, description=(doc.entry.get("excerpt") or doc.title)[:200], prefix=p,
                  path=f"pages/{doc.slug}/", body=body, active=active)


def build_home(ctx: dict, catalog: dict) -> str:
    p = "./"
    arts: list[Doc] = ctx["chrono"][::-1]
    counts = {k: 0 for k, _ in FILTERS}
    rows = []
    for d in arts:
        keys = ctx["filters"][d.slug]
        counts["all"] += 1
        for k in keys:
            counts[k] += 1
        data = (f' data-slug="{d.slug}" data-date="{e(d.entry["date"])}" data-f="{" ".join(keys)}"'
                f' data-title="{e(d.title.lower())}"')
        rows.append(article_row(d.entry, p, data=data))
    pills = "".join(
        f'<button type="button" class="pill" data-filter="{k}" aria-pressed="{"true" if k == "all" else "false"}">'
        f'{e(label)} <span class="n">{counts[k]}</span></button>' for k, label in FILTERS)

    feats = []
    for slug in FEATURED:
        d = ctx["articles"][slug]
        labels = []
        for side in d.passages:
            first = _line(side[0][0])
            m = BOLD_LINE.match(first)
            labels.append(render_inline(m.group(1)) if m else "")
        vs = '<span class="vs">vs</span>'.join(f'<span class="vl">{l}</span>' for l in labels if l)
        books = " · ".join(e(b) for b in d.entry["books"][:3])
        feats.append(f"""<li><a class="feat" href="{p}articles/{slug}/index.html">
  <span class="feat-books eyebrow">{books}</span>
  <span class="feat-t">{e(d.title)}</span>
  {f'<span class="feat-vs">{vs}</span>' if vs else ''}
  <span class="meta"><time datetime="{e(d.entry["date"])}">{e(d.entry["date_display"])}</time>{sab_badge(d.entry)}</span>
</a></li>""")

    about = ctx["pages"]["about-me"]
    about_paras = [p_ for p_ in about.body.strip().split("\n\n")]
    about_html = ctx["renderer"].fragment("\n\n".join(about_paras[1:4]), p)

    body = f"""<div class="col">
  <section class="cbc-hero" aria-labelledby="home-title">
    <div class="eyebrow"><span class="nw">Preserved archive</span> · <span class="nw">{len(arts)} articles</span> · <span class="nw">2010–2016</span></div>
    <h1 class="cbc-hero-title" id="home-title">Contradicting Bible Contradictions</h1>
    {verses_html()}
    <p class="lede">Verse-by-verse answers to alleged Bible contradictions by {e(AUTHOR)}, preserved word for word.</p>
    <div class="search" id="searchWrap">
      <label class="sr-only" for="q">Search articles</label>
      {ICON_SEARCH}
      <input id="q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Search {len(arts)} articles">
      <kbd aria-hidden="true">/</kbd>
      <button type="button" class="clear" id="qClear" aria-label="Clear search">×</button>
    </div>
    <p class="hints">Search by question, book, verse, or SAB (Skeptic’s Annotated Bible) number. Try: <button type="button" class="hint" data-q="Josiah">Josiah</button> <button type="button" class="hint" data-q="Mark 15">Mark 15</button> <button type="button" class="hint" data-q="SAB 264">SAB 264</button></p>
  </section>
</div>
<section class="col-wide start" aria-labelledby="start-title">
  <div class="sec-head"><h2 id="start-title">Start here</h2><p>Six studies that set the passages side by side.</p></div>
  <ul class="feats">{"".join(feats)}</ul>
</section>
<div class="col">
  <section id="articles" class="articles" aria-labelledby="list-title">
    <div class="list-head">
      <h2 id="list-title">All articles</h2>
      <label class="sort"><span class="sr-only">Sort articles</span>
        <select id="sort"><option value="new">Newest</option><option value="old">Oldest</option><option value="az">A–Z</option></select>
      </label>
    </div>
    <div class="pills" role="group" aria-label="Filter articles">{pills}</div>
    <p class="count" id="listCount" aria-live="polite">{len(arts)} articles</p>
    <ul class="alist" id="alist">{"".join(rows)}</ul>
    <div class="empty" id="empty" hidden><p>No articles match that search.</p><button type="button" class="btn-quiet" id="emptyClear">Clear search</button></div>
    <div class="more-wrap" id="moreWrap" hidden><button type="button" class="btn-quiet" id="moreBtn">Show all</button></div>
  </section>
  <section class="about" aria-labelledby="about-title">
    <div class="eyebrow">About the author</div>
    <h2 id="about-title">{e(AUTHOR)}</h2>
    <div class="about-q">{about_html}</div>
    <p class="sig"><a href="{p}pages/about-me/index.html">Read “About me” in full →</a></p>
  </section>
</div>"""
    return layout(title="Contradicting Bible Contradictions",
                  description=f"{len(arts)} articles by {AUTHOR} answering alleged Bible contradictions, preserved with the author’s wording unchanged.",
                  prefix=p, path="", body=body, active="articles", view="home",
                  extra_scripts=f'<script src="{p}assets/search-index.js" defer></script>\n')


def build_books_index(ctx: dict, catalog: dict) -> str:
    p = "../"
    books = catalog["books"]
    mx = max(b["article_count"] for b in books)
    cols = []
    for tm, key in (("Old Testament", "ot"), ("New Testament", "nt")):
        tb = [b for b in books if b["testament"] == tm]
        groups: dict[str, list] = {}
        for b in tb:
            groups.setdefault(b["group"], []).append(b)
        total = len({s for b in tb for s in b["article_slugs"]})
        g_html = []
        for g, bs in groups.items():
            items = "".join(
                f'<li data-name="{e(b["name"].lower())}"><a class="brow{" none" if not b["article_count"] else ""}" href="{b["slug"]}/index.html">'
                f'<span class="nm">{e(b["name"])}</span>'
                f'<meter class="bar-meter" min="0" max="{mx}" value="{b["article_count"]}" aria-hidden="true"></meter>'
                f'<span class="c">{b["article_count"]}<span class="sr-only"> articles</span></span></a></li>' for b in bs)
            g_html.append(f'<div class="bgroup"><h3 class="eyebrow">{e(g)}</h3><ul class="blist">{items}</ul></div>')
        cols.append(f"""<section class="testament" data-testament="{key}" aria-labelledby="tm-{key}">
  <h2 id="tm-{key}">{tm}<span class="tm-sub">{len(tb)} books · {total} articles</span></h2>
  {"".join(g_html)}
</section>""")
    body = f"""<div class="col-wide">
  <header class="cbc-head">
    <div class="eyebrow">Books</div>
    <h1>Browse by book</h1>
    <p>All 66 books of the Bible in canonical order. Each one lists the articles that discuss its passages.</p>
    <div class="books-tools">
      <div class="seg" role="group" aria-label="Testament">
        <button type="button" data-tm="all" aria-pressed="true">All <span class="n">66</span></button>
        <button type="button" data-tm="ot" aria-pressed="false">Old Testament <span class="n">39</span></button>
        <button type="button" data-tm="nt" aria-pressed="false">New Testament <span class="n">27</span></button>
      </div>
      <div class="mini-search"><label class="sr-only" for="bookQ">Find a book</label>{ICON_SEARCH}<input id="bookQ" type="search" autocomplete="off" placeholder="Find a book"></div>
    </div>
  </header>
  <div class="books-cols" id="booksCols">{"".join(cols)}</div>
  <p class="empty" id="booksEmpty" hidden>No book matches that name.</p>
</div>"""
    return layout(title="Browse by book", description="All 66 books of the Bible with the articles that discuss each one.",
                  prefix=p, path="books/", body=body, active="books", view="books")


def build_book(book: dict, idx: int, ctx: dict, catalog: dict) -> str:
    p = "../../"
    books = catalog["books"]
    arts = sorted((ctx["articles"][s] for s in book["article_slugs"]), key=lambda d: (d.entry["date"], d.slug), reverse=True)
    n = len(arts)
    if arts:
        listing = '<ul class="alist rich">' + "".join(article_row(d.entry, p, excerpt=True, book=book["name"]) for d in arts) + "</ul>"
    else:
        listing = (f'<div class="empty-state"><p>None of the articles discuss {e(book["name"])}.</p>'
                   f'<p><a href="../index.html">Browse other books</a> or <a href="{p}index.html#articles">search all articles</a>.</p></div>')
    prev_b = books[idx - 1] if idx > 0 else None
    next_b = books[idx + 1] if idx + 1 < len(books) else None
    pager = '<nav class="pager" aria-label="Neighbouring books">'
    pager += (f'<a class="pg prev" href="../{prev_b["slug"]}/index.html"><span class="eyebrow">← Previous book</span>'
              f'<span class="pg-t">{e(prev_b["name"])}</span></a>') if prev_b else "<span></span>"
    pager += (f'<a class="pg next" href="../{next_b["slug"]}/index.html"><span class="eyebrow">Next book →</span>'
              f'<span class="pg-t">{e(next_b["name"])}</span></a>') if next_b else "<span></span>"
    pager += "</nav>"
    body = f"""<div class="col">
  <header class="cbc-head">
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="{p}index.html">Archive</a></li><li><a href="../index.html">Books</a></li><li aria-current="page"><span>{e(book["name"])}</span></li></ol></nav>
    <div class="eyebrow">{e(book["testament"])} · {e(book["group"])}</div>
    <h1>{e(book["name"])}</h1>
    <p>{n} article{"s" if n != 1 else ""} discuss{"" if n != 1 else "es"} passages from {e(book["name"])}.</p>
  </header>
  {listing}
  {pager}
</div>"""
    return layout(title=book["name"], description=f"{n} articles by {AUTHOR} discussing passages from {book['name']}.",
                  prefix=p, path=f"books/{book['slug']}/", body=body, active="books")


def build_categories_index(ctx: dict, catalog: dict) -> str:
    p = "../"
    groups: dict[str, list] = {}
    for c in catalog["categories"]:
        groups.setdefault(c["group"], []).append(c)
    secs = []
    for g, cats in groups.items():
        items = []
        for c in cats:
            arts = sorted((ctx["articles"][s] for s in c["article_slugs"]), key=lambda d: d.entry["date"], reverse=True)
            sample = "".join(f"<li>{e(d.title)}</li>" for d in arts[:3])
            items.append(f'<li><a class="cat-card" href="{c["slug"]}/index.html"><span class="cat-top"><span class="cat-n">{e(c["name"])}</span>'
                         f'<span class="cat-c">{c["article_count"]}<span class="sr-only"> articles</span></span></span>'
                         f'<ul class="cat-sample">{sample}</ul></a></li>')
        secs.append(f'<section class="cat-group"><h2 class="eyebrow">{e(g)}</h2><ul class="cat-grid">{"".join(items)}</ul></section>')
    body = f"""<div class="col-wide">
  <header class="cbc-head">
    <div class="eyebrow">Browse by theme</div>
    <h1>Themes &amp; series</h1>
    <p>The {len(catalog["categories"])} series and themes from the original site, from the SAB roundups to the essays on Jesus’ stenographers.</p>
  </header>
  {"".join(secs)}
</div>"""
    return layout(title="Themes & series", description="The thematic series of Contradicting Bible Contradictions.",
                  prefix=p, path="categories/", body=body, active="themes")


def build_category(cat: dict, ctx: dict) -> str:
    p = "../../"
    arts = sorted((ctx["articles"][s] for s in cat["article_slugs"]), key=lambda d: (d.entry["date"], d.slug), reverse=True)
    n = len(arts)
    body = f"""<div class="col">
  <header class="cbc-head">
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="{p}index.html">Archive</a></li><li><a href="../index.html">Themes</a></li><li aria-current="page"><span>{e(cat["name"])}</span></li></ol></nav>
    <div class="eyebrow">{e(cat["group"])}</div>
    <h1>{e(cat["name"])}</h1>
    <p>{n} article{"s" if n != 1 else ""}.</p>
  </header>
  <ul class="alist rich">{"".join(article_row(d.entry, p, excerpt=True) for d in arts)}</ul>
</div>"""
    return layout(title=cat["name"], description=f"{n} articles filed under {cat['name']}.", prefix=p,
                  path=f"categories/{cat['slug']}/", body=body, active="themes")


def build_404() -> str:
    p = "/bible/"
    body = """<div class="col">
  <section class="cbc-hero notfound" aria-labelledby="nf-title">
    <div class="eyebrow">404 · Page not found</div>
    <h1 class="cbc-hero-title" id="nf-title">This page isn’t here.</h1>
    <p class="lede">If you followed an old contradictingbiblecontradictions.com link, the article is still here. Search or browse below.</p>
    <p class="nf-links"><a class="btn-quiet" href="/bible/index.html#articles">Search all articles</a> <a class="btn-quiet" href="/bible/books/index.html">Browse by book</a></p>
  </section>
</div>"""
    return layout(title="Page not found", description="Page not found.", prefix=p, path="404.html", body=body)


# ——— Main ————————————————————————————————————————————————————————————————————

def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def main() -> int:
    catalog = json.loads((CONTENT / "index.json").read_text(encoding="utf-8"))
    articles, pages = load_docs(catalog)
    for b in catalog["books"]:
        BOOK_TESTAMENT[b["name"]] = b["testament"]
    book_slug = {b["name"]: b["slug"] for b in catalog["books"]}
    cat_slug = {c["name"]: c["slug"] for c in catalog["categories"]}
    book_names = sorted(book_slug, key=len, reverse=True)

    def ref_book(ref: str) -> str | None:
        return next((b for b in book_names if ref == b or ref.startswith(b + " ")), None)

    if SITE.exists():
        shutil.rmtree(SITE)
    (SITE / "assets" / "images").mkdir(parents=True)
    for name in ("style.css", "app.js", "favicon.svg"):
        shutil.copy2(ASSET_SRC / name, SITE / "assets" / name)
    for img in (CONTENT / "images").iterdir():
        shutil.copy2(img, SITE / "assets" / "images" / img.name)

    renderer = Renderer(articles, pages, catalog["categories"])
    for doc in list(articles.values()) + list(pages.values()):
        prepare(doc, renderer, "../../")

    chrono = sorted(articles.values(), key=lambda d: (d.entry["date"], d.slug))
    pos = {d.slug: i for i, d in enumerate(chrono)}

    def neighbours(doc: Doc):
        i = pos[doc.slug]
        return (chrono[i - 1] if i > 0 else None, chrono[i + 1] if i + 1 < len(chrono) else None)

    def related(doc: Doc) -> list[Doc]:
        mine = set(doc.entry["books"])
        mycats = set(doc.entry["categories"])
        scored = []
        for other in articles.values():
            if other.slug == doc.slug:
                continue
            shared = len(mine & set(other.entry["books"]))
            cats = len(mycats & set(other.entry["categories"]))
            if not shared and not cats:
                continue
            gap = abs(pos[other.slug] - pos[doc.slug])
            # Roundups cite dozens of books; let focused articles rank first.
            breadth = len(other.entry["books"])
            scored.append((-(shared * 2 + cats), breadth > 8, gap, other.slug, other))
        return [s[-1] for s in sorted(scored)[:4]]

    filters = {d.slug: filter_keys(d.entry, cat_slug) for d in articles.values()}
    ctx = {"articles": articles, "pages": pages, "chrono": chrono, "book_slug": book_slug, "cat_slug": cat_slug,
           "ref_book": ref_book, "neighbours": neighbours, "related": related, "filters": filters, "renderer": renderer}

    missing = [s for s in FEATURED if not articles[s].passages]
    if missing:
        raise SystemExit(f"featured articles without a passage card: {missing}")

    for doc in articles.values():
        write(SITE / "articles" / doc.slug / "index.html", build_article(doc, ctx))
    for doc in pages.values():
        write(SITE / "pages" / doc.slug / "index.html", build_page(doc, ctx))
    write(SITE / "index.html", build_home(ctx, catalog))
    write(SITE / "books" / "index.html", build_books_index(ctx, catalog))
    for i, b in enumerate(catalog["books"]):
        write(SITE / "books" / b["slug"] / "index.html", build_book(b, i, ctx, catalog))
    write(SITE / "categories" / "index.html", build_categories_index(ctx, catalog))
    for c in catalog["categories"]:
        write(SITE / "categories" / c["slug"] / "index.html", build_category(c, ctx))
    write(SITE / "404.html", build_404())

    # Search index: a plain script so it loads from file:// without fetch().
    cat_name = {c["slug"]: c["name"] for c in catalog["categories"]}
    index = [{
        "s": d.slug, "t": d.title, "d": d.entry["date"], "b": d.entry["books"], "r": d.entry["bible_references"],
        "n": d.entry.get("sab_contradiction") or "", "c": d.entry["categories"], "e": d.entry.get("excerpt", ""),
        "f": filters[d.slug],
    } for d in chrono]
    write(SITE / "assets" / "search-index.js",
          "window.CBC_INDEX=" + json.dumps(index, ensure_ascii=False, separators=(",", ":")) + ";\n")
    del cat_name

    urls = [""] + ["books/", "categories/"] + [f"articles/{d.slug}/" for d in chrono] + \
           [f"pages/{s}/" for s in pages] + [f"books/{b['slug']}/" for b in catalog["books"]] + \
           [f"categories/{c['slug']}/" for c in catalog["categories"]]
    write(SITE / "sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "".join(f"  <url><loc>{SITE_URL}/{quote(u)}</loc></url>\n" for u in urls) + "</urlset>\n")
    write(SITE / "robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE_URL}/sitemap.xml\n")

    redirects = ["# Legacy contradictingbiblecontradictions.com paths (Cloudflare Pages / Netlify)"]
    root_redirects = ["# Legacy contradictingbiblecontradictions.com paths -> /bible/ (Cloudflare Pages / Netlify)"]
    for d in chrono:
        redirects += [f"/{d.slug}/ /articles/{d.slug}/ 301", f"/{d.slug} /articles/{d.slug}/ 301"]
        root_redirects += [f"/{d.slug}/ /bible/articles/{d.slug}/ 301", f"/{d.slug} /bible/articles/{d.slug}/ 301"]
    for s in pages:
        redirects += [f"/{s}/ /pages/{s}/ 301", f"/{s} /pages/{s}/ 301"]
        if s not in ("contact", "about-me"):
            root_redirects += [f"/{s}/ /bible/pages/{s}/ 301", f"/{s} /bible/pages/{s}/ 301"]
    for b in catalog["books"]:
        redirects.append(f"/category/{b['slug']}/ /books/{b['slug']}/ 301")
        root_redirects.append(f"/category/{b['slug']}/ /bible/books/{b['slug']}/ 301")
    for c in catalog["categories"]:
        redirects.append(f"/category/{c['slug']}/ /categories/{c['slug']}/ 301")
        root_redirects.append(f"/category/{c['slug']}/ /bible/categories/{c['slug']}/ 301")
    write(SITE / "_redirects", "\n".join(redirects) + "\n")
    write(ROOT / "site" / "_redirects", "\n".join(root_redirects) + "\n")

    cards = sum(1 for d in articles.values() if d.passages)
    verdicts = sum(1 for d in list(articles.values()) + list(pages.values()) if d.html_verdict)
    files = sum(1 for f in SITE.rglob("*") if f.is_file())
    print(f"built {len(articles)} articles, {len(pages)} pages, {len(catalog['books'])} books, "
          f"{len(catalog['categories'])} categories; {cards} side-by-side cards, {verdicts} verdict callouts; "
          f"{files} files in {SITE.relative_to(ROOT)}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
