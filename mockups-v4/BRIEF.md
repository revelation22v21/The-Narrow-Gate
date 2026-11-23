# Mockups v4: one direction, seven variations

Owner's pick (2026-11-23): direction **03 Verse-first reader** is the site. Direction **07 Arc map** becomes a separate page
of it, and direction **05 Index tool** becomes the "Index" page for power readers ("for the nerds"). Then seven variations of
that one site, each showing a different **font set** and a reading-tuned **dark mode**, all sharing the paper light theme.

## Sources to build from (read, never edit)

- 03: `scripts/mockups_v3/03/` (gen.py, template.html, book_emblems.json) → `mockups-v3/03-verse-first.html`. This is the base:
  verse-first home with the random KJV verse alone at the top, the canon shelf, book pages with emblems, chapter pages,
  pinned-passage article view, About page ("From Ben" + "Why this site exists", owner's wording, never change it), footer
  "About this archive".
- 07: `scripts/mockups_v3/07/` → `mockups-v3/07-arc-map.html`. Bring its band-of-1,189-chapters map in as the **Map** page
  (with its list equivalent and book zoom). Arcs grey at rest, colour on focus.
- 05: `scripts/mockups_v3/05/` → `mockups-v3/05-index-tool.html`. Bring its three-pane faceted search tool in as the
  **Index** page (facets, dense list with call numbers, reader pane, keyboard, URL state).
- Navigation of the combined site: Home (shelf) · Map · Index · About, plus the Go-to reference bar. All pages share one data
  set, one theme switch (System / Light / Dark) and one type system per variation.
- Ben's text, the KJV verses, the notice "Free copying permitted, announcing source prescribed." and the owner's About copy
  stay byte-identical. Credit to B.J.E. (Ben) Van Noort and contradictingbiblecontradictions.com on every page.

## Light theme (shared by all seven)

The current paper theme from 03: `--bg #EFE3C8` family, iron-gall ink, rubric red accent. Body ink 12:1 to 14:1. Light may
keep red: the owner likes the paper theme as is.

## Dark mode research (2026-11-23)

- Pure white on pure black causes halation (glow and blur, worse with astigmatism); reading comfort drops above roughly 15:1.
  Use a near-black or dark grey background (#121212 to #1E1E1E) with off-white text, aim 7:1 (AAA) to about 13:1 for body,
  set body text one weight heavier in dark, and desaturate accents 10 to 20 percent.
  ([colorcontrast.org](https://www.colorcontrast.org/blog/why-dark-mode-text-hard-to-read/),
  [colorcontrast.org guide](https://www.colorcontrast.org/blog/dark-mode-contrast-accessibility-guide/),
  [uxdictionary](https://uxdictionary.io/article/mitigating-text-halation-in-dark-mode-typography))
- Apple Books themes: Night `#121212` bg with `#B0B0B0` text; Gray `#5A5A5C` with `#C9CACA`; Sepia `#F8F1E3` with black.
  ([gist](https://gist.github.com/adaptivegarage/aef95223fab9a39db45f))
- Owner: dark must be grey/black, calm and quiet: **no reds in dark** (they read creepy), no brown, low-chroma accents only.

## Font research (2026-11-23)

Most-recommended screen reading serifs: Merriweather, Source Serif 4, Literata (Google Play Books' default), Newsreader
(optical sizes), Lora, PT Serif, EB Garamond (test at small sizes). Sans for reading or accessibility: Atkinson Hyperlegible,
Source Sans 3, Inter. No cited study settles serif vs sans on screens.
([fontfyi](https://fontfyi.com/blog/best-google-fonts-body-text/),
[fontadvice](https://fontadvice.com/font-collections/reading-fonts-for-long-documents-and-stories-on-screen/))
The type specimen lab is `mockups-v3/fonts.html`.

## The seven variations

Each variation = one font set + one dark recipe + one layout emphasis. Light theme identical across all.
Dark accents for every variation come from the quiet set: steel `#8FA2B5`, sage `#A3B59E`, lavender `#ADA3C4`, slate fill
`#3B4754` (text `#EDEDED`) or `#4B5D6E`. Check every pair at least 4.5:1 and body text 7:1 to 13.5:1.

| # | Name | Reading face (body + titles) | UI | Mono (refs, counts) | Dark: bg / body text | Layout emphasis |
|---|---|---|---|---|---|---|
| 1 | Screen book | Literata | Geist | Geist Mono | Geist `#0A0A0A` / `#D4D4D4` | Current 03 layout, the control |
| 2 | Garamond | EB Garamond (500 in dark) | Geist | Geist Mono | Apple Books Night `#121212` / `#B8B8B8` | Wider margins, larger verse hero |
| 3 | Newsreader | Newsreader (optical sizes) | Inter | IBM Plex Mono | Material `#121212` / `#DEDEDE` | Left sidebar of books on desktop |
| 4 | Source | Source Serif 4 (optical sizes) | Source Sans 3 | Source Code Pro | Graphite `#1A1A1A` / `#D4D4D4` | Compact shelf as book tiles with emblems |
| 5 | Merriweather | Merriweather | Merriweather Sans | DM Mono | `#181818` / `#CFCFCF` | Single-column reader, nav in a drawer |
| 6 | Crimson | Crimson Pro | Instrument Sans | Spline Sans Mono | Slate night `#15181C` / `#C9CED4` | Scholarly: margin notes for refs in articles |
| 7 | Hyperlegible | Atkinson Hyperlegible Next | Atkinson Hyperlegible Next | Atkinson Hyperlegible Mono | Soft grey `#202022` / `#D0D0D2` | Large type default, generous spacing |

Each variation shows its font set: a quiet "Set in … · … · …" line in the footer, and a small type card on the About page
(face names with a one-line sample in each). The gallery lists them too.

## Dark legibility (owner, after v4 map review: "dark is hard to read")

The quiet dark went too dim. In every variation's dark mode:
- Body text `#DADADA` to `#E0E0E0` (about 12.5:1 to 14:1 on a `#121212` to `#161616` page); headings `#E8E8E8`.
- Secondary text and labels at least `#B5B5B5` (8:1 or more); no grey text below 7:1 anywhere.
- No text under 12px; map and chart labels at least 12px and at least `#B5B5B5`.
- Lines, rules and chart strokes visible: rules `#333`, strong rules `#555`, resting arcs about `rgb(190 190 190 / 0.6)`.
- Quiet accents brightened one step for text: steel `#A7B9CB`, sage `#B4C6AE`, lavender `#BFB5D6`.
- Body weight one step heavier than light (e.g. 450 to 500). Recipes' dark body colours in the table above are floors to raise.

## Rules (carry over from v3)

- Eye-strain protocol in both themes: reading measure 60 to 70ch, body line-height 1.6 or more, body at least 17px, no long
  italic passages under 18px, no large saturated fills (heat scales mostly neutral, colour on top steps only), every
  text-on-fill pair at least 4.5:1, no `#000` behind text, no animation loops, `prefers-reduced-motion` respected.
- Standalone HTML, inline CSS and JS, Google Fonts only, works from `file://`, 1440 and 390 with no horizontal scroll and a
  16px phone gutter, keyboard and screen reader equivalents (the Map keeps its list view).
- Skills: unslop-design, design-foundations, typography, color, surfaces, ui-polish, touch-and-accessibility,
  mobile-native, forms-and-inputs, performance, break-ui, unslop-writing, ui-review (in `.claude/skills/`).
- Verify with Playwright under `flock /tmp/cbc-playwright.lock`, Chromium at
  `~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome`, `TMPDIR=/tmp`.
