# The Narrow Gate — Site Handoff & Agent Design Guide

This document has two jobs:
1. **Keep the site's design intact** when you or an AI coding agent add pages, sermons, links, or articles.
2. **Explain how to use GitHub as the single source of truth** so any edit pushed to the repo updates the live website cleanly.

---

## 1. Rules for AI Coding Agents (Read Before Editing Anything)

If you are an AI agent working on this site, **follow every rule below without exception**. The site is intentionally restrained, editorial, and print-inspired. Do not introduce generic templates or "AI dashboard" styling.

### Core Visual Identity (Do Not Change)
- **Parchment is the default** when a visitor has no saved theme (`data-theme="parchment"` on the document). Dark remains selectable and is remembered in `localStorage`.
- **Dark theme:**
  - Hero background: pitch black (`--bg-hero: #000000`) with the painting faded gently (`opacity: 0.34`).
  - Page ground: near-black charcoal (`--bg-ground: #0a0a0a`).
  - Primary text: warm cream (`--ink-primary: #f3ede4`).
  - Secondary text: warm muted gray (`--ink-secondary: #bdb1a2`).
  - Accent (only accent color on the site): muted gold (`--ink-accent: #c7a475`).
- **Parchment (light) theme (`[data-theme="parchment"]`):**
  - Warm paper ground (`--bg-ground: #f4eee2`), deep ink (`--ink-primary: #221a12`), muted bronze accent (`--ink-accent: #8c6328`).
  - **Every new element MUST look clean and readable in BOTH Dark and Parchment modes.** Never hardcode dark-only or light-only colors.
- **Typography (100% self-hosted WOFF2 in `site/assets/fonts/`):**
  - `--font-display` / `--font-serif`: **EB Garamond** (variable 400–800 + italic) for headings, scripture, article titles, and editorial prose.
  - `--font-sans`: **Inter** (variable 400–700) for navigation, labels, controls, and metadata.
  - `--font-hyperlegible`: **Atkinson Hyperlegible Next** (variable 400–700 + italic), toggled via the `Aa` reading-settings menu.
  - `--font-greek`: **GFS Didot Greek** (`greek` + `greek-ext`), loaded **only** on `/mission/` for Scrivener's Textus Receptus.
  - `font-synthesis: none` is enabled globally. Never add Google Fonts CDN `<link>` tags or external font URLs.

### Hard Constraints (Enforced by `scripts/lint_style.py`)
1. **Single source of truth (`site/tokens.css`):**
   - Every color (`#hex`, `rgb()`, `rgba()`, `hsl()`, gradients, shadows, scrims) and every `@font-face` / `font-family` MUST live in `site/tokens.css`.
   - Outside `site/tokens.css`, use `var(--...)` only.
   - Never write inline `style="..."` attributes in HTML or JS (except existing computed custom-property values like `--v` in the Canon Atlas bar chart).
2. **Zero vibe-coded UI clutter:**
   - **No boxes, cards, shadows, blur over content, neon glows, or colored status pills.** Hierarchy comes from scale, whitespace, and single `1px` hairlines (`var(--hairline)` / `var(--hairline-strong)`).
   - **No off-palette brand colors** (e.g., never make Cash App bright green — keep all platform icons in `var(--ink-accent)`).
   - **No decorative badges, eyebrows/kickers above every heading, or repeated verses** (Matthew 7:14 appears once on the homepage only).
   - **No placeholder pages** ("Coming soon") in the main navigation.
   - **No `transition: all`** — animate explicit properties only (`color`, `opacity`, `transform`, `border-color`), and always respect `prefers-reduced-motion`.
3. **Shared Page Chrome:**
   - Every page uses the exact same `.site-header` with:
     - Left: `.brand` (flat-topped gate mark `/assets/mark-flat-transparent.svg` + `The Narrow Gate`).
     - Right: `.site-nav` links in exact order: `Mission`, `Gospel`, `Apologetics`, `Sermons`, `<li class="nav-sep" aria-hidden="true"></li>`, `About`, `Contact` (mark the current page with `aria-current="page"`).
     - Tools: `#siteThemeToggle` (Dark/Parchment icon) + `#aaBtn` (`Aa` reading settings popover, managed automatically by `/nav.js`), plus `#navToggle` (`Menu`) for mobile.
   - Include the anti-flash inline `<script>` in `<head>` (copy verbatim from `site/about/index.html`) so theme/font/size preferences apply before first paint.
   - Every external link (scripture references, YouTube, Twitch, X, Cash App, SAB links) MUST open in a new tab with `target="_blank" rel="noopener noreferrer"`.
   - Responsive down to `360px` phone width with zero horizontal overflow.
