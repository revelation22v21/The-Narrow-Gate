#!/usr/bin/env python3
"""Derive the Cool stuff page's shared data from Theographic Bible Metadata and Ben's archive.

Usage: python3 -I scripts/mockups_v4/cool/prepare_theographic.py <theographic json dir> [out dir]

Inputs
  - Theographic Bible Metadata json/ (Robert Rouse, CC BY-SA 4.0). Untrusted download: run this with python3 -I.
  - scripts/mockups_v3/07/extract.py output (run here) for Ben's articles, their labelled sides and verdicts.
  - content/articles/*.md frontmatter `bible_references`.
  - mockups-v4/data/xref-chapters.json for the canon chapter list and verse counts.

Outputs in mockups-v4/data/ (default). Every chapter is a global index 0..1188 in canon order, the same index as
xref-chapters.json's `chapters` array. Rows are arrays described by each file's `fields`.
  people.json, places.json, events.json, chapter-dates.json  (CC BY-SA 4.0, derived from Theographic)
  ben-links.json  (which of Ben's articles cite passages touching each person, place, event, book and chapter)
  articles.json   (Ben's titles, sides and verdicts for the article side panel, wording unchanged)
"""
import json
import re
import statistics
import subprocess
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
THEO = "Theographic Bible Metadata by Robert Rouse, https://github.com/robertrouse/theographic-bible-metadata"
THEO_LICENCE = "CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/); this derived file is CC BY-SA 4.0 too"
CHRONOLOGY = "Dates follow Floyd Nolen Jones's chronology as encoded by Theographic. They are approximate and interpretive."
BEN = "B.J.E. (Ben) Van Noort, contradictingbiblecontradictions.com. Free copying permitted, announcing source prescribed."
YEAR_RE = re.compile(r"^\s*(-?\d+)")


def year(val):
    if isinstance(val, (int, float)):
        return int(val)
    m = YEAR_RE.match(str(val or ""))
    return int(m.group(1)) if m else None


def write(out: Path, name: str, payload: dict) -> None:
    path = out / f"{name}.json"
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{path.relative_to(ROOT)}  {path.stat().st_size / 1024:.0f} KB")


class Canon:
    """Global chapter index and verse keys shared by Theographic and Ben's references."""

    def __init__(self, xref: dict, catalog: dict):
        self.osis = xref["books"]
        self.names = [b["name"] for b in catalog["books"]]
        assert len(self.osis) == len(self.names) == 66
        self.verses = {}  # (book, chapter) -> verse count
        self.start = [0] * 66
        for g, (b, c, n) in enumerate(xref["chapters"]):
            self.verses[(b, c)] = n
            if c == 1:
                self.start[b] = g
        assert len(xref["chapters"]) == 1189
        alias = {n: i for i, n in enumerate(self.names)}
        alias.update({"Psalm": 18, "Song of Songs": 21, "Song of Solomon": 21, "Revelations": 65, "1 Corintians": 45})
        self.alias = alias
        names = "|".join(re.escape(n) for n in sorted(alias, key=len, reverse=True))
        self.ref_re = re.compile(rf"({names})\.?\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+)(?::(\d+))?)?)?")

    def g(self, b: int, c: int) -> int:
        return self.start[b] + c - 1

    def chapters_of(self, b: int) -> int:
        nxt = self.start[b + 1] if b < 65 else 1189
        return nxt - self.start[b]

    def verse_keys(self, text: str) -> set:
        """Every (book, chapter, verse) a reference string names; a bare chapter means the whole chapter."""
        keys = set()
        for m in self.ref_re.finditer(text or ""):
            b = self.alias[m.group(1)]
            c1 = min(int(m.group(2)), self.chapters_of(b))
            v1 = int(m.group(3)) if m.group(3) else None
            if v1 is None:
                keys.update((b, c1, v) for v in range(1, self.verses[(b, c1)] + 1))
                continue
            if m.group(5):  # chapter:verse-chapter:verse
                c2, v2 = min(int(m.group(4)), self.chapters_of(b)), int(m.group(5))
            else:
                c2, v2 = c1, int(m.group(4)) if m.group(4) else v1
            for c in range(c1, c2 + 1):
                lo = v1 if c == c1 else 1
                hi = v2 if c == c2 else self.verses[(b, c)]
                keys.update((b, c, v) for v in range(lo, max(lo, hi) + 1))
        return keys


