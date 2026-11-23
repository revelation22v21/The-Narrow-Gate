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
    ("Old-style serifs", "Book serifs with diagonal stress and modest stroke contrast. Closest to printed books.", [
        ("EB Garamond", "read", "Current site pick, based on Claude Garamont’s 16th-century types. Small x-height, so it needs 20px or larger on screen."),
        ("Crimson Pro", "read", "Heavier and larger on the body than Garamond. Holds up at 18 to 20px and ships eight weights."),
        ("Sorts Mill Goudy", "read", "Revival of Goudy Old Style. Regular and italic only, so there is no real bold for subheads."),
        ("Libre Caslon Text", "read", "18th-century Caslon widened for body text on screens."),
        ("Cardo", "read", "Made for biblical and classical texts, with polytonic Greek and Hebrew built in. Looks uneven on low-DPI displays."),
        ("Gentium Book Plus", "read", "SIL’s darker book cut of Gentium, with broad Latin, Cyrillic, and Greek coverage. Even texture over long pages."),
        ("Alegreya", "read", "Pen-drawn literary serif with noticeable angle and rhythm. Comes with a matching sans and small caps."),
        ("Vollkorn", "read", "Dark, heavy everyday book serif. Stays legible in dark mode where thinner faces wash out."),
        ("Cormorant Garamond", "head", "Sharp at title sizes, but the hairlines break up in body paragraphs."),
        ("Goudy Bookletter 1911", "head", "Revival of Goudy’s 1911 Kennerley. Single weight with no italic, so stick to headings."),
    ]),
    ("Historic and period", "Revivals of older press work. Better for titles and accents than long essays.", [
        ("IM Fell English", "head", "17th-century Oxford Fell types, keeping the rough edges of letterpress ink. Fun in titles, tiring over several paragraphs."),
        ("Brygada 1918", "read", "Revival of a 1918 Polish book face. Slightly sharper serifs than usual, yet still easy to read at body size."),
    ]),
    ("Screen text serifs", "Text serifs built for monitors, with taller lowercase letters and thicker hairlines.", [
        ("Literata", "read", "Commissioned for Google Play Books, with optical sizing for long screen reads."),
        ("Source Serif 4", "read", "Adobe’s Fournier-inspired serif with optical sizes. Plain and reliable."),
        ("Newsreader", "read", "Newspaper text face with optical sizing. Tight set, fits more words per line than most serifs here."),
        ("Charis SIL", "read", "Based on Bitstream Charter. Open counters and thick strokes hold up on cheap monitors and in dark mode."),
        ("Libre Baskerville", "read", "Baskerville adapted for web copy. Tall x-height, though its wide letters push line lengths out."),
        ("Spectral", "read", "Light screen serif commissioned by Google. Reads cleanly at 18px and up, turns thin below that."),
        ("Lora", "read", "Soft curved serifs and moderate contrast. Easy on the eye, though you have seen it on thousands of blogs."),
        ("Merriweather", "read", "Tall x-height and heavy strokes made for early web screens. Gets tiring and wide over a long article."),
        ("PT Serif", "read", "Workhorse transitional serif with full Cyrillic coverage."),
        ("Noto Serif", "read", "Google’s baseline serif. Plain and neutral, part of the Noto family for multilingual sites."),
        ("Domine", "read", "Drawn specifically for body copy on the web. Slightly narrow, with thick serifs."),
        ("Petrona", "read", "Quiet humanist serif with weights from thin to black."),
    ]),
    ("Expressive serifs", "Display serifs for titles. Pair them with a quieter body face.", [
        ("Fraunces", "head", "Soft old-style display face with an optional wonky axis. Good for headings, too distracting for paragraphs."),
        ("Instrument Serif", "head", "Narrow single-weight display serif. Strictly for headings."),
        ("Playfair Display", "head", "High-contrast display serif. Familiar to the point of cliché, and its hairlines disappear at body size."),
    ]),
    ("Slab and Clarendon", "Blocky serifs that hold their weight on any display and in dark mode.", [
        ("Besley", "read", "Revival of Robert Besley’s 1845 Clarendon. Heavy strokes stay crisp in dark mode."),
        ("Bitter", "read", "Low-contrast slab serif built for long screen reading."),
        ("Zilla Slab", "read", "Mozilla’s slab serif. Compact width, slightly softer than most slabs."),
        ("Roboto Slab", "read", "Geometric slab companion to Roboto. Mechanical and clear at small sizes."),
    ]),
    ("Humanist sans", "Sans-serifs modeled on handwriting proportions. Easier to read in long paragraphs than geometric sans.", [
        ("Source Sans 3", "read", "Adobe’s humanist sans. Open counters, built to pair with Source Serif."),
        ("Alegreya Sans", "read", "Companion sans to Alegreya, keeping its angled pen stroke."),
        ("Fira Sans", "read", "Originally drawn for Firefox OS. Open letterforms stay readable when set small."),
        ("Lato", "read", "Slightly rounded details take the edge off a plain sans. Safe all-rounder."),
        ("Nunito Sans", "read", "Straight-terminal version of Nunito. Open proportions, slightly casual."),
    ]),
    ("Grotesque and geometric sans", "Neutral UI faces for controls and labels around a serif body.", [
        ("Geist", "ui", "Vercel’s sans. Crisp at small sizes for controls and metadata."),
        ("Inter", "ui", "Made for UI at small sizes. So common on the web that it disappears unless the serif does the work."),
        ("Figtree", "ui", "Geometric sans with slightly softer curves than pure grotesques."),
    ]),
    ("Accessibility", "Faces built for low vision, reading difficulties, and early readers. Worth offering as a toggle.", [
        ("Atkinson Hyperlegible Next", "read", "Braille Institute’s low-vision sans. Makes look-alike characters (I, l, 1 and O, 0) hard to confuse."),
        ("Lexend", "read", "Wider tracking and open shapes built to cut down crowding between letters."),
        ("Andika", "read", "SIL’s literacy sans with single-story a and g, made for new readers."),
    ]),
    ("Monospace", "Fixed-width faces for references, counts, SAB numbers and keyboard hints.", [
        ("Geist Mono", "mono", "Monospace companion to Geist."),
        ("IBM Plex Mono", "mono", "Part of the IBM Plex family. Slightly mechanical, easy to scan in tables and citations."),
        ("JetBrains Mono", "mono", "Built for code editors, with a tall x-height and clear numerals."),
    ]),
    ("Inscriptional and ornamental", "Display capitals and historic scripts for titles or drop caps. Never for body copy.", [
        ("Cinzel", "head", "All-caps serif modeled on 1st-century Roman inscriptions."),
        ("Marcellus", "head", "Flared Roman capitals paired with a matching lowercase."),
        ("Cormorant SC", "head", "Small-caps cut of Cormorant for section headers and labels."),
        ("Spectral SC", "head", "Small-caps cut of Spectral for quiet section labels."),
        ("IM Fell English SC", "head", "Small-caps cut of IM Fell English for rough-edged headings."),
        ("Uncial Antiqua", "head", "Insular uncial script. Strictly ornamental."),
        ("UnifrakturMaguntia", "head", "Revival of a 1901 German Fraktur blackletter. Hard to read past a few words."),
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
    ("Roman titles", "Crimson Pro", "Cinzel", "Crimson Pro"),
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
