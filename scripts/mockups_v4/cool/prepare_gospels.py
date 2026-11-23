#!/usr/bin/env python3
"""Derive Gospel parallel bands and John-only blocks from OpenBible cross references, Theographic events and Ben's archive.

Usage: python3 -I scripts/mockups_v4/cool/prepare_gospels.py <cross_references.txt> [out.json]

Inputs
  - OpenBible.info verse cross references (CC BY 4.0, https://a.openbible.info/data/cross-references.zip).
    Download into a fresh /tmp directory and run this script with python3 -I.
  - mockups-v4/data/xref-chapters.json (canon chapter verse counts)
  - mockups-v4/data/books.json, events.json, articles.json, ben-links.json

Output
  - mockups-v4/data/gospel-parallels.json (CC BY-SA 4.0 because it incorporates Theographic event titles)
"""
import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "mockups-v4/data"
GOSPELS = ("Matt", "Mark", "Luke", "John")
G_NAMES = ("Matthew", "Mark", "Luke", "John")
G_IDX = {g: i for i, g in enumerate(GOSPELS)}


def build_gospel_verses(xref: dict):
    v_offset = {}
    offset_to_cv = [[] for _ in range(4)]
    chapters = [[] for _ in range(4)]
    ch_to_v = {}
    ch_verses = {}
    for g_ch, (b, c, n) in enumerate(xref["chapters"]):
        if 39 <= b <= 42:
            gi = b - 39
            s = len(offset_to_cv[gi])
            ch_verses[(gi, c)] = n
            for v in range(1, n + 1):
                v_offset[(gi, c, v)] = len(offset_to_cv[gi])
                offset_to_cv[gi].append((c, v))
            e = len(offset_to_cv[gi]) - 1
            ch_to_v[g_ch] = (gi, s, e)
            chapters[gi].append((c, n, s, g_ch))
    return v_offset, offset_to_cv, chapters, ch_to_v, ch_verses


def fmt_span(offset_to_cv, gi: int, s: int, e: int) -> str:
    c1, v1 = offset_to_cv[gi][s]
    c2, v2 = offset_to_cv[gi][e]
    name = GOSPELS[gi]
    if c1 == c2:
        return f"{name} {c1}:{v1}" if v1 == v2 else f"{name} {c1}:{v1}–{v2}"
    return f"{name} {c1}:{v1}–{c2}:{v2}"


def fmt_ch_range(offset_to_cv, spans: dict) -> str:
    parts = []
    for gi in sorted(spans):
        s, e = spans[gi]
        c1, _ = offset_to_cv[gi][s]
        c2, _ = offset_to_cv[gi][e]
        parts.append(f"{GOSPELS[gi]} {c1}" if c1 == c2 else f"{GOSPELS[gi]} {c1}–{c2}")
    return " · ".join(parts)


def parse_openbible_span(v_offset: dict, ref: str):
    parts = ref.split("-")
    b1, c1, v1 = parts[0].split(".")
    gi = G_IDX[b1]
    s = v_offset[(gi, int(c1), int(v1))]
    if len(parts) > 1:
        b2, c2, v2 = parts[1].split(".")
        e = v_offset[(G_IDX[b2], int(c2), int(v2))]
    else:
        e = s
    return gi, s, e


