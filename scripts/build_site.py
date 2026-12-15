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


def published_body(slug: str, text: str) -> str:
    """Keep the recovered source and use the site's reading editions in its presentation."""
    if slug == "who-wrote-the-second-law-ten-commandments":
        main, omitted, _ = text.partition("\n**Additionally**")
        if omitted:
            return (main.rstrip() + "\n\n**Editorial note**\n\n"
                    "The original appendix compared several translations. "
                    "The passages cited below provide the KJV and Hebrew readings.\n")
    if slug == "where-did-king-josiah-die":
        return re.sub(r'\[a\]\(http://www\.biblegateway\.com/[^)]+\)', 'a', text, count=1)
    return text


def load_docs(catalog: dict) -> tuple[dict[str, Doc], dict[str, Doc]]:
    out = {}
    for kind, entries in (("article", catalog["articles"]), ("page", catalog["pages"])):
        docs = {}
        for entry in entries:
            text = (CONTENT / entry["file"]).read_text(encoding="utf-8")
            m = FRONTMATTER.match(text)
            if not m:
                raise SystemExit(f"{entry['file']}: missing frontmatter")
            body = published_body(entry["slug"], m.group(2))
            docs[entry["slug"]] = Doc(entry["slug"], kind, yaml.safe_load(m.group(1)), body, entry)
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
                a["target"] = "_blank"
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


def read_minutes(words: int) -> int:
    return max(1, math.ceil(words / 230))


HEAD_SCRIPT = (
    "(function(){var d=document.documentElement,p={};"
    "try{p=JSON.parse(localStorage.getItem('cbc-reader')||'{}')||{}}catch(e){}"
    "var T=['dark','parchment'],F=['serif','sans','hyperlegible'],W=['comfortable','generous'];"
    "var raw=p.theme==='candlelight'?'dark':p.theme;"
    "var t=T.indexOf(raw)>-1?raw:'parchment';"
    "var s=(p.size>=0&&p.size<=4)?p.size:2;"
    "d.setAttribute('data-theme',t);d.setAttribute('data-font',F.indexOf(p.font)>-1?p.font:'serif');"
    "d.setAttribute('data-size',String(s));d.setAttribute('data-width',W.indexOf(p.width)>-1?p.width:'comfortable');"
    "d.classList.add('js')})();"
)

LORD = '<span class="lord">Lord</span>'
VERSES = [
    ("Lamentations 3:22–23", f"It is of the {LORD}’s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness."),
    ("Psalm 119:160", "Thy word is true from the beginning: and every one of thy righteous judgments endureth for ever."),
    ("Proverbs 30:5", "Every word of God is pure: he is a shield unto them that put their trust in him."),
    ("Psalm 121:1", "I will lift up mine eyes unto the hills, from whence cometh my help."),
    ("Psalm 19:1", "The heavens declare the glory of God; and the firmament sheweth his handywork."),
    ("Psalm 46:1", "God is our refuge and strength, a very present help in trouble."),
    ("Matthew 24:35", "Heaven and earth shall pass away, but my words shall not pass away."),
]
VERSE_SCRIPT = (
    "(function(){var v=document.querySelectorAll('#verses .verse');"
    "if(!v.length)return;var i=Math.floor(Math.random()*v.length);"
    "v[0].hidden=true;v[i].hidden=false})();"
)


def verses_html() -> str:
    figs = []
    for i, (ref, text) in enumerate(VERSES):
        q = ref.replace("–", "-").replace(" ", "+")
        url = f"https://www.biblegateway.com/passage/?search={q}&amp;version=KJV"
        figs.append(
            f'<figure class="verse"{"" if i == 0 else " hidden"}>'
            f'<blockquote><p>{text}</p></blockquote>'
            f'<figcaption><a class="source-link" href="{url}" target="_blank" rel="noopener">{ref} <span class="tr">(KJV)</span></a></figcaption></figure>'
        )
    return f'<div class="verses" id="verses">{"".join(figs)}</div><script>{VERSE_SCRIPT}</script>'