4. **Verbatim Content Rules:**
   - Never alter KJV Scripture text, the Greek New Testament text on `/mission/`, or Ben Van Noort's 203 preserved Apologetics documents in `content/`.
   - Never hand-edit generated HTML files inside `site/bible/`. Edit `content/` or `scripts/site_assets/` (and `scripts/build_site.py`), then regenerate with `python3 scripts/build_site.py`.

---

## 2. Safe Recipes for Common Updates

### Repo Folder Map
- `site/` — **Deployable static website root.** Everything inside `site/` is what goes live.
  - `site/tokens.css` — All design tokens & `@font-face` rules.
  - `site/styles.css` — Global header, hero, footer, and all subpages.
  - `site/nav.js` — Mobile drawer, Dark/Parchment toggle, and `Aa` reading-settings popover.
  - `site/sermons.js` & `site/data/sermons.json` — Sermon Archive renderer and data list.
  - `site/media.js` — Homepage latest-sermon video player.
  - `site/bible/` — Generated *Contradicting Bible Contradictions* archive (Overview, Concordance Ledger, Canon Atlas, Study Desk, Books, Themes, About Ben).
- `site/_redirects` — Cloudflare Pages / Netlify 301 rules redirecting former standalone archive URLs (`/articles/*`, `/books/*`, `/categories/*`, `/pages/*`) and legacy `contradictingbiblecontradictions.com` slugs (`/<slug>/`, `/category/<slug>/`) to `/bible/...`. Regenerated automatically by `scripts/build_site.py`.
- `scripts/` — Static build, lint, and Playwright verification tools.
- `content/` — Source data for `/bible/`.

### A. Add a New Sermon (No HTML Edits Needed)
1. Open `site/data/sermons.json`.
2. Add one entry at the top of the `"sermons"` array (display order = array order):
   ```json
   {
     "id": "YOUTUBE_VIDEO_ID",
     "title": "Sermon Title - Navarre Church of Christ",
     "date": "2026-09-06",
     "duration": "34:12"
   }
   ```
3. Optional: save a matching 16:9 thumbnail/artwork at `site/assets/sermons/<YOUTUBE_VIDEO_ID>.jpg`. If omitted, `site/sermons.js` automatically falls back to YouTube's thumbnail.
4. Optional: to feature the new sermon on the homepage video stage, update `data-id` and the thumbnail `<img>` on `#latestThumbBtn`, the text in `#latestTitle`, and the YouTube `href` on `#latestWatchLink` in `site/index.html`.

### B. Add a New Page
1. Copy `site/about/index.html` into `site/<slug>/index.html`.
2. Keep `<head>` meta tags, anti-flash `<script>`, `/tokens.css`, `/styles.css`, `/nav.js`, `.site-header`, and `.site-footer` intact.
3. Update `<title>`, `<meta name="description">`, `<link rel="canonical">`, `og:*` tags, and move `aria-current="page"` if the page is in the nav.
4. Put page content inside `<main id="main" class="narrow-col page-reveal">` (or `class="wide-col page-reveal"` for wider editorial layouts). Use semantic HTML (`h1.page-heading`, `h2`, `p`, `blockquote`) and existing token classes — do not invent ad-hoc card wrappers.

### C. Edit Contact, Social, or Cash App Links
- Edit `site/contact/index.html`.
- Keep all links opening in a new tab (`target="_blank" rel="noopener noreferrer"`).
- Keep all platform SVG icons styled via `.channel-icon` / `.giving-icon` (which use `var(--ink-accent)`).

### D. Edit or Rebuild Apologetics (`/bible/`)
- Never edit `site/bible/**/*.html` directly — your changes will be overwritten on the next build.
- Edit `scripts/build_site.py`, `scripts/site_assets/style.css`, `scripts/site_assets/views.css`, `scripts/site_assets/views.js`, or `content/`, then run:
  ```sh
  python3 scripts/build_site.py
  ```

