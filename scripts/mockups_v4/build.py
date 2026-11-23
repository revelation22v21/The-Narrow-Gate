"""Build mockups-v4/<NN>-<slug>.html: one site (03 reader + 07 map + 05 index), one file per recipe in recipes.json.

Usage: python3 scripts/mockups_v4/build.py [NN ... | site]     (no arguments builds all seven and site.html)

Each file is the same template, data and scripts. A recipe changes only the Google Fonts, the --read/--ui/--mono roles,
the dark tokens and the weight bump. Layout emphasis lives in variants/<NN>.css and variants/<NN>.js, injected after the base
and pinned to <html data-variant="NN">. site.html carries all seven recipes and switches between them at runtime (?v=NN).
"""
import json
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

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


def dark_tokens(d: dict) -> dict:
    return {
        "bg": d["bg"], "leaf": d["leaf"], "paper-hi": d["bg"], "ink": d["ink"], "ink-strong": d["ink_strong"], "muted": d["muted"],
        "rubric": d["steel"], "rubric-fill": d["slate"], "second": d["sage"], "second-fill": d["slate_2"],
        "rule": d["rule"], "rule-strong": d["rule_strong"], "rule-soft": "rgb(255 255 255 / .12)", "on-hot": d["slate_text"],
        "h1": d["fill3"], "h2": d["heat2"], "h3": d["heat3"], "h4": d["slate"], "on-h3": d["ink"],
        "wash": "rgb(255 255 255 / .06)", "sel": "rgb(255 255 255 / .14)", "sel-row": d["fill3"], "hover-row": d["fill2"],
        "hl": d["heat3"], "focus": d["ink_strong"], "emblem-o": ".34",
        "shadow-float": "0 0 0 1px rgb(255 255 255 / .14)", "lift": "0 1px 2px rgb(0 0 0 / .3)",
        "arc-rest": "rgb(190 190 190 / .6)", "arc-near": d["sage"], "arc-across": d["steel"], "arc-span": d["lavender"],
        "band-1": d["rule"], "band-2": d["heat3"],
        # Cool stuff heat steps: neutral greys mixed from this version's own surfaces, quiet steel on the top step only
        **{f"heat-{i}": f"color-mix(in srgb, var(--ink) {p}%, var(--leaf))" for i, p in ((1, 5), (2, 11), (3, 23), (4, 38))},
        "heat-5": "#8FA2B5", "mark": d["sage"],
    }


def tokens_css(recipes: dict, r: dict) -> str:
    """Type roles and dark tokens for one recipe, pinned to its data-variant so seven can share one page."""
    fb, w, pin = recipes["fallbacks"], r["weights"], f':root[data-variant="{r["nn"]}"]'
    role = lambda k: f'"{r["fonts"][k]["family"]}", {fb[r["fonts"][k]["kind"]]}'
    decl = lambda t: "".join(f"--{k}:{v};" for k, v in t.items())
    light = f'--read:{role("read")};--ui:{role("ui")};--mono:{role("mono")};--body-w:{w["body"]};--body-w-strong:{w["strong"]}'
    dark = decl(dark_tokens(r["dark"])) + \
        f'--body-w:{w["body"] + w["dark_bump"]};--body-w-strong:{min(900, w["strong"] + w["dark_bump"])};color-scheme:dark'
    return f'{pin}{{{light}}}\n{pin}[data-theme="dark"]{{{dark}}}'


def variant_css(nn: str) -> str:
    f = HERE / f"variants/{nn}.css"
    return scope_css(f.read_text(), nn, variant_selector) if f.exists() else ""


def variant_js(nn: str) -> str:
    """Each variants/NN.js runs as the body of a function and may return {onEnter, onLeave, onRender}."""
    f = HERE / f"variants/{nn}.js"
    body = f.read_text() if f.exists() else ""
    return f'CBC.defineVariant("{nn}", function (CBC) {{\n{body}\n}});'


