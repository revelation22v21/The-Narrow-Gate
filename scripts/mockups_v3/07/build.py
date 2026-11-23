"""Assemble mockups-v3/07-arc-map.html from template.html, data.json and the site's VERSES/EMBLEMS."""
import ast, json, re, sys
from pathlib import Path

ROOT = Path(sys.argv[1])
HERE = Path(__file__).parent
data = json.loads((HERE / "data.json").read_text())

src = (ROOT / "scripts/build_site.py").read_text()
env = {}
for node in ast.parse(src).body:
    if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name) and node.targets[0].id in ("EMBLEMS", "LORD", "VERSES"):
        exec(compile(ast.Module([node], []), "build_site", "exec"), env)

books = data["books"]
alias = {b["name"]: i for i, b in enumerate(books)}
alias["Psalm"] = 18
verses = []
for ref, text, icon in env["VERSES"]:
    m = re.match(r"(.+?) (\d+):(\d+)", ref)
    bi = alias[m.group(1)]
    p = books[bi]["start"] + int(m.group(2)) - 1 + min(int(m.group(3)) - 1, 40) / 44
    verses.append({"ref": ref, "text": text, "svg": env["EMBLEMS"][icon], "p": round(p, 3)})

tpl = (HERE / "template.html").read_text()
safe = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
out = tpl.replace("/*DATA*/", safe(data)).replace("/*VERSES*/", safe(verses))
dest = ROOT / "mockups-v3/07-arc-map.html"
dest.write_text(out)
print(dest, dest.stat().st_size)
