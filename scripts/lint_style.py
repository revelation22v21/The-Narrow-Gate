#!/usr/bin/env python3
"""Style token linter for The Narrow Gate (site/).

Enforces that every color and font definition lives exclusively in site/tokens.css.
Excludes site/bible/ (the preserved Contradicting Bible Contradictions archive).

Usage:
    python3 scripts/lint_style.py
    python3 scripts/lint_style.py --self-test
"""

from __future__ import annotations

import argparse
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
TOKENS_FILE = SITE / "tokens.css"

COMMENT_RE = re.compile(r"/\*.*?\*/", re.S)
HEX_COLOR_RE = re.compile(r"(?<![A-Za-z0-9_-])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b")
COLOR_FUNC_RE = re.compile(r"\b(?:rgba?|hsla?|oklch|oklab|lch|lab|hwb|color-mix|color)\s*\(", re.I)
AT_FONT_FACE_RE = re.compile(r"@font-face\b", re.I)
DECL_RE = re.compile(r"(^|[;{\n])\s*([a-zA-Z_-][a-zA-Z0-9_-]*)\s*:\s*([^;{}]+)")
VAR_REF_RE = re.compile(r"var\(\s*(--[a-zA-Z0-9_-]+)")
VAR_DEF_RE = re.compile(r"(--[a-zA-Z0-9_-]+)\s*:")

COLOR_PROPS = {
    "color",
    "background",
    "background-color",
    "background-image",
    "border",
    "border-color",
    "border-top",
    "border-bottom",
    "border-left",
    "border-right",
    "border-top-color",
    "border-bottom-color",
    "border-left-color",
    "border-right-color",
    "outline",
    "outline-color",
    "fill",
    "stroke",
    "box-shadow",
    "text-shadow",
    "text-decoration-color",
    "caret-color",
    "accent-color",
}

NAMED_COLORS = {
    "black", "white", "red", "green", "blue", "yellow", "orange", "purple", "pink",
    "brown", "gray", "grey", "gold", "silver", "navy", "teal", "aqua", "cyan",
    "magenta", "maroon", "olive", "lime", "fuchsia", "indigo", "violet", "ivory",
    "beige", "cream", "tan", "khaki", "wheat", "linen", "snow", "crimson", "coral",
    "salmon", "tomato", "amber", "chocolate", "sienna", "peru", "goldenrod",
    "darkgray", "darkgrey", "lightgray", "lightgrey", "dimgray", "dimgrey",
    "slategray", "slategrey", "whitesmoke", "ghostwhite", "aliceblue", "antiquewhite",
    "floralwhite", "oldlace", "seashell", "cornsilk", "blanchedalmond", "bisque",
    "moccasin", "papayawhip", "peachpuff", "mistyrose", "lavender", "plum", "orchid",
    "thistle", "skyblue", "steelblue", "royalblue", "midnightblue", "dodgerblue",
    "forestgreen", "seagreen", "darkgreen", "darkred", "darkblue", "darkorange",
    "rebeccapurple",
}

ALLOWED_FONT_VALUES = {"inherit", "initial", "unset", "revert"}


def strip_css_comments(text: str) -> str:
    """Replace CSS comments with equal-newline whitespace to keep line numbers intact."""
    return COMMENT_RE.sub(lambda m: "\n" * m.group(0).count("\n"), text)


def line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


def load_tokens(tokens_path: Path) -> tuple[set[str], str | None]:
    raw = tokens_path.read_text(encoding="utf-8")
    clean = strip_css_comments(raw)
    defined = set(VAR_DEF_RE.findall(clean))
    m = re.search(r"--bg-ground\s*:\s*(#[0-9a-fA-F]{3,8})\s*;", clean)
    bg_ground = m.group(1).lower() if m else None
    return defined, bg_ground


