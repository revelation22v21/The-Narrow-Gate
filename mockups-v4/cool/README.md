# Cool stuff tab modules

The shell is `cool/shell.js` (tabs, tab header, article side panel, `ctx`) with its styles in `cool/shell.css`. It runs in two
places: the reading site mounts it into `<main>` at `#cool/<tab>` (site.html and 01–07, under the site's header, Version and
theme switches), and `cool.html` mounts it on a page of its own at `#/cool/<tab>`. Each tab is one ES module here,
`cool/<id>.js`, loaded with `import()` the first time its tab opens. Build a tab by replacing its file; the shell and the other
tabs need no change. Modules and `fetch()` do not work from `file://`, so serve the folder over HTTP, e.g.
`python3 -m http.server -d mockups-v4`, and open `/site.html#cool/<id>` (or `/cool.html#/cool/<id>`). Opened from `file://`,
the site's Cool stuff page says so instead of loading.

| id | Tab | State |
|---|---|---|
| `ben-map` | Ben’s map | interim: frames `map-harrison.html?v=2` and `map-alternatives.html?v=4` |
| `xrefs` | Cross references | interim: frames `map-harrison.html?v=1` and `?v=3` |
| `space` | Space | interim: frames `map-harrison-3d.html?v=1` and `map-space.html?v=4` |
| `books` | Books × books | working |
| `timeline` | Timeline | stub |
| `people` | People | stub |
| `places` | Places | stub |
| `gospels` | Gospel parallels | stub |
| `chord` | Book chord | interim: frames `map-harrison.html?v=4` and `map-harrison-3d.html?v=4` |
| `more` | More to explore | working |

Adding a tab: add `[id, label]` to `TABS` in `cool/shell.js` and create `cool/<id>.js`. `shell.css` is inlined into the site
by `build.py`, so rebuild after changing it.

## Module contract

```js
export const meta = {
  title: "Books × books",   // tab heading
  shows: "…",              // one plain sentence: what the tab shows
  leavesOut: "…",          // what it leaves out (shown after "Leaves out:")
  credit: "…",             // HTML credit line: data, licence, "After <a>…</a>" for a known piece
};
export async function mount(container, ctx) {}  // may be async; render into container only
export function unmount() {}                    // release everything mount took
```

The shell renders `meta` as the tab header line and the credit line, so every tab carries both. Routing is
`#cool/<id>` in the site and `#/cool/<id>` in cool.html (link with `ctx.ui.tabHref(id)`); `?v=NN` stays in the URL and reaches you
as `ctx.version`, which in the site follows the Version switch.

### `ctx`

| Field | What it is |
|---|---|
| `theme` | `"light"` or `"dark"`, resolved from System / Light / Dark. A getter: always current. |
| `onThemeChange(fn)` | Calls `fn(theme)` after a theme change, and in the site after a Version switch once its faces have loaded. Returns an unsubscribe. The shell removes these on unmount. |
| `tokens` | Getter: the current theme's resolved colours and font stacks, camel-cased: `bg leaf paperHi ink inkStrong muted rubric second rule ruleStrong ruleSoft wash sel arcRest arcNear arcAcross arcSpan band1 band2 heat1…heat5 mark read ui mono`, plus `theme` and `version`. Read it again inside `onThemeChange`; canvas and WebGL need it, SVG and HTML should use the CSS variables instead. |
| `load(name)` | Promise of `data/<name>.json`, fetched once per page and cached. |
| `openArticle(slug, trigger?)` | Opens the side panel: Ben’s title, date, both passages (or the cited references when the article has no labelled sides), verdict, and a link to the full article. Focus returns to `trigger` on close. |
| `signal` | `AbortSignal` aborted at unmount. Pass it to `addEventListener(…, {signal})` for window and document listeners, and check `signal.aborted` after each `await` in `mount`: the reader may switch tabs while you load. |
| `version` | The `?v=NN` value or `null`. |
| `ui` | Helpers, below. |

### `ctx.ui`

- `el(tag, attrs, ...children)`: small element builder. `text`, `html`, `class` and `on<event>` attributes are special.
- `selection(hint)`: the shared selection panel. `.root` is the element; `.set({title, meta, slugs, extra, limit})` shows
  a title, a meta line, an optional `extra` element and Ben’s articles for `slugs` as buttons that open the side panel;
  `.clear()` shows the hint.