def extract_ben_gospel_spans(articles_rows, ben_slugs, v_offset, ch_verses):
    """Map each Ben article to exact linear verse spans in Matthew, Mark, Luke and John."""
    slug_to_ai = {s: i for i, s in enumerate(ben_slugs)}
    name_to_gi = {"Matthew": 0, "Mark": 1, "Luke": 2, "John": 3, "Matt": 0}
    ch_max = [28, 16, 24, 21]
    ref_re = re.compile(
        r"\b(Matthew|Matt|Mark|Luke|John)\.?\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+)(?::(\d+))?)?)?"
    )
    art_g_verses = defaultdict(lambda: [set(), set(), set(), set()])  # ai -> [set of v offsets per gospel]
    g_marks = [[] for _ in range(4)]  # gi -> list of [startV, endV, ai, refText]

    for row in articles_rows:
        slug, _title, _date, sides, _verdict, refs = row
        ai = slug_to_ai.get(slug)
        if ai is None:
            continue
        texts = list(refs or []) + [s[1] for s in (sides or [])]
        seen_spans = [set(), set(), set(), set()]
        for text in texts:
            for m in ref_re.finditer(text or ""):
                # Avoid matching "1 John", "2 John", "3 John"
                start_pos = m.start()
                if m.group(1) == "John" and start_pos >= 2 and text[start_pos - 2:start_pos] in ("1 ", "2 ", "3 "):
                    continue
                gi = name_to_gi[m.group(1)]
                c1 = min(int(m.group(2)), ch_max[gi])
                if c1 < 1:
                    continue
                v1 = int(m.group(3)) if m.group(3) else None
                if v1 is None:
                    s_off = v_offset[(gi, c1, 1)]
                    e_off = v_offset[(gi, c1, ch_verses[(gi, c1)])]
                    ref_txt = f"{GOSPELS[gi]} {c1}"
                else:
                    v1 = min(max(1, v1), ch_verses[(gi, c1)])
                    if m.group(5):
                        c2 = min(int(m.group(4)), ch_max[gi])
                        v2 = min(max(1, int(m.group(5))), ch_verses[(gi, c2)])
                    else:
                        c2 = c1
                        v2 = min(max(v1, int(m.group(4))), ch_verses[(gi, c1)]) if m.group(4) else v1
                    s_off = v_offset[(gi, c1, v1)]
                    e_off = v_offset[(gi, c2, v2)]
                    if s_off > e_off:
                        s_off, e_off = e_off, s_off
                    ref_txt = f"{GOSPELS[gi]} {c1}:{v1}" if s_off == e_off else (
                        f"{GOSPELS[gi]} {c1}:{v1}–{v2}" if c1 == c2 else f"{GOSPELS[gi]} {c1}:{v1}–{c2}:{v2}"
                    )
                art_g_verses[ai][gi].update(range(s_off, e_off + 1))
                key = (s_off, e_off)
                if key not in seen_spans[gi]:
                    seen_spans[gi].add(key)
                    g_marks[gi].append([s_off, e_off, ai, ref_txt])

    # Sort marks by position
    for gi in range(4):
        g_marks[gi].sort(key=lambda x: (x[0], x[1], x[2]))
    return art_g_verses, g_marks


def split_cluster(comp, g1: int, g2: int, offset_to_cv):
    """Split long diagonal runs at chapter breaks or largest verse gaps so pericopes stay distinct."""
    comp = sorted(comp)
    u_lo, u_hi = comp[0][0], comp[-1][0]
    v_lo, v_hi = min(p[1] for p in comp), max(p[1] for p in comp)
    if (u_hi - u_lo) <= 24 and (v_hi - v_lo) <= 24:
        return [comp]
    best_i, best_score = None, -1
    for i in range(2, len(comp) - 1):
        u_prev, v_prev = comp[i - 1][0], comp[i - 1][1]
        u_curr, v_curr = comp[i][0], comp[i][1]
        c1_prev, _ = offset_to_cv[g1][u_prev]
        c1_curr, _ = offset_to_cv[g1][u_curr]
        c2_prev, _ = offset_to_cv[g2][v_prev]
        c2_curr, _ = offset_to_cv[g2][v_curr]
        ch_bonus = (12 if c1_curr != c1_prev else 0) + (12 if c2_curr != c2_prev else 0)
        gap = (u_curr - u_prev) + max(0, v_curr - v_prev)
        sc = ch_bonus + gap
        if sc > best_score:
            best_score = sc
            best_i = i
    if best_i is None:
        return [comp]
    return split_cluster(comp[:best_i], g1, g2, offset_to_cv) + split_cluster(comp[best_i:], g1, g2, offset_to_cv)


def span_ov(a, b):
    return min(a[1], b[1]) - max(a[0], b[0]) + 1