ICON_SEARCH = ('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" '
               'stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>')


def header(prefix: str, active: str) -> str:
    def nav(key, href, label):
        cur = ' aria-current="page"' if key == active else ""
        return f'<a href="{prefix}{href}"{cur}>{label}</a>'

    theme_opts = "".join(
        f'<button type="button" data-set-theme="{k}" aria-pressed="false">{v}</button>' for k, v in THEMES)
    ticks = "".join(f'<i data-tick="{i}"></i>' for i in range(5))
    return f"""<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="topbar">
    <a class="brand" href="/" aria-label="The Narrow Gate — home">
      <img src="/assets/mark-flat-transparent.svg" width="134" height="424" alt="">
      <span class="brand-name">The Narrow Gate</span>
    </a>
    <div class="topbar-right">
      <nav class="site-nav" id="siteNav" aria-label="Site pages">
        <ul class="site-nav-list">
          <li><a href="/mission/">Mission</a></li>
          <li><a href="/gospel/">Gospel</a></li>
          <li><a href="/apologetics/" aria-current="location">Apologetics</a></li>
          <li><a href="/sermons/">Sermons</a></li>
          <li class="nav-sep" aria-hidden="true"></li>
          <li><a href="/about/">About</a></li>
          <li><a href="/contact/">Contact</a></li>
        </ul>
      </nav>
      <div class="topbar-tools">
        <button type="button" class="theme-switch" id="siteThemeToggle" aria-pressed="true" aria-label="Switch to dark mode">
          <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
          <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        </button>
        <button type="button" class="aa-toggle" id="aaBtn" aria-expanded="false" aria-controls="comfort" aria-label="Reading settings">Aa</button>
      </div>
      <button type="button" class="nav-toggle" id="navToggle" aria-expanded="false" aria-controls="siteNav">Menu</button>
    </div>
  </div>
</header>
<div class="cbc-bar">
  <div class="cbc-bar-inner">
    <nav class="cbc-nav" aria-label="Apologetics views and sections">
      <a href="{prefix}index.html" data-archive-view="overview"{' aria-current="page"' if active == 'articles' else ''}>Overview</a><a href="{prefix}index.html#ledger" data-archive-view="ledger">Ledger</a><a href="{prefix}index.html#atlas" data-archive-view="atlas">Atlas</a><a href="{prefix}index.html#desk" data-archive-view="desk">Desk</a><span class="cbc-sep" aria-hidden="true"></span>{nav("books", "books/index.html", "Books")}{nav("themes", "categories/index.html", "Themes")}{nav("about", "pages/about-me/index.html", "About Ben")}
    </nav>
  </div>
</div>"""


def footer(prefix: str) -> str:
    return f"""<footer class="foot">
  <div class="foot-inner">
    <div>
      <p class="cbc-brand">Contradicting Bible Contradictions</p>
      <p class="cbc-home-link"><a href="/">&larr; Home</a></p>
    </div>
    <div class="foot-right">
      <p>Source: <a href="{WAYBACK}https://{OLD_HOST}/" target="_blank" rel="noopener">contradictingbiblecontradictions.com</a> · <a href="{prefix}pages/about-me/index.html">About Ben Van Noort</a></p>
    </div>
  </div>
</footer>"""


