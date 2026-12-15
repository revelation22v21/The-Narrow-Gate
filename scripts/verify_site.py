#!/usr/bin/env python3
"""Verify the generated site/ against content/.

Checks:
  1. Every expected page exists: 199 articles, 4 pages, 66 books, 19 categories, the
     three index pages, 404.html, sitemap.xml, robots.txt, _redirects and the assets.
  2. Verbatim fidelity: for each article and page, the text of its [data-verbatim]
     regions (passage card, prose, verdict) in document order must equal the Markdown
     body rendered with markdown-it, ignoring whitespace only. Bold, italic, underline,
     superscript and link text are compared the same way.
  3. Every local <a href>, <img src>, <link href> and <script src> in every HTML file
     resolves to a file in site/, and every #fragment resolves to an id in its target.
  4. Reports side-by-side card coverage, file count and average HTML page size.

Exit status is non-zero on any failure.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

import yaml
from bs4 import BeautifulSoup
from markdown_it import MarkdownIt
from build_site import published_body

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
WEB_ROOT = ROOT / "site"
SITE = WEB_ROOT / "bible"
MD = MarkdownIt("commonmark", {"html": True}).enable("table")
NOSPACE = re.compile(r"\s+")
FRONTMATTER = re.compile(r"^---\n(.*?\n)---\n\n?(.*)$", re.S)


def squash(text: str) -> str:
    return NOSPACE.sub("", text.replace("\xa0", " "))


def tagged(root, name: str) -> str:
    return squash("".join(s for s in root.find_all(string=True) if s.find_parent(name) is not None))


def verbatim_regions(soup):
    regions = soup.select("[data-verbatim]")
    return [r for r in regions if r.find_parent(attrs={"data-verbatim": True}) is None]


def compare(name: str, md_body: str, page: BeautifulSoup, fail) -> bool:
    regions = verbatim_regions(page)
    if not regions:
        fail(f"{name}: no [data-verbatim] region")
        return False
    src = BeautifulSoup(MD.render(md_body), "html.parser")
    wrapper = BeautifulSoup("<div></div>", "html.parser")
    holder = wrapper.div
    for r in regions:
        holder.append(BeautifulSoup(str(r), "html.parser"))
    a, b = squash(src.get_text()), squash(holder.get_text())
    ok = True
    if a != b:
        i = next((k for k in range(min(len(a), len(b))) if a[k] != b[k]), min(len(a), len(b)))
        fail(f"{name}: text differs at {i}: md …{a[max(0, i-40):i+40]}… vs html …{b[max(0, i-40):i+40]}…")
        ok = False
    for tag in ("strong", "em", "u", "sup"):
        if tagged(src, tag) != tagged(holder, tag):
            fail(f"{name}: <{tag}> text differs")
            ok = False
    src_links = squash("".join(x.get_text() for x in src.find_all("a") if x.get("href")))
    out_links = squash("".join(x.get_text() for x in holder.find_all("a") if x.get("href")))
    if src_links != out_links:
        fail(f"{name}: link text differs")
        ok = False
    return ok


def main() -> int:
    failures: list[str] = []
    fail = failures.append
    catalog = json.loads((CONTENT / "index.json").read_text(encoding="utf-8"))

    expected = ["index.html", "books/index.html", "categories/index.html", "404.html", "sitemap.xml", "robots.txt",
                "_redirects", "assets/style.css", "assets/app.js", "assets/search-index.js", "assets/favicon.svg",
                "assets/images/b0b9aeef83148c2f.png"]
    expected += [f"articles/{a['slug']}/index.html" for a in catalog["articles"]]
    expected += [f"pages/{p['slug']}/index.html" for p in catalog["pages"]]
    expected += [f"books/{b['slug']}/index.html" for b in catalog["books"]]
    expected += [f"categories/{c['slug']}/index.html" for c in catalog["categories"]]
    for rel in expected:
        if not (SITE / rel).is_file():
            fail(f"missing {rel}")
    counts = {"articles": len(catalog["articles"]), "pages": len(catalog["pages"]),
              "books": len(catalog["books"]), "categories": len(catalog["categories"])}
    if counts != {"articles": 199, "pages": 4, "books": 66, "categories": 19}:
        fail(f"unexpected catalog counts {counts}")

    # Fidelity
    checked = chars = cards = verdicts = 0
    card_sides: dict[int, int] = {}
    for kind, entries in (("articles", catalog["articles"]), ("pages", catalog["pages"])):
        for entry in entries:
            out = SITE / kind / entry["slug"] / "index.html"
            if not out.exists():
                continue
            m = FRONTMATTER.match((CONTENT / entry["file"]).read_text(encoding="utf-8"))
            yaml.safe_load(m.group(1))
            body = published_body(entry["slug"], m.group(2))
            page = BeautifulSoup(out.read_text(encoding="utf-8"), "html.parser")
            checked += 1
            chars += len(squash(BeautifulSoup(MD.render(body), "html.parser").get_text()))
            compare(f"{kind}/{entry['slug']}", body, page, fail)
            card = page.select_one(".compare-card")
            if card:
                cards += 1
                n = len(card.select(".side-q"))
                card_sides[n] = card_sides.get(n, 0) + 1
            if page.select_one(".verdict-box"):
                verdicts += 1

    # Links and assets
    html_files = sorted(SITE.rglob("*.html"))
    ids_cache: dict[Path, set[str]] = {}

    def ids_of(path: Path) -> set[str]:
        if path not in ids_cache:
            s = BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser")
            ids_cache[path] = {t["id"] for t in s.find_all(id=True)}
        return ids_cache[path]

    links = 0
    total_bytes = 0
    for f in html_files:
        text = f.read_text(encoding="utf-8")
        total_bytes += len(text.encode("utf-8"))
        soup = BeautifulSoup(text, "html.parser")
        ids_cache[f] = {t["id"] for t in soup.find_all(id=True)}
        refs = [(t, "href") for t in soup.find_all(["a", "link"], href=True)] + \
               [(t, "src") for t in soup.find_all(["img", "script"], src=True)]
        for tag, attr in refs:
            url = tag[attr]
            parts = urlsplit(url)
            if parts.scheme in ("http", "https", "mailto", "data") or url.startswith("//"):
                continue
            links += 1
            rel = f.relative_to(SITE)
            if not parts.path:
                target = f
            elif parts.path.startswith("/"):
                target = WEB_ROOT / unquote(parts.path.lstrip("/"))
            else:
                target = (f.parent / unquote(parts.path)).resolve()
            if parts.path.endswith("/") or (target.exists() and target.is_dir()):
                target = target / "index.html"
            if not target.is_file():
                fail(f"{rel}: broken {attr} {url}")
                continue
            if WEB_ROOT.resolve() not in target.resolve().parents:
                fail(f"{rel}: {attr} {url} points outside site/")
                continue
            if parts.fragment and target.suffix == ".html" and parts.fragment not in ids_of(target):
                fail(f"{rel}: missing #{parts.fragment} in {url}")

    # Sitemap and redirects sanity
    sitemap = (SITE / "sitemap.xml").read_text(encoding="utf-8") if (SITE / "sitemap.xml").exists() else ""
    n_urls = sitemap.count("<loc>")
    if n_urls != 1 + 2 + 199 + 4 + 66 + 19:
        fail(f"sitemap.xml has {n_urls} URLs")
    for a in catalog["articles"]:
        if f"/{a['slug']}/ /articles/{a['slug']}/ 301" not in (SITE / "_redirects").read_text(encoding="utf-8"):
            fail(f"_redirects: no rule for {a['slug']}")
            break
    footer_missing = [str(f.relative_to(SITE)) for f in html_files
                      if "About Ben Van Noort" not in f.read_text(encoding="utf-8")
                      or "contradictingbiblecontradictions.com" not in f.read_text(encoding="utf-8")]
    if footer_missing:
        fail(f"attribution footer missing on {len(footer_missing)} pages, e.g. {footer_missing[:3]}")

    all_files = [p for p in SITE.rglob("*") if p.is_file()]
    for msg in failures:
        print("FAIL", msg)
    print(f"fidelity: {checked} documents ({chars} non-space characters) checked against content/")
    print(f"side-by-side cards: {cards} of {len(catalog['articles'])} articles "
          f"(by sides: {', '.join(f'{k}: {v}' for k, v in sorted(card_sides.items()))}); verdict callouts: {verdicts}")
    print(f"links: {links} local href/src checked across {len(html_files)} HTML files")
    print(f"files: {len(all_files)} total, {sum(p.stat().st_size for p in all_files) / 1024:.0f} KiB; "
          f"average HTML page {total_bytes / len(html_files) / 1024:.1f} KiB")
    print(f"{len(failures)} failures")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