def main(src_path: str, out_path: str) -> None:
    xref = json.loads((DATA / "xref-chapters.json").read_text(encoding="utf-8"))
    books_rows = json.loads((DATA / "books.json").read_text(encoding="utf-8"))["rows"]
    events_rows = json.loads((DATA / "events.json").read_text(encoding="utf-8"))["rows"]
    articles_rows = json.loads((DATA / "articles.json").read_text(encoding="utf-8"))["rows"]
    ben_links = json.loads((DATA / "ben-links.json").read_text(encoding="utf-8"))

    v_offset, offset_to_cv, chapters, ch_to_v, ch_verses = build_gospel_verses(xref)
    g_total = [len(x) for x in offset_to_cv]

    # Step 1: Parse cross-Gospel verse links from OpenBible
    raw_rows = 0
    pos_rows = 0
    directed_exact = defaultdict(int)
    directed_any = defaultdict(int)
    range_hints = defaultdict(list)

    with open(src_path, encoding="utf-8") as fh:
        next(fh)
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3:
                continue
            fb, tb = parts[0].split(".")[0], parts[1].split(".")[0]
            if fb not in G_IDX or tb not in G_IDX or fb == tb:
                continue
            raw_rows += 1
            try:
                votes = int(parts[2])
            except ValueError:
                continue
            if votes <= 0:
                continue
            pos_rows += 1
            g1, s1, _e1 = parse_openbible_span(v_offset, parts[0])
            g2, s2, e2 = parse_openbible_span(v_offset, parts[1])
            if votes > directed_exact[(g1, s1, g2, s2)]:
                directed_exact[(g1, s1, g2, s2)] = votes
            if e2 - s2 <= 35:
                if e2 > s2:
                    range_hints[(g1, s1, g2)].append((s2, e2, votes))
                for v in range(s2, e2 + 1):
                    if votes > directed_any[(g1, s1, g2, v)]:
                        directed_any[(g1, s1, g2, v)] = votes

    # Step 2: Strong, mutual, mostly in-order pairwise pericope blocks
    all_pair_blocks = []
    mutual_pts_total = 0
    for g1 in range(4):
        for g2 in range(g1 + 1, 4):
            pts = []
            seen = set()
            for (a, u, b, v), v1 in directed_exact.items():
                if a == g1 and b == g2:
                    v2 = directed_any.get((g2, v, g1, u), 0)
                    if v1 >= 2 and v2 >= 2 and (v1 + v2) >= 6:
                        pts.append((u, v, min(v1, v2), v1 + v2))
                        seen.add((u, v))
                elif a == g2 and b == g1:
                    v2 = directed_any.get((g1, v, g2, u), 0)
                    if v1 >= 2 and v2 >= 2 and (v1 + v2) >= 6 and (v, u) not in seen:
                        pts.append((v, u, min(v1, v2), v1 + v2))
                        seen.add((v, u))
            pts.sort()
            mutual_pts_total += len(pts)

            # Cluster adjacent mostly-in-order points; avoid jumping across simultaneous chapter breaks
            n = len(pts)
            parent = list(range(n))

            def find(x):
                while parent[x] != x:
                    parent[x] = parent[parent[x]]
                    x = parent[x]
                return x

            def union(x, y):
                rx, ry = find(x), find(y)
                if rx != ry:
                    parent[rx] = ry

            for i in range(n):
                u1, v1, _, _ = pts[i]
                c1a, _ = offset_to_cv[g1][u1]
                c2a, _ = offset_to_cv[g2][v1]
                for j in range(i + 1, n):
                    u2, v2, _, _ = pts[j]
                    du = u2 - u1
                    if du > 5:
                        break
                    dv = v2 - v1
                    if -2 <= dv <= 6:
                        c1b, _ = offset_to_cv[g1][u2]
                        c2b, _ = offset_to_cv[g2][v2]
                        # Don't merge across simultaneous chapter breaks (e.g. Matt 27->28 and Mark 15->16)
                        if c1b != c1a and c2b != c2a and (du > 1 or dv > 1):
                            continue
                        union(i, j)

            raw_comps = defaultdict(list)
            for i in range(n):
                raw_comps[find(i)].append(pts[i])

            comps = []
            for c in raw_comps.values():
                comps.extend(split_cluster(c, g1, g2, offset_to_cv))

            cands = []
            for comp in comps:
                us = sorted({p[0] for p in comp})
                vs = sorted({p[1] for p in comp})
                if len(us) < 2 or len(vs) < 2:
                    continue
                tot_votes = sum(p[3] for p in comp)
                u_lo, u_hi = us[0], us[-1]
                v_lo, v_hi = vs[0], vs[-1]
                # Tight mutual range hints anchored at the pericope start
                for rs, re_, rv in range_hints.get((g1, u_lo, g2), []):
                    if rs <= v_lo <= re_ and rv >= 5 and (re_ - rs) <= 20 and re_ <= v_hi + 8:
                        v_lo, v_hi = min(v_lo, rs), max(v_hi, re_)
                for rs, re_, rv in range_hints.get((g2, v_lo, g1), []):
                    if rs <= u_lo <= re_ and rv >= 5 and (re_ - rs) <= 20 and re_ <= u_hi + 8:
                        u_lo, u_hi = min(u_lo, rs), max(u_hi, re_)
                p1 = (u_lo + u_hi) / 2 / g_total[g1]
                p2 = (v_lo + v_hi) / 2 / g_total[g2]
                diff = abs(p1 - p2)
                if diff > 0.35:
                    continue
                min_distinct = min(len(us), len(vs))
                if min_distinct == 2 and tot_votes < 24:
                    continue
                score = tot_votes * math.sqrt(min_distinct) / (1.0 + 3.0 * max(0.0, diff - 0.15) ** 2)
                cands.append({
                    "g1": g1, "s1": u_lo, "e1": u_hi,
                    "g2": g2, "s2": v_lo, "e2": v_hi,
                    "pts": len(comp), "votes": tot_votes, "score": score,
                })

            # Best-first non-overlapping matching per Gospel pair
            cands.sort(key=lambda x: -x["score"])
            chosen = []
            for c in cands:
                conflict = False
                for k in chosen:
                    ov1 = span_ov((c["s1"], c["e1"]), (k["s1"], k["e1"]))
                    ov2 = span_ov((c["s2"], c["e2"]), (k["s2"], k["e2"]))
                    len1 = min(c["e1"] - c["s1"] + 1, k["e1"] - k["s1"] + 1)
                    len2 = min(c["e2"] - c["s2"] + 1, k["e2"] - k["s2"] + 1)
                    if ov1 > max(1, 0.3 * len1) or ov2 > max(1, 0.3 * len2):
                        conflict = True
                        break
                if not conflict:
                    chosen.append(c)
            all_pair_blocks.extend(chosen)

    # Step 3: Merge pairwise blocks into multi-Gospel parallel bands (2, 3, or 4 Gospels)
    all_pair_blocks.sort(key=lambda x: -x["score"])
    bands = []
    for pb in all_pair_blocks:
        g1, s1, e1 = pb["g1"], pb["s1"], pb["e1"]
        g2, s2, e2 = pb["g2"], pb["s2"], pb["e2"]
        matches = []
        for idx, bd in enumerate(bands):
            ok1 = g1 in bd["spans"] and span_ov(bd["spans"][g1], (s1, e1)) >= max(
                2, 0.35 * min(bd["spans"][g1][1] - bd["spans"][g1][0] + 1, e1 - s1 + 1)
            )
            ok2 = g2 in bd["spans"] and span_ov(bd["spans"][g2], (s2, e2)) >= max(
                2, 0.35 * min(bd["spans"][g2][1] - bd["spans"][g2][0] + 1, e2 - s2 + 1)
            )
            if ok1 or ok2:
                bad = False
                for g, s, e, ok in ((g1, s1, e1, ok1), (g2, s2, e2, ok2)):
                    if g in bd["spans"]:
                        ns, ne = min(bd["spans"][g][0], s), max(bd["spans"][g][1], e)
                        if not ok and max(bd["spans"][g][0] - e, s - bd["spans"][g][1]) > 6:
                            bad = True
                        if ne - ns > 38:
                            bad = True
                if not bad:
                    matches.append((idx, (1 if ok1 else 0) + (1 if ok2 else 0)))
        if not matches:
            bands.append({"spans": {g1: [s1, e1], g2: [s2, e2]}, "votes": pb["votes"], "pts": pb["pts"]})
        else:
            matches.sort(key=lambda x: (-x[1], -bands[x[0]]["votes"]))
            bd = bands[matches[0][0]]
            for g, s, e in ((g1, s1, e1), (g2, s2, e2)):
                if g in bd["spans"]:
                    bd["spans"][g] = [min(bd["spans"][g][0], s), max(bd["spans"][g][1], e)]
                else:
                    bd["spans"][g] = [s, e]
            bd["votes"] += pb["votes"]
            bd["pts"] += pb["pts"]

    # Post-merge pass: absorb redundant subset/heavily overlapping bands
    merged = True
    while merged:
        merged = False
        bands.sort(key=lambda b: (-len(b["spans"]), -b["votes"]))
        for i in range(len(bands)):
            for j in range(i + 1, len(bands)):
                a, b = bands[i], bands[j]
                shared = set(a["spans"]) & set(b["spans"])
                if len(shared) < 2:
                    continue
                # Check if b is mostly absorbed by a on shared Gospels
                ov_count = 0
                for g in shared:
                    ov = span_ov(a["spans"][g], b["spans"][g])
                    blen = b["spans"][g][1] - b["spans"][g][0] + 1
                    alen = a["spans"][g][1] - a["spans"][g][0] + 1
                    if ov >= max(2, 0.45 * min(alen, blen)):
                        ov_count += 1
                if ov_count >= 2:
                    ok = True
                    for g in shared:
                        ns = min(a["spans"][g][0], b["spans"][g][0])
                        ne = max(a["spans"][g][1], b["spans"][g][1])
                        if ne - ns > 44:
                            ok = False
                            break
                    if ok:
                        for g, sp in b["spans"].items():
                            if g in a["spans"]:
                                a["spans"][g] = [min(a["spans"][g][0], sp[0]), max(a["spans"][g][1], sp[1])]
                            else:
                                a["spans"][g] = list(sp)
                        a["votes"] += b["votes"]
                        a["pts"] += b["pts"]
                        bands.pop(j)
                        merged = True
                        break
            if merged:
                break

    def band_pos(bd):
        return sum((s + e) / 2 / g_total[g] for g, (s, e) in bd["spans"].items()) / len(bd["spans"])

    bands.sort(key=band_pos)

    # Step 4: Match Theographic events to multi-Gospel bands & John-only blocks
    multi_ev = []
    john_only_ev = []
    for ev_order, ev in enumerate(events_rows):
        eid, title, _yr, _dur, chs, _parts, _places = ev
        g_chs = [c for c in chs if c in ch_to_v]
        if not g_chs or len(g_chs) > 12:  # skip container events like "Holy Week" (29 chapters)
            continue
        by_g = defaultdict(set)
        for c in g_chs:
            gi, s, _e = ch_to_v[c]
            by_g[gi].add(offset_to_cv[gi][s][0])
        if len(by_g) >= 2:
            multi_ev.append((ev_order, eid, title, by_g))
        elif list(by_g.keys()) == [3]:
            john_only_ev.append((ev_order, eid, title, sorted(by_g[3])))

    # Compute Ben's verse citations
    art_g_verses, g_marks = extract_ben_gospel_spans(articles_rows, ben_links["articles"], v_offset, ch_verses)

    def ben_for_spans(spans_dict):
        hits = []
        for ai, gsets in art_g_verses.items():
            matched = False
            for gi, (s, e) in spans_dict.items():
                if any(s <= v <= e for v in gsets[gi]):
                    matched = True
                    break
            if matched:
                hits.append(ai)
        return sorted(hits)

    # Label bands with Theographic events (require >=2 matching Gospels & decent Jaccard)
    out_bands = []
    ev_labeled = 0
    for idx, bd in enumerate(bands):
        bd_gch = set()
        for g, (s, e) in bd["spans"].items():
            c1, _ = offset_to_cv[g][s]
            c2, _ = offset_to_cv[g][e]
            for c in range(c1, c2 + 1):
                bd_gch.add((g, c))
        best_ev, best_sc = None, 0.0
        for ev_order, eid, title, by_g in multi_ev:
            ev_gch = {(g, c) for g, cs in by_g.items() for c in cs}
            inter = bd_gch & ev_gch
            g_inter = len({g for g, _ in inter})
            if g_inter < 2:
                continue
            jacc = len(inter) / len(bd_gch | ev_gch)
            # Small tie-breaker preferring exact Gospel-set match and chronological alignment
            exact_g = 1.0 if set(by_g.keys()) == set(bd["spans"].keys()) else 0.0
            sc = jacc * (1.0 + 0.35 * g_inter + 0.12 * exact_g)
            if sc > best_sc:
                best_sc = sc
                best_ev = (eid, title, jacc)

        if best_ev and best_ev[2] >= 0.33:
            label = best_ev[1]
            event_id = best_ev[0]
            label_src = "event"
            ev_labeled += 1
        else:
            label = fmt_ch_range(offset_to_cv, bd["spans"])
            event_id = None
            label_src = "chapters"

        spans_arr = []
        for gi in range(4):
            if gi in bd["spans"]:
                s, e = bd["spans"][gi]
                c1, _ = offset_to_cv[gi][s]
                spans_arr.append([s, e, fmt_span(offset_to_cv, gi, s, e), c1])
            else:
                spans_arr.append(None)

        out_bands.append({
            "id": idx,
            "label": label,
            "eventId": event_id,
            "labelSource": label_src,
            "spans": spans_arr,
            "gospels": len(bd["spans"]),
            "triple": all(g in bd["spans"] for g in (0, 1, 2)),
            "votes": bd["votes"],
            "pairs": bd["pts"],
            "ben": ben_for_spans(bd["spans"]),
        })

    # Step 5: Derive John-only blocks (contiguous uncovered passages in John with >= 8 uncovered verses)
    john_cov = [False] * g_total[3]
    for bd in out_bands:
        if bd["spans"][3] is not None:
            s, e = bd["spans"][3][0], bd["spans"][3][1]
            for v in range(s, e + 1):
                john_cov[v] = True

    # Group uncovered verses by chapter, then merge adjacent fully-uncovered chapters that share a multi-chapter
    # John-only event (e.g. John 13-17 Upper Room Discourse)
    ch_to_j_ev = defaultdict(list)
    for _ord, eid, title, chs in john_only_ev:
        for c in chs:
            ch_to_j_ev[c].append((eid, title, chs))

    raw_john_runs = []
    for c, n, s0, _gch in chapters[3]:
        # find contiguous uncovered runs inside chapter c (>= 14 verses avoids tiny Passion-week slivers)
        run_s = None
        for off in range(s0, s0 + n):
            if not john_cov[off]:
                if run_s is None:
                    run_s = off
            else:
                if run_s is not None:
                    if off - run_s >= 14:
                        raw_john_runs.append([c, c, run_s, off - 1])
                    run_s = None
        if run_s is not None and (s0 + n) - run_s >= 14:
            raw_john_runs.append([c, c, run_s, s0 + n - 1])

    # Merge adjacent runs that belong to the same multi-chapter John-only event (e.g. John 13–17 Upper Room Discourse)
    john_blocks_raw = []
    for run in raw_john_runs:
        c1, c2, s, e = run
        if john_blocks_raw:
            prev = john_blocks_raw[-1]
            # Check if both chapters share a multi-chapter event (like Upper Room Discourse John 13..17)
            prev_multi = {eid for eid, _t, chs in ch_to_j_ev[prev[1]] if len(chs) >= 3}
            curr_multi = {eid for eid, _t, chs in ch_to_j_ev[c1] if len(chs) >= 3}
            if prev_multi & curr_multi and s - prev[3] <= 20:
                prev[1] = c2
                prev[3] = e
                continue
        john_blocks_raw.append(run)

    john_only = []
    for jidx, (c1, c2, s, e) in enumerate(john_blocks_raw):
        # Match John-only Theographic events in [c1..c2]
        evs = []
        seen_e = set()
        for c in range(c1, c2 + 1):
            for eid, title, chs in ch_to_j_ev[c]:
                if eid not in seen_e:
                    seen_e.add(eid)
                    evs.append((eid, title, len(chs)))
        # Prefer multi-chapter match if block spans multiple chapters, else single-chapter events
        if c2 > c1:
            evs.sort(key=lambda x: -x[2])
        else:
            evs.sort(key=lambda x: x[2])
        if evs:
            # Join up to 2 concise titles if a single chapter holds two iconic John events, or take primary
            label = evs[0][1]
            if len(evs) == 2 and c1 == c2 and len(evs[0][1]) + len(evs[1][1]) <= 46:
                label = f"{evs[0][1]} · {evs[1][1]}"
            event_id = evs[0][0]
            label_src = "event"
        else:
            label = f"John {c1}" if c1 == c2 else f"John {c1}–{c2}"
            event_id = None
            label_src = "chapters"
        ref_str = fmt_span(offset_to_cv, 3, s, e)
        john_only.append({
            "id": f"j{jidx}",
            "label": label,
            "eventId": event_id,
            "labelSource": label_src,
            "span": [s, e, ref_str, c1],
            "ben": ben_for_spans({3: (s, e)}),
        })

    # Per-Gospel chapter metadata (with Ben's chapter article counts)
    gospels_out = []
    for gi in range(4):
        bi = 39 + gi
        b_row = books_rows[bi]
        ch_rows = []
        for c, n, s0, g_ch in chapters[gi]:
            ch_rows.append([c, n, s0, g_ch, ben_links["chapters"][g_ch]])
        gospels_out.append({
            "osis": b_row[0],
            "name": b_row[1],
            "slug": b_row[2],
            "bookIndex": bi,
            "verses": g_total[gi],
            "benTotal": len(ben_links["books"][bi]),
            "chapters": ch_rows,
            "benMarks": g_marks[gi],
        })

    payload = {
        "source": (
            "Cross references: OpenBible.info (https://www.openbible.info/labs/cross-references/), CC BY 4.0. "
            "Event labels: Theographic Bible Metadata by Robert Rouse "
            "(https://github.com/robertrouse/theographic-bible-metadata), CC BY-SA 4.0. "
            "Articles: B.J.E. (Ben) Van Noort, contradictingbiblecontradictions.com."
        ),
        "licence": "CC BY-SA 4.0 (derived from OpenBible.info CC BY 4.0 and Theographic CC BY-SA 4.0).",
        "note": (
            "Derived harmony, not a scholarly synopsis. Built from mutual OpenBible verse cross references among "
            "Matthew, Mark, Luke and John (each direction >= 2 votes, combined >= 6), clustered into mostly in-order "
            "pericope blocks (<= 35% book-position offset) and merged across Gospels. Blocks are labelled with "
            "Theographic event titles where they overlap in at least two Gospels; otherwise by chapter range. "
            "John-only blocks are stretches of >= 14 verses in John without a strong parallel band."
        ),
        "stats": {
            "rawBetweenGospelLinks": raw_rows,
            "positiveBetweenGospelLinks": pos_rows,
            "mutualVersePairs": mutual_pts_total,
            "pairwiseBlocks": len(all_pair_blocks),
            "parallelBands": len(out_bands),
            "byGospelCount": dict(sorted(Counter(b["gospels"] for b in out_bands).items())),
            "tripleTradition": sum(1 for b in out_bands if b["triple"]),
            "eventLabeledBands": ev_labeled,
            "chapterLabeledBands": len(out_bands) - ev_labeled,
            "bandsBenTouches": sum(1 for b in out_bands if b["ben"]),
            "johnOnlyBlocks": len(john_only),
            "johnOnlyBenTouches": sum(1 for j in john_only if j["ben"]),
            "johnCoveredVerses": sum(john_cov),
            "johnTotalVerses": g_total[3],
        },
        "gospels": gospels_out,
        "bands": out_bands,
        "johnOnly": john_only,
    }

    out = Path(out_path)
    out.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {out} ({out.stat().st_size / 1024:.1f} KB)")
    print("Stats:", json.dumps(payload["stats"], indent=2))
    print(f"\n--- {len(out_bands)} PARALLEL BANDS ---")
    for b in out_bands:
        refs = " | ".join(sp[2] for sp in b["spans"] if sp)
        t_mark = "3T" if b["triple"] else f"{b['gospels']}G"
        print(f"  {b['id']+1:2d}. [{t_mark} {b['labelSource'][:2]} v={b['votes']:4d} ben={len(b['ben']):2d}] {b['label']:44s} :: {refs}")
    print(f"\n--- {len(john_only)} JOHN-ONLY BLOCKS ---")
    for j in john_only:
        print(f"  {j['id']:3s} [ben={len(j['ben']):2d}] {j['label']:46s} :: {j['span'][2]}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else str(DATA / "gospel-parallels.json"))
