"""Ben's words in the built site match content/ word for word.

content/articles/*.md and content/pages/*.md were checked character for character against archive/. This script reads the
data blobs embedded in mockups-v4/index.html and mockups-v4/book.html, flattens every article (title, side labels,
quotes, references, body, verdict) and every page to plain text, and compares the word sequence with the Markdown source.
Markup and whitespace are ignored (emphasis, links, tables, line breaks, image tags); any added, dropped or changed
character is reported with context.

Usage: python3 scripts/mockups_v4/check_text.py
"""
import difflib
import html
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "mockups-v4"
CONTENT = ROOT / "content"


BLOCK = {"p", "br", "li", "blockquote", "div", "h1", "h2", "h3", "h4", "tr", "td", "th"}


class _Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []

    def handle_data(self, d):
        self.out.append(d)

    def handle_starttag(self, tag, attrs=None):
        if tag in BLOCK:
            self.out.append(" ")

    def handle_endtag(self, tag):
        self.handle_starttag(tag)


def html_words(s: str) -> list:
    p = _Text()
    p.feed(s or "")
    return words(" ".join(p.out))


def table(m) -> str:
    """A Markdown pipe table keeps its cell text; the separator row and the pipes are markup."""
    rows = m.group(0).strip("\n").split("\n")
    return "\n".join(r.strip().strip("|").replace("|", " ") for i, r in enumerate(rows) if i != 1) + "\n"


def md_words(md: str) -> list:
    body = md.split("\n---\n", 1)[1] if md.startswith("---\n") else md
    # backslash escapes are literal characters: park them in the private-use area until the markup is gone
    body = re.sub(r"\\([\\`*_{}\[\]()#+\-.!|<>~\"'$])", lambda m: chr(0xE000 + ord(m.group(1))), body)
    body = re.sub(r"\\\n", "\n", body)                                       # hard line breaks
    body = re.sub(r"!\[[^\]]*\]\([^)]*\)(\{[^}]*\})?", " ", body)          # images (the HTML side keeps only the <img> tag)
    body = re.sub(r"\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?", r"\1", body)       # links keep their text
    body = re.sub(r"<[^>]+>", "", body)                                     # inline HTML
    body = re.sub(r"(?m)^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+(?=\S))", "", body)  # headings, quotes, bullets
    body = re.sub(r"(?m)^[ \t]*([-*_])([ \t]*\1){2,}[ \t]*$", " ", body)      # horizontal rules
    body = re.sub(r"(?m)^\|.*\|[ \t]*\n\|[ :|-]*-[ :|-]*\|[ \t]*\n(?:\|.*\|[ \t]*(?:\n|$))*", table, body)  # pipe tables
    body = re.sub(r"(\*{1,3}|_{1,3})(?=\S)|(?<=\S)(\*{1,3}|_{1,3})", "", body)  # emphasis markers
    body = re.sub(r"[\ue000-\ue0ff]", lambda m: chr(ord(m.group(0)) - 0xE000), body)
    return words(html.unescape(body))


def words(t: str) -> list:
    """Whitespace is markup's business (inline tags, line breaks), so compare the characters with it removed."""
    return list(re.sub(r"[\s\u200b]+", "", t))


def blob(path: Path, pattern: str) -> dict:
    return json.loads(re.search(pattern, path.read_text(), re.S).group(1))


def front(md: str) -> dict:
    head = md.split("\n---\n", 1)[0]
    m = re.search(r"(?m)^title: (.*)$", head)
    t = m.group(1).strip()
    if t[:1] in "'\"":
        t = t[1:-1].replace("''", "'") if t[0] == "'" else json.loads(t)
    return {"title": t}


def compare(where: str, got: list, want: list, problems: list):
    if got == want:
        return
    sm = difflib.SequenceMatcher(None, want, got, autojunk=False)
    for op, a1, a2, b1, b2 in sm.get_opcodes():
        if op == "equal":
            continue
        ctx = "".join(want[max(0, a1 - 24):a1])
        old, new = ascii("".join(want[a1:a2])), ascii("".join(got[b1:b2]))
        problems.append(f"{where}: {op} …{ctx}{old} -> {new}")


def site_article(a: dict) -> list:
    out = []
    for side in a.get("sides") or []:
        out += html_words(side.get("l", ""))
        for q in side.get("p", []):
            out += html_words(q.get("q", "")) + words(q.get("r", ""))
    return out + html_words(a.get("body", "")) + html_words(a.get("v", ""))


def book_article(a: dict) -> list:
    out = []
    for side in a.get("sides") or []:
        out += html_words(side.get("l", "")) + html_words(side.get("h", ""))
    return out + html_words(a.get("body", "")) + html_words(a.get("v", ""))


def main():
    problems = []
    md_art = {p.stem: p.read_text() for p in (CONTENT / "articles").glob("*.md")}
    md_page = {p.stem: p.read_text() for p in (CONTENT / "pages").glob("*.md")}
    site = blob(OUT / "index.html", r'<script id="data" type="application/json">(.*?)</script>')
    book = blob(OUT / "book.html", r'<script type="application/json" id="data">(.*?)</script>')

    arts = {a["s"]: a for a in site["arts"]}
    if set(arts) != set(md_art):
        problems.append(f"index.html: article set differs from content/articles: {sorted(set(arts) ^ set(md_art))[:5]}")
    for slug, md in md_art.items():
        if slug not in arts:
            continue
        a = arts[slug]
        if a["t"] != front(md)["title"]:
            problems.append(f"index.html {slug}: title {a['t']!r} != {front(md)['title']!r}")
        compare(f"index.html {slug}", site_article(a), md_words(md), problems)
    for slug, p in site["pages"].items():
        if p["t"] != front(md_page[slug])["title"]:
            problems.append(f"index.html page {slug}: title differs")
        compare(f"index.html page {slug}", html_words(p["body"]), md_words(md_page[slug]), problems)

    docs = book["docs"]
    for slug, md in {**md_art, **md_page}.items():
        d = docs.get(slug)
        if d is None:
            problems.append(f"book.html: {slug} missing")
            continue
        if d["t"] != front(md)["title"]:
            problems.append(f"book.html {slug}: title {d['t']!r} != {front(md)['title']!r}")
        compare(f"book.html {slug}", book_article(d), md_words(md), problems)

    n = len(md_art) + len(md_page)
    print(f"Ben's text: {len(arts)} articles and {len(site['pages'])} pages in index.html, {n} documents in book.html, against content/")
    print("\n".join(problems[:60]) if problems else "text OK: every word matches content/")
    if len(problems) > 60:
        print(f"… and {len(problems) - 60} more")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