def layout(*, title: str, description: str, prefix: str, path: str, body: str, active: str = "",
           view: str = "page", extra_scripts: str = "") -> str:
    canonical = f"{SITE_URL}/{path}"
    full_title = (
        "Contradicting Bible Contradictions — The Narrow Gate"
        if title == "Contradicting Bible Contradictions"
        else f"{title} — Apologetics — The Narrow Gate"
    )
    progress = '<div class="progress" id="progress" aria-hidden="true"></div>' if view == "article" else ""
    return f"""<!doctype html>
<html lang="en" class="cbc-html" data-theme="parchment">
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
<meta name="twitter:site" content="@revelation22v21">
<meta name="theme-color" content="#0a0a0a">
<script>{HEAD_SCRIPT}</script>
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="{prefix}assets/style.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
<script src="/nav.js" defer></script>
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
    crumbs.append(f'<li aria-current="page"><span title="{e(doc.title)}">{e(doc.title)}</span></li>')

    shown_books = a["books"] if len(a["books"]) <= 7 else a["books"][:5]
    link_items = [f'<a href="{p}books/{book_slug[b]}/index.html">{e(b)}</a>' for b in shown_books]
    if len(shown_books) < len(a["books"]):
        link_items.append(f'<a href="#cited">+{len(a["books"]) - len(shown_books)} more</a>')
    link_items += [f'<a href="{p}categories/{cat_slug[c]}/index.html">{e(c)}</a>'
                   for c in a["categories"] if c in cat_slug]
    if a.get("sab_contradiction") and not doc.sab_url:
        label = f'SAB Contradiction {e(a["sab_contradiction"])}'
        link_items.append(f'<span>{label}</span>')
    tags = '<span class="sep" aria-hidden="true">·</span>'.join(link_items)

    card = ""
    if doc.html_card:
        card = f"""<section class="compare" aria-label="The passages side by side">
  {doc.html_card}
</section>"""
    verdict = ""
    if doc.html_verdict:
        verdict = f"""<div class="verdict" role="note" aria-label="Conclusion">
  <div class="verdict-box"><div data-verbatim>{doc.html_verdict}</div></div>
</div>"""

    refs = ", ".join(
        f'<a href="{p}books/{book_slug[ctx["ref_book"](r)]}/index.html">{e(r)}</a>' if ctx["ref_book"](r)
        else f'<span>{e(r)}</span>'
        for r in a["bible_references"])
    refs_block = f'<h2 class="foot-label" id="cited">Passages cited</h2><p class="cited-list">{refs}</p>' if refs else ""
    roundup = sab_roundup_for(a.get("sab_contradiction"), ctx["articles"])
    roundup_note = ""
    if roundup and roundup != doc.slug:
        rtitle = ctx["articles"][roundup].title
        roundup_note = (f'<p class="source-note">Also answered in the series roundup '
                        f'<a href="{p}articles/{roundup}/index.html">{e(rtitle)}</a>.</p>')
    source = (f'<p class="source-note">Originally published {e(a["date_display"])} at '
              f'<a href="{WAYBACK}{e(a["source_url"])}" target="_blank" rel="noopener">contradictingbiblecontradictions.com/{e(doc.slug)}/</a>.</p>')

    related = ctx["related"](doc)
    related_block = ""
    if related:
        shared = " &amp; ".join(e(b) for b in a["books"][:2]) or "this series"
        related_block = (f'<section class="continue" aria-labelledby="cont-title"><h2 class="foot-label" id="cont-title">'
                         f'Related in {shared}</h2><ul class="alist">'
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
    {f'<p class="art-links">{tags}</p>' if tags else ''}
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
    is_about = doc.slug == "about-me"
    if is_about:
        date_meta = (f'<div class="meta"><time datetime="{e(doc.meta["date"])}">{e(doc.meta["date_display"])}</time></div>'
                     if doc.meta.get("date") else "")
        head_html = f"""  <header class="art-head art-head--author">
    <h1 id="art-title">{e(AUTHOR)}</h1>
    {date_meta}
  </header>"""
    else:
        meta = f'<div class="meta"><span>{e(AUTHOR)}</span>' + (
            f'<time datetime="{e(doc.meta["date"])}">{e(doc.meta["date_display"])}</time>' if doc.meta.get("date") else "") + "</div>"
        head_html = f"""  <header class="art-head">
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="{p}index.html">Archive</a></li><li aria-current="page"><span title="{e(doc.title)}">{e(doc.title)}</span></li></ol></nav>
    <h1 id="art-title">{e(doc.title)}</h1>
    {meta}
  </header>"""
    notice = ""
    if is_about:
        notice = (
            '<aside class="archivist-note" role="note">'
            '<p>Ben’s original website, <em>contradictingbiblecontradictions.com</em>, went offline unexpectedly. '
            'We don’t know what happened or why, and we truly hope Ben and his family are safe and doing well. '
            'His writing is preserved below, word for word, so his years of study aren’t lost.</p>'
            '</aside>'
        )
    elif doc.slug == "contact":
        notice = (f'<aside class="notice" role="note"><strong>Archival note.</strong> The original domain, '
                  f'contradictingbiblecontradictions.com, lapsed in 2026. This page comes from the Internet Archive; '
                  f'the contact form no longer works and this site cannot deliver messages to Ben Van Noort.</aside>')
    if is_about:
        prose_block = (
            '<section class="ben-words" aria-label="In Ben’s own words">\n'
            '  <p class="ben-words-label">In Ben’s own words</p>\n'
            '  <div class="prose" data-verbatim>\n'
            f'{doc.html_body}\n'
            '  </div>\n'
            '</section>'
        )
    else:
        prose_block = f'  <div class="prose" data-verbatim>\n{doc.html_body}\n  </div>'
    body = f"""<article class="article page-doc" aria-labelledby="art-title">
{head_html}
  {notice}
  {prose_block}
  <footer class="art-foot">
    <p class="source-note">Originally published at <a href="{WAYBACK}{e(doc.meta["source_url"])}" target="_blank" rel="noopener">contradictingbiblecontradictions.com/{e(doc.slug)}/</a>.</p>
  </footer>