def label_faces(recipes: dict) -> str:
    """The Version menu sets each name in its own reading face. Fetch just those glyphs (Google Fonts `text=`) under a
    private family name, so the full families still load only when a version is chosen. Offline: names fall back to --ui."""
    css = []
    for r in recipes["variations"]:
        f = r["fonts"]["read"]
        url = f"https://fonts.googleapis.com/css2?family={quote(f['family']).replace('%20', '+')}&text={quote(r['nn'] + ' ' + r['name'])}&display=swap"
        try:
            req = Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"})
            got = urlopen(req, timeout=20).read().decode()
        except OSError as e:
            print(f"label face for {r['nn']} skipped: {e}")
            continue
        css.append(re.sub(r"font-family:\s*'[^']+'", f"font-family: 'cbc-label-{r['nn']}'", got))
    return "\n".join(css)


def version_switch(recipes: dict) -> str:
    items = "".join(
        f'<li><button type="button" role="menuitemradio" aria-checked="false" data-v="{r["nn"]}"><span class="vs-nn">{r["nn"]}</span>'
        f'<span class="vs-name" style="font-family:\'cbc-label-{r["nn"]}\', var(--ui)">{r["name"]}</span></button></li>'
        for r in recipes["variations"])
    return ('    <div class="vswitch" data-shell="version">\n'
            '      <button class="vs-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="vmenu"><span class="vs-label">Version</span> <span class="vs-cur" data-vs-cur></span></button>\n'
            f'      <ul class="vs-menu" id="vmenu" role="menu" aria-label="Version" hidden>{items}</ul>\n    </div>\n')


def recipe_info(r: dict) -> dict:
    f = r["fonts"]
    return {"nn": r["nn"], "name": r["name"], "layout": r["layout"], "fonts": fonts_url(f), **{k: {"family": f[k]["family"]} for k in ("read", "ui", "mono")}}


def render(recipes: dict, chosen: list, dest: Path, shared: dict, site: bool) -> Path:
    first = chosen[0]
    info = {r["nn"]: recipe_info(r) for r in chosen}
    js_json = lambda o: json.dumps(o, ensure_ascii=False).replace("</", "<\\/")
    boot = ""
    if site:
        fonts = {nn: i["fonts"] for nn, i in info.items()}
        layouts = {nn: i["layout"] for nn, i in info.items()}
        boot = ("<script>\n(function(){var d=document.documentElement,F=" + js_json(fonts) + ",L=" + js_json(layouts) + ",v=null;\n"
                'try{v=new URLSearchParams(location.search).get("v")}catch(e){}\n'
                'if(!F[v]){try{v=localStorage.getItem("cbc-v4-version")}catch(e){}}\n'
                'if(!F[v])v="01";d.dataset.variant=v;d.dataset.layout=L[v];\n'
                'var l=document.createElement("link");l.rel="stylesheet";l.href=F[v];l.dataset.fonts=v;document.head.appendChild(l);})();\n</script>')
    base = (SRC / "base.css").read_text().replace(
        "/*TOKENS*/", f':root{{{"".join(f"--{k}:{v};" for k, v in recipes["light"].items())}color-scheme:light}}\n'
        + "\n".join(tokens_css(recipes, r) for r in chosen))
    vals = {
        "NN": first["nn"], "LAYOUT": first["layout"], "LIGHT_BG": recipes["light"]["bg"],
        "FONT_LINK": "" if site else f'<link rel="stylesheet" href="{fonts_url(first["fonts"]).replace("&", "&amp;")}" data-fonts="{first["nn"]}">',
        "VERSION_BOOT": boot,
        "CSS": base + "\n" + shared["page_css"] + ("\n" + shared["labels"] if site else ""),
        "VARIANT_CSS": "\n".join(variant_css(r["nn"]) for r in chosen),
        "VERSION_SWITCH": version_switch(recipes) if site else "",
        "SETIN": " · ".join(dict.fromkeys(first["fonts"][k]["family"] for k in ("read", "ui", "mono"))),
        "DATA": shared["blob"], "RECIPE": js_json({"site": site, "all": info}),
        "JS": shared["js"], "VARIANT_JS": "\n".join(variant_js(r["nn"]) for r in chosen),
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
    for r in recipes["variations"]:
        if want and r["nn"] not in want:
            continue
        dest = render(recipes, [r], OUT / f"{r['nn']}-{r['slug']}.html", shared, site=False)
        print(f"{dest.relative_to(ROOT)}  {dest.stat().st_size // 1024} KB")
    if not want or "site" in want:
        shared["labels"] = label_faces(recipes)
        dest = render(recipes, recipes["variations"], OUT / "site.html", shared, site=True)
        print(f"{dest.relative_to(ROOT)}  {dest.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
