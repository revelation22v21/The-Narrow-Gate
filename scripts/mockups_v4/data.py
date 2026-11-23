"""One data set for every v4 page, built by running the v3 extractors unchanged and merging their output by slug.

03/gen.py gives the reader data (books with chapter heat and emblems, articles with sides, body, verdict, pages, verses).
07/extract.py gives the arc-map positions (side and citation positions on the 1,189-chapter band, arc kind, anchor).
05 needs only catalog fields (book and category indices, ISO date), taken from content/index.json here.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
V3 = ROOT / "scripts/mockups_v3"


def run_03(tmp: Path) -> dict:
    tpl, out = tmp / "tpl.txt", tmp / "03.json"
    tpl.write_text("__DATA__")
    subprocess.run([sys.executable, str(V3 / "03/gen.py"), str(ROOT), str(tpl), str(out)], check=True, stdout=subprocess.DEVNULL)
    return json.loads(out.read_text())


def run_07(tmp: Path) -> dict:
    out = tmp / "07.json"
    subprocess.run([sys.executable, str(V3 / "07/extract.py"), str(ROOT), str(out)], check=True, stdout=subprocess.DEVNULL)
    return json.loads(out.read_text())


def verse_pos(ref: str, books07: list) -> float:
    """07/build.py: a verse's place on the band, so the map can mark today's verse."""
    alias = {b["name"]: i for i, b in enumerate(books07)}
    alias["Psalm"] = 18
    m = re.match(r"(.+?) (\d+):(\d+)", ref)
    bi = alias[m.group(1)]
    return round(books07[bi]["start"] + int(m.group(2)) - 1 + min(int(m.group(3)) - 1, 40) / 44, 3)


def build() -> dict:
    catalog = json.loads((ROOT / "content/index.json").read_text())
    with tempfile.TemporaryDirectory() as t:
        d03 = run_03(Path(t))
        d07 = run_07(Path(t))
    cat_entry = {a["slug"]: a for a in catalog["articles"]}
    book_i = {b["name"]: i for i, b in enumerate(catalog["books"])}
    cat_i = {c["name"]: i for i, c in enumerate(catalog["categories"])}
    m07 = {a["slug"]: a for a in d07["articles"]}
    assert len(d03["arts"]) == len(m07) == len(cat_entry) == 199

    for a in d03["arts"]:
        e, m = cat_entry[a["s"]], m07[a["s"]]
        a["iso"] = e["date"]
        a["bk"] = [book_i[b] for b in e["books"] if b in book_i]
        a["cat"] = [cat_i[c] for c in e["categories"] if c in cat_i]
        a["m"] = {"k": m["kind"], "a": m["anchor"], "c": m["cites"],
                  "sp": [[s["label"], s["ref"], s["p"]] for s in m["sides"]]}
    for i, b in enumerate(d03["books"]):
        b["grp"] = catalog["books"][i]["group"]
    for slug, p in d03["pages"].items():
        p["u"] = next(x["source_url"] for x in catalog["pages"] if x["slug"] == slug)
    for v in d03["verses"]:
        v["p"] = verse_pos(v["r"], d07["books"])
    d03["cats"] = [{"n": c["name"], "g": c["group"]} for c in catalog["categories"]]
    d03["site"] = catalog["site"]
    # build.py copies content/images next to index.html; the extractor points at the old site/ folder
    for x in [*d03["arts"], *d03["pages"].values()]:
        x["body"] = x["body"].replace('src="../site/assets/images/', 'src="images/')
    assert "../site/assets" not in json.dumps(d03)
    return d03


if __name__ == "__main__":
    d = build()
    print(len(d["arts"]), "articles", len(d["pages"]), "pages", len(d["books"]), "books", len(json.dumps(d)) // 1024, "KB")
