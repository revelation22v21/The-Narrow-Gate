# The Narrow Gate — Style & Editing Guide (`AGENTS.md`)

This repository holds the unified **The Narrow Gate** (`thenarrowgate.io`) static website in `site/`, including the preserved *Contradicting Bible Contradictions* archive in `site/bible/`.

## Site Layout

- `site/` — Deployable static site root (`python3 -m http.server -d site`).
  - `site/tokens.css` — **Single source of truth** for every color, font (`@font-face` and `--font-*`), spacing, layout width, border, shadow, and motion token.
  - `site/styles.css` — Global header, Ascent homepage, footer, and shared subpage styles (Mission Statement, Sermon Archive, Contact, Support, About Me, Blog).
  - `site/gospel.css` — Styles specific to `/gospel/`.
  - `site/index.html` — Homepage (Ascent hero + Latest video + minimal footer).
  - `site/gospel/index.html` — The Gospel (1 Cor 15:3–4 pull quote, 4-step flow map with The Narrow Gate emblem, 4 step cards with KJV verses, Spurgeon *All of Grace* PDF download card).
  - `site/about/index.html` — About Me.
  - `site/mission/index.html` — Mission Statement (Matthew 28:18–20 illustration, KJV text, Scrivener's Textus Receptus 1894 Greek text).
  - `site/blog/index.html` — Blog.
  - `site/sermons/index.html` — Sermon Archive (3-column grid rendered from `site/data/sermons.json` by `site/sermons.js`).
  - `site/contact/index.html` — Contact (email `contact@thenarrowgate.io` + X `@riggnaros`).
  - `site/support/index.html` — Support (Cash App `$revelation22v21` + 2 Cor 9:7 KJV quote).
  - `site/data/sermons.json` — Data-driven sermon list (add one object to add a sermon).
  - `site/bible/` — Preserved *Contradicting Bible Contradictions* archive (managed by `scripts/build_site.py` and verified by `scripts/verify_site.py`).
- `narrowgate/` — Archived source files and media kit (`site/`, `before/`, `kit/`, `live-v2/`).
- `reference/screenshots/` — Visual reference screenshots for the subpages.

## Style Rules (Enforced by Lint)

1. **One tokens file (`site/tokens.css`)**:
   - Every color (hex, `rgb`/`rgba`, `hsl`, gradients, shadows, scrims, named colors) MUST be defined as a CSS custom property in `site/tokens.css`.
   - Every `@font-face` rule and `font-family` stack MUST live in `site/tokens.css`.
   - Spacing, type scale, container widths, radii, and transitions live in `site/tokens.css`.
   - Outside `site/tokens.css`, reference tokens via `var(--...)` only. Never write hardcoded colors, raw `font-family` names, external Google Fonts links, or inline `style="..."` attributes in HTML or JS.

2. **Palette & Visual Language**:
   - Near-black warm ground (`--bg-ground: #0a0a0a`, `--bg-warm: #0f0d0b`, subpage radial vignette `--bg-subpage`).
   - Cream serif headings and scripture (`--ink-primary: #f3ede4`), warm muted body/meta (`--ink-secondary: #bdb1a2`).
   - Thin gold/tan accents (`--ink-accent: #c7a475`, `--border-hairline-color`) for rules, card borders, small-caps labels, superscript verse numbers, and the active nav underline.
   - Dark thin-bordered cards (`--bg-card`, `--border-hairline-color`).
   - Cash App button on `/support/` uses the dedicated `--bg-cashapp`, `--ink-cashapp`, and `--bg-cashapp-mark` tokens.

3. **Typography**:
   - `--font-serif` (Georgia-like editorial serif) for nav links, subpage titles, scripture blockquotes, card titles, and contact values.
   - `--font-display` (self-hosted EB Garamond) for the Ascent homepage hero and latest-video stage.
   - `--font-sans` (system UI sans) for body defaults, small-caps labels, verse references, and metadata.
   - `--font-greek` (self-hosted GFS Didot Greek) for Greek New Testament text on `/mission/`.

4. **Shared Page Chrome**:
   - Every page uses the same `.site-header`: brand link on the left, centered 7-link navigation (`Gospel`, `About Me`, `Mission Statement`, `Blog`, `Sermon Archive`, `Contact`, `Support`) with the active page marked `aria-current="page"` (gold and underlined), social icons on the right, and the full-width `.verse-strip` directly underneath (`Matthew 7:14 (KJV)`).
   - Every subpage `<h1 class="page-title">` displays the short centered gold divider underneath via `::after`.
   - Every subpage ends with `<p class="page-back"><a class="subpage-home" href="/">&larr; Back to home</a></p>` (small caps gold with thin underline).
   - Every page must remain responsive down to 360px phone width with zero horizontal overflow.

## Adding a New Sermon

Add a single entry to `site/data/sermons.json`:

```json
{
  "id": "YOUTUBE_VIDEO_ID",
  "title": "Sermon Title - Navarre Church of Christ",
  "date": "2026-09-06",
  "duration": "34:12"
}
```

Optionally save a 16:9 thumbnail at `site/assets/sermons/<id>.jpg`; if omitted, `site/sermons.js` falls back automatically to YouTube's thumbnail.

## Verification Commands

Run these before committing or opening a PR:

```sh
# 1. Fail on any hardcoded colors, fonts, inline styles, or undefined tokens outside site/tokens.css
python3 scripts/lint_style.py
python3 scripts/lint_style.py --self-test

# 2. Verify all Narrow Gate pages, links, sermons data, and desktop/mobile rendering (Playwright)
/usr/bin/python3 scripts/verify_narrowgate.py

# 3. Verify the preserved Bible archive in site/bible/
python3 scripts/verify_site.py
```
