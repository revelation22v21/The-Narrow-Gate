# Contradicting Bible Contradictions: the v4 site

`mockups-v4/` is one built site. Serve the folder and open `/`:

```sh
python3 scripts/mockups_v4/build.py          # writes index.html and copies book.html, the Space scripts and images/
python3 -m http.server -d mockups-v4         # http://localhost:8000/
```

Pages: Home (random KJV verse, the canon shelf), book and chapter pages, the pinned-passage article view, Map (the band of
1,189 chapters, with Space), Index (facets, call-number list, reader pane), Book (the bound-book reader, `book.html`),
Cool stuff (`cool/`, see `cool/README.md`) and About. Owner's picks, 2026-11-23: direction 03 Verse-first is the site, 07 Arc
map is its Map page, 05 Index tool its Index page, set in EB Garamond with Geist and Geist Mono.

## Sources

| Output | Source |
|---|---|
| `index.html` | `scripts/mockups_v4/template.html`, `theme.json` (fonts, light and dark tokens), `src/*.css`, `src/*.js`, `cool/shell.css`, data from `data.py` (the v3 03 and 07 extractors over `content/`) |
| `book.html` | `scripts/mockups_v4/src/book.html` (taken from v3 06, then owned here) |
| `map-space.js`, `map-harrison-3d.js` | `scripts/mockups_v4/space/` (Map → Space, Chord in space) |
| `images/` | `content/images/` |
| `cool/*.js`, `cool/shell.css`, `data/*.json`, `map-harrison.html`, `map-alternatives.html`, `map-harrison-3d.html`, `map-space.html` | edited in place; the map pages are framed by Cool stuff tabs |

## Text

Ben's articles, pages, the KJV verses, the notice "Free copying permitted, announcing source prescribed." and the owner's
About copy stay byte-identical. Credit to B.J.E. (Ben) Van Noort and contradictingbiblecontradictions.com on every page.
`check_text.py` compares every article and page in `index.html` and `book.html` with `content/` character for character;
`verify.py` compares them with v3 03 and checks our own copy for dev notes and lowercase proper names.

## Theme

Light: paper, `--bg #F2EADA`, leaf `#FAF5EA`, iron-gall ink `#2C251C` (12:1 to 14:1), rubric red `#9E2B1B`.
Dark: warm "midnight parchment", `--bg #1C1A17`, leaf `#24211D`, cream ink `#D4CCC0` (about 9.6:1, not glaring), headings
`#E0D9CE`, amber-gold rubric `#CFA170` in place of red, sage second `#8EB29A`, lilac `#B89BC9`; body one 50-weight step
heavier. No reds and no cold greys in dark. The framed pages (`book.html`, the map pages) take the site's theme from
`?theme=` and show no theme switch of their own.

## Rules

- Eye strain: measure 60 to 70ch, body line-height 1.6 or more, body at least 17px, no text under 12px, every text-on-fill
  pair at least 4.5:1, no `#000` behind text, no animation loops, `prefers-reduced-motion` respected.
- 1440 to 390 with no horizontal scroll and a 16px phone gutter; keyboard and screen-reader equivalents (the Map keeps its
  list view, every Cool stuff tab its list).

## Verify

```sh
python3 scripts/mockups_v4/check_contrast.py
python3 scripts/mockups_v4/check_text.py
TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/verify.py
TMPDIR=/tmp flock /tmp/cbc-playwright.lock python3 scripts/mockups_v4/cool/verify_site_cool.py
```

Chromium is `~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome`. Screenshots land in `mockups-v4/screenshots/`.
