#!/usr/bin/env python3
"""Build mockups-v3/fonts.html: a type specimen lab for the CBC site, on real article text."""
from __future__ import annotations

import html
import json
import re
import urllib.request
from pathlib import Path

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "mockups-v3" / "fonts.html"
ARTICLE = ROOT / "site" / "articles" / "how-did-king-josiah-die" / "index.html"
CACHE = Path("/tmp/cbc-fontmeta.json")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"}
SPECS = ["ital,wght@0,400;0,600;0,700;1,400", "ital,wght@0,400;0,700;1,400", "ital@0;1", "wght@400;700", ""]

# (family, use, note). Use is "read" (paragraphs), "head" (headings only), "ui" (labels), "mono" (references).
GROUPS = [
    ("Old-style serifs", "The book tradition: calligraphic stress, low contrast, warm. The parchment feel lives here.", [
        ("EB Garamond", "read", "Current pick. Garamond’s 16th-century design; warm and elegant. Small x-height, so it wants 20px or more on screens."),
        ("Crimson Pro", "read", "Garamond’s mood with a sturdier, larger body. Reads well at 18 to 20px and has eight weights."),
        ("Sorts Mill Goudy", "read", "Goudy Old Style revival. Rich and bookish; regular and italic only, no bold."),
        ("Libre Caslon Text", "read", "Caslon, the English book face of the 18th century, widened and opened for screens."),
        ("Cardo", "read", "Drawn for biblical and classical scholars, with Greek and Hebrew. Can look spotty on low-resolution screens."),
        ("Gentium Book Plus", "read", "SIL’s scholarly face with deep Greek, Hebrew and transliteration support. Calm and even."),
        ("Alegreya", "read", "Calligraphic rhythm made for literature. Lively, with a matching sans and small caps."),
        ("Vollkorn", "read", "A dark, sturdy everyday book face. Holds up well in dark mode where thin faces fade."),
        ("Cormorant Garamond", "head", "Gorgeous at display sizes, too fine and light for paragraphs on screen."),
        ("Goudy Bookletter 1911", "head", "Goudy’s Kennerley. Rustic and single-weight; good for headings and short passages."),
    ]),
    ("Historic and period", "Faces that carry the texture of old printing. Atmosphere first, long reading second.", [
        ("IM Fell English", "head", "Digitized 17th-century Fell types, ink spread and wobble included. Charming headings, tiring paragraphs."),
        ("Brygada 1918", "read", "Revival of a Polish face from 1918. Crisp, slightly sharp, unusual and still readable."),
    ]),
    ("Screen text serifs", "Transitional and modern text faces tuned for screens: larger x-heights, sturdier hairlines.", [
        ("Literata", "read", "Built for Google Play Books, for hours of reading on screens. Optical sizes, warm and steady."),
        ("Source Serif 4", "read", "Adobe’s Fournier-style text face with optical sizes. Neutral and very legible; the safe professional pick."),
        ("Newsreader", "read", "A news face with optical sizes. Compact, crisp, editorial."),
        ("Charis SIL", "read", "A sibling of Bitstream Charter. Sturdy and open; superb on low-res screens and in dark mode."),
        ("Libre Baskerville", "read", "Baskerville widened for screens. Stately with a large x-height, a little wide."),
        ("Spectral", "read", "A screen-first serif, light and airy. Elegant at 18px and up, faint below that."),
        ("Lora", "read", "Brushed curves, moderate contrast. Friendly and very common on the web."),
        ("Merriweather", "read", "Big x-height, sturdy, made for screens. Can feel heavy and wide over a long page."),
        ("PT Serif", "read", "Plain and sturdy, with excellent Cyrillic."),
        ("Noto Serif", "read", "Google’s universal serif. Plain, legible, covers every script."),
        ("Domine", "read", "Designed for web body text. Strong and slightly condensed."),
        ("Petrona", "read", "A calm humanist serif with a wide range of weights."),
    ]),
    ("Expressive serifs", "Personality for titles. Pair one with a quieter reading face.", [
        ("Fraunces", "head", "Soft old-style display face with a ‘wonky’ axis. Characterful headings, too quirky for long text."),
        ("Instrument Serif", "head", "Condensed, elegant display serif in a single weight. Headings only."),
        ("Playfair Display", "head", "High-contrast Didone. Dramatic, but overused, and its hairlines vanish at text sizes."),
    ]),
    ("Slab and Clarendon", "Square, sturdy serifs. Robust on any screen and in dark mode; less literary.", [
        ("Besley", "read", "A Clarendon revival. Warm and Victorian, solid in dark mode."),
        ("Bitter", "read", "A slab designed for screen reading. Low contrast and robust."),
        ("Zilla Slab", "read", "Mozilla’s slab. Friendly and compact."),
        ("Roboto Slab", "read", "A geometric slab. Mechanical and very legible."),
    ]),
    ("Humanist sans", "Sans-serifs with a pen behind them. The most readable sans faces for paragraphs.", [
        ("Source Sans 3", "read", "Adobe’s humanist sans. Clear, open, pairs naturally with Source Serif."),
        ("Alegreya Sans", "read", "Alegreya’s sans sibling, with the same calligraphic warmth."),
        ("Fira Sans", "read", "Mozilla’s humanist sans. Open forms, good at small sizes."),
        ("Lato", "read", "Semi-rounded and warm. A friendly default."),
        ("Nunito Sans", "read", "Soft and rounded. Gentle, a little casual."),
    ]),
    ("Grotesque and geometric sans", "Precise interface faces. Best for navigation, labels and buttons around a serif text.", [
        ("Geist", "ui", "Vercel’s typeface. Swiss precision, great for UI, labels and meta."),
        ("Inter", "ui", "Tuned for interfaces, very legible small. The web’s default, so it reads as a non-choice unless paired well."),
        ("Figtree", "ui", "A friendly geometric. Clean and warm."),
    ]),
    ("Accessibility", "Faces designed for low vision, dyslexia and beginning readers. Offer one as a reader setting.", [
        ("Atkinson Hyperlegible Next", "read", "From the Braille Institute. Exaggerated differences between look-alike letters (Il1, O0) for low vision."),
        ("Lexend", "read", "Wider letter spacing intended to reduce visual stress; some readers find it noticeably easier."),
        ("Andika", "read", "SIL’s literacy face. Unambiguous letterforms for beginning readers and dyslexic readers."),
    ]),
    ("Monospace", "Fixed-width faces for references, counts, SAB numbers and keyboard hints.", [
        ("Geist Mono", "mono", "Geist’s mono. Pairs with Geist for a Vercel feel."),
        ("IBM Plex Mono", "mono", "Plex’s mono. Slightly typewriter-like, very clear."),
        ("JetBrains Mono", "mono", "Tall x-height, built for code. Very legible digits."),
    ]),
    ("Inscriptional and ornamental", "Capitals and historic letters for titles, initials and emblems. Never for paragraphs.", [
        ("Cinzel", "head", "Roman inscriptional capitals, as on Trajan’s column. Monumental titles."),
        ("Marcellus", "head", "Flared Trajan-like capitals with a lowercase. Dignified."),
        ("Cormorant SC", "head", "Cormorant in small capitals. Refined section labels."),
        ("Spectral SC", "head", "Spectral in small capitals. Quiet, precise labels."),
        ("IM Fell English SC", "head", "Fell types in small capitals. Old-print headings."),
        ("Uncial Antiqua", "head", "Insular uncial in the spirit of the Book of Kells. Ornamental."),
        ("UnifrakturMaguntia", "head", "Blackletter from Gutenberg’s era. Ornamental only; hard to read in quantity."),
    ]),
]