</article>"""
    active = "about" if is_about else ""
    page_title = AUTHOR if is_about else doc.title
    return layout(title=page_title, description=(doc.entry.get("excerpt") or page_title)[:200], prefix=p,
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
        vs = '<span class="vs">/</span>'.join(f'<span class="vl">{l}</span>' for l in labels if l)
        books = " · ".join(e(b) for b in d.entry["books"][:3])
        feats.append(f"""<li><a class="feat" href="{p}articles/{slug}/index.html">
  <span class="feat-books">{books}</span>
  <span class="feat-t">{e(d.title)}</span>
  {f'<span class="feat-vs">{vs}</span>' if vs else ''}
  <span class="meta"><time datetime="{e(d.entry["date"])}">{e(d.entry["date_display"])}</time>{sab_badge(d.entry)}</span>
</a></li>""")

    about = ctx["pages"]["about-me"]
    about_paras = [p_ for p_ in about.body.strip().split("\n\n")]
    about_html = ctx["renderer"].fragment("\n\n".join(about_paras[1:4]), p)

    body = f"""<div id="view-overview" class="col">
  <section class="cbc-hero" aria-labelledby="home-title">
    <h1 class="sr-only" id="home-title">Contradicting Bible Contradictions</h1>
    {verses_html()}
    <div class="search" id="searchWrap">
      <label class="sr-only" for="q">Search articles</label>
      {ICON_SEARCH}
      <input id="q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Search {len(arts)} articles or verses">
      <button type="button" class="clear" id="qClear" aria-label="Clear search">×</button>
    </div>
    <p class="hints">Try: <button type="button" class="hint" data-q="Josiah">Josiah</button> · <button type="button" class="hint" data-q="Mark 15">Mark 15</button> · <button type="button" class="hint" data-q="SAB 264">SAB 264</button></p>
  </section>
  <section class="start" aria-labelledby="start-title">
    <div class="sec-head">
      <h2 id="start-title">Start here</h2>
    </div>
    <ul class="feats">{"".join(feats)}</ul>
  </section>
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
    <h2 id="about-title">About {e(AUTHOR)}</h2>
    <div class="about-q">{about_html}</div>
    <p class="sig"><a href="{p}pages/about-me/index.html">Read “About me” in full →</a></p>
  </section>
