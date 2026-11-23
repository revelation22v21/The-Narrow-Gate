# "Cool stuff" page brief

Owner (2026-11-23): add a page called **Cool stuff** to the site. It has mini tabs where a reader can dig into the Bible
and Ben's archive visually. Keep looking for good ways to show Ben's 199 articles, and take in the kinds of views gathered at
[viz.bible](https://viz.bible/) (Robert Rouse's gallery).

## Ground rules

- We build our own views from open data. We never copy other people's artwork or code. Each tab that follows a known piece
  names it and links to it, e.g. "After Chris Harrison and Christoph Römhild (2007)".
- Data and credits, always visible on the tab that uses them:
  - Cross references: OpenBible.info, CC BY 4.0 (`mockups-v4/data/xref-chapters.json`).
  - People, places, events, verse links: Theographic Bible Metadata by Robert Rouse, CC BY-SA 4.0
    (github.com/robertrouse/theographic-bible-metadata). Dates follow Floyd Nolen Jones's chronology and are approximate
    and interpretive; say so on screen. Download into a new empty directory under /tmp and read it with `python3 -I`.
    Derived files go to `mockups-v4/data/` with their licence noted. CC BY-SA means derived data stays CC BY-SA.
  - Ben's articles: `scripts/mockups_v3/07/extract.py` and the v4 site data. Ben's wording is never changed.
- Every tab ties back to Ben where it can. Selecting a person, place, event, chapter or book lists Ben's articles that cite
  the matching verses, linking to the article page.
- Same rules as the site: paper light theme, calm grey dark per BRIEF.md's Dark legibility section, quiet accents, no reds
  in dark, eye-strain protocol, 1440 and 390, keyboard and list equivalents, no idle animation loops, render on demand.

## Tabs (mini tabs across the top of the page; each tab lazy-loads its module)

1. **Ben's map**: the Parallel testament axes (owner's pick) with the Harrison cross-reference layer as an optional
   background.
2. **Cross references**: the Harrison-style band of all 1,189 chapters, 141k links, with a votes slider and a chapter lens.
3. **Space**: the best 3D "points in space on a timeline" view.
4. **Books × books**: a cross-reference matrix between the 66 books, with Ben's article counts as an overlay.
5. **Timeline**: Theographic's 450 dated events as a stream by era, with the chapters and Ben's articles attached.
6. **People**: who lived when (lifespan bars), plus a family-tree explorer around a selected person, with Ben's
   articles that mention them.
7. **Places**: a dot map of Bible places from Theographic coordinates, drawn as plain SVG with a simple projection.
   No tile service and no external map API. Ben's articles are attached to each place.
8. **Gospel parallels**: where the four Gospels tell the same events, derived from the cross references among the
   Gospels, with Ben's Gospel articles marked.
9. **Book chord**: the 66 canon books only (no Apocrypha; owner trimmed them from the reference) on a ring coloured by section, ribbons between books for Ben's articles, and an optional
   OpenBible background flow. Flat version from `map-harrison.html` v4; a 3D "Chord in space" version from
   `map-harrison-3d.html`.
10. **More to explore**: a short, credited link list to standout works on viz.bible (titles, authors, links), plus the
   owner's pick, Josh Barzon's cross-reference chord chart on X
   (https://x.com/JoshuaBarzon/status/2035177831630553230, posted 21 March 2026). Its text reads: "Every line in this
   chart represents a cross-reference between any two books of the Bible. The New Testament does not replace the Old. It is
   saturated with it. Revelation alone contains over 800 allusions to the Old Testament. Scripture is its own best
   commentary."
   - Embed it with X's official embed (blockquote plus `platform.twitter.com/widgets.js`, loaded only when the tab opens).
   - Fallback card: author, the quoted text and a link. Don't rehost his image.
   - Put it next to our own Book chord tab, which is built from open data in the same spirit.

Each tab carries one plain line saying what it shows and what it leaves out.

## Architecture

- The page lives in the v4 site as a nav item, "Cool stuff". Its route is `#/cool/<tab>`.
- Each tab is a module with `mount(container, ctx)` and `unmount()`. `ctx` holds data loaders, theme, `onOpenArticle(slug)`
  and the current version tokens.
- Modules are standalone files in `mockups-v4/cool/` that the site loads on demand, so tabs can be built in parallel.
