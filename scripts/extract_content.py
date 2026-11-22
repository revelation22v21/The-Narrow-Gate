#!/usr/bin/env python3
"""Extract the recovered contradictingbiblecontradictions.com archive into Markdown.

Reads the static archive under ``archive/Contradicting Bible Contradictions (archive)/``
and writes:

  content/articles/<slug>.md   one file per article, YAML frontmatter + Markdown body
  content/pages/<slug>.md      one file per page
  content/images/<file>        images referenced by the archive
  content/index.json           catalog: site attribution, articles, pages, books, categories

The author's wording is never altered. The converter only changes markup:
HTML inline tags become Markdown delimiters, whitespace is collapsed the way a
browser collapses it, and site widgets (share buttons, download counters) are dropped.

Usage:  python3 scripts/extract_content.py [--archive DIR] [--out DIR]
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import shutil
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

import yaml
from bs4 import BeautifulSoup, Comment, NavigableString, Tag

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ARCHIVE = ROOT / "archive" / "Contradicting Bible Contradictions (archive)"
DEFAULT_OUT = ROOT / "content"

AUTHOR = "B.J.E. (Ben) Van Noort"
SITE_URL = "https://www.contradictingbiblecontradictions.com/"
SITE_HOST_RE = re.compile(r"^https?://(?:www\.)?contradictingbiblecontradictions\.com", re.I)

# ---------------------------------------------------------------------------
# Canonical Bible
# ---------------------------------------------------------------------------

# (name, group, testament, extra aliases). Aliases include spellings the author
# actually used in the archive (e.g. "Matth", "Habakuk", "Deuteronomium").
_OT, _NT = "Old Testament", "New Testament"
BOOKS: list[tuple[str, str, str, tuple[str, ...]]] = [
    ("Genesis", "Pentateuch", _OT, ("Gen", "Gn")),
    ("Exodus", "Pentateuch", _OT, ("Ex", "Exod")),
    ("Leviticus", "Pentateuch", _OT, ("Lev",)),
    ("Numbers", "Pentateuch", _OT, ("Num",)),
    ("Deuteronomy", "Pentateuch", _OT, ("Deut", "Deuteron", "Deuteronomium", "Deuternomy")),
    ("Joshua", "History", _OT, ("Josh",)),
    ("Judges", "History", _OT, ("Judg",)),
    ("Ruth", "History", _OT, ()),
    ("1 Samuel", "History", _OT, ("1 Sam",)),
    ("2 Samuel", "History", _OT, ("2 Sam",)),
    ("1 Kings", "History", _OT, ("1 Kgs",)),
    ("2 Kings", "History", _OT, ("2 Kgs",)),
    ("1 Chronicles", "History", _OT, ("1 Chr", "1 Chron")),
    ("2 Chronicles", "History", _OT, ("2 Chr", "2 Chron", "2 Chronocles")),
    ("Ezra", "History", _OT, ()),
    ("Nehemiah", "History", _OT, ("Neh", "Nehemia")),
    ("Esther", "History", _OT, ("Esth",)),
    ("Job", "Wisdom", _OT, ()),
    ("Psalms", "Wisdom", _OT, ("Psalm", "Ps", "Psa")),
    ("Proverbs", "Wisdom", _OT, ("Proverb", "Prov")),
    ("Ecclesiastes", "Wisdom", _OT, ("Eccl", "Eccles")),
    ("Song of Solomon", "Wisdom", _OT, ("Song of Songs",)),
    ("Isaiah", "Major Prophets", _OT, ("Isa",)),
    ("Jeremiah", "Major Prophets", _OT, ("Jer",)),
    ("Lamentations", "Major Prophets", _OT, ("Lam",)),
    ("Ezekiel", "Major Prophets", _OT, ("Ezek",)),
    ("Daniel", "Major Prophets", _OT, ("Dan",)),
    ("Hosea", "Minor Prophets", _OT, ("Hos",)),
    ("Joel", "Minor Prophets", _OT, ()),
    ("Amos", "Minor Prophets", _OT, ()),
    ("Obadiah", "Minor Prophets", _OT, ("Obad",)),
    ("Jonah", "Minor Prophets", _OT, ("Jona",)),
    ("Micah", "Minor Prophets", _OT, ("Mic",)),
    ("Nahum", "Minor Prophets", _OT, ("Nah",)),
    ("Habakkuk", "Minor Prophets", _OT, ("Hab", "Habakuk")),
    ("Zephaniah", "Minor Prophets", _OT, ("Zeph",)),
    ("Haggai", "Minor Prophets", _OT, ("Hag",)),
    ("Zechariah", "Minor Prophets", _OT, ("Zech",)),
    ("Malachi", "Minor Prophets", _OT, ("Mal", "Maleachi")),
    ("Matthew", "Gospels", _NT, ("Matt", "Matth", "Mt")),
    ("Mark", "Gospels", _NT, ("Marc", "Mk")),
    ("Luke", "Gospels", _NT, ("Lk",)),
    ("John", "Gospels", _NT, ("Jn",)),
    ("Acts", "Acts", _NT, ("Acts of the Apostles",)),
    ("Romans", "Pauline Epistles", _NT, ("Rom",)),
    ("1 Corinthians", "Pauline Epistles", _NT, ("1 Cor", "1 Corintians")),
    ("2 Corinthians", "Pauline Epistles", _NT, ("2 Cor",)),
    ("Galatians", "Pauline Epistles", _NT, ("Gal",)),
    ("Ephesians", "Pauline Epistles", _NT, ("Eph",)),
    ("Philippians", "Pauline Epistles", _NT, ("Phil",)),
    ("Colossians", "Pauline Epistles", _NT, ("Col",)),
    ("1 Thessalonians", "Pauline Epistles", _NT, ("1 Thess",)),
    ("2 Thessalonians", "Pauline Epistles", _NT, ("2 Thess",)),
    ("1 Timothy", "Pauline Epistles", _NT, ("1 Tim",)),
    ("2 Timothy", "Pauline Epistles", _NT, ("2 Tim",)),
    ("Titus", "Pauline Epistles", _NT, ()),
    ("Philemon", "Pauline Epistles", _NT, ("Philem",)),
    ("Hebrews", "General Epistles", _NT, ("Heb",)),
    ("James", "General Epistles", _NT, ("Jas",)),
    ("1 Peter", "General Epistles", _NT, ("1 Pet",)),
    ("2 Peter", "General Epistles", _NT, ("2 Pet",)),
    ("1 John", "General Epistles", _NT, ()),
    ("2 John", "General Epistles", _NT, ()),
    ("3 John", "General Epistles", _NT, ()),
    ("Jude", "General Epistles", _NT, ()),
    ("Revelation", "Prophecy", _NT, ("Rev", "Revelations")),
]
BOOK_ORDER = {name: i for i, (name, *_rest) in enumerate(BOOKS)}
# The archive labels the Acts category "Acts of the Apostles".
CATEGORY_BOOK_NAME = {"Acts of the Apostles": "Acts"}


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def _build_alias_table() -> dict[str, str]:
    table: dict[str, str] = {}
    roman = {"1": "I", "2": "II", "3": "III"}
    for name, _g, _t, aliases in BOOKS:
        for form in (name, *aliases):
            table[form.lower()] = name
            m = re.match(r"([123]) (.+)", form)
            if m:  # "I Kings", "II Samuel"
                table[f"{roman[m.group(1)]} {m.group(2)}".lower()] = name
    return table


BOOK_ALIASES = _build_alias_table()

# ---------------------------------------------------------------------------
# Bible reference parsing
# ---------------------------------------------------------------------------

_alias_alt = "|".join(
    re.escape(a).replace(r"\ ", r"\s?") for a in sorted(BOOK_ALIASES, key=len, reverse=True)
)
_DASH = r"\s*[-–—]\s*"
_RANGE = rf"(?:{_DASH}\d{{1,3}}(?:\s*:\s*\d{{1,3}})?)?[a-c]?"
# A follow-on item after "," or ";" : either "C:V" or a bare verse "V". It must
# not be the number of a numbered book ("…, 2 Kings 3:4").
_FOLLOW = rf"\s*[,;]\s*(?:and\s+)?(?!\d\s?(?:{_alias_alt})\b)\d{{1,3}}(?:\s*:\s*\d{{1,3}})?{_RANGE}(?![\d:])"
REF_RE = re.compile(
    rf"(?<![\w])(?P<book>{_alias_alt})\.?\s*(?P<first>\d{{1,3}}\s*:\s*\d{{1,3}}{_RANGE})(?P<rest>(?:{_FOLLOW})*)",
    re.I,
)
_ITEM_RE = re.compile(rf"(?:(\d{{1,3}})\s*:\s*)?(\d{{1,3}})((?:{_DASH})(\d{{1,3}})(?:\s*:\s*(\d{{1,3}}))?)?")


def _canonical_book(token: str) -> str | None:
    return BOOK_ALIASES.get(re.sub(r"\s+", " ", re.sub(r"(\d)(\D)", r"\1 \2", token)).lower())


def parse_bible_references(text: str) -> list[str]:
    """Return canonical "Book C:V[-W]" strings found in ``text``, deduplicated, Bible order."""
    found: dict[tuple, str] = {}
    for m in REF_RE.finditer(text):
        token = m.group("book")
        # Book names are capitalized in running text; "mark 3:4" style lower-case is not a citation.
        if not token[:1].isupper() and not token[:1].isdigit():
            continue
        book = _canonical_book(token)
        if book is None:
            continue
        chapter = None
        for part in re.split(r"\s*[,;]\s*(?:and\s+)?", m.group("first") + m.group("rest")):
            item = _ITEM_RE.match(part.strip())
            if not item:
                continue
            ch, v1, has_range, end_a, end_b = item.groups()
            if ch:
                chapter = int(ch)
            if chapter is None:
                continue
            ref = f"{book} {chapter}:{int(v1)}"
            if has_range:
                if end_b:  # cross-chapter range C:V-C2:V2
                    ref += f"-{int(end_a)}:{int(end_b)}"
                elif int(end_a) > int(v1):
                    ref += f"-{int(end_a)}"
            key = (BOOK_ORDER[book], chapter, int(v1), ref)
            found.setdefault(key, ref)
    return [found[k] for k in sorted(found)]


# ---------------------------------------------------------------------------
# SAB contradiction numbers
# ---------------------------------------------------------------------------

_SAB_RE = re.compile(r"SAB\s+[Cc]ontradictions?\s*(\d{1,4}(?:\s*(?:[-–]|,|and)\s*\d{1,4})*)")
_TITLE_RANGE_RE = re.compile(r"SAB Contradictions\s+(\d+)\s*[-–]\s*(\d+)")


def _normalize_sab_numbers(raw: str) -> str:
    raw = re.sub(r"\s*[-–]\s*", "-", raw.strip())
    parts = [p for p in re.split(r"\s*(?:,|and)\s*", raw) if p]
    return ", ".join(parts)


def find_sab_contradiction(title: str, content: Tag) -> str | None:
    m = _TITLE_RANGE_RE.search(title)
    if m:  # series articles: "SAB Contradictions 476 – 492 fully rejected"
        return f"{m.group(1)}-{m.group(2)}"
    # Prefer the article's own citation, which links to the SAB contradiction page.
    for a in content.find_all("a", href=re.compile(r"skepticsannotatedbible\.com", re.I)):
        m = _SAB_RE.search(a.get_text(" "))
        if m:
            return _normalize_sab_numbers(m.group(1))
    m = _SAB_RE.search(content.get_text(" "))
    return _normalize_sab_numbers(m.group(1)) if m else None


# ---------------------------------------------------------------------------
# HTML cleanup
# ---------------------------------------------------------------------------

WIDGET_SELECTORS = (
    "div.addthis_toolbox",  # share buttons
    "span.counter",  # download counter on the WP Download Manager button
    "div.clear",
)
INLINE_MERGE = ("strong", "em", "u", "sup")
TAG_RENAMES = {"b": "strong", "i": "em"}


def clean_content(content: Tag) -> None:
    """Normalize the WordPress markup in place before conversion."""
    for node in content.find_all(string=lambda s: isinstance(s, Comment)):
        node.extract()
    for sel in WIDGET_SELECTORS:
        for node in content.select(sel):
            node.decompose()
    for old, new in TAG_RENAMES.items():
        for node in content.find_all(old):
            node.name = new
    # Bible Gateway paste spans (<span class="text Gen-3-16">) carry no meaning and split
    # formatting runs across span boundaries; only small-caps spans are kept.
    for node in content.find_all("span"):
        if "small-caps" not in (node.get("class") or []):
            node.unwrap()
    # <strong><strong>x</strong></strong> -> <strong>x</strong>
    for name in INLINE_MERGE:
        for node in content.find_all(name):
            if node.find_parent(name) is not None:
                node.unwrap()
    _merge_adjacent(content)


def _merge_adjacent(root: Tag) -> None:
    """Join split runs such as <strong>P</strong><strong>rophecy</strong>.

    Two same-name inline siblings merge when only whitespace separates them; the
    whitespace moves inside, so the text stays identical.
    """
    changed = True
    while changed:
        changed = False
        for node in root.find_all(INLINE_MERGE):
            if node.parent is None:
                continue
            between: list[NavigableString] = []
            nxt = node.next_sibling
            while isinstance(nxt, NavigableString) and not isinstance(nxt, Comment) and not nxt.strip():
                between.append(nxt)
                nxt = nxt.next_sibling
            if isinstance(nxt, Tag) and nxt.name == node.name and nxt.attrs == node.attrs:
                for ws in between:
                    node.append(ws.extract())
                for child in list(nxt.contents):
                    node.append(child.extract())
                nxt.decompose()
                changed = True
    # Re-run the nested-duplicate unwrap: merges can create <strong>..<strong>..</strong></strong>.
    for name in INLINE_MERGE:
        for node in root.find_all(name):
            if node.find_parent(name) is not None:
                node.unwrap()


# ---------------------------------------------------------------------------
# Markdown rendering
# ---------------------------------------------------------------------------

WS_RE = re.compile(r"[ \t\n\r\f\v ]+")
BLOCK_TAGS = {"p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "table",
              "tbody", "thead", "tr", "td", "th", "hr", "figure", "blockquote"}
BR = "\x00BR\x00"  # placeholder for hard line breaks inside inline runs


def escape_text(text: str) -> str:
    text = text.replace("\\", "\\\\")
    text = re.sub(r"([*_`\[\]~])", r"\\\1", text)
    text = re.sub(r"<(?=[A-Za-z/!?])", r"\\<", text)
    text = re.sub(r"&(?=#?\w+;)", "&amp;", text)
    return text


def escape_line_start(line: str) -> str:
    """Escape characters that would start a block construct at the beginning of a line."""
    m = re.match(r"^(\s*)(\d{1,9})([.)])(\s|$)", line)
    if m:
        return f"{m.group(1)}{m.group(2)}\\{m.group(3)}{line[m.end(3):]}"
    if re.match(r"^([-+*]|#{1,6})(\s|$)|^>|^(=+|-+)$", line):
        return "\\" + line
    return line


# Emphasis is emitted as sentinels first and resolved per line, because whether
# "**" can open or close depends on the characters around it (CommonMark
# flanking rules): "text**.**Next" does not parse. Such pairs fall back to
# <strong>/<em> HTML, which renders identically.
STRONG_OPEN, STRONG_CLOSE, EM_OPEN, EM_CLOSE = "\x01", "\x02", "\x03", "\x04"
_SENTINELS = {
    STRONG_OPEN: ("**", "<strong>"), STRONG_CLOSE: ("**", "</strong>"),
    EM_OPEN: ("*", "<em>"), EM_CLOSE: ("*", "</em>"),
}


def _is_punct(c: str) -> bool:
    return unicodedata.category(c)[0] in "PS"


def resolve_emphasis(line: str) -> str:
    pairs: dict[int, int] = {}
    stack: list[int] = []
    for i, c in enumerate(line):
        if c in (STRONG_OPEN, EM_OPEN):
            stack.append(i)
        elif c in (STRONG_CLOSE, EM_CLOSE):
            j = stack.pop()
            pairs[j] = i
            pairs[i] = j
    html: set[int] = set()

    def around(i: int) -> tuple[str, str]:
        s = e = i
        while s > 0 and line[s - 1] in _SENTINELS and s - 1 not in html:
            s -= 1
        while e + 1 < len(line) and line[e + 1] in _SENTINELS and e + 1 not in html:
            e += 1
        prev = ">" if s > 0 and s - 1 in html else (line[s - 1] if s > 0 else " ")
        nxt = "<" if e + 1 in html else (line[e + 1] if e + 1 < len(line) else " ")
        return prev, nxt

    def valid(i: int) -> bool:
        # "*a**b*": a closer touching an opener would merge into one "**" run.
        if (line[i] in (STRONG_OPEN, EM_OPEN) and i > 0
                and line[i - 1] in (STRONG_CLOSE, EM_CLOSE) and i - 1 not in html):
            return False
        prev, nxt = around(i)
        if line[i] in (STRONG_OPEN, EM_OPEN):  # must be left-flanking
            return not nxt.isspace() and (not _is_punct(nxt) or prev.isspace() or _is_punct(prev))
        return not prev.isspace() and (not _is_punct(prev) or nxt.isspace() or _is_punct(nxt))

    changed = True
    while changed:
        changed = False
        for i in sorted(pairs):
            if i not in html and not valid(i):
                html.update((i, pairs[i]))
                changed = True
    return "".join(
        _SENTINELS[c][1 if i in html else 0] if c in _SENTINELS else c for i, c in enumerate(line)
    )


@dataclass
class Ctx:
    slug: str
    article_slugs: set[str]
    page_slugs: set[str]
    images: set[str] = field(default_factory=set)


def map_href(href: str, ctx: Ctx) -> str | None:
    """Rewrite archive-internal links to the Markdown tree; None drops the link."""
    href = href.strip()
    m = re.match(r"^\.\./articles/([^/#?]+)\.html(#.*)?$", href)
    if m:
        return f"../articles/{m.group(1)}.md{m.group(2) or ''}"
    m = re.match(r"^\.\./pages/([^/#?]+)\.html(#.*)?$", href)
    if m:
        return f"../pages/{m.group(1)}.md{m.group(2) or ''}"
    m = re.match(r"^\.\./categories/([^/#?]+)\.html$", href)
    if m:  # categories have no Markdown file; point at the original WordPress category URL
        return f"{SITE_URL}category/{m.group(1)}/"
    if SITE_HOST_RE.match(href):
        if "/wp-admin/" in href:  # footnote anchors copied from the WP editor; no usable target
            return None
        path = SITE_HOST_RE.sub("", href)
        m = re.match(r"^/(?:\d{4}/\d{2}/)?([^/?#]+)/?$", path)
        if m and m.group(1) in ctx.article_slugs:
            return f"../articles/{m.group(1)}.md"
        m = re.match(r"^/\?wpdmpro=([\w-]+)$", path)
        if m and m.group(1) in ctx.page_slugs:
            return f"../pages/{m.group(1)}.md"
    return href


def md_url(url: str) -> str:
    return f"<{url}>" if re.search(r"[\s()<>]", url) else url


class Renderer:
    def __init__(self, ctx: Ctx):
        self.ctx = ctx

    # -- inline -------------------------------------------------------------

    def inline(self, node) -> str:
        if isinstance(node, Comment):
            return ""
        if isinstance(node, NavigableString):
            return escape_text(WS_RE.sub(" ", str(node)))
        name = node.name
        if name == "br":
            return BR
        if name == "img":
            return self.image(node)
        inner = "".join(self.inline(c) for c in node.children)
        if name == "strong":
            return self.wrap(inner, STRONG_OPEN, STRONG_CLOSE)
        if name == "em":
            return self.wrap(inner, EM_OPEN, EM_CLOSE)
        if name == "u":
            return self.wrap(inner, "<u>", "</u>")
        if name == "sup":
            return self.wrap(inner, "<sup>", "</sup>")
        if name == "span" and "small-caps" in (node.get("class") or []):
            return self.wrap(inner, '<span class="small-caps">', "</span>")
        if name == "a":
            href = node.get("href")
            target = map_href(href, self.ctx) if href else None
            if not target or not inner.strip():
                return inner
            lead, core, trail = _split_ws(inner)
            return f"{lead}[{core}]({md_url(target)}){trail}"
        return inner  # span, other wrappers: unwrap

    @staticmethod
    def wrap(inner: str, open_: str, close: str | None = None) -> str:
        close = open_ if close is None else close
        lead, core, trail = _split_ws(inner)
        if not core.replace(BR, "").strip():
            return inner
        # Keep line breaks outside the delimiters so emphasis never spans a hard break.
        segments = core.split(BR)
        out = []
        for seg in segments:
            sl, sc, st = _split_ws(seg)
            out.append(f"{sl}{open_}{sc}{close}{st}" if sc else seg)
        return lead + BR.join(out) + trail

    def image(self, node: Tag) -> str:
        src = node.get("src", "")
        fname = Path(src).name
        self.ctx.images.add(fname)
        alt = node.get("alt") or node.get("title") or ""
        title = node.get("title")
        t = f' "{title}"' if title else ""
        return f"![{escape_text(alt)}](../images/{fname}{t})"

    # -- blocks -------------------------------------------------------------

    def blocks(self, parent: Tag) -> list[str]:
        out: list[str] = []
        run: list = []

        def flush():
            if run:
                para = self.paragraph(run)
                if para:
                    out.append(para)
                run.clear()

        for child in parent.children:
            if isinstance(child, Tag) and child.name in BLOCK_TAGS:
                flush()
                out.extend(self.block(child))
            else:
                run.append(child)
        flush()
        return out

    def paragraph(self, nodes) -> str:
        text = "".join(self.inline(n) for n in nodes)
        return self.finish_lines(text)

    @staticmethod
    def finish_lines(text: str) -> str:
        # A double <br/> renders as a blank line, so it becomes a paragraph break.
        groups: list[list[str]] = [[]]
        for ln in (ln.strip() for ln in text.split(BR)):
            if ln:
                groups[-1].append(escape_line_start(resolve_emphasis(ln)))
            elif groups[-1]:
                groups.append([])
        return "\n\n".join("\\\n".join(g) for g in groups if g)

    def block(self, node: Tag) -> list[str]:
        name = node.name
        if name == "p":
            para = self.paragraph(node.children)
            return [para] if para else []
        if name in ("h1", "h2", "h3", "h4", "h5", "h6"):
            text = self.finish_lines("".join(self.inline(c) for c in node.children))
            if not text:
                return []
            text = re.sub(r"\\?\n+", " ", text)
            return [f"{'#' * int(name[1])} {text}"]
        if name == "hr":
            return ["---"]
        if name in ("ul", "ol"):
            return [self.list_block(node)]
        if name == "table":
            return [self.table(node)]
        # div, figure, blockquote, stray li/tr/td: treat as containers
        inner = self.blocks(node)
        if name == "blockquote":
            return ["\n".join("> " + ln if ln else ">" for ln in "\n\n".join(inner).split("\n"))]
        return inner

    def list_block(self, node: Tag) -> str:
        items = []
        for i, li in enumerate(node.find_all("li", recursive=False), 1):
            marker = f"{i}." if node.name == "ol" else "-"
            body = "\n\n".join(self.blocks(li)) or ""
            body = body.replace("\n", "\n" + " " * (len(marker) + 1))
            items.append(f"{marker} {body}".rstrip())
        return "\n".join(items)

    def table(self, node: Tag) -> str:
        rows = []
        for tr in node.find_all("tr"):
            cells = []
            for td in tr.find_all(["td", "th"], recursive=False):
                parts = self.blocks(td)
                cell = "<br><br>".join(p.replace("\\\n", "<br>").replace("\n\n", "<br><br>") for p in parts)
                cells.append(cell.replace("|", "\\|") or " ")
            rows.append(cells)
        width = max(len(r) for r in rows)
        rows = [r + [" "] * (width - len(r)) for r in rows]
        lines = ["| " + " | ".join(rows[0]) + " |", "|" + "---|" * width]
        lines += ["| " + " | ".join(r) + " |" for r in rows[1:]]
        return "\n".join(lines)

    def render(self, content: Tag) -> str:
        return "\n\n".join(b for b in self.blocks(content) if b.strip()) + "\n"


def _split_ws(s: str) -> tuple[str, str, str]:
    core = s.strip(" ")
    if not core:
        return s, "", ""
    start = s.index(core)
    return s[:start], core, s[start + len(core):]


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------


@dataclass
class Doc:
    slug: str
    type: str
    title: str
    date: str | None
    date_display: str | None
    raw_categories: list[str]
    books: list[str]
    categories: list[str]
    bible_references: list[str]
    sab_contradiction: str | None
    body: str
    plain_text: str

    @property
    def word_count(self) -> int:
        return len(self.plain_text.split())

    @property
    def excerpt(self) -> str:
        text = WS_RE.sub(" ", self.plain_text).strip()
        if len(text) <= 240:
            return text
        cut = text[:240].rsplit(" ", 1)[0]
        return cut.rstrip(",;:") + "…"


def parse_category_index(archive: Path) -> tuple[dict[str, str], dict[str, dict]]:
    """Return ({label: book name}, {label: thematic category info}) from categories/index.html."""
    soup = BeautifulSoup((archive / "categories" / "index.html").read_text(encoding="utf-8"), "html.parser")
    book_labels: dict[str, str] = {}
    themes: dict[str, dict] = {}
    for section in soup.select("section.group"):
        heading = section.find("h2").get_text(strip=True)
        for a in section.select("a.title"):
            label = a.get_text()
            slug = Path(a["href"]).stem
            count = int(a.find_next_sibling("span").get_text())
            if heading == "Bible books":
                name = CATEGORY_BOOK_NAME.get(label, label)
                if name not in BOOK_ORDER:
                    raise ValueError(f"unknown Bible book category: {label!r}")
                book_labels[label] = name
            else:
                themes[label] = {"name": label, "slug": slug, "group": heading, "archive_count": count}
    return book_labels, themes


def parse_date(text: str | None) -> tuple[str | None, str | None]:
    if not text:
        return None, None
    display = WS_RE.sub(" ", text).strip()
    return dt.datetime.strptime(display, "%d %B %Y").date().isoformat(), display


def load_doc(path: Path, kind: str, ctx: Ctx, book_labels: dict, themes: dict) -> Doc:
    soup = BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser")
    title = soup.select_one("h1.page-title").get_text()
    meta = soup.select_one("p.meta")
    date_text = None
    if meta:
        date_text = "".join(s for s in meta.find_all(string=True, recursive=False)).strip() or None
    # html.parser keeps <div class="cats"> inside <p class="meta">; search the header to be safe.
    raw_categories = [a.get_text() for a in soup.select("header.article-head div.cats a")]
    unknown = [c for c in raw_categories if c not in book_labels and c not in themes]
    if unknown:
        raise ValueError(f"{path.name}: categories missing from index: {unknown}")

    books = sorted({book_labels[c] for c in raw_categories if c in book_labels}, key=BOOK_ORDER.get)
    categories = [c for c in raw_categories if c in themes]
    if "Uncategorized" in categories and (books or len(categories) > 1):
        categories.remove("Uncategorized")

    content = soup.select_one("div.content")
    sab = find_sab_contradiction(title, content) if kind == "article" else None
    clean_content(content)
    body = Renderer(ctx).render(content)
    plain = WS_RE.sub(" ", content.get_text(" ")).strip()
    date, date_display = parse_date(date_text)
    return Doc(
        slug=path.stem, type=kind, title=title, date=date, date_display=date_display,
        raw_categories=raw_categories, books=books, categories=categories,
        bible_references=parse_bible_references(content.get_text(" ").replace("\xa0", " ")),
        sab_contradiction=sab, body=body, plain_text=plain,
    )


def frontmatter(doc: Doc) -> str:
    data = {
        "title": doc.title,
        "slug": doc.slug,
        "type": doc.type,
        "date": doc.date,
        "date_display": doc.date_display,
        "author": AUTHOR,
        "source_url": f"{SITE_URL}{doc.slug}/",
        "books": doc.books,
        "categories": doc.categories,
        "raw_categories": doc.raw_categories,
        "bible_references": doc.bible_references,
        "sab_contradiction": doc.sab_contradiction,
    }
    if doc.type == "page":
        del data["sab_contradiction"]
    dumped = yaml.safe_dump(data, sort_keys=False, allow_unicode=True, width=1000)
    return f"---\n{dumped}---\n\n"


def catalog_entry(doc: Doc, out: Path) -> dict:
    entry = {
        "slug": doc.slug,
        "title": doc.title,
        "date": doc.date,
        "date_display": doc.date_display,
        "books": doc.books,
        "categories": doc.categories,
        "bible_references": doc.bible_references,
        "sab_contradiction": doc.sab_contradiction,
        "word_count": doc.word_count,
        "excerpt": doc.excerpt,
        "file": f"{doc.type}s/{doc.slug}.md",
        "source_url": f"{SITE_URL}{doc.slug}/",
    }
    if doc.type == "page":
        del entry["sab_contradiction"], entry["books"], entry["categories"]
    return entry


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--archive", type=Path, default=DEFAULT_ARCHIVE)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = ap.parse_args()
    archive, out = args.archive, args.out

    book_labels, themes = parse_category_index(archive)
    article_paths = sorted((archive / "articles").glob("*.html"))
    page_paths = sorted((archive / "pages").glob("*.html"))
    article_slugs = {p.stem for p in article_paths}
    page_slugs = {p.stem for p in page_paths}

    for sub in ("articles", "pages", "images"):
        target = out / sub
        if target.exists():
            shutil.rmtree(target)
        target.mkdir(parents=True)

    docs: list[Doc] = []
    images: set[str] = set()
    for kind, paths in (("article", article_paths), ("page", page_paths)):
        for path in paths:
            ctx = Ctx(path.stem, article_slugs, page_slugs)
            doc = load_doc(path, kind, ctx, book_labels, themes)
            images |= ctx.images
            (out / f"{kind}s" / f"{doc.slug}.md").write_text(frontmatter(doc) + doc.body, encoding="utf-8")
            docs.append(doc)

    for fname in sorted(images | {p.name for p in (archive / "images").iterdir() if p.is_file()}):
        shutil.copy2(archive / "images" / fname, out / "images" / fname)

    articles = sorted((d for d in docs if d.type == "article"), key=lambda d: (d.date or "", d.slug))
    pages = [d for d in docs if d.type == "page"]

    books_index = []
    for name, group, testament, _aliases in BOOKS:
        slugs = [d.slug for d in articles if name in d.books]
        books_index.append({
            "name": name, "slug": slugify(name), "testament": testament, "group": group,
            "article_count": len(slugs), "article_slugs": slugs,
        })
    categories_index = []
    for label, info in themes.items():
        slugs = [d.slug for d in articles if label in d.categories]
        categories_index.append({**info, "article_count": len(slugs), "article_slugs": slugs})

    catalog = {
        "site": {
            "title": "Contradicting Bible Contradictions",
            "author": AUTHOR,
            "original_url": SITE_URL,
            "recovery_note": (
                "Recovered from the Internet Archive (last snapshot 11 October 2026) after the "
                "domain lapsed in 2026, then extracted to Markdown. The author's wording is unchanged."
            ),
            "license_notice": (
                "The original site permitted free copying with the source credited. "
                f"Source: {AUTHOR}, {SITE_URL}"
            ),
            "generated_by": "scripts/extract_content.py",
        },
        "counts": {
            "articles": len(articles), "pages": len(pages), "images": len(images),
            "books_with_articles": sum(1 for b in books_index if b["article_count"]),
        },
        "articles": [catalog_entry(d, out) for d in articles],
        "pages": [catalog_entry(d, out) for d in pages],
        "books": books_index,
        "categories": categories_index,
    }
    (out / "index.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(articles)} articles, {len(pages)} pages, {len(images)} images -> {out}")


if __name__ == "__main__":
    main()