### E. Creating Matching Paintings (Art Direction for AI Agents)
All artwork across the site (homepage hero, Mission banner, Sermon stills, and Gospel side plates) shares one unified painterly identity so the site feels hand-curated rather than mixed-stock:
- **Style:** 17th-century Old Master chiaroscuro oil painting on canvas (Rembrandt / Hudson River School / Caspar David Friedrich). Visible, rich oil brushwork and subtle canvas texture.
- **Palette:** Deep charcoal/umber shadows (`#0A0A0A`), warm antique gold and ochre light (`#C7A475`), warm cream/ivory highlights (`#F3EDE4`). Calm, solemn, reverent, atmospheric.
- **Hard negatives (always include in image prompts):** NO text, NO letters, NO words, NO borders/frames, NO modern digital glow, NO fantasy neon, NO glossy 3D renders.
- **Dimensions & formats:**
  - **Side plates** (like `/gospel/`): `3:4` vertical portrait, resized to `840×1120` — save both `.webp` (`quality=82`) and progressive `.jpg` (`quality=84`) in `site/assets/<section>/` (target under ~200 KB).
  - **Banners & sermon stills:** `16:9` widescreen, resized to `1280×720` (sermons) or `1344×756` (banners) — save `.webp` + `.jpg`.
- **HTML & CSS:** Wrap in `<figure class="chapter-plate"><picture><source type="image/webp" srcset="..."><img src="..." width="840" height="1120" alt="Concise factual description." decoding="async"></picture></figure>`. Style with a quiet `1px solid var(--hairline)` frame only — never add drop shadows, rounded-pill corners, or blurred vignettes.

### F. Preview Locally & Run Mandatory Verification Before Pushing
Preview locally:
```sh
python3 -m http.server -d site 8080
# Open http://localhost:8080
```

Run all checks (must exit `0` with `0 violations` / `0 failures`):
```sh
python3 scripts/lint_style.py
python3 scripts/lint_style.py --self-test
python3 scripts/verify_site.py
python3 scripts/verify_narrowgate.py   # requires Playwright + Chromium
```

---

## 3. Using GitHub as the Source of Truth for the Live Site

The canonical repository for this website is:
- **Repository:** `https://github.com/zmfltm/The-Narrow-Gate`
- **Live branch:** `master`
- **Publish / output folder:** `site` (plain static HTML/CSS/JS — **no build step required** on the host)

Because the repo is currently **private**, the repo owner first grants access:
1. On GitHub, open `https://github.com/zmfltm/The-Narrow-Gate` → **Settings** → **Collaborators** → **Add people** → invite your friend's GitHub username (write access if they will push directly, or read access if they will fork/submit PRs).

### Option 1: Cloudflare Pages (Recommended — Free, Fast, Auto-Deploys on Push)
1. Log in to [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Authorize GitHub and select **`zmfltm/The-Narrow-Gate`**.
3. Configure build settings:
   - **Production branch:** `master`
   - **Framework preset:** `None`
   - **Build command:** *(leave completely blank)*
   - **Build output directory:** `site`
4. Click **Save and Deploy**. Every push merged into `master` will now automatically publish to the live site in ~20 seconds, and Cloudflare Pages automatically serves `site/_redirects` at the domain root.
5. Under **Custom domains**, add `thenarrowgate.io` (and `www.thenarrowgate.io` if desired) and follow Cloudflare's DNS prompt.
6. **Optional (legacy domain forwarding):** If `contradictingbiblecontradictions.com` is also on Cloudflare, add a Redirect Rule forwarding `https://contradictingbiblecontradictions.com/*` → `https://thenarrowgate.io/$1` (`301`); `site/_redirects` at the root of `thenarrowgate.io` then routes every legacy slug and `/articles/*` path straight to `/bible/...`.

### Option 2: Netlify or Vercel (Same Idea)
- Connect the GitHub repo `zmfltm/The-Narrow-Gate`, branch `master`.
- **Build command:** *(blank)*
- **Publish / Output directory:** `site`

### Day-to-Day Workflow (Editing with an AI Agent or by Hand)
1. Clone the repo once:
   ```sh
   git clone https://github.com/zmfltm/The-Narrow-Gate.git
   cd The-Narrow-Gate
   ```
2. Before making changes, pull the latest live version and create a feature branch:
   ```sh
   git checkout master
   git pull origin master
   git checkout -b update/<short-name>
   ```
3. **If using an AI agent (Claude Code, Cursor, Codex, Antigravity, etc.):**
   Start your prompt with:
   > "Read `HANDOFF.md` first and follow every design rule. Work on a feature branch (never push directly to `master`), make the change below, run all four verification commands in Section 2F (`lint_style.py`, `lint_style.py --self-test`, `verify_site.py`, and `verify_narrowgate.py`), and open a draft PR so I can review before merging."
4. Preview locally (`python3 -m http.server -d site 8080`), then commit, push your branch, and open a PR into `master`:
   ```sh
   git add -A
   git commit -m "Add new sermon: <Title>"
   git push -u origin HEAD
   ```
   Merge the PR on GitHub into `master`. Within ~30 seconds of merging to `master`, Cloudflare Pages / Netlify automatically deploys the updated `site/` folder to the live domain.
