# Mockups v3: seven directions

Goal: a reading site for the recovered *Contradicting Bible Contradictions* archive (199 articles, 4 pages) by
B.J.E. (Ben) Van Noort. The owner (GX) found the previous rounds cookie-cutter: palette and font swaps of one layout. This round
is seven genuinely different directions. Each has its own layout idea, its own type system, and its own navigation model for
199 articles. Owner wants it cozy, a warm paper light theme and a proper dark mode.

## Before designing, load and follow these skills

`unslop-design`, `design-foundations`, `design-vocabulary`, `typography`, `color`, `surfaces`, `marketing-pages`, `ui-prototype`
(all in `/home/chris/projects/BIBLE/.claude/skills/<name>/SKILL.md`). The owner wants all the design skills referenced, so
before you finish also run: `ui-polish`, `touch-and-accessibility`, `mobile-native`, `forms-and-inputs` (search fields),
`animations` (only where motion earns it), `performance`, `break-ui` (worst-case content), `unslop-writing` (interface copy),
and a final `ui-review`. Name each skill and what it changed in your report. Also read
`/home/chris/projects/PIVOT/.agents/skills/desk-design/SKILL.md`, its `DEPARTURES.md`, and
`/home/chris/projects/PIVOT/.agents/skills/prototype/SKILL.md` for the owner's quality bar and how he likes prototypes run.
Don't copy Pivot's look.

## Material (read, never edit)

- `content/articles/*.md`: 199 articles, YAML frontmatter (title, date, books, references, categories, SAB number) plus
  Markdown body. `content/pages/*.md`: about-me, contact, two "Jesus' stenographers" book pages. `content/index.json`: catalog
  with books (66, canonical order, testament, group, counts) and 19 categories.
- `site/` is the current built site and the baseline to beat. `site/articles/<slug>/index.html` already splits each article's
  opening passages into labelled sides (`.compare-card .side-q`); reuse that extraction for real passage text.
- `scripts/build_site.py` `VERSES` and `EMBLEMS`: 14 KJV verses with line emblems. The owner liked a random verse with an emblem
  in place of a home headline. Keep the idea where it fits your direction; reinterpret it if your direction says so.
- Never change the author's wording. Every page credits B.J.E. (Ben) Van Noort and the original site
  contradictingbiblecontradictions.com, with its notice "Free copying permitted, announcing source prescribed."

## Worst content (every direction must survive it)

- 2-side article: `how-did-king-josiah-die` (Peacefully vs In battle). 4-side article: `who-killed-saul`. A long-title SAB
  roundup from the Islamic series (`1-10-of-101-islamic-bible-contradictions`). An article with a table (find one in `site/`).
- Books: Matthew has 81 articles, Ruth 2, several (e.g. Haggai) have 0.
- Phone at 390px: the side-by-side passages must still read.

## Every direction

- Shows at least: **Home**, an **Article** with the conflicting passages side by side then Ben's answer and verdict, and
  **Browse by book**, plus whatever its navigation model needs (a book page, an index, a TOC). Views switch inside the one file
  through the direction's own navigation, which must work.
- **Themes:** a warm paper light theme and a proper dark mode, System / Light / Dark, following `prefers-color-scheme` by
  default, persisted in localStorage inside try/catch, set by an inline head script so nothing flashes. The current site's
  tokens are a starting point, not a requirement; derive your own palette from your direction's concept:
  - Paper: `--bg #EFE3C8; --leaf #F4EAD3; --ink #2B2117; --muted #6A5843; --accent #8C2F1E; --second #35594C; --rule #D6C49E`
  - Dark: `--bg #141210; --leaf #201D19; --ink #E4DDD0; --muted #A39B8E; --accent #E2876B; --second #8DBFA6; --rule #2E2A25`
  - Dark is warm charcoal, no pure black or white; body text 12:1 to 14:1; muted and accents at least 4.5:1 (check them);
    thin serifs get a slightly heavier weight in dark.
- **Type:** Google Fonts only; one distinctive type decision per direction, no two directions sharing a primary reading face.
- Standalone `.html` in `mockups-v3/`, inline CSS and JS, works from `file://`, no build step. 1440px and 390px with no horizontal
  scroll and a 16px gutter on phones. `prefers-reduced-motion` respected. Focus states and keyboard work.
- Run the `unslop-design` pass on your direction before you finish, and cut anything generic. Name, in your report, the one choice
  a competitor couldn't copy.

## Verify

Playwright with Chromium at `~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome`, `TMPDIR=/tmp`. Run every browser process
through `flock /tmp/cbc-playwright.lock <command>` so at most one runs at a time across agents. Check: no console errors, no
horizontal overflow, every view, both themes, both widths. Save screenshots to
`mockups-v3/screenshots/<NN>-<view>-<light|dark>-<1440|390>.png` and look at them before you report.

Write only your own files (`mockups-v3/<NN>-<slug>.html` and its screenshots). Don't commit; the parent commits.
Report: the direction in one line, its layout idea, type system, navigation model, the uncopyable choice, verification output.
