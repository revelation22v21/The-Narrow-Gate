"""Build mockups-v4/site.html (the chosen site) and mockups-v4/<NN>-<slug>.html (the seven type studies it was picked from).

Usage: python3 scripts/mockups_v4/build.py [NN ... | site]     (no arguments builds site.html and all seven)

Each file is the same template, data and scripts with one recipe from recipes.json. A recipe changes only the Google Fonts,
the --read/--ui/--mono roles and the dark weight bump; light and dark tokens are shared. Layout lives in variants/<NN>.css and
variants/<NN>.js, injected after the base and pinned to <html data-variant="NN">. site.html uses recipes.json "site":
EB Garamond in the 03 layout with the 66-books drawer closed by default (variants/site.*).
The Map → Space scripts live in space/ and are copied next to the pages on every build.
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
    if sel == "body" or sel.startswith("body"):
        return scope + sel[4:]
    m = re.match(r':root(\[data-theme="dark"\])?(.*)$', sel)
    if m:
        rest = m.group(2).strip()
        return f":root{m.group(1) or ''} {scope} {rest}" if rest else None
    return f"{scope} {sel}"


def variant_selector(sel: str, nn: str):
    """Pin a variant rule to <html data-variant="NN">: `:root`/`html` gain the attribute, anything else nests under it."""
    pin = f'[data-variant="{nn}"]'
    if sel.startswith(("html[data-variant", "[data-variant", ":root[data-variant")):
        return sel
    m = re.match(r"(:root|html)(.*)$", sel)
    if m:
        return f"{m.group(1)}{pin}{m.group(2)}"
    return f"html{pin} {sel}"


def scope_css(css: str, scope: str, pick=scope_selector) -> str:
    out = []
    for prelude, body in blocks(re.sub(r"/\*.*?\*/", "", css, flags=re.S)):
        if prelude.startswith("@keyframes"):
            out.append(f"{prelude}{{{body}}}")
        elif prelude.startswith("@"):
            inner = scope_css(body, scope, pick)
            if inner.strip():
                out.append(f"{prelude}{{\n{inner}\n}}")
        else:
            sels = [s for s in (pick(x, scope) for x in split_selectors(prelude)) if s]
            if sels:
                out.append(f"{','.join(sels)}{{{body.strip()}}}")
    return "\n".join(out)


# ——— recipe → fonts and tokens ———
def fonts_url(fonts: dict) -> str:
    seen, fams = set(), []
    for role in ("read", "ui", "mono"):
        f = fonts[role]
        if f["family"] in seen:
            continue
        seen.add(f["family"])
        fams.append("family=" + quote(f["family"]).replace("%20", "+") + ":" + f["spec"])
    return "https://fonts.googleapis.com/css2?" + "&".join(fams) + "&display=swap"


def tokens_css(recipes: dict, r: dict) -> str:
    """Light and dark tokens (shared), plus this recipe's type roles and weights pinned to its data-variant."""
    fb, w, pin = recipes["fallbacks"], r["weights"], f':root[data-variant="{r["nn"]}"]'
    role = lambda k: f'"{r["fonts"][k]["family"]}", {fb[r["fonts"][k]["kind"]]}'
    decl = lambda t: "".join(f"--{k}:{v};" for k, v in t.items())
    return (f':root{{{decl(recipes["light"])}color-scheme:light}}\n'
            f':root[data-theme="dark"]{{{decl(recipes["dark"])}color-scheme:dark}}\n'
            f'{pin}{{--read:{role("read")};--ui:{role("ui")};--mono:{role("mono")};--body-w:{w["body"]};--body-w-strong:{w["strong"]}}}\n'
            f'{pin}[data-theme="dark"]{{--body-w:{w["body"] + w["dark_bump"]};--body-w-strong:{min(900, w["strong"] + w["dark_bump"])}}}')


def variant_css(nn: str) -> str:
    f = HERE / f"variants/{nn}.css"
    return scope_css(f.read_text(), nn, variant_selector) if f.exists() else ""


def variant_js(nn: str) -> str:
    """Each variants/NN.js runs as the body of a function and may return {onEnter, onLeave, onRender}."""
    f = HERE / f"variants/{nn}.js"
    body = f.read_text() if f.exists() else ""
    return f'CBC.defineVariant("{nn}", function (CBC) {{\n{body}\n}});'


def recipe_info(r: dict) -> dict:
    f = r["fonts"]
    return {"nn": r["nn"], "name": r["name"], "layout": r["layout"], **{k: {"family": f[k]["family"]} for k in ("read", "ui", "mono")}}


def render(recipes: dict, r: dict, dest: Path, shared: dict) -> Path:
    vals = {
        "NN": r["nn"], "LAYOUT": r["layout"], "LIGHT_BG": recipes["light"]["bg"],
        "FONT_LINK": f'<link rel="stylesheet" href="{fonts_url(r["fonts"]).replace("&", "&amp;")}" data-fonts="{r["nn"]}">',
        "CSS": (SRC / "base.css").read_text().replace("/*TOKENS*/", tokens_css(recipes, r)) + "\n" + shared["page_css"],
        "VARIANT_CSS": variant_css(r["nn"]),
        "DATA": shared["blob"],
        "RECIPE": json.dumps(recipe_info(r), ensure_ascii=False).replace("</", "<\\/"),
        "JS": shared["js"], "VARIANT_JS": variant_js(r["nn"]),
    }
    tpl = (HERE / "template.html").read_text()
    dest.write_text(re.sub(r"__([A-Z_]+)__", lambda m: vals[m.group(1)], tpl))
    return dest


def main() -> None:
    recipes = json.loads((HERE / "recipes.json").read_text())
    want = set(sys.argv[1:])
    d = data_mod.build()
    shared = {
        "blob": json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/"),
        "js": "\n".join((SRC / n).read_text() for n in ("map.js", "index.js", "core.js")),
        "page_css": "\n".join(scope_css((SRC / n).read_text(), s) for n, s in SCOPES)
        + "\n" + (OUT / "cool/shell.css").read_text(),  # Cool stuff shell, shared with the standalone cool.html
    }
    # Book mode embeds the bound-book reader; another agent keeps improving it, so always take the latest
    shutil.copyfile(ROOT / "mockups-v3/06-bound-book.html", OUT / "book.html")
    # Map → Space loads these next to the page; space/ is the source
    for f in sorted((HERE / "space").glob("*.js")):
        shutil.copyfile(f, OUT / f.name)
    if not want or "site" in want:
        dest = render(recipes, recipes["site"], OUT / "site.html", shared)
        print(f"{dest.relative_to(ROOT)}  {dest.stat().st_size // 1024} KB")
    for r in recipes["variations"]:
        if want and r["nn"] not in want:
            continue
        dest = render(recipes, r, OUT / f"{r['nn']}-{r['slug']}.html", shared)
        print(f"{dest.relative_to(ROOT)}  {dest.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
