"""Build the site: mockups-v4/index.html, plus the files it loads from beside it.

Usage: python3 scripts/mockups_v4/build.py

index.html is template.html filled with the theme from theme.json (Google Fonts, light and dark tokens, type roles), the
stylesheets and scripts in src/, the Cool stuff shell CSS and one JSON data blob. The bound-book reader (src/book.html), the
Map → Space scripts (space/) and the one article image are copied next to it, so serving mockups-v4/ opens the site at /.
"""
import json
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / "mockups-v4"
sys.path.insert(0, str(HERE))
import data as data_mod  # noqa: E402

SRC = HERE / "src"
SCOPES = [("read.css", ".v-read"), ("map.css", ".v-map"), ("index.css", ".v-index")]
IMAGES = ["b0b9aeef83148c2f.png"]


# ——— CSS scoping: every rule in a page stylesheet applies only inside its page root ———
def blocks(css: str):
    """Top-level (prelude, body) pairs of a comment-free stylesheet."""
    out, i = [], 0
    while (j := css.find("{", i)) >= 0:
        depth, k = 1, j + 1
        while depth:
            depth += {"{": 1, "}": -1}.get(css[k], 0)
            k += 1
        out.append((css[i:j].strip(), css[j + 1:k - 1]))
        i = k
    return out


def split_selectors(prelude: str):
    parts, depth, cur = [], 0, ""
    for ch in prelude:
        depth += {"(": 1, ")": -1}.get(ch, 0)
        if ch == "," and depth == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += ch
    return parts + [cur.strip()]


def scope_selector(sel: str, scope: str):
    if sel.startswith("html"):
        return None
    if sel.startswith("body"):
        return scope + sel[4:]
    m = re.match(r':root(\[data-theme="dark"\])?(.*)$', sel)
    if m:
        rest = m.group(2).strip()
        return f":root{m.group(1) or ''} {scope} {rest}" if rest else None
    return f"{scope} {sel}"


def scope_css(css: str, scope: str) -> str:
    out = []
    for prelude, body in blocks(re.sub(r"/\*.*?\*/", "", css, flags=re.S)):
        if prelude.startswith("@keyframes"):
            out.append(f"{prelude}{{{body}}}")
        elif prelude.startswith("@"):
            inner = scope_css(body, scope)
            if inner.strip():
                out.append(f"{prelude}{{\n{inner}\n}}")
        else:
            sels = [s for s in (scope_selector(x, scope) for x in split_selectors(prelude)) if s]
            if sels:
                out.append(f"{','.join(sels)}{{{body.strip()}}}")
    return "\n".join(out)


# ——— theme → fonts and tokens ———
def fonts_url(fonts: dict) -> str:
    seen, fams = set(), []
    for role in ("read", "ui", "mono"):
        f = fonts[role]
        if f["family"] in seen:
            continue
        seen.add(f["family"])
        fams.append("family=" + quote(f["family"]).replace("%20", "+") + ":" + f["spec"])
    return "https://fonts.googleapis.com/css2?" + "&".join(fams) + "&display=swap"


def tokens_css(t: dict) -> str:
    fb, w = t["fallbacks"], t["weights"]
    role = lambda k: f'"{t["fonts"][k]["family"]}", {fb[t["fonts"][k]["kind"]]}'
    decl = lambda d: "".join(f"--{k}:{v};" for k, v in d.items())
    return (f':root{{{decl(t["light"])}--read:{role("read")};--ui:{role("ui")};--mono:{role("mono")};'
            f'--body-w:{w["body"]};--body-w-strong:{w["strong"]};color-scheme:light}}\n'
            f':root[data-theme="dark"]{{{decl(t["dark"])}--body-w:{w["body"] + w["dark_bump"]};'
            f'--body-w-strong:{min(900, w["strong"] + w["dark_bump"])};color-scheme:dark}}')


def main() -> None:
    theme = json.loads((HERE / "theme.json").read_text())
    blob = json.dumps(data_mod.build(), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    css = "\n".join([
        (SRC / "base.css").read_text().replace("/*TOKENS*/", tokens_css(theme)),
        *(scope_css((SRC / n).read_text(), s) for n, s in SCOPES),
        (OUT / "cool/shell.css").read_text(),
    ])
    vals = {
        "LIGHT_BG": theme["light"]["bg"],
        "FONT_LINK": f'<link rel="stylesheet" href="{fonts_url(theme["fonts"]).replace("&", "&amp;")}">',
        "CSS": css,
        "DATA": blob,
        "JS": "\n".join((SRC / n).read_text() for n in ("map.js", "index.js", "core.js")),
    }
    tpl = (HERE / "template.html").read_text()
    dest = OUT / "index.html"
    dest.write_text(re.sub(r"__([A-Z_]+)__", lambda m: vals[m.group(1)], tpl))
    print(f"{dest.relative_to(ROOT)}  {dest.stat().st_size // 1024} KB")

    shutil.copyfile(SRC / "book.html", OUT / "book.html")
    for f in sorted((HERE / "space").glob("*.js")):
        shutil.copyfile(f, OUT / f.name)
    (OUT / "images").mkdir(exist_ok=True)
    for name in IMAGES:
        shutil.copyfile(ROOT / "content/images" / name, OUT / "images" / name)


if __name__ == "__main__":
    main()
