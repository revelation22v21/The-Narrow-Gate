# Variant overrides

`build.py` injects `variants/<NN>.css` after the base CSS and `variants/<NN>.js` after the base script, into both
`mockups-v4/<NN>-<slug>.html` and `mockups-v4/site.html` (which carries all seven and switches at runtime). Edit only these
files for a variation's layout emphasis; the base needs no change.

- CSS is pinned to `<html data-variant="NN">` at build time: `:root{…}` becomes `:root[data-variant="NN"]{…}`,
  `:root[data-theme="dark"]` becomes `:root[data-variant="NN"][data-theme="dark"]`, any other selector `.x` becomes
  `html[data-variant="NN"] .x`. Write plain selectors; they only apply while your version is active.
- JS runs as the body of `function (CBC) { … }`. Return your hooks; add DOM tweaks in `onEnter`/`onRender` and remove
  them in `onLeave` (site.html calls it when the reader switches to another version):

  ```js
  return {
    onEnter() {},            // your version became active (page load or Version switch)
    onRender({view, main}) {},  // after every view render while active
    onLeave() {},            // another version was chosen: undo what you added
  };
  ```

## Selectors you can rely on

- Root: `html[data-variant="NN"][data-layout="<recipe layout>"][data-theme="light|dark"]`; `body[data-view]` and
  `main#main[data-view]` with view = `home | book | chapter | article | map | index | cool | about | page | canon | missing`.
  `main` also has class `v-read` (reader pages), `v-map`, `v-index`, `v-bound` (Book) or `v-cool` (Cool stuff).
- Shell: `.site-head` (sticky bar, height `--bar`) > `.site-bar` > `.site-menu` (drawer button, hidden by default),
  `.site-brand`, `.refbar` (Go to), `.site-nav` (Home · Map · Index · Book · Cool stuff · About, `a[data-nav]`), `.vswitch` (site.html only), `#themebtn`.
  `.site-tabs` is the phone nav row under the bar. `.site-foot` > `.foot` (sections, `.themes`, `.setin`).
- Drawer: `aside.site-drawer#drawer` (`.drawer-head`, `.drawer-nav`, `.drawer-books` with `a[data-drawer-book][data-count]`),
  open state `[data-open]`, then `.drawer-scrim`. Show `.site-menu` to use it as a menu, or pin `.site-drawer` as a rail.
- Home: `.open > figure.verse` (hero verse), `section.shelves` > `.shelf[data-shelf="OT|NT"]` > `.group[data-group]` >
  `.spines` > `a.spine[data-book][data-testament][data-count][data-l]` (book tiles; `data-l` is heat 0–4), `.hot` (most-cited).
- Book: `.bookhead` (`h1`, `.meta`, `svg.emblem`, `.legend`), `ol.chgrid`, `.toc`. Chapter: `.chhead`, `.chnav`, `.verses > .vrow`.
- Article: `.ahead`, `.study[data-article-cols]` > `aside.pin[data-col="pin"]` + `.reading[data-col="reading"]`
  (`.against > .side`, `.prose`, `.verdict`, `.credit`, `.near`). About: `article.about`, `.why`, `.typecard`.

## Tokens to set instead of overriding rules

`--page-max` (1240px), `--gutter` (32px, 16px on phones), `--bar`, `--body-size` (1.125rem), `--verse-size` (2.5rem),
`--measure` (68ch), and the colour tokens on `:root` / `:root[data-theme="dark"]`. Type roles: `--read`, `--ui`, `--mono`.

## Script hooks

`window.CBC` = `{data, books, arts, recipe(), variant(), esc, splitRef, chapterHref, artHref, emblem, openDrawer, closeDrawer, view(), render()}`.
`document` receives `cbc:render` (`detail: {view, main, initial}`) after every view render, including Map and Index route changes.