</div>
<section class="cx-view lg" id="ledger" aria-labelledby="lg-title" hidden>
  <h2 class="sr-only" id="lg-title">Concordance Ledger</h2>
  <div class="cx-strip" role="search">
    <label class="cx-search">
      <span class="sr-only">Search the index</span>
      <input type="search" id="lg-q" placeholder="Search questions, books, references, SAB numbers" autocomplete="off" spellcheck="false">
      <kbd class="cx-kbd" aria-hidden="true">/</kbd>
    </label>
    <div class="cx-segs" role="group" aria-label="Group by">
      <span class="cx-segs-label">Group by</span>
      <button type="button" class="cx-seg" data-lg-group="year" aria-pressed="true">Year</button>
      <button type="button" class="cx-seg" data-lg-group="book" aria-pressed="false">Book</button>
    </div>
    <button type="button" class="cx-seg" id="lg-sbs" aria-pressed="false">Side by side only</button>
    <p class="cx-count" id="lg-count" aria-live="polite"></p>
  </div>
  <div class="lg-cols" aria-hidden="true">
    <span id="lg-col-1">Date</span><span>Question</span><span>Books cited</span><span class="lg-num">SAB</span>
  </div>
  <div id="lg-list"></div>
  <p class="cx-legend"><span class="cx-mark" aria-hidden="true">‖</span> passages set side by side · SAB is the number in the Skeptic’s Annotated Bible list he answers.</p>
</section>
<section class="cx-view at" id="atlas" aria-labelledby="at-title" hidden>
  <h2 class="sr-only" id="at-title">Canon Atlas</h2>
  <figure class="at-strip" id="at-strip">
    <p class="at-readout" id="at-readout" aria-live="polite"></p>
    <div class="at-bars" id="at-bars"></div>
    <div class="at-axis" id="at-axis" aria-hidden="true"></div>
    <figcaption class="sr-only">Bar chart of studies per book, Genesis to Revelation.</figcaption>
  </figure>
  <div class="at-body">
    <nav class="at-ledger" id="at-ledger" aria-label="Books of the Bible"></nav>
    <section class="at-results" id="at-results" aria-live="polite"></section>
  </div>
</section>
<section class="cx-view dk" id="desk" aria-label="Study Desk" hidden>
  <div class="dk-index">
    <div class="dk-tools">
      <label class="cx-search">
        <span class="sr-only">Search questions</span>
        <input type="search" id="dk-q" placeholder="Search {len(arts)} questions" autocomplete="off" spellcheck="false">
        <kbd class="cx-kbd" aria-hidden="true">/</kbd>
      </label>
      <div class="dk-filters" id="dk-filters" role="group" aria-label="Filter"></div>
      <p class="cx-count" id="dk-count" aria-live="polite"></p>
    </div>
    <ol class="dk-list" id="dk-list" aria-label="Questions"></ol>
  </div>
  <article class="dk-preview" id="dk-preview" tabindex="-1" aria-live="polite"></article>
</section>
<p class="cx-error" id="cx-error" hidden>Archive index could not be loaded.</p>"""
    return layout(title="Contradicting Bible Contradictions",
                  description=f"{len(arts)} articles by {AUTHOR} on alleged Bible contradictions, kept with his original wording.",
                  prefix=p, path="", body=body, active="articles", view="home",
                  extra_scripts=(f'<link rel="stylesheet" href="{p}assets/views.css">\n'
                                 f'<script src="{p}assets/search-index.js" defer></script>\n'
                                 f'<script src="{p}assets/views.js" defer></script>\n'))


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
    <h1 class="sr-only">Books</h1>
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
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="{p}index.html">Archive</a></li><li><a href="../index.html">Books</a></li><li aria-current="page"><span title="{e(book["name"])}">{e(book["name"])}</span></li></ol></nav>
    <div class="eyebrow">{e(book["testament"])} · {e(book["group"])}</div>
    <h1>{e(book["name"])}</h1>
    <p>{n} article{"s" if n != 1 else ""}</p>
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
            sample = "".join(f'<li title="{e(d.title)}">{e(d.title)}</li>' for d in arts[:3])
            items.append(f'<li><a class="cat-card" href="{c["slug"]}/index.html"><span class="cat-top"><span class="cat-n">{e(c["name"])}</span>'
                         f'<span class="cat-c">{c["article_count"]}<span class="sr-only"> articles</span></span></span>'
                         f'<ul class="cat-sample">{sample}</ul></a></li>')
        heading = "" if g.lower() == "themes and series" else f'<h2 class="sec-sub">{e(g)}</h2>'
        secs.append(f'<section class="cat-group">{heading}<ul class="cat-grid">{"".join(items)}</ul></section>')
    body = f"""<div class="col-wide">
  <h1 class="sr-only">Themes</h1>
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
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="{p}index.html">Archive</a></li><li><a href="../index.html">Themes</a></li><li aria-current="page"><span title="{e(cat["name"])}">{e(cat["name"])}</span></li></ol></nav>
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
    <h1 class="cbc-hero-title" id="nf-title">Page not found</h1>
    <p class="lede">If you followed an old contradictingbiblecontradictions.com link, the article is still here. Search or browse below.</p>
    <p class="nf-links"><a class="btn-quiet" href="/bible/index.html#articles">Search all articles</a> <a class="btn-quiet" href="/bible/books/index.html">Browse by book</a></p>
  </section>
