#!/usr/bin/env python3
"""Refresh the content versions on /interactive/'s CSS and JavaScript URLs."""

import argparse
import hashlib
import re
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site"
PAGE = SITE / "interactive" / "index.html"
ASSETS = (
    ("href", "tokens.css"),
    ("href", "styles.css"),
    ("href", "interactive.css"),
    ("src", "nav.js"),
    ("src", "data/interactive-studies.js"),
    ("src", "interactive.js"),
)


def versioned_html(html: str) -> str:
    for attr, path in ASSETS:
        # Keep the version stable across Git checkouts with different line endings.
        content = (SITE / path).read_bytes().replace(b"\r\n", b"\n")
        version = hashlib.sha256(content).hexdigest()[:12]
        pattern = rf'\b{attr}="/{re.escape(path)}(?:\?v=[\w.-]+)?"'
        html, count = re.subn(pattern, f'{attr}="/{path}?v={version}"', html)
        if count != 1:
            raise ValueError(f"Expected one /{path} reference in site/interactive/index.html, found {count}")
    return html


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check versions without rewriting the page")
    args = parser.parse_args()
    html = PAGE.read_text(encoding="utf-8")
    expected = versioned_html(html)
    if html == expected:
        return 0
    if args.check:
        print("Interactive asset versions are stale. Run python3 scripts/version_interactive_assets.py")
        return 1
    PAGE.write_text(expected, encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