PAIRINGS = [
    ("Parchment (current)", "EB Garamond", "EB Garamond", "Inter"),
    ("Scholarly", "Gentium Book Plus", "Cormorant SC", "Gentium Book Plus"),
    ("Old print", "Sorts Mill Goudy", "IM Fell English", "Sorts Mill Goudy"),
    ("Geist on paper", "Source Serif 4", "Source Serif 4", "Geist"),
    ("Editorial", "Newsreader", "Fraunces", "Geist"),
    ("Screen book", "Literata", "Literata", "Geist"),
    ("Sturdy dark", "Charis SIL", "Besley", "Fira Sans"),
    ("Monumental", "Crimson Pro", "Cinzel", "Crimson Pro"),
    ("Hyperlegible", "Atkinson Hyperlegible Next", "Atkinson Hyperlegible Next", "Atkinson Hyperlegible Next"),
]

KJV = ("Psalm 119:105", "Thy word is a lamp unto my feet, and a light unto my path.")


def fetch(url: str) -> str | None:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
            return r.read().decode()
    except Exception:
        return None


def font_meta(families: list[str]) -> dict:
    meta = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    for fam in families:
        if fam in meta:
            continue
        for spec in SPECS:
            q = fam.replace(" ", "+") + (f":{spec}" if spec else "")
            css = fetch(f"https://fonts.googleapis.com/css2?family={q}&display=swap")
            if css is None:
                continue
            faces = set(re.findall(r"font-style: (\w+);\s*font-weight: ([\d ]+);", css))
            meta[fam] = {"spec": spec, "italic": any(s == "italic" for s, _ in faces),
                         "weights": sorted({w for _, w in faces})}
            break
        else:
            raise SystemExit(f"Google Fonts has no {fam}")
    CACHE.write_text(json.dumps(meta, indent=1))
    return meta