def check_css_text(label: str, raw: str, defined_tokens: set[str]) -> list[str]:
    errors: list[str] = []
    clean = strip_css_comments(raw)
    local_defs = set(VAR_DEF_RE.findall(clean))
    all_known = defined_tokens | local_defs

    for m in AT_FONT_FACE_RE.finditer(clean):
        errors.append(f"{label}:{line_of(clean, m.start())}: @font-face is only allowed in site/tokens.css")

    for m in HEX_COLOR_RE.finditer(clean):
        # Allow #fragment selectors inside url(...) only; reject raw hex colors in declarations.
        before = clean[max(0, m.start() - 60):m.start()]
        if "url(" in before and ")" not in before.split("url(")[-1]:
            continue
        # Ensure we are inside a rule block (after '{' and before '}'), not an #id selector.
        last_open = clean.rfind("{", 0, m.start())
        last_close = clean.rfind("}", 0, m.start())
        if last_open > last_close:
            errors.append(
                f"{label}:{line_of(clean, m.start())}: hardcoded hex color '{m.group(0)}' (use a token from site/tokens.css)"
            )

    for m in COLOR_FUNC_RE.finditer(clean):
        errors.append(
            f"{label}:{line_of(clean, m.start())}: hardcoded color function '{m.group(0).strip()}' (use a token from site/tokens.css)"
        )

    for m in DECL_RE.finditer(clean):
        prop = m.group(2).lower()
        val = m.group(3).strip()
        lineno = line_of(clean, m.start(2))

        if prop == "font-family":
            v_low = val.lower()
            if not (v_low in ALLOWED_FONT_VALUES or re.fullmatch(r"var\(\s*--font-[a-z0-9-]+\s*\)", v_low)):
                errors.append(
                    f"{label}:{lineno}: hardcoded font-family '{val}' (must use var(--font-...) from site/tokens.css)"
                )

        if prop in COLOR_PROPS:
            # Remove var(...) calls and url(...) calls before inspecting bare identifiers.
            stripped = re.sub(r"var\([^)]*\)", "", val)
            stripped = re.sub(r"url\([^)]*\)", "", stripped)
            for token in re.findall(r"\b[a-zA-Z]+\b", stripped):
                if token.lower() in NAMED_COLORS:
                    errors.append(
                        f"{label}:{lineno}: hardcoded named color '{token}' in '{prop}' (use a token from site/tokens.css)"
                    )

        for ref in VAR_REF_RE.finditer(val):
            name = ref.group(1)
            if name not in all_known:
                errors.append(f"{label}:{lineno}: undefined CSS token '{name}' (not in site/tokens.css)")

    return errors


class HtmlStyleChecker(HTMLParser):
    def __init__(self, label: str, defined_tokens: set[str], bg_ground: str | None) -> None:
        super().__init__()
        self.label = label
        self.defined_tokens = defined_tokens
        self.bg_ground = bg_ground
        self.errors: list[str] = []
        self._in_style = False
        self._style_chunks: list[str] = []
        self._style_start_line = 1

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        line, _ = self.getpos()

        if "style" in attr_map:
            style_val = attr_map["style"]
            self.errors.append(
                f"{self.label}:{line}: inline style attribute '{style_val}' is forbidden (put rules in CSS using tokens)"
            )

        if tag == "link":
            href = attr_map.get("href", "")
            if "fonts.googleapis.com" in href or "fonts.gstatic.com" in href:
                self.errors.append(
                    f"{self.label}:{line}: external font stylesheet '{href}' is forbidden (fonts live in site/tokens.css)"
                )

        if tag == "meta" and attr_map.get("name", "").lower() == "theme-color":
            content = attr_map.get("content", "").strip().lower()
            if self.bg_ground and content != self.bg_ground:
                self.errors.append(
                    f"{self.label}:{line}: meta theme-color '{content}' does not match --bg-ground '{self.bg_ground}'"
                )

        if tag == "style":
            self._in_style = True
            self._style_chunks = []
            self._style_start_line = line

    def handle_data(self, data: str) -> None:
        if self._in_style:
            self._style_chunks.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "style" and self._in_style:
            self._in_style = False
            css = "".join(self._style_chunks)
            for err in check_css_text(f"{self.label}(<style>@{self._style_start_line})", css, self.defined_tokens):
                self.errors.append(err)


def check_html_text(label: str, raw: str, defined_tokens: set[str], bg_ground: str | None) -> list[str]:
    parser = HtmlStyleChecker(label, defined_tokens, bg_ground)
    parser.feed(raw)
    return parser.errors


def check_js_text(label: str, raw: str) -> list[str]:
    errors: list[str] = []
    # Strip line and block comments before checking for hardcoded style colors or fonts.
    clean = COMMENT_RE.sub(lambda m: "\n" * m.group(0).count("\n"), raw)
    clean = re.sub(r"//.*", "", clean)
    for m in HEX_COLOR_RE.finditer(clean):
        errors.append(f"{label}:{line_of(clean, m.start())}: hardcoded hex color '{m.group(0)}' in JS")
    for m in COLOR_FUNC_RE.finditer(clean):
        errors.append(f"{label}:{line_of(clean, m.start())}: hardcoded color function '{m.group(0).strip()}' in JS")
    if re.search(r"fontFamily|font-family", clean):
        errors.append(f"{label}: hardcoded font-family manipulation in JS")
    return errors


