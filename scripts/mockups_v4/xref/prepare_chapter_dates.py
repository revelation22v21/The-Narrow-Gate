#!/usr/bin/env python3
"""Derive per-chapter historical dates from Theographic Bible Metadata (CC BY-SA 4.0).

Usage: python3 -I prepare_chapter_dates.py <theographic_json_dir> <out.json>
Source: https://github.com/robertrouse/theographic-bible-metadata (CC BY-SA 4.0)
Chronology: Floyd Nolen Jones's chronology (interpretive framework; approximate).

For each of the 1,189 chapters:
  1. Collect years from all linked events (events.json startDate, via verses.json event links).
  2. If a chapter has linked events, record median and min event year (source="event").
  3. Otherwise, if verses in the chapter carry yearNum, record median and min verse year (source="verse").
  4. Otherwise, fall back to the book-level range of dated chapters in that book (interpolated by
     chapter position across the book's min..max dated years, source="book").
"""
import json
import re
import statistics
import sys
from collections import defaultdict
from pathlib import Path

YEAR_RE = re.compile(r"^\s*(-?\d+)")


def parse_year(val):
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return int(val)
    m = YEAR_RE.match(str(val))
    return int(m.group(1)) if m else None


def main(src_dir: str, out_path: str) -> None:
    src = Path(src_dir)
    books_raw = json.loads((src / "books.json").read_text(encoding="utf-8"))
    chapters_raw = json.loads((src / "chapters.json").read_text(encoding="utf-8"))
    events_raw = json.loads((src / "events.json").read_text(encoding="utf-8"))
    verses_raw = json.loads((src / "verses.json").read_text(encoding="utf-8"))

    books_by_id = {}
    ordered_books = []
    for b in books_raw:
        f = b.get("fields", {})
        rec = {
            "id": b["id"],
            "order": int(f["bookOrder"]),
            "osis": str(f["osisName"]),
            "name": str(f["bookName"]),
            "chapters": int(f["chapterCount"]),
        }
        books_by_id[b["id"]] = rec
        ordered_books.append(rec)
    ordered_books.sort(key=lambda r: r["order"])
    assert len(ordered_books) == 66

    ev_year = {}
    for e in events_raw:
        yr = parse_year(e.get("fields", {}).get("startDate"))
        if yr is not None:
            ev_year[e["id"]] = yr

    ch_event_years = defaultdict(list)
    ch_verse_years = defaultdict(list)
    for v in verses_raw:
        f = v.get("fields", {})
        cids = f.get("chapter") or []
        if not cids:
            continue
        cid = cids[0]
        for eid in f.get("event") or []:
            if eid in ev_year:
                ch_event_years[cid].append(ev_year[eid])
        vy = parse_year(f.get("yearNum"))
        if vy is not None:
            ch_verse_years[cid].append(vy)

    # Index chapters by (bookOrder, chapterNum)
    ch_records = []
    book_years = defaultdict(list)
    for c in chapters_raw:
        f = c.get("fields", {})
        bids = f.get("book") or []
        if not bids or bids[0] not in books_by_id:
            continue
        b = books_by_id[bids[0]]
        cnum = int(f["chapterNum"])
        cid = c["id"]
        eys = ch_event_years.get(cid, [])
        vys = ch_verse_years.get(cid, [])
        if eys:
            med = int(round(statistics.median(eys)))
            lo = min(eys)
            hi = max(eys)
            src_kind = "event"
            book_years[b["order"]].extend(eys)
        elif vys:
            med = int(round(statistics.median(vys)))
            lo = min(vys)
            hi = max(vys)
            src_kind = "verse"
            book_years[b["order"]].extend(vys)
        else:
            med = lo = hi = None
            src_kind = "book"
        ch_records.append({
            "bookOrder": b["order"],
            "bookIndex": b["order"] - 1,
            "osis": b["osis"],
            "chapter": cnum,
            "chapterCount": b["chapters"],
            "median": med,
            "min": lo,
            "max": hi,
            "source": src_kind,
        })

    ch_records.sort(key=lambda r: (r["bookOrder"], r["chapter"]))
    assert len(ch_records) == 1189, f"Expected 1189 chapters, got {len(ch_records)}"

    # Book-level fallback ranges
    book_ranges = {}
    for b in ordered_books:
        ys = book_years.get(b["order"], [])
        if ys:
            book_ranges[b["order"]] = [min(ys), max(ys), int(round(statistics.median(ys)))]
        else:
            book_ranges[b["order"]] = [0, 0, 0]

    counts = {"event": 0, "verse": 0, "book": 0}
    compact_chapters = []
    for r in ch_records:
        if r["median"] is None:
            b_lo, b_hi, b_med = book_ranges[r["bookOrder"]]
            frac = (r["chapter"] - 1) / max(1, r["chapterCount"] - 1)
            est = int(round(b_lo + frac * (b_hi - b_lo))) if b_hi > b_lo else b_med
            r["median"] = est
            r["min"] = b_lo
            r["max"] = b_hi
        counts[r["source"]] += 1
        # [bookIndex, chapterNum, medianYear, minYear, sourceCode]  (e=event, v=verse, b=book fallback)
        compact_chapters.append([r["bookIndex"], r["chapter"], r["median"], r["min"], r["source"][0]])

    all_meds = [row[2] for row in compact_chapters]
    payload = {
        "source": "Theographic Bible Metadata (CC BY-SA 4.0), https://github.com/robertrouse/theographic-bible-metadata",
        "chronology": "Floyd Nolen Jones's chronology (interpretive framework; approximate)",
        "fields": ["bookIndex", "chapter", "medianYear", "minYear", "source"],
        "sourceCodes": {"e": "event", "v": "verse", "b": "book-fallback"},
        "books": [b["osis"] for b in ordered_books],
        "bookRanges": [[b["order"] - 1, *book_ranges[b["order"]]] for b in ordered_books],
        "chapters": compact_chapters,
        "stats": {
            "totalChapters": len(compact_chapters),
            "eventsParsed": len(ev_year),
            "bySource": counts,
            "minYear": min(all_meds),
            "maxYear": max(all_meds),
        },
    }
    Path(out_path).write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(json.dumps(payload["stats"]))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