def article() -> dict:
    soup = BeautifulSoup(ARTICLE.read_text(), "html.parser")
    prose = soup.select_one(".prose")
    paras = [p.decode() for p in prose.find_all("p", recursive=False) if "sab-line" not in (p.get("class") or [])]
    return {
        "title": soup.select_one(".art-head h1").get_text(strip=True),
        "compare": soup.select_one(".compare-card").decode(),
        "paras": paras,
        "verdict": soup.select_one(".verdict-text").get_text(strip=True),
    }


def main() -> None:
    fams = [f for _, _, fonts in GROUPS for f, _, _ in fonts]
    meta = font_meta(fams)
    art = article()
    links = []
    chunk: list[str] = []
    for fam in fams:
        chunk.append("family=" + fam.replace(" ", "+") + (f":{meta[fam]['spec']}" if meta[fam]["spec"] else ""))
        if len(chunk) == 10:
            links.append("https://fonts.googleapis.com/css2?" + "&".join(chunk) + "&display=swap")
            chunk = []
    if chunk:
        links.append("https://fonts.googleapis.com/css2?" + "&".join(chunk) + "&display=swap")
    data = {
        "groups": [{"name": g, "blurb": b, "fonts": [{"name": f, "use": u, "note": n, **meta[f]} for f, u, n in fonts]}
                   for g, b, fonts in GROUPS],
        "pairings": [{"name": n, "body": b, "head": h, "ui": u} for n, b, h, u in PAIRINGS],
        "article": art,
        "kjv": KJV,
    }
    page = TEMPLATE.replace("/*DATA*/", json.dumps(data, ensure_ascii=False).replace("</", "<\\/"))
    page = page.replace("<!--FONTLINKS-->", "\n".join(f'<link rel="stylesheet" href="{html.escape(u)}">' for u in links))
    OUT.write_text(page)
    print(f"wrote {OUT.relative_to(ROOT)}: {len(fams)} families in {len(links)} stylesheet requests")


TEMPLATE = (Path(__file__).resolve().parent / "font_lab_template.html").read_text()

if __name__ == "__main__":
    main()
