#!/usr/bin/env python3
"""Aggregate OpenBible.info cross references (CC BY 4.0) to chapter level for the Map views.

Usage: python3 -I prepare_xref.py <cross_references.txt> <out.json>
Source: https://www.openbible.info/labs/cross-references/ (download: a.openbible.info/data/cross-references.zip)
"""
import json
import sys
from collections import Counter, defaultdict

BOOKS = ("Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song "
         "Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom "
         "1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev").split()
INDEX = {b: i for i, b in enumerate(BOOKS)}


def parse(ref: str):
    book, ch, vs = ref.split("-")[0].split(".")
    return INDEX[book], int(ch), int(vs)


def main(src: str, out: str) -> None:
    max_verse = defaultdict(int)
    pairs = Counter()
    votes = Counter()
    total = skipped = 0
    with open(src, encoding="utf-8") as fh:
        next(fh)
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3:
                continue
            try:
                a, b, v = parse(parts[0]), parse(parts[1]), int(parts[2])
            except (KeyError, ValueError):
                skipped += 1
                continue
            total += 1
            for bk, ch, vs in (a, b):
                max_verse[(bk, ch)] = max(max_verse[(bk, ch)], vs)
            if v < 1:
                continue
            ka, kb = sorted([(a[0], a[1]), (b[0], b[1])])
            if ka == kb:
                continue
            pairs[(ka, kb)] += 1
            votes[(ka, kb)] += v
    chapters = sorted(max_verse)
    cid = {c: i for i, c in enumerate(chapters)}
    data = {
        "source": "OpenBible.info cross references, CC BY 4.0, https://www.openbible.info/labs/cross-references/",
        "books": BOOKS,
        "chapters": [[b, c, max_verse[(b, c)]] for b, c in chapters],
        "note": "Verse counts are the highest verse number seen in the data; links are chapter pairs with positive votes.",
        "links": [[cid[a], cid[b], n, votes[(a, b)]] for (a, b), n in pairs.most_common()],
        "stats": {"rows": total, "skipped": skipped, "chapter_pairs": len(pairs)},
    }
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, separators=(",", ":"))
    print(json.dumps(data["stats"]), len(chapters), "chapters")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
