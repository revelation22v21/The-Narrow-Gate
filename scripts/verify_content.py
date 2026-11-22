#!/usr/bin/env python3
"""Verify content/ against the archive produced by extract_content.py.

Checks:
  1. 199 article and 4 page Markdown files exist (one per archive HTML file).
  2. Every file has YAML frontmatter that loads, with the required keys and types.
  3. Text fidelity: each Markdown body is rendered with markdown-it (CommonMark + GFM
     tables) and its text must equal the text of the archive's <div class="content">
     (minus dropped widgets), ignoring whitespace only. Bold, italic and link text
     are compared the same way, so a delimiter that failed to parse is caught.
  4. No raw HTML in the Markdown other than the allowed inline tags; no empty bodies.
  5. content/index.json is valid and its counts and file paths match the tree.

Exit status is non-zero on any failure.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import yaml
from bs4 import BeautifulSoup
from markdown_it import MarkdownIt

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_content import (  # noqa: E402
    BOOKS, DEFAULT_ARCHIVE, DEFAULT_OUT, TAG_RENAMES, WIDGET_SELECTORS,
)

REQUIRED = {
    "title": str, "slug": str, "type": str, "date": (str, type(None)),
    "date_display": (str, type(None)), "author": str, "source_url": str,
    "books": list, "categories": list, "raw_categories": list, "bible_references": list,
}
ALLOWED_HTML = re.compile(r'</?(?:u|sup|strong|em)>|<span class="small-caps">|</span>|<br>')
MD = MarkdownIt("commonmark", {"html": True}).enable("table")
NOSPACE = re.compile(r"\s+")


def squash(text: str) -> str:
    return NOSPACE.sub("", text.replace("\xa0", " "))


def source_content(html_path: Path):
    soup = BeautifulSoup(html_path.read_text(encoding="utf-8"), "html.parser")
    content = soup.select_one("div.content")
    for sel in WIDGET_SELECTORS:
        for node in content.select(sel):
            node.decompose()
    for a in content.find_all("a", href=re.compile("/wp-admin/")):
        a.unwrap()  # extractor drops these dead WP-editor footnote links, keeping the text
    for old, new in TAG_RENAMES.items():
        for node in content.find_all(old):
            node.name = new
    return content


def emphasis(root, name: str) -> str:
    """Whitespace-free text covered by <name>, counted once per character."""
    return squash("".join(
        s for s in root.find_all(string=True) if s.find_parent(name) is not None
    ))


def link_text(root) -> str:
    return squash("".join(a.get_text() for a in root.find_all("a") if a.get("href") and a.get_text().strip()))


def split_frontmatter(text: str):
    m = re.match(r"^---\n(.*?\n)---\n\n?(.*)$", text, re.S)
    if not m:
        return None, text
    return yaml.safe_load(m.group(1)), m.group(2)


def main() -> int:
    archive, out = DEFAULT_ARCHIVE, DEFAULT_OUT
    failures: list[str] = []
    fail = failures.append

    sources = {"article": sorted((archive / "articles").glob("*.html")),
               "page": sorted((archive / "pages").glob("*.html"))}
    expected = {"article": 199, "page": 4}
    stats = {"files": 0, "chars": 0}

    for kind, paths in sources.items():
        md_files = sorted((out / f"{kind}s").glob("*.md"))
        if len(md_files) != expected[kind] or len(paths) != expected[kind]:
            fail(f"{kind}: expected {expected[kind]}, archive has {len(paths)}, content has {len(md_files)}")
        if {p.stem for p in md_files} != {p.stem for p in paths}:
            fail(f"{kind}: slug sets differ between archive and content")

        for html_path in paths:
            md_path = out / f"{kind}s" / f"{html_path.stem}.md"
            name = f"{kind}s/{md_path.name}"
            if not md_path.exists():
                fail(f"{name}: missing")
                continue
            stats["files"] += 1
            try:
                meta, body = split_frontmatter(md_path.read_text(encoding="utf-8"))
            except yaml.YAMLError as exc:
                fail(f"{name}: YAML error {exc}")
                continue
            if not isinstance(meta, dict):
                fail(f"{name}: no frontmatter")
                continue
            for key, typ in REQUIRED.items():
                if key not in meta or not isinstance(meta[key], typ):
                    fail(f"{name}: frontmatter key {key!r} missing or wrong type")
            if meta.get("slug") != md_path.stem or meta.get("type") != kind:
                fail(f"{name}: slug/type mismatch")
            if meta.get("date") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", meta["date"]):
                fail(f"{name}: bad date {meta['date']!r}")
            if not body.strip():
                fail(f"{name}: empty body")

            for tag in re.findall(r"</?[a-zA-Z][^>\n]*>", ALLOWED_HTML.sub("", body)):
                fail(f"{name}: raw HTML in Markdown: {tag}")

            src = source_content(html_path)
            rendered = BeautifulSoup(MD.render(body), "html.parser")
            a, b = squash(src.get_text()), squash(rendered.get_text())
            stats["chars"] += len(a)
            if a != b:
                i = next((k for k in range(min(len(a), len(b))) if a[k] != b[k]), min(len(a), len(b)))
                fail(f"{name}: text differs at {i}: source …{a[max(0, i-40):i+40]}… vs md …{b[max(0, i-40):i+40]}…")
            for tag in ("strong", "em", "u"):
                if emphasis(src, tag) != emphasis(rendered, tag):
                    fail(f"{name}: <{tag}> text differs after rendering")
            if link_text(src) != link_text(rendered):
                fail(f"{name}: link text differs after rendering")

    # index.json
    try:
        catalog = json.loads((out / "index.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"index.json: {exc}")
        catalog = {}
    if catalog:
        if len(catalog["articles"]) != 199 or len(catalog["pages"]) != 4:
            fail("index.json: wrong article/page counts")
        for entry in catalog["articles"] + catalog["pages"]:
            if not (out / entry["file"]).exists():
                fail(f"index.json: missing file {entry['file']}")
        if len(catalog["books"]) != 66 or [b["name"] for b in catalog["books"]] != [b[0] for b in BOOKS]:
            fail("index.json: books are not the 66 canonical books in order")
        by_slug = {e["slug"]: e for e in catalog["articles"]}
        for book in catalog["books"]:
            if book["article_count"] != len(book["article_slugs"]):
                fail(f"index.json: count mismatch for {book['name']}")
            for s in book["article_slugs"]:
                if book["name"] not in by_slug[s]["books"]:
                    fail(f"index.json: {s} listed under {book['name']} but not tagged")
        for cat in catalog["categories"]:
            if cat["article_count"] != len(cat["article_slugs"]):
                fail(f"index.json: count mismatch for category {cat['name']}")
        for key in ("author", "original_url", "recovery_note", "license_notice"):
            if not catalog["site"].get(key):
                fail(f"index.json: site.{key} missing")

    for msg in failures:
        print("FAIL", msg)
    print(f"checked {stats['files']} files, {stats['chars']} non-space source characters, "
          f"{len(failures)} failures")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