- `articleList(slugs, limit = 12)`: Promise of a `<ul class="cool-arts">` of article buttons.
- `listView(summary, open)`: the list-equivalent container, a `<details class="cool-list">`. Returns `{root, body}`.
  Every visual tab needs one so keyboard and screen-reader users get the same items.
- `fmt(n)`, `esc(s)`, `siteHref(hash)`, `tabHref(id)`: number format, HTML escape, a link into the reading site
  (`siteHref("#b/genesis/1")`, `siteHref("#a/<slug>")`), which honours `?v=NN`, and a link to another Cool stuff tab.

### Shared CSS

Tokens: everything in the site's version tokens (`--bg`, `--leaf`, `--ink`, `--muted`, `--rubric`, `--second`, `--rule*`,
`--arc-*`, `--band-*`, `--read`, `--ui`, `--mono`) plus `--heat-1` to `--heat-5` (neutral steps, colour on the top step
only) and `--mark` (Ben’s overlay colour). Dark has no reds: `--rubric` is steel there.

Classes: `.cool-controls` (control row), `.cool-seg` (segmented buttons with `aria-pressed`), `.cool-check` (checkbox
label), `.cool-readout` (live readout line), `.cool-list` (list view), `.cool-select` (selection panel), `.cool-arts`
(article list), `.cool-next` (stub card), `.cool-note`, `.cool-embed` (framed page). Put tab-specific CSS in a `<style>`
inside your container, with a short prefix (`.bx-`, `.mx-`); it goes away with the container.

### Rules

- Unmount must leave nothing behind: listeners on `window` or `document` (use `ctx.signal`), `ResizeObserver`s, timers,
  animation frames, workers, and WebGL contexts (`renderer.dispose()` then `renderer.forceContextLoss()`). The shell
  empties the container afterwards, which drops elements and their own listeners.
- Render on demand only: no idle animation loops. Respect `prefers-reduced-motion`.
- 1440 and 390 with no horizontal page scroll; labels at least 12px; keyboard path to every selection.
- Every selection of a person, place, event, chapter or book lists Ben’s articles through `selection().set` or
  `openArticle`. Ben’s wording is never changed.
- Credit the data on the tab (`meta.credit`); Theographic-derived views say the dates are approximate.

## Data (`mockups-v4/data/`)

Chapters are global indexes 0..1188 in canon order, the index of `xref-chapters.json`’s `chapters` array. Rows are arrays
named by each file’s `fields`. Every file has `source`, `licence` and `note` fields.

| File | Rows | Source |
|---|---|---|
| `xref-chapters.json` | `chapters` `[book, chapter, verses]`; `links` `[chA, chB, versePairs, votes]`, strongest first | OpenBible.info, CC BY 4.0 |
| `books.json` | `[osis, name, slug, group, testament, chapters, start]` | canon, Ben’s catalog |
| `people.json` | `[id, name, gender, birthYear, deathYear, father, mother, children[], spouses[], chapters[]]` | Theographic, CC BY-SA 4.0 |
| `places.json` | `[id, name, lat, lon, type, chapters[]]` | Theographic, CC BY-SA 4.0 |
| `events.json` | `[id, title, startYear, duration, chapters[], participants[], places[]]` | Theographic, CC BY-SA 4.0 |
| `chapter-dates.json` | `chapters` `[bookIndex, chapter, medianYear, minYear, source, maxYear]` | Theographic, CC BY-SA 4.0 |
| `ben-links.json` | `articles` (slugs); `people`, `places`, `events` `{id: [article index]}`; `books[66]`, `chapters[1189]`, `sideBooks[199]` | Ben + Theographic |
| `articles.json` | `[slug, title, date, sides[[label, ref, quoteHtml]], verdictHtml, refs[]]` | Ben, unchanged |

Years are negative for BC. Ids in people, places and events are Theographic’s numeric ids. `sideBooks` lists the books
of an article’s labelled sides, the pair Ben sets against each other.

Regenerate with `python3 -I scripts/mockups_v4/cool/prepare_theographic.py <theographic json dir>`, after downloading
github.com/robertrouse/theographic-bible-metadata into a new empty directory under /tmp.