def frontmatter_refs(md: Path) -> list:
    """`bible_references` from an article's YAML frontmatter (a flat list of strings)."""
    head = md.read_text(encoding="utf-8").split("\n---", 1)[0]
    refs, inside = [], False
    for line in head.splitlines():
        if line.startswith("bible_references:"):
            inside = True
        elif inside and line.startswith("- "):
            refs.append(line[2:].strip().strip("'\""))
        elif inside:
            break
    return refs


def run_extract(tmp: Path) -> dict:
    out = tmp / "07.json"
    subprocess.run([sys.executable, str(ROOT / "scripts/mockups_v3/07/extract.py"), str(ROOT), str(out)],
                   check=True, stdout=subprocess.DEVNULL)
    return json.loads(out.read_text(encoding="utf-8"))


def main(src_dir: str, out_dir: str) -> None:
    src, out = Path(src_dir), Path(out_dir)
    load = lambda n: json.loads((src / f"{n}.json").read_text(encoding="utf-8"))
    xref = json.loads((ROOT / "mockups-v4/data/xref-chapters.json").read_text(encoding="utf-8"))
    catalog = json.loads((ROOT / "content/index.json").read_text(encoding="utf-8"))
    canon = Canon(xref, catalog)

    books = load("books")
    book_of = {}
    for r in books:
        f = r["fields"]
        b = int(f["bookOrder"]) - 1
        assert canon.osis[b] == f["osisName"], (b, f["osisName"])
        book_of[r["id"]] = b
    chapter_of = {}
    for r in load("chapters"):
        f = r["fields"]
        chapter_of[r["id"]] = canon.g(book_of[f["book"][0]], int(f["chapterNum"]))
    assert len(chapter_of) == 1189

    # verse record id -> (global chapter, verse key); verse years and events per chapter for chapter-dates
    verse_ch, verse_key = {}, {}
    ch_verse_years = defaultdict(list)
    verse_events = defaultdict(list)
    for r in load("verses"):
        f = r["fields"]
        if not f.get("chapter"):
            continue
        g = chapter_of[f["chapter"][0]]
        verse_ch[r["id"]] = g
        verse_key[r["id"]] = (book_of[f["book"][0]], g - canon.start[book_of[f["book"][0]]] + 1, int(f["verseNum"]))
        y = year(f.get("yearNum"))
        if y is not None:
            ch_verse_years[g].append(y)
        for e in f.get("event") or []:
            verse_events[g].append(e)

    chapters = lambda vids: sorted({verse_ch[v] for v in vids or [] if v in verse_ch})
    keys = lambda vids: {verse_key[v] for v in vids or [] if v in verse_key}

    # ——— people ———
    people_raw = load("people")
    pid = {r["id"]: int(r["fields"]["personID"]) for r in people_raw}
    ids = lambda recs, m: sorted(m[x] for x in recs or [] if x in m)
    people, person_keys = [], {}
    for r in sorted(people_raw, key=lambda r: int(r["fields"]["personID"])):
        f = r["fields"]
        i = pid[r["id"]]
        person_keys[i] = keys(f.get("verses"))
        people.append([i, f.get("displayTitle") or f["name"], f.get("gender", "")[:1], year(f.get("birthYear")),
                       year(f.get("deathYear")), (ids(f.get("father"), pid) or [None])[0],
                       (ids(f.get("mother"), pid) or [None])[0], ids(f.get("children"), pid),
                       ids(f.get("partners"), pid), chapters(f.get("verses"))])
    write(out, "people", {
        "source": THEO, "licence": THEO_LICENCE, "note": CHRONOLOGY + " Birth and death years exist for few people.",
        "fields": ["id", "name", "gender", "birthYear", "deathYear", "father", "mother", "children", "spouses", "chapters"],
        "rows": people})

    # ——— places ———
    places_raw = load("places")
    plid = {r["id"]: int(r["fields"]["placeID"]) for r in places_raw}
    coord = lambda v: round(float(v), 4) if v not in (None, "") else None
    places, place_keys = [], {}
    for r in sorted(places_raw, key=lambda r: int(r["fields"]["placeID"])):
        f = r["fields"]
        i = plid[r["id"]]
        place_keys[i] = keys(f.get("verses"))
        places.append([i, f.get("displayTitle") or f.get("kjvName"), coord(f.get("latitude")), coord(f.get("longitude")),
                       f.get("featureType") or f.get("featureSubType") or None, chapters(f.get("verses"))])
    write(out, "places", {
        "source": THEO, "licence": THEO_LICENCE,
        "note": "Coordinates are Theographic's best identification of each site; many are uncertain. lat/lon null where unknown.",
        "fields": ["id", "name", "lat", "lon", "type", "chapters"], "rows": places})

    # ——— events ———
    events_raw = load("events")
    eid = {r["id"]: int(r["fields"]["eventID"]) for r in events_raw}
    ev_year = {}
    events, event_keys = [], {}
    for r in sorted(events_raw, key=lambda r: float(r["fields"].get("sortKey", 0))):
        f = r["fields"]
        i = eid[r["id"]]
        y = year(f.get("startDate"))
        if y is not None:
            ev_year[r["id"]] = y
        event_keys[i] = keys(f.get("verses"))
        events.append([i, f["title"], y, f.get("duration") or None, chapters(f.get("verses")),
                       ids(f.get("participants"), pid), ids(f.get("locations"), plid)])
    write(out, "events", {
        "source": THEO, "licence": THEO_LICENCE,
        "note": CHRONOLOGY + " Rows are in Theographic's sort order. duration is Theographic's code: a number and D, M or Y.",
        "fields": ["id", "title", "startYear", "duration", "chapters", "participants", "places"], "rows": events})

    # ——— chapter dates (a superset of scripts/mockups_v4/xref/prepare_chapter_dates.py's shape: maxYear is appended) ———
    rows, by_source, book_years = [], {"event": 0, "verse": 0, "book": 0}, defaultdict(list)
    for g, (b, c, _) in enumerate(xref["chapters"]):
        ys = [ev_year[e] for e in verse_events.get(g, []) if e in ev_year]
        kind = "e" if ys else "v"
        ys = ys or ch_verse_years.get(g, [])
        if not ys:
            kind = "b"
        else:
            book_years[b].extend(ys)
        rows.append([b, c, int(round(statistics.median(ys))) if ys else None, min(ys) if ys else None, kind,
                     max(ys) if ys else None])
    ranges = {b: [min(y), max(y), int(round(statistics.median(y)))] for b, y in book_years.items()}
    for r in rows:
        if r[4] == "b":  # no dated event or verse: interpolate across the book's dated range
            lo, hi, med = ranges.get(r[0], [None, None, None])
            n = canon.chapters_of(r[0])
            r[2] = int(round(lo + (r[1] - 1) / max(1, n - 1) * (hi - lo))) if lo is not None and hi > lo else med
            r[3], r[5] = lo, hi
        by_source[{"e": "event", "v": "verse", "b": "book"}[r[4]]] += 1
    write(out, "chapter-dates", {
        "source": THEO, "licence": THEO_LICENCE, "chronology": CHRONOLOGY,
        "note": "One approximate date per chapter: median, min and max year of the chapter's linked events (e); "
                "else of its verses' years (v); else interpolated across the book's dated range (b).",
        "fields": ["bookIndex", "chapter", "medianYear", "minYear", "source", "maxYear"],
        "sourceCodes": {"e": "event", "v": "verse", "b": "book-fallback"},
        "books": canon.osis, "chapters": rows,
        "stats": {"totalChapters": len(rows), "eventsParsed": len(ev_year), "bySource": by_source,
                  "minYear": min(r[2] for r in rows if r[2] is not None),
                  "maxYear": max(r[2] for r in rows if r[2] is not None)}})

    # ——— Ben's links ———
    with tempfile.TemporaryDirectory() as t:
        d07 = run_extract(Path(t))
    arts = d07["articles"]
    assert len(arts) == 199
    cited, art_refs = [], []
    for a in arts:
        refs = frontmatter_refs(ROOT / f"content/articles/{a['slug']}.md")
        art_refs.append(refs)
        k = set()
        for ref in refs + [s["ref"] for s in a["sides"]]:
            k |= canon.verse_keys(ref)
        cited.append(k)
    verse_arts = defaultdict(set)
    for ai, k in enumerate(cited):
        for key in k:
            verse_arts[key].add(ai)

    def touching(keyset):
        hit = set()
        for key in keyset:
            hit |= verse_arts.get(key, set())
        return sorted(hit)

    def table(key_map):
        return {str(i): t for i, ks in key_map.items() if (t := touching(ks))}

    def side_books(a):
        """Books of the article's labelled sides (the two passages set against each other), else of its 2-3 cites."""
        refs = [s["ref"] for s in a["sides"]] or ([c[0] for c in a["cites"]] if a["kind"] == "cite" else [])
        return sorted({b for r in refs for b, _, _ in canon.verse_keys(r)})

    chap, book = defaultdict(set), defaultdict(set)
    for ai, k in enumerate(cited):
        for b, c, _ in k:
            chap[canon.g(b, c)].add(ai)
            book[b].add(ai)
    write(out, "ben-links", {
        "source": BEN + " Matched against " + THEO + ".",
        "licence": "Article links: Ben's archive. Person, place and event ids: " + THEO_LICENCE,
        "note": "An article touches a person, place or event when a verse it cites (frontmatter bible_references and "
                "the labelled sides of the article) is a verse Theographic links to it. Values are indexes into articles.",
        "articles": [a["slug"] for a in arts],
        "people": table(person_keys), "places": table(place_keys), "events": table(event_keys),
        "books": [sorted(book.get(b, ())) for b in range(66)],
        "sideBooks": [side_books(a) for a in arts],
        "chapters": [sorted(chap.get(g, ())) for g in range(1189)]})

    write(out, "articles", {
        "source": BEN, "licence": "Ben's text, unchanged. Original notice: Free copying permitted, announcing source prescribed.",
        "note": "From scripts/mockups_v3/07/extract.py. Side quotes and verdicts are Ben's HTML; links use #/a/<slug>.",
        "fields": ["slug", "title", "date", "sides", "verdict", "refs"],
        "sideFields": ["label", "ref", "quoteHtml"],
        "rows": [[a["slug"], a["title"], a["dd"], [[s["label"], s["ref"], s["quote"]] for s in a["sides"]], a["verdict"],
                  refs] for a, refs in zip(arts, art_refs)]})

    groups = {b["name"]: b["group"] for b in catalog["books"]}
    write(out, "books", {
        "source": "Canon order and Ben's archive catalog (content/index.json); chapter counts from xref-chapters.json.",
        "licence": "Book names and groupings are public facts.",
        "note": "start is the book's first global chapter index (0..1188). slug matches the site's #b/<slug> route.",
        "fields": ["osis", "name", "slug", "group", "testament", "chapters", "start"],
        "rows": [[canon.osis[i], b["name"], b["slug"], groups[b["name"]], "OT" if b["testament"].startswith("Old") else "NT",
                  canon.chapters_of(i), canon.start[i]] for i, b in enumerate(catalog["books"])]})


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else str(ROOT / "mockups-v4/data"))
