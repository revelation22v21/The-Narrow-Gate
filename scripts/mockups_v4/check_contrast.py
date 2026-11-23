"""Contrast rules from mockups-v4/BRIEF.md, checked on every recipe in recipes.json.

Dark ("Dark legibility", 2026-11-23): body #DADADA to #E0E0E0 (about 12.5:1 to 14:1), headings #E8E8E8, secondary at least
#B5B5B5 and 8:1 on the page, no grey or accent text under 7:1 on any surface it sits on, rules #333 / #555, body a weight step heavier.
Light (shared paper): body ink 12:1 to 14:1; secondary, accents and text-on-fill at least 4.5:1.
color-mix(in oklch, …) tokens are mixed in OKLab-with-polar-hue here the same way the browser does.
"""
import json
import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def unlin(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def lum(rgb):
    r, g, b = (lin(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def to_oklch(rgb):
    r, g, b = (lin(c) for c in rgb)
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    L, A, B = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return L, math.hypot(A, B), math.degrees(math.atan2(B, A)) % 360


def from_oklch(L, C, H):
    A, B = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
    l, m, s = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, (L - 0.0894841775 * A - 1.2914855480 * B) ** 3
    rgb = (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
    return tuple(min(1, max(0, unlin(c))) for c in rgb)


def mix(a, b, pa):
    """color-mix(in oklch, a pa, b), shorter hue."""
    (l1, c1, h1), (l2, c2, h2) = to_oklch(a), to_oklch(b)
    dh = (h2 - h1 + 180) % 360 - 180
    t = 1 - pa
    return from_oklch(l1 + (l2 - l1) * t, c1 + (c2 - c1) * t, h1 + dh * t)


def resolve(tokens):
    out = {}
    for k, v in tokens.items():
        m = re.match(r"color-mix\(in oklch, var\(--([\w-]+)\) (\d+)%, var\(--([\w-]+)\)\)", v)
        if v.startswith("#"):
            out[k] = hex_rgb(v)
        elif m:
            out[k] = mix(hex_rgb(tokens[m.group(1)]), hex_rgb(tokens[m.group(3)]), int(m.group(2)) / 100)
        elif v.startswith("var(--") and v[6:-1] in tokens and tokens[v[6:-1]].startswith("#"):
            out[k] = hex_rgb(tokens[v[6:-1]])
    return out


def check(name, pairs, rows, fails):
    for fg, bg, lo, hi, c in pairs:
        r = ratio(c[fg], c[bg])
        ok = lo <= r <= hi
        rows.append(f"  {'ok  ' if ok else 'FAIL'} {fg:>11} on {bg:<11} {r:5.2f}:1  (need {lo}{'' if hi > 99 else f' to {hi}'})")
        if not ok:
            fails.append(f"{name}: {fg} on {bg} {r:.2f}:1")


def main():
    rec = json.loads((HERE / "recipes.json").read_text())
    fails, rows = [], []
    c = resolve(rec["light"])
    A = 99999
    light = [("ink", "bg", 12, 14, c), ("ink", "leaf", 12, 14.5, c), ("muted", "bg", 4.5, A, c), ("muted", "leaf", 4.5, A, c),
             ("rubric", "bg", 4.5, A, c), ("rubric", "leaf", 4.5, A, c), ("second", "bg", 4.5, A, c), ("second", "leaf", 4.5, A, c),
             ("on-hot", "rubric-fill", 4.5, A, c), ("on-hot", "second-fill", 4.5, A, c), ("ink", "h1", 4.5, A, c), ("ink", "h2", 4.5, A, c),
             ("ink", "h3", 4.5, A, c), ("muted", "sel-row", 4.5, A, c), ("ink-strong", "sel-row", 4.5, A, c)]
    rows.append("light (shared paper)")
    check("light", light, rows, fails)
    for r in rec["variations"]:
        d = {k: hex_rgb(v) for k, v in r["dark"].items()}
        g = lambda k: round(sum(d[k]) / 3 * 255)
        pairs = [("ink", "bg", 12, 15), ("ink", "leaf", 11, 15), ("ink_strong", "bg", 7, A), ("ink_strong", "leaf", 7, A),
                 ("muted", "bg", 8, A), ("muted", "leaf", 7, A), ("muted", "fill2", 7, A), ("muted", "fill3", 7, A),
                 ("steel", "bg", 7, A), ("steel", "leaf", 7, A), ("sage", "bg", 7, A), ("sage", "leaf", 7, A),
                 ("lavender", "bg", 7, A), ("lavender", "leaf", 7, A),
                 ("ink", "fill3", 7, A), ("ink", "heat2", 7, A), ("ink", "heat3", 7, A), ("ink_strong", "heat3", 7, A),
                 ("slate_text", "slate", 7, A), ("slate_text", "slate_2", 4.5, A)]
        rows.append(f"{r['nn']} {r['name']} dark  (body {r['dark']['ink']}, headings {r['dark']['ink_strong']}, secondary {r['dark']['muted']})")
        check(r["nn"], [p + (d,) for p in pairs], rows, fails)
        if not 218 <= g("ink") <= 226:
            fails.append(f"{r['nn']}: dark body text {r['dark']['ink']} outside #DADADA to #E0E0E0")
        if g("ink_strong") < 232 or g("muted") < 181:
            fails.append(f"{r['nn']}: dark headings under #E8E8E8 or secondary under #B5B5B5")
        if (r["dark"]["rule"], r["dark"]["rule_strong"]) != ("#333333", "#555555"):
            fails.append(f"{r['nn']}: dark rules are not #333 / #555")
        if r["weights"]["dark_bump"] < 50:
            fails.append(f"{r['nn']}: dark body weight is not a step heavier")
        if any(max(d[k]) - min(d[k]) > 12 / 255 for k in ("bg", "leaf", "fill2", "fill3", "rule", "rule_strong", "ink", "muted")):
            fails.append(f"{r['nn']}: a dark surface or text grey is tinted")
    print("\n".join(rows))
    print("\n".join(fails) if fails else "contrast OK")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