def iter_narrowgate_files() -> tuple[list[Path], list[Path], list[Path]]:
    css_files: list[Path] = []
    html_files: list[Path] = []
    js_files: list[Path] = []
    bible_dir = (SITE / "bible").resolve()
    vendor_dir = (SITE / "vendor").resolve()

    for path in sorted(SITE.rglob("*")):
        if not path.is_file():
            continue
        resolved = path.resolve()
        if resolved == TOKENS_FILE.resolve():
            continue
        # Third-party libraries (e.g. Three.js) ship their own color literals.
        if vendor_dir in resolved.parents or resolved == vendor_dir:
            continue
        if bible_dir in resolved.parents or resolved == bible_dir:
            # Lint the unified Bible archive stylesheet too so zero hardcoded colors/fonts slip in.
            if path.suffix == ".css":
                css_files.append(path)
            continue
        if path.suffix == ".css":
            css_files.append(path)
        elif path.suffix == ".html":
            html_files.append(path)
        elif path.suffix == ".js":
            js_files.append(path)

    source_bible_css = ROOT / "scripts" / "site_assets" / "style.css"
    if source_bible_css.is_file():
        css_files.append(source_bible_css)

    return css_files, html_files, js_files


def run_self_test() -> int:
    defined = {"--bg-ground", "--ink-primary", "--font-serif", "--font-sans"}
    cases = [
        ("hex color", ".a { color: #c8a46e; }", True),
        ("rgb color", ".a { background: rgba(15, 13, 11, 0.8); }", True),
        ("named color", ".a { border-color: gold; }", True),
        ("hardcoded font", ".a { font-family: Georgia, serif; }", True),
        ("at-font-face", '@font-face { font-family: "Foo"; }', True),
        ("undefined token", ".a { color: var(--does-not-exist); }", True),
        ("clean tokenized CSS", ".a { color: var(--ink-primary); background: var(--bg-ground); font-family: var(--font-serif); border-color: transparent; }", False),
    ]
    failed = 0
    for name, snippet, should_fail in cases:
        errs = check_css_text(name, snippet, defined)
        got_fail = bool(errs)
        if got_fail != should_fail:
            print(f"SELF-TEST FAIL [{name}]: expected_fail={should_fail}, got={errs}")
            failed += 1

    html_errs = check_html_text("inline.html", '<p style="color: #fff">hi</p>', defined, "#0a0a0a")
    if not html_errs:
        print("SELF-TEST FAIL [inline style]: expected failure on inline style attribute")
        failed += 1

    if failed:
        return 1
    print(f"lint_style self-test: {len(cases) + 1} checks passed")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Lint The Narrow Gate site for hardcoded colors or fonts outside site/tokens.css.")
    parser.add_argument("--self-test", action="store_true", help="Run linter self-tests and exit.")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    if not TOKENS_FILE.is_file():
        print(f"FAIL: missing tokens file {TOKENS_FILE}", file=sys.stderr)
        return 1

    defined_tokens, bg_ground = load_tokens(TOKENS_FILE)
    css_files, html_files, js_files = iter_narrowgate_files()
    errors: list[str] = []

    for path in css_files:
        rel = str(path.relative_to(ROOT))
        errors.extend(check_css_text(rel, path.read_text(encoding="utf-8"), defined_tokens))

    for path in html_files:
        rel = str(path.relative_to(ROOT))
        errors.extend(check_html_text(rel, path.read_text(encoding="utf-8"), defined_tokens, bg_ground))

    for path in js_files:
        rel = str(path.relative_to(ROOT))
        errors.extend(check_js_text(rel, path.read_text(encoding="utf-8")))

    if errors:
        print("Style lint FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        print(f"\n{len(errors)} violation(s) found. Move all colors and fonts into site/tokens.css.", file=sys.stderr)
        return 1

    print(
        f"Style lint OK: {len(defined_tokens)} tokens in site/tokens.css; "
        f"checked {len(css_files)} CSS, {len(html_files)} HTML, {len(js_files)} JS files (0 violations)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