</div>"""
    return layout(title="Page not found", description="Page not found.", prefix=p, path="404.html", body=body)


# ——— Main ————————————————————————————————————————————————————————————————————

def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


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
    for name in ("style.css", "app.js", "views.css", "views.js", "favicon.svg"):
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

    # Structured data for interactive Archive views (Concordance Ledger, Canon Atlas, Study Desk)
    archive_articles = [{
        "slug": d.slug,
        "title": d.title,
        "date": d.entry["date"],
        "date_display": d.entry["date_display"],
        "books": d.entry["books"],
        "categories": d.entry["categories"],
        "refs": d.entry["bible_references"],
        "sab": d.entry.get("sab_contradiction") or None,
        "sab_url": d.sab_url,
        "words": d.entry["word_count"],
        "excerpt": d.entry.get("excerpt", ""),
        "sides": len(d.passages),
        "card": d.html_card or None,
        "featured": d.slug in FEATURED,
        "filters": filters[d.slug],
    } for d in chrono]
    archive_data = {
        "site": {k: catalog["site"][k] for k in ("title", "author", "recovery_note")},
        "featured": FEATURED,
        "filters": [{"key": k, "label": v} for k, v in FILTERS],
        "articles": archive_articles,
        "books": [{k: b[k] for k in ("name", "slug", "testament", "group", "article_count", "article_slugs")}
                  for b in catalog["books"]],
        "categories": [{k: c[k] for k in ("name", "slug", "group", "article_count", "article_slugs")}
                       for c in catalog["categories"]],
    }
    write(SITE / "assets" / "archive-data.json",
          json.dumps(archive_data, ensure_ascii=False, separators=(",", ":")))

    urls = [""] + ["books/", "categories/"] + [f"articles/{d.slug}/" for d in chrono] + \
           [f"pages/{s}/" for s in pages] + [f"books/{b['slug']}/" for b in catalog["books"]] + \
           [f"categories/{c['slug']}/" for c in catalog["categories"]]
    write(SITE / "sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n'
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "".join(f"  <url><loc>{SITE_URL}/{quote(u)}</loc></url>\n" for u in urls) + "</urlset>\n")
    write(SITE / "robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE_URL}/sitemap.xml\n")

    redirects = ["# Legacy contradictingbiblecontradictions.com paths (Cloudflare Pages / Netlify)"]
    root_redirects = [
        "# Former standalone archive canonical paths -> /bible/ (Cloudflare Pages / Netlify)",
        "/articles/* /bible/articles/:splat 301",
        "/books /bible/books/ 301",
        "/books/* /bible/books/:splat 301",
        "/categories /bible/categories/ 301",
        "/categories/* /bible/categories/:splat 301",
        "/pages/* /bible/pages/:splat 301",
        "",
        "# Legacy contradictingbiblecontradictions.com paths -> /bible/",
    ]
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
