/* Timeline: Theographic's 501 dated events on a piecewise era scale, paired with Ben's chapter-dated articles. */
export const meta = {
  title: "Timeline",
  shows: "Theographic’s 501 dated events from Creation (about 4003 BC) to AD 57 across nine eras on a piecewise scale, with Ben’s 196 chapter-dated articles up to about AD 96 in a second lane. All dates are approximate.",
  leavesOut: "undated events, the 3 articles without chapter citations, and competing biblical chronologies.",
  credit: 'Events, chapter dates, people and places: <a href="https://github.com/robertrouse/theographic-bible-metadata">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0. Dates follow Floyd Nolen Jones’s chronology and are approximate and interpretive. Articles: B.J.E. (Ben) Van Noort.',
};

/* ——— Eras (Floyd Nolen Jones chronology) & piecewise scale ——— */
const ERAS = [
  {id: "patriarchs", label: "Patriarchs", short: "Patriarchs", start: -4003, end: -1490},
  {id: "exodus", label: "Exodus and conquest", short: "Exodus", start: -1490, end: -1440},
  {id: "judges", label: "Judges", short: "Judges", start: -1440, end: -1094},
  {id: "monarchy", label: "United monarchy", short: "Monarchy", start: -1094, end: -974},
  {id: "divided", label: "Divided kingdom", short: "Divided", start: -974, end: -605},
  {id: "exile", label: "Exile and return", short: "Exile", start: -605, end: -439},
  {id: "gap", label: "Intertestamental gap", short: "Gap", start: -439, end: -5, gap: true},
  {id: "jesus", label: "Life of Jesus", short: "Jesus", start: -5, end: 30.5},
  {id: "church", label: "Early church", short: "Church", start: 30.5, end: 96},
];

/* Piecewise knots [year, u in 0..1]: compresses the 434-year intertestamental gap and widens the crowded NT years. */
const KNOTS = [
  [-4003, 0.000],
  [-2200, 0.075],
  [-1490, 0.205],
  [-1440, 0.255],
  [-1094, 0.325],
  [-974,  0.386],
  [-605,  0.520],
  [-439,  0.602],
  [-5,    0.646],
  [25,    0.690],
  [30.5,  0.838],
  [60,    0.958],
  [96,    1.000],
];

const CANDIDATE_TICKS = [
  -4003, -3000, -2200, -1800, -1490, -1440, -1350, -1250, -1150,
  -1094, -1050, -1014, -974, -900, -800, -700, -605, -536, -440,
  1, 15, 26, 27, 28, 29, 30, 32, 35, 40, 45, 50, 55, 60, 75, 96,
];

function yearToU(y) {
  if (y <= KNOTS[0][0]) return 0;
  const last = KNOTS[KNOTS.length - 1];
  if (y >= last[0]) return 1;
  for (let i = 1; i < KNOTS.length; i++) {
    const [y0, u0] = KNOTS[i - 1], [y1, u1] = KNOTS[i];
    if (y <= y1) return u0 + ((y - y0) / (y1 - y0)) * (u1 - u0);
  }
  return 1;
}

function uToYear(u) {
  if (u <= 0) return KNOTS[0][0];
  if (u >= 1) return KNOTS[KNOTS.length - 1][0];
  for (let i = 1; i < KNOTS.length; i++) {
    const [y0, u0] = KNOTS[i - 1], [y1, u1] = KNOTS[i];
    if (u <= u1) return y0 + ((u - u0) / (u1 - u0)) * (y1 - y0);
  }
  return KNOTS[KNOTS.length - 1][0];
}

function eraIndexOf(plotYear) {
  for (let i = 0; i < ERAS.length; i++) {
    if (plotYear < ERAS[i].end || i === ERAS.length - 1) return i;
  }
  return ERAS.length - 1;
}

function fmtYear(y) {
  const n = Math.round(y);
  if (n < 0) return `${Math.abs(n)}\u00a0BC`;
  if (n === 0) return "1\u00a0BC";
  return `AD\u00a0${n}`;
}

function parseDurationYears(code) {
  if (!code) return 0;
  const m = /^(?:([\d.]+)Y)?(?:([\d.]+)M)?(?:([\d.]+)W)?(?:([\d.]+)D)?$/i.exec(String(code).trim());
  if (!m) return 0;
  const yrs = parseFloat(m[1] || 0);
  const mos = parseFloat(m[2] || 0);
  const wks = parseFloat(m[3] || 0);
  const days = parseFloat(m[4] || 0);
  return yrs + mos / 12 + (wks * 7 + days) / 365.25;
}

function fmtDuration(code) {
  if (!code) return "Unknown";
  const m = /^(?:([\d.]+)Y)?(?:([\d.]+)M)?(?:([\d.]+)W)?(?:([\d.]+)D)?$/i.exec(String(code).trim());
  if (!m) return String(code);
  const parts = [];
  const add = (val, s, p) => {
    if (!val) return;
    const n = parseFloat(val);
    parts.push(`${val}\u00a0${n === 1 ? s : p}`);
  };
  add(m[1], "year", "years");
  add(m[2], "month", "months");
  add(m[3], "week", "weeks");
  add(m[4], "day", "days");
  return parts.length ? parts.join(", ") : String(code);
}

const STYLE = `
.tl-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;margin:0 0 12px;font-family:var(--ui)}
.tl-search{display:flex;align-items:center;gap:8px;flex:1 1 260px;max-width:420px}
.tl-search label{font:500 .875rem var(--ui);color:var(--ink-strong);white-space:nowrap}
.tl-search-wrap{position:relative;flex:1;min-width:0;display:flex;align-items:center}
.tl-search-input{width:100%;min-height:44px;padding:0 38px 0 12px;border:1px solid var(--rule);border-radius:8px;background:var(--leaf);color:var(--ink-strong);
  font:400 1rem/1.4 var(--ui);appearance:none;-webkit-appearance:none}
.tl-search-input::placeholder{color:var(--muted)}
.tl-search-clear{position:absolute;right:2px;min-width:40px;min-height:40px;border:0;background:none;color:var(--muted);cursor:pointer;border-radius:6px;
  font:500 1.125rem/1 var(--ui);display:inline-flex;align-items:center;justify-content:center}
.tl-match{font:400 .8125rem var(--mono);font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
.tl-zoom{display:inline-flex;align-items:center;border:1px solid var(--rule);border-radius:8px;padding:2px;gap:2px;background:var(--bg);flex:none}
.tl-zoom button{border:0;background:none;min-width:44px;min-height:40px;padding:0 10px;border-radius:6px;cursor:pointer;font:500 .9375rem var(--ui);color:var(--ink-strong);
  transition:background-color .15s ease-out,transform .12s ease-out}
.tl-zoom button:active{transform:scale(.96)}
.tl-zoom button:disabled{color:var(--muted);cursor:default}
.tl-zoom-val{min-width:4.2ch;text-align:center;font:400 .8125rem var(--mono);font-variant-numeric:tabular-nums;color:var(--muted);padding:0 4px;user-select:none}
.tl-eras{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px;font-family:var(--ui)}
.tl-eras button{border:1px solid var(--rule);background:transparent;min-height:40px;padding:0 11px;border-radius:8px;cursor:pointer;font:500 .8125rem var(--ui);
  color:var(--ink-strong);white-space:nowrap;transition:background-color .15s ease-out,border-color .15s ease-out,color .15s ease-out}
.tl-eras button[aria-pressed="true"]{background:var(--leaf);border-color:var(--rule-strong);color:var(--rubric)}
.tl-meta-strip{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 16px;margin:0 0 6px;font:400 .8125rem/1.4 var(--mono);
  font-variant-numeric:tabular-nums;color:var(--muted)}
.tl-hint{font-family:var(--ui);color:var(--muted)}
.tl-frame{position:relative;border:1px solid var(--rule);border-radius:10px;background:var(--leaf);overflow:hidden}
.tl-scroll{overflow-x:auto;overflow-y:hidden;max-width:100%;-webkit-overflow-scrolling:touch;scrollbar-color:var(--rule-strong) transparent}
.tl-lane-tag{position:absolute;left:10px;pointer-events:none;z-index:2;padding:1px 7px;border-radius:4px;background:color-mix(in oklch, var(--leaf) 88%, transparent);
  font:500 .75rem/1.4 var(--ui);color:var(--muted)}
.tl-canvas{display:block;cursor:grab;user-select:none;-webkit-user-select:none}
.tl-canvas.dragging{cursor:grabbing}
.tl-canvas:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.tl-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin:10px 0 0;font:400 .8125rem/1.4 var(--ui);color:var(--muted)}
.tl-legend span{display:inline-flex;align-items:center;gap:6px}
.tl-swatch{display:inline-block;flex:none}
.tl-sw-ev{width:9px;height:9px;border-radius:50%;background:var(--muted)}
.tl-sw-ben{width:9px;height:9px;border-radius:50%;background:var(--mark)}
.tl-sw-dur{width:18px;height:6px;border-radius:3px;background:color-mix(in oklch, var(--mark) 32%, transparent);box-shadow:inset 0 0 0 1px var(--mark)}
.tl-sw-art{width:8px;height:8px;transform:rotate(45deg);background:var(--mark)}
.tl-sw-gap{width:14px;height:12px;border-radius:2px;box-shadow:inset 0 0 0 1px var(--rule-strong);
  background:repeating-linear-gradient(-45deg,transparent 0 3px,var(--rule) 3px 4px)}
.tl-below{margin-top:16px}
.tl-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px 24px;margin:12px 0 4px;padding-top:10px;border-top:1px solid var(--rule-soft)}
.tl-facts dt{font:400 .75rem var(--mono);letter-spacing:.03em;text-transform:uppercase;color:var(--muted);margin:0 0 3px}
.tl-facts dd{margin:0;font:400 .9375rem/1.5 var(--ui);color:var(--ink);overflow-wrap:break-word}
.tl-chs{display:flex;flex-wrap:wrap;gap:4px 8px;margin:0;padding:0;list-style:none}
.tl-chs a{font:400 .8125rem var(--mono);color:var(--ink-strong)}
.tl-open-btn{display:inline-flex;align-items:center;gap:6px;min-height:44px;margin-top:10px;padding:0 14px;border:1px solid var(--rule-strong);border-radius:8px;
  background:var(--bg);color:var(--rubric);font:500 .9375rem var(--ui);cursor:pointer}
.tl-lv-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:8px 0 12px}
.tl-lv-bar label{display:inline-flex;align-items:center;gap:8px;font:400 .875rem var(--ui);color:var(--ink-strong)}
.tl-lv-bar select{min-height:44px;font:400 1rem var(--ui);padding:0 10px;border:1px solid var(--rule);border-radius:8px;background:var(--bg);color:var(--ink-strong)}
.tl-lv-count{font:400 .8125rem var(--mono);font-variant-numeric:tabular-nums;color:var(--muted)}
.tl-lv-rows{list-style:none;margin:0;padding:0}
.tl-lv-rows li{border-top:1px solid var(--rule-soft)}
.tl-lv-rows button{display:flex;width:100%;gap:8px 14px;align-items:baseline;flex-wrap:wrap;border:0;background:none;cursor:pointer;min-height:44px;
  padding:8px 2px;text-align:start;font:400 .9375rem/1.4 var(--ui);color:var(--ink-strong)}
.tl-lv-rows .yr{min-width:9.5ch;font:400 .8125rem var(--mono);font-variant-numeric:tabular-nums;color:var(--muted);flex:none}
.tl-lv-rows .nm{flex:1 1 200px;min-width:0}
.tl-lv-rows .sub{margin-left:auto;font:400 .8125rem var(--mono);font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
.tl-lv-more{margin-top:10px;min-height:44px;padding:0 14px;border:1px solid var(--rule);border-radius:8px;background:var(--bg);color:var(--ink-strong);
  font:500 .875rem var(--ui);cursor:pointer}
@media (hover:hover) and (pointer:fine){
  .tl-zoom button:not(:disabled):hover,.tl-eras button:hover,.tl-search-clear:hover,.tl-open-btn:hover,.tl-lv-more:hover{background:var(--wash)}
  .tl-lv-rows button:hover{background:var(--hover-row)}
}
@media (max-width:640px){
  .tl-eras{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
  .tl-eras::-webkit-scrollbar{display:none}
  .tl-eras button{min-height:44px}
  .tl-search{max-width:none;flex-basis:100%}
  .tl-zoom{width:100%;justify-content:space-between}
}
@media (prefers-reduced-motion:reduce){
  .tl-zoom button,.tl-eras button{transition:none}
}
`;

let ro = null, raf = 0;

export async function mount(container, ctx) {
  const {el, fmt, selection, listView, siteHref} = ctx.ui;
  const [evData, cdData, links, artData, booksData, pplData, plcData] = await Promise.all([
    ctx.load("events"),
    ctx.load("chapter-dates"),
    ctx.load("ben-links"),
    ctx.load("articles"),
    ctx.load("books"),
    ctx.load("people"),
    ctx.load("places"),
  ]);
  if (ctx.signal.aborted) return;

  /* ——— lookup maps ——— */
  const books = booksData.rows.map(([osis, name, slug, group, testament, chapters, start]) => ({osis, name, slug, group, testament, chapters, start}));
  const peopleById = new Map(pplData.rows.map(r => [r[0], r[1]]));
  const placesById = new Map(plcData.rows.map(r => [r[0], r[1]]));
  const chapters = cdData.chapters; // [bookIndex, chapter, medianYear, minYear, source, maxYear]
  const artSlugs = links.articles;
  const artBySlug = new Map(artData.rows.map(([slug, title, date, sides, verdict, refs]) => [slug, {slug, title, date, sides, verdict, refs}]));

  const chInfo = g => {
    const c = chapters[g];
    if (!c) return null;
    const b = books[c[0]];
    return {
      g,
      book: b,
      chapter: c[1],
      year: c[2],
      label: `${b.osis} ${c[1]}`,
      full: `${b.name} ${c[1]}`,
      href: siteHref(`#b/${b.slug}/${c[1]}`),
    };
  };

  /* ——— prepare 501 events ——— */
  const events = evData.rows.map(([id, title, startYear, duration, chs, participantIds, placeIds], idx) => {
    // Separate AD 30 Gospel events (chapters < 1018) from AD 30 Acts/Early Church events (>= 1018).
    const isActs30 = startYear === 30 && chs.length && chs[0] >= 1018;
    const plotYear = startYear === 30 ? (isActs30 ? 30.8 : 30.15) : startYear;
    const durYears = parseDurationYears(duration);
    const hasBar = durYears >= 0.08; // ~1 month+ (or visibly spans when zoomed)
    const endYear = Math.min(96, plotYear + durYears);
    const u0 = yearToU(plotYear);
    const u1 = yearToU(endYear);
    const eraIdx = eraIndexOf(plotYear);
    const artIndices = links.events[String(id)] || [];
    const slugs = artIndices.map(ai => artSlugs[ai]).filter(Boolean);
    const participants = participantIds.map(pid => peopleById.get(pid)).filter(Boolean);
    const places = placeIds.map(lid => placesById.get(lid)).filter(Boolean);
    const chObjs = chs.map(chInfo).filter(Boolean);
    const searchText = [
      title,
      fmtYear(startYear),
      ERAS[eraIdx].label,
      participants.join(" "),
      places.join(" "),
      chObjs.map(c => c.full).join(" "),
    ].join(" ").toLowerCase();
    return {
      kind: "event",
      idx,
      id,
      title,
      startYear,
      plotYear,
      duration,
      durYears,
      hasBar,
      endYear,
      u0,
      u1,
      eraIdx,
      artIndices,
      slugs,
      participants,
      places,
      chapters: chObjs,
      searchText,
      // layout fields populated per draw
      x: 0, x1: 0, y: 0, row: 0,
    };
  });
  events.sort((a, b) => a.plotYear - b.plotYear || (a.chapters[0]?.g ?? 9999) - (b.chapters[0]?.g ?? 9999) || a.id - b.id);
  events.forEach((ev, i) => { ev.order = i; });

  /* ——— prepare Ben's 199 articles (196 chapter-dated, 3 without chapter citations) ——— */
  const artChapters = Array.from({length: artSlugs.length}, () => []);
  links.chapters.forEach((aList, chIdx) => {
    for (const ai of aList) artChapters[ai].push(chIdx);
  });
  const artEvents = Array.from({length: artSlugs.length}, () => new Set());
  for (const ev of events) {
    for (const ai of ev.artIndices) artEvents[ai].add(ev.id);
  }

  const articles = artSlugs.map((slug, ai) => {
    const raw = artBySlug.get(slug) || {slug, title: slug, date: "", refs: []};
    const chList = artChapters[ai].map(chInfo).filter(Boolean);
    const ys = chList.map(c => c.year).filter(y => y != null).sort((a, b) => a - b);
    let medianYear = null, minYear = null, maxYear = null, u = null, uMin = null, uMax = null;
    let eraIdx = -1, minEra = -1, maxEra = -1, spansEras = false, spanEraCount = 0;
    let uniqueYears = [];
    if (ys.length) {
      const mid = ys.length >> 1;
      medianYear = ys.length % 2 ? ys[mid] : (ys[mid - 1] + ys[mid]) / 2;
      minYear = ys[0];
      maxYear = ys[ys.length - 1];
      u = yearToU(medianYear);
      uMin = yearToU(minYear);
      uMax = yearToU(maxYear);
      eraIdx = eraIndexOf(medianYear);
      minEra = eraIndexOf(minYear);
      maxEra = eraIndexOf(maxYear);
      spansEras = minEra !== maxEra;
      const eraSet = new Set(ys.map(eraIndexOf));
      spanEraCount = eraSet.size;
      uniqueYears = [...new Set(ys)];
    }
    const searchText = [
      raw.title,
      raw.date,
      chList.map(c => c.full).join(" "),
      eraIdx >= 0 ? ERAS[eraIdx].label : "",
    ].join(" ").toLowerCase();
    return {
      kind: "article",
      ai,
      slug,
      title: raw.title,
      date: raw.date,
      chapters: chList,
      eventIds: artEvents[ai],
      dated: medianYear != null,
      medianYear,
      minYear,
      maxYear,
      u,
      uMin,
      uMax,
      eraIdx,
      minEra,
      maxEra,
      spansEras,
      spanEraCount,
      uniqueYears,
      searchText,
      x: 0, xMin: 0, xMax: 0, y: 0, row: 0,
    };
  });
  const datedArticles = articles.filter(a => a.dated).sort((a, b) => a.medianYear - b.medianYear || a.ai - b.ai);
  datedArticles.forEach((a, i) => { a.order = i; });
  const articleByAi = new Map(articles.map(a => [a.ai, a]));

  /* ——— view state ——— */
  let v0 = 0, v1 = 1; // normalized [0..1] window
  let activeEra = null;
  let query = "";
  let matchedEventSet = null; // null when no filter
  let matchedArtSet = null;
  let selected = null; // event or article object
  let hovered = null;
  let listMode = "events"; // "events" | "articles"
  let listEra = "all";
  let listLimit = 60;
  let listBuilt = false;

  const zoomLevel = () => 1 / (v1 - v0);

  /* ——— DOM ——— */
  container.append(el("style", {text: STYLE}));

  const searchInput = el("input", {
    type: "search",
    id: "tl-search",
    class: "tl-search-input",
    placeholder: "Event, person, place, article…",
    autocomplete: "off",
    spellcheck: "false",
  });
  const searchClear = el("button", {type: "button", class: "tl-search-clear", "aria-label": "Clear search", text: "×", hidden: true});
  const matchInfo = el("span", {class: "tl-match", "aria-live": "polite"});

  const zoomOutBtn = el("button", {type: "button", class: "tl-zoom-out", "aria-label": "Zoom out", text: "−"});
  const zoomReadout = el("span", {class: "tl-zoom-val", "aria-live": "polite", text: "1.0×"});
  const zoomInBtn = el("button", {type: "button", class: "tl-zoom-in", "aria-label": "Zoom in", text: "+"});
  const zoomResetBtn = el("button", {type: "button", class: "tl-zoom-reset", "aria-label": "Reset timeline view", text: "Reset"});

  const topBar = el("div", {class: "tl-bar"},
    el("div", {class: "tl-search"},
      el("label", {for: "tl-search", text: "Find"}),
      el("div", {class: "tl-search-wrap"}, searchInput, searchClear),
      matchInfo),
    el("div", {class: "tl-zoom", role: "group", "aria-label": "Zoom timeline"},
      zoomOutBtn, zoomReadout, zoomInBtn, zoomResetBtn));

  const eraBar = el("div", {class: "tl-eras", role: "group", "aria-label": "Jump to era"});
  const eraBtns = new Map();
  const makeEraBtn = (id, label) => {
    const b = el("button", {type: "button", "data-era": id, "aria-pressed": String(id === "all"), text: label});
    eraBtns.set(id, b);
    eraBar.append(b);
  };
  makeEraBtn("all", "All eras");
  ERAS.forEach(er => makeEraBtn(er.id, er.label));

  const spanNote = el("span", {class: "tl-span"});
  const hintNote = el("span", {class: "tl-hint"});
  const metaStrip = el("div", {class: "tl-meta-strip"}, spanNote, hintNote);

  const canvas = el("canvas", {
    class: "tl-canvas",
    tabindex: "0",
    role: "application",
    "aria-label": "Biblical timeline from about 4003 BC to AD 96. Use Left and Right arrows to step through events, Up and Down to switch between events and Ben’s articles, plus and minus to zoom, Page Up and Page Down to jump eras, and Enter to read Ben’s article. A full list view is below.",
  });
  const scroller = el("div", {class: "tl-scroll"}, canvas);
  const evLaneTag = el("span", {class: "tl-lane-tag", "aria-hidden": "true", text: `Events (${events.length})`});
  const artLaneTag = el("span", {class: "tl-lane-tag", "aria-hidden": "true", text: `Ben’s articles (${datedArticles.length} chapter-dated; lines span eras)`});
  const frame = el("div", {class: "tl-frame"}, scroller, evLaneTag, artLaneTag);

  const legend = el("div", {class: "tl-legend", "aria-hidden": "true"},
    el("span", {}, el("i", {class: "tl-swatch tl-sw-ev"}), "Event"),
    el("span", {}, el("i", {class: "tl-swatch tl-sw-ben"}), "Event touched by Ben"),
    el("span", {}, el("i", {class: "tl-swatch tl-sw-dur"}), "Known duration"),
    el("span", {}, el("i", {class: "tl-swatch tl-sw-art"}), "Ben’s article (median date; thin line spans eras)"),
    el("span", {}, el("i", {class: "tl-swatch tl-sw-gap"}), "Intertestamental gap (compressed)"));

  const readout = el("p", {class: "cool-readout", "aria-live": "polite"});
  const sel = selection("Select an event or one of Ben’s articles to see its approximate date, people, places and linked articles.");

  container.append(topBar, eraBar, metaStrip, frame, legend, readout, el("div", {class: "tl-below"}, sel.root));

  /* ——— List view (lazy-rendered on open) ——— */
  const lv = listView("List view: 501 dated events & Ben’s 199 articles");
  const lvSegEv = el("button", {type: "button", "aria-pressed": "true", "data-lm": "events", text: `Events (${events.length})`});
  const lvSegArt = el("button", {type: "button", "aria-pressed": "false", "data-lm": "articles", text: `Ben’s articles (${articles.length})`});
  const lvSeg = el("div", {class: "cool-seg", role: "group", "aria-label": "List view items"}, lvSegEv, lvSegArt);
  const lvEraSel = el("select", {"aria-label": "Filter list by era"},
    el("option", {value: "all", text: "All eras"}),
    ...ERAS.map((er, i) => el("option", {value: String(i), text: er.label})),
    el("option", {value: "undated", text: "No chapter citations (3 articles)"}));
  const lvCount = el("span", {class: "tl-lv-count"});
  const lvList = el("ul", {class: "tl-lv-rows"});
  const lvMore = el("button", {type: "button", class: "tl-lv-more", hidden: true});
  lv.body.append(
    el("div", {class: "tl-lv-bar"}, lvSeg, el("label", {}, "Era", lvEraSel), lvCount),
    lvList,
    lvMore);
  container.append(lv.root);

  /* ——— geometry & layout ——— */
  const PAD_L = 16, PAD_R = 16;
  let geo = {
    cssW: 960, cssH: 480, plotW: 928,
    eraTop: 0, eraH: 30,
    evTop: 34, evH: 274,
    axisTop: 312, axisH: 28,
    artTop: 344, artH: 130,
    isPhone: false,
  };

  function uToX(u) { return PAD_L + ((u - v0) / (v1 - v0)) * geo.plotW; }
  function xToU(x) { return v0 + ((x - PAD_L) / geo.plotW) * (v1 - v0); }

  function updateToolbar() {
    const z = zoomLevel();
    zoomReadout.textContent = `${z.toFixed(1)}×`;
    zoomOutBtn.disabled = z <= 1.001;
    zoomInBtn.disabled = z >= 39.9;
    zoomResetBtn.disabled = z <= 1.001 && activeEra == null;

    eraBtns.forEach((b, id) => {
      const pressed = activeEra ? id === activeEra : (id === "all" && z <= 1.01);
      b.setAttribute("aria-pressed", String(pressed));
    });

    const yStart = uToYear(v0), yEnd = uToYear(v1);
    spanNote.textContent = `${fmtYear(yStart)} – ${fmtYear(yEnd)} · Approximate dates (Floyd Nolen Jones)`;
    const w = scroller.clientWidth || 1000;
    if (w < 640) {
      hintNote.textContent = z <= 1.01
        ? "Swipe sideways to pan · Tap an era or +/− to zoom"
        : "Drag to pan · Pinch or +/− to zoom · Tap a marker";
    } else {
      hintNote.textContent = "Scroll or +/− to zoom · Drag to pan · Click any marker";
    }
  }

  function layoutGeometry() {
    const viewW = scroller.clientWidth;
    if (!viewW) return false;
    const isPhone = viewW < 640;
    const z = zoomLevel();
    // On phones at 1x zoom, render a wider scrollable strip so all 9 eras stay legible with a clear swipe affordance.
    const cssW = isPhone && z <= 1.01 ? 960 : viewW;
    const cssH = isPhone ? 448 : 498;
    const eraH = 30;
    const axisH = 28;
    const evTop = eraH + 4;
    const artH = isPhone ? 132 : 144;
    const evH = cssH - evTop - axisH - artH - 12;
    const axisTop = evTop + evH + 4;
    const artTop = axisTop + axisH + 4;
    geo = {cssW, cssH, plotW: Math.max(120, cssW - PAD_L - PAD_R), eraTop: 0, eraH, evTop, evH, axisTop, axisH, artTop, artH, isPhone};
    evLaneTag.style.top = `${evTop + 2}px`;
    artLaneTag.style.top = `${artTop + 2}px`;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.style.touchAction = isPhone && z <= 1.01 ? "pan-x pan-y" : (z > 1.01 ? "none" : "pan-y");
    if (!isPhone || z > 1.01) scroller.scrollLeft = 0;
    return true;
  }

  function packEvents() {
    const rowEnds = [];
    const padX = 7;
    for (const ev of events) {
      const x = uToX(ev.u0);
      const x1 = ev.hasBar ? Math.max(x, uToX(ev.u1)) : x;
      ev.x = x;
      ev.x1 = x1;
      // Only pack events near or inside the viewport so zoomed views drop cleanly into compact rows.
      if (x1 < -30 || x > geo.cssW + 30) { ev.row = -1; continue; }
      let r = 0;
      while (r < rowEnds.length && rowEnds[r] + padX > x) r++;
      rowEnds[r] = Math.max(x + 4, x1);
      ev.row = r;
    }
    const rows = Math.max(1, rowEnds.length);
    const usableH = geo.evH - 34;
    const pitch = Math.min(12.5, Math.max(6.2, usableH / rows));
    const topPad = geo.evTop + 26;
    for (const ev of events) {
      if (ev.row >= 0) ev.y = topPad + ev.row * pitch;
    }
    return {rows, pitch};
  }

  function packArticles() {
    const rowEnds = [];
    const padX = 9;
    for (const a of datedArticles) {
      const x = uToX(a.u);
      const xMin = uToX(a.uMin);
      const xMax = uToX(a.uMax);
      a.x = x;
      a.xMin = xMin;
      a.xMax = xMax;
      if (xMax < -30 || xMin > geo.cssW + 30) { a.row = -1; continue; }
      let r = 0;
      while (r < rowEnds.length && rowEnds[r] + padX > x) r++;
      rowEnds[r] = x + 4;
      a.row = r;
    }
    const rows = Math.max(1, rowEnds.length);
    const usableH = geo.artH - 34;
    const pitch = Math.min(12, Math.max(6.2, usableH / rows));
    const topPad = geo.artTop + 26;
    for (const a of datedArticles) {
      if (a.row >= 0) a.y = topPad + a.row * pitch;
    }
    return {rows, pitch};
  }

  /* ——— canvas rendering (render on demand only) ——— */
  function draw() {
    raf = 0;
    if (!layoutGeometry()) return;
    updateToolbar();

    const t = ctx.tokens;
    const dark = t.theme === "dark";
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = geo.cssW, H = geo.cssH;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    const g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Theme-safe colors (zero reds in dark; >= 8:1 text contrast on canvas)
    const cBg = t.leaf;
    const cBandAlt = dark ? "#202020" : "rgba(194, 174, 136, 0.16)";
    const cGapBg = dark ? "#141414" : "rgba(180, 160, 128, 0.24)";
    const cGapStripe = dark ? "#2B2B2B" : "rgba(140, 118, 86, 0.22)";
    const cRule = t.rule;
    const cRuleStrong = t.ruleStrong;
    const cText = t.inkStrong;
    const cMuted = t.muted;
    const cEvNeutral = dark ? "#8F8F8F" : "#7D6D58";
    const cEvBen = t.mark;
    const cBarNeutral = dark ? "rgba(165, 165, 165, 0.26)" : "rgba(125, 109, 88, 0.22)";
    const cBarBen = dark ? "rgba(180, 198, 174, 0.30)" : "rgba(45, 88, 71, 0.22)";
    const cArtLine = dark ? "rgba(180, 198, 174, 0.20)" : "rgba(45, 88, 71, 0.18)";
    const cSel = t.rubric;
    const cCrosshair = dark ? "rgba(167, 185, 203, 0.38)" : "rgba(158, 43, 27, 0.30)";

    // Clear
    g.fillStyle = cBg;
    g.fillRect(0, 0, W, H);

    // 1. Era bands
    g.save();
    for (let i = 0; i < ERAS.length; i++) {
      const er = ERAS[i];
      const x0 = Math.max(0, uToX(yearToU(er.start)));
      const x1 = Math.min(W, uToX(yearToU(er.end)));
      if (x1 <= 0 || x0 >= W) continue;
      const bw = x1 - x0;
      if (er.gap) {
        g.fillStyle = cGapBg;
        g.fillRect(x0, 0, bw, H);
        // Subtle diagonal hatch across the compressed intertestamental gap
        g.save();
        g.beginPath();
        g.rect(x0, geo.eraH, bw, H - geo.eraH);
        g.clip();
        g.strokeStyle = cGapStripe;
        g.lineWidth = 1;
        for (let sx = x0 - H; sx < x1 + H; sx += 11) {
          g.beginPath();
          g.moveTo(sx, H);
          g.lineTo(sx + H, geo.eraH);
          g.stroke();
        }
        g.restore();
      } else if (i % 2 === 1) {
        g.fillStyle = cBandAlt;
        g.fillRect(x0, 0, bw, H);
      }
      // Era divider line
      if (i > 0 && x0 > 1 && x0 < W - 1) {
        g.strokeStyle = er.gap || ERAS[i - 1].gap ? cRuleStrong : cRule;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(Math.round(x0) + 0.5, 0);
        g.lineTo(Math.round(x0) + 0.5, H);
        g.stroke();
      }
    }
    g.restore();

    // Era header bottom rule
    g.strokeStyle = cRule;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, geo.eraH + 0.5);
    g.lineTo(W, geo.eraH + 0.5);
    g.stroke();

    // Era header labels (>= 12px always)
    g.font = `500 12px ${t.ui}`;
    g.textBaseline = "middle";
    for (let i = 0; i < ERAS.length; i++) {
      const er = ERAS[i];
      const x0 = Math.max(PAD_L - 6, uToX(yearToU(er.start)));
      const x1 = Math.min(W - PAD_R + 6, uToX(yearToU(er.end)));
      const bw = x1 - x0;
      if (bw < 28) continue;
      const fullW = g.measureText(er.label).width;
      const shortW = g.measureText(er.short).width;
      let text = null;
      if (fullW + 10 <= bw) text = er.label;
      else if (shortW + 6 <= bw) text = er.short;
      if (!text) continue;
      g.fillStyle = activeEra === er.id ? cSel : (er.gap ? cMuted : cText);
      g.textAlign = "center";
      g.fillText(text, (x0 + x1) / 2, geo.eraH / 2 + 0.5);
    }

    // 2. Pack events & articles
    const evPack = packEvents();
    const artPack = packArticles();

    // Lane dividers & axis band
    g.fillStyle = dark ? "rgba(255,255,255,0.03)" : "rgba(44,37,28,0.03)";
    g.fillRect(0, geo.axisTop, W, geo.axisH);
    g.strokeStyle = cRuleStrong;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, geo.axisTop + 0.5);
    g.lineTo(W, geo.axisTop + 0.5);
    g.moveTo(0, geo.axisTop + geo.axisH + 0.5);
    g.lineTo(W, geo.axisTop + geo.axisH + 0.5);
    g.stroke();

    // Axis break mark (//) inside intertestamental gap
    const gapEra = ERAS.find(e => e.gap);
    let gapMidX = -999;
    if (gapEra) {
      const gx0 = uToX(yearToU(gapEra.start)), gx1 = uToX(yearToU(gapEra.end));
      if (gx1 - gx0 > 18 && gx0 < W && gx1 > 0) {
        gapMidX = (Math.max(0, gx0) + Math.min(W, gx1)) / 2;
        g.strokeStyle = cMuted;
        g.lineWidth = 1.4;
        for (const dx of [-3.5, 2.5]) {
          g.beginPath();
          g.moveTo(gapMidX + dx - 3, geo.axisTop + geo.axisH - 6);
          g.lineTo(gapMidX + dx + 3, geo.axisTop + 6);
          g.stroke();
        }
      }
    }

    // Axis ticks (greedy collision avoidance, 12px mono; stay clear of gap break mark)
    g.font = `400 12px ${t.mono}`;
    g.textBaseline = "middle";
    g.fillStyle = cMuted;
    let lastTickRight = -999;
    const axisMidY = geo.axisTop + geo.axisH / 2 + 0.5;
    for (const yr of CANDIDATE_TICKS) {
      const x = uToX(yearToU(yr));
      if (x < 6 || x > W - 6) continue;
      const label = fmtYear(yr);
      const tw = g.measureText(label).width;
      const alignLeft = x - tw / 2 < 8;
      const alignRight = x + tw / 2 > W - 8;
      const lx0 = alignLeft ? 8 : (alignRight ? W - 8 - tw : x - tw / 2);
      const lx1 = lx0 + tw;
      if (lx0 < lastTickRight + 10) continue;
      if (gapMidX > 0 && lx0 < gapMidX + 16 && lx1 > gapMidX - 16) continue;
      g.strokeStyle = cRuleStrong;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(Math.round(x) + 0.5, geo.axisTop);
      g.lineTo(Math.round(x) + 0.5, geo.axisTop + 5);
      g.stroke();
      g.textAlign = alignLeft ? "left" : (alignRight ? "right" : "center");
      g.fillText(label, alignLeft ? 8 : (alignRight ? W - 8 : x), axisMidY + 1);
      lastTickRight = lx1;
    }

    // 3. Crosshair for selected item
    const selArtIds = selected?.kind === "event" ? new Set(selected.artIndices) : null;
    const selEvIds = selected?.kind === "article" ? selected.eventIds : null;
    if (selected) {
      const sx = selected.kind === "event" ? selected.x : selected.x;
      if (sx >= 0 && sx <= W) {
        g.save();
        g.strokeStyle = cCrosshair;
        g.lineWidth = 1;
        g.setLineDash([3, 3]);
        g.beginPath();
        g.moveTo(Math.round(sx) + 0.5, geo.eraH);
        g.lineTo(Math.round(sx) + 0.5, H);
        g.stroke();
        g.restore();
      }
    }

    // 4. Draw Events lane: duration bars first, then dots
    const dotR = Math.min(3.8, Math.max(2.6, evPack.pitch * 0.34));
    for (const ev of events) {
      if (ev.row < 0) continue;
      const isSel = selected === ev;
      const isHov = hovered === ev;
      const isLinked = selEvIds ? selEvIds.has(ev.id) : false;
      const dimmed = matchedEventSet && !matchedEventSet.has(ev.id) && !isSel && !isHov;
      const hasBen = ev.slugs.length > 0;
      const bw = ev.x1 - ev.x;

      if (ev.hasBar && bw >= 3.5) {
        g.save();
        if (dimmed) g.globalAlpha = 0.14;
        const barH = Math.min(6, Math.max(4, dotR * 1.6));
        const bx = Math.max(0, ev.x);
        const bx1 = Math.min(W, ev.x1);
        if (bx1 > bx) {
          g.fillStyle = isSel ? cCrosshair : (hasBen ? cBarBen : cBarNeutral);
          g.strokeStyle = isSel ? cSel : (hasBen ? cEvBen : cEvNeutral);
          g.lineWidth = isSel || isHov ? 1.4 : 0.8;
          g.beginPath();
          g.roundRect(bx, ev.y - barH / 2, bx1 - bx, barH, barH / 2);
          g.fill();
          g.stroke();
        }
        g.restore();
      }
    }

    // Event dots
    for (const ev of events) {
      if (ev.row < 0 || ev.x < -8 || ev.x > W + 8) continue;
      const isSel = selected === ev;
      const isHov = hovered === ev;
      const isLinked = selEvIds ? selEvIds.has(ev.id) : false;
      const dimmed = matchedEventSet && !matchedEventSet.has(ev.id) && !isSel && !isHov;
      const hasBen = ev.slugs.length > 0;
      const r = isSel ? dotR + 2 : (isHov || isLinked ? dotR + 1.2 : (hasBen ? dotR + 0.3 : dotR - 0.3));

      g.save();
      if (dimmed) g.globalAlpha = 0.15;
      g.beginPath();
      g.arc(ev.x, ev.y, r, 0, Math.PI * 2);
      g.fillStyle = isSel ? cSel : (isLinked ? cSel : (hasBen ? cEvBen : cEvNeutral));
      g.fill();
      g.lineWidth = isSel || isHov ? 1.8 : 1;
      g.strokeStyle = isSel || isHov ? cText : cBg;
      g.stroke();
      g.restore();
    }

    // Inline event labels when zoomed in (greedy non-overlapping, 12px)
    if (zoomLevel() >= 2.2) {
      g.save();
      g.font = `400 12px ${t.ui}`;
      g.textBaseline = "middle";
      g.textAlign = "left";
      const placed = [];
      // Prioritize selected, matches, Ben-linked events
      const labeled = events
        .filter(ev => ev.row >= 0 && ev.x >= PAD_L && ev.x <= W - 60 && (!matchedEventSet || matchedEventSet.has(ev.id)))
        .sort((a, b) => (b === selected ? 1 : 0) - (a === selected ? 1 : 0) || b.slugs.length - a.slugs.length);
      for (const ev of labeled) {
        if (ev === hovered || ev === selected) continue;
        const txt = ev.title.length > 28 ? ev.title.slice(0, 27) + "…" : ev.title;
        const tw = g.measureText(txt).width;
        const lx = ev.x + dotR + 5;
        const ly = ev.y;
        if (lx + tw > W - PAD_R) continue;
        const box = {x0: lx - 2, y0: ly - 7.5, x1: lx + tw + 4, y1: ly + 7.5};
        let clash = false;
        for (const p of placed) {
          if (box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0) { clash = true; break; }
        }
        if (clash) continue;
        placed.push(box);
        g.fillStyle = dark ? "rgba(26,26,26,0.82)" : "rgba(250,245,234,0.84)";
        g.fillRect(box.x0, box.y0 + 0.5, tw + 4, 14);
        g.fillStyle = ev.slugs.length ? cText : cMuted;
        g.fillText(txt, lx, ly + 0.5);
        if (placed.length >= 28) break;
      }
      g.restore();
    }

    // 5. Draw Ben's articles lane: thin era-span lines first, then diamond markers
    const artR = Math.min(3.8, Math.max(2.6, artPack.pitch * 0.34));
    for (const a of datedArticles) {
      if (a.row < 0 || !a.spansEras) continue;
      const isSel = selected === a;
      const isHov = hovered === a;
      if (isSel || isHov) continue; // draw emphasized line on top below
      const isLinked = selArtIds ? selArtIds.has(a.ai) : false;
      const dimmed = matchedArtSet && !matchedArtSet.has(a.ai) && !isLinked;
      const lx0 = Math.max(0, a.xMin), lx1 = Math.min(W, a.xMax);
      if (lx1 <= lx0) continue;
      g.save();
      if (dimmed) g.globalAlpha = 0.08;
      g.strokeStyle = cArtLine;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(lx0, Math.round(a.y) + 0.5);
      g.lineTo(lx1, Math.round(a.y) + 0.5);
      g.stroke();
      g.restore();
    }

    // Highlighted span line ONLY for hovered or selected article (keeps event selection calm and readable)
    for (const a of datedArticles) {
      if (a.row < 0) continue;
      const isSel = selected === a;
      const isHov = hovered === a;
      if (!isSel && !isHov) continue;
      if (a.spansEras || a.xMax - a.xMin >= 4) {
        const lx0 = Math.max(0, a.xMin), lx1 = Math.min(W, a.xMax);
        g.save();
        g.strokeStyle = cSel;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(lx0, a.y);
        g.lineTo(lx1, a.y);
        g.moveTo(lx0, a.y - 4); g.lineTo(lx0, a.y + 4);
        g.moveTo(lx1, a.y - 4); g.lineTo(lx1, a.y + 4);
        g.stroke();
        g.fillStyle = cSel;
        for (const cy of a.uniqueYears) {
          const cx = uToX(yearToU(cy));
          if (cx >= 0 && cx <= W) {
            g.beginPath();
            g.arc(cx, a.y, 2.2, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.restore();
      }
    }

    // Article diamond markers
    for (const a of datedArticles) {
      if (a.row < 0 || a.x < -8 || a.x > W + 8) continue;
      const isSel = selected === a;
      const isHov = hovered === a;
      const isLinked = selArtIds ? selArtIds.has(a.ai) : false;
      const dimmed = matchedArtSet && !matchedArtSet.has(a.ai) && !isSel && !isHov && !isLinked;
      const r = isSel ? artR + 2.2 : (isHov || isLinked ? artR + 1.4 : artR);

      g.save();
      if (dimmed) g.globalAlpha = 0.14;
      g.beginPath();
      g.moveTo(a.x, a.y - r);
      g.lineTo(a.x + r, a.y);
      g.lineTo(a.x, a.y + r);
      g.lineTo(a.x - r, a.y);
      g.closePath();
      g.fillStyle = isSel || isLinked ? cSel : cEvBen;
      g.fill();
      g.lineWidth = isSel || isHov ? 1.6 : 0.9;
      g.strokeStyle = isSel || isHov ? cText : cBg;
      g.stroke();
      g.restore();
    }

    // 6. Floating callout pill for hovered (or selected) item
    const callout = hovered || selected;
    if (callout && callout.row >= 0 && callout.x >= 0 && callout.x <= W) {
      const label = callout.kind === "event"
        ? `${callout.title} · approx. ${fmtYear(callout.startYear)}`
        : `${callout.title} · median approx. ${fmtYear(callout.medianYear)}`;
      const trimmed = label.length > 56 ? label.slice(0, 55) + "…" : label;
      g.save();
      g.font = `500 12px ${t.ui}`;
      const tw = g.measureText(trimmed).width;
      const pw = tw + 16, ph = 24;
      let px = callout.x - pw / 2;
      px = Math.max(8, Math.min(W - pw - 8, px));
      const minTop = callout.kind === "event" ? geo.evTop + 24 : geo.artTop + 24;
      let py = callout.y - ph - 10;
      if (py < minTop) py = callout.y + 12;
      g.fillStyle = t.bg;
      g.strokeStyle = callout === selected ? cSel : cRuleStrong;
      g.lineWidth = 1.25;
      g.beginPath();
      g.roundRect(px, py, pw, ph, 6);
      g.fill();
      g.stroke();
      g.fillStyle = cText;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(trimmed, px + 8, py + ph / 2 + 0.5);
      g.restore();
    }
  }

  function scheduleDraw() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  /* ——— pan & zoom helpers ——— */
  function setWindow(newV0, newV1, eraId = null) {
    let span = Math.max(0.025, Math.min(1, newV1 - newV0));
    let a = newV0, b = a + span;
    if (a < 0) { a = 0; b = span; }
    if (b > 1) { b = 1; a = 1 - span; }
    v0 = a; v1 = b;
    activeEra = eraId;
    scheduleDraw();
  }

  function zoomAround(factor, anchorU = (v0 + v1) / 2) {
    const curSpan = v1 - v0;
    const nextSpan = Math.max(0.025, Math.min(1, curSpan / factor));
    const ratio = (anchorU - v0) / curSpan;
    const a = anchorU - ratio * nextSpan;
    setWindow(a, a + nextSpan, null);
  }

  function jumpToEra(eraId) {
    if (eraId === "all") {
      setWindow(0, 1, null);
      eraBar.scrollLeft = 0;
      readout.textContent = "Showing all nine eras · approx. 4003 BC to AD 96.";
      return;
    }
    const er = ERAS.find(e => e.id === eraId);
    if (!er) return;
    const uA = yearToU(er.start), uB = yearToU(er.end);
    const pad = (uB - uA) * 0.08;
    setWindow(uA - pad, uB + pad, er.id);
    const cnt = events.filter(ev => ERAS[ev.eraIdx].id === er.id).length;
    const artCnt = datedArticles.filter(a => ERAS[a.eraIdx].id === er.id).length;
    readout.textContent = er.gap
      ? `${er.label} · approx. ${fmtYear(er.start)} to ${fmtYear(er.end)} · 0 dated biblical events (compressed).`
      : `${er.label} · approx. ${fmtYear(er.start)} to ${fmtYear(er.end)} · ${cnt} events · ${artCnt} of Ben’s articles centered here.`;
  }

  function ensureInView(u) {
    const span = v1 - v0;
    if (u >= v0 + span * 0.06 && u <= v1 - span * 0.06) {
      // Also scroll horizontal phone container if needed
      if (geo.isPhone && zoomLevel() <= 1.01) {
        const targetX = uToX(u) - scroller.clientWidth / 2;
        scroller.scrollLeft = Math.max(0, targetX);
      }
      return;
    }
    const a = u - span / 2;
    setWindow(a, a + span, null);
  }

  /* ——— selection & description ——— */
  function describeItem(item) {
    if (!item) return "";
    if (item.kind === "event") {
      const n = item.slugs.length;
      const dur = item.duration && item.duration !== "1D" ? ` · ${fmtDuration(item.duration)}` : "";
      return `${item.title} · approx. ${fmtYear(item.startYear)}${dur} · ${ERAS[item.eraIdx].label} · Ben: ${n} ${n === 1 ? "article" : "articles"}`;
    }
    const span = item.spansEras
      ? `spans ${fmtYear(item.minYear)}–${fmtYear(item.maxYear)} (${item.spanEraCount} eras)`
      : (item.dated ? `approx. ${fmtYear(item.medianYear)}` : "no chapter citations");
    return `Ben’s article: ${item.title} · ${span}`;
  }

  function selectEvent(ev, {scrollToPanel = false, ensureVisible = true} = {}) {
    selected = ev;
    if (ensureVisible) ensureInView(ev.u0);
    readout.textContent = describeItem(ev);
    scheduleDraw();

    const facts = el("dl", {class: "tl-facts"});
    const addFact = (label, content) => {
      facts.append(el("div", {}, el("dt", {text: label}), el("dd", {}, content)));
    };
    const dateRange = ev.hasBar
      ? `Approx. ${fmtYear(ev.startYear)} – ${fmtYear(ev.endYear)} (${fmtDuration(ev.duration)})`
      : `Approx. ${fmtYear(ev.startYear)} (${fmtDuration(ev.duration)})`;
    addFact("Date & duration", dateRange);
    addFact("Participants", ev.participants.length ? ev.participants.join(", ") : "None recorded");
    addFact("Places", ev.places.length
      ? (ev.places.length > 16 ? `${ev.places.slice(0, 16).join(", ")} and ${ev.places.length - 16} more` : ev.places.join(", "))
      : "None recorded");

    if (ev.chapters.length) {
      const chList = el("ul", {class: "tl-chs"},
        ev.chapters.slice(0, 12).map(c => el("li", {}, el("a", {href: c.href, text: c.label}))),
        ev.chapters.length > 12 ? el("li", {text: `and ${ev.chapters.length - 12} more`}) : null);
      addFact(`Chapters (${ev.chapters.length})`, chList);
    }

    sel.set({
      title: ev.title,
      meta: `${ERAS[ev.eraIdx].label} · Approximate date (Floyd Nolen Jones’s chronology). ${ev.slugs.length} of Ben’s articles touch this event.`,
      extra: facts,
      slugs: ev.slugs,
      limit: 16,
    });
    if (scrollToPanel) sel.root.scrollIntoView({block: "nearest"});
  }

  function selectArticle(a, {scrollToPanel = false, ensureVisible = true} = {}) {
    selected = a;
    if (ensureVisible && a.dated) ensureInView(a.u);
    readout.textContent = describeItem(a);
    scheduleDraw();

    const facts = el("dl", {class: "tl-facts"});
    if (a.dated) {
      facts.append(
        el("div", {}, el("dt", {text: "Median chapter date"}), el("dd", {text: `Approx. ${fmtYear(a.medianYear)} (${ERAS[a.eraIdx].label})`})),
        el("div", {}, el("dt", {text: "Cited span"}), el("dd", {
          text: a.minYear === a.maxYear
            ? `Approx. ${fmtYear(a.minYear)} (single date)`
            : `Approx. ${fmtYear(a.minYear)} – ${fmtYear(a.maxYear)} (${a.spanEraCount} ${a.spanEraCount === 1 ? "era" : "eras"})`,
        })));
    } else {
      facts.append(el("div", {}, el("dt", {text: "Timeline position"}), el("dd", {text: "Not placed on stream (no chapter citations)."})));
    }
    if (a.chapters.length) {
      const chList = el("ul", {class: "tl-chs"},
        a.chapters.slice(0, 12).map(c => el("li", {}, el("a", {href: c.href, text: `${c.label} (${fmtYear(c.year)})`}))),
        a.chapters.length > 12 ? el("li", {text: `and ${a.chapters.length - 12} more`}) : null);
      facts.append(el("div", {}, el("dt", {text: `Cited chapters (${a.chapters.length})`}), el("dd", {}, chList)));
    }
    const openBtn = el("button", {
      type: "button",
      class: "tl-open-btn",
      text: "Open Ben’s article",
      onclick: e => ctx.openArticle(a.slug, e.currentTarget),
    });

    sel.set({
      title: a.title,
      meta: `Ben’s article (${a.date}) · Placed by the approximate median date of its cited chapters.`,
      extra: el("div", {}, facts, openBtn),
      slugs: [a.slug],
    });
    if (scrollToPanel) sel.root.scrollIntoView({block: "nearest"});
  }

  /* ——— hit testing ——— */
  function canvasCoords(e) {
    const r = canvas.getBoundingClientRect();
    return {x: e.clientX - r.left, y: e.clientY - r.top};
  }

  function hitTest(mx, my, radius = 14) {
    let best = null, bestScore = Infinity;
    if (my >= geo.evTop - 6 && my <= geo.evTop + geo.evH + 8) {
      for (const ev of events) {
        if (ev.row < 0) continue;
        // Distance to segment [ev.x, ev.x1] at ev.y
        const cx = Math.max(ev.x, Math.min(ev.x1, mx));
        const dx = mx - cx, dy = my - ev.y;
        const d = Math.hypot(dx, dy);
        if (d > radius) continue;
        const penalty = matchedEventSet && !matchedEventSet.has(ev.id) ? 8 : 0;
        const score = d + penalty;
        if (score < bestScore) { bestScore = score; best = ev; }
      }
    } else if (my >= geo.artTop - 6 && my <= geo.artTop + geo.artH + 8) {
      for (const a of datedArticles) {
        if (a.row < 0) continue;
        const d = Math.hypot(mx - a.x, my - a.y);
        if (d > radius) continue;
        const penalty = matchedArtSet && !matchedArtSet.has(a.ai) ? 8 : 0;
        const score = d + penalty;
        if (score < bestScore) { bestScore = score; best = a; }
      }
    }
    return best;
  }

  /* ——— search ——— */
  function applySearch(q) {
    query = q.trim().toLowerCase();
    searchClear.hidden = !query;
    if (!query) {
      matchedEventSet = null;
      matchedArtSet = null;
      matchInfo.textContent = "";
    } else {
      const evIds = new Set();
      for (const ev of events) if (ev.searchText.includes(query)) evIds.add(ev.id);
      const aIds = new Set();
      for (const a of articles) if (a.searchText.includes(query)) aIds.add(a.ai);
      matchedEventSet = evIds;
      matchedArtSet = aIds;
      matchInfo.textContent = `${evIds.size} ev · ${aIds.size} art`;
    }
    scheduleDraw();
    if (listBuilt) renderListView();
  }

  searchInput.addEventListener("input", () => applySearch(searchInput.value));
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Escape" && searchInput.value) {
      e.preventDefault();
      searchInput.value = "";
      applySearch("");
    } else if (e.key === "Enter" && query) {
      e.preventDefault();
      const firstEv = events.find(ev => matchedEventSet.has(ev.id));
      if (firstEv) selectEvent(firstEv, {ensureVisible: true});
      else {
        const firstArt = datedArticles.find(a => matchedArtSet.has(a.ai)) || articles.find(a => matchedArtSet.has(a.ai));
        if (firstArt) selectArticle(firstArt, {ensureVisible: true});
      }
    }
  });
  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    applySearch("");
    searchInput.focus();
  });

  /* ——— zoom & era buttons ——— */
  zoomInBtn.addEventListener("click", () => zoomAround(1.8));
  zoomOutBtn.addEventListener("click", () => zoomAround(1 / 1.8));
  zoomResetBtn.addEventListener("click", () => jumpToEra("all"));
  eraBar.addEventListener("click", e => {
    const b = e.target.closest("[data-era]");
    if (!b) return;
    const id = b.dataset.era;
    if (id === activeEra) jumpToEra("all");
    else jumpToEra(id);
  });

  /* ——— pointer pan, pinch-zoom, hover & click ——— */
  const pointers = new Map();
  let dragStart = null; // {id, x, v0, v1, moved}
  let pinchStart = null; // {dist, midX, anchorU, v0, v1}

  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const pt = canvasCoords(e);
    pointers.set(e.pointerId, {x: pt.x, y: pt.y, cx: e.clientX, cy: e.clientY});

    if (pointers.size === 2) {
      const [p1, p2] = [...pointers.values()];
      const dist = Math.max(10, Math.hypot(p2.cx - p1.cx, p2.cy - p1.cy));
      const midX = (p1.x + p2.x) / 2;
      pinchStart = {dist, midX, anchorU: xToU(midX), v0, v1};
      dragStart = null;
      canvas.setPointerCapture(e.pointerId);
      return;
    }

    // On phone at 1x zoom, allow native horizontal scroll instead of fighting it with canvas drag.
    if (geo.isPhone && zoomLevel() <= 1.01 && e.pointerType === "touch") {
      dragStart = {id: e.pointerId, x: e.clientX, y: e.clientY, v0, v1, moved: false, nativeScroll: true};
      return;
    }

    dragStart = {id: e.pointerId, x: e.clientX, y: e.clientY, v0, v1, moved: false, nativeScroll: false};
    if (zoomLevel() > 1.01) {
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("dragging");
    }
  });

  canvas.addEventListener("pointermove", e => {
    const pt = canvasCoords(e);
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, {x: pt.x, y: pt.y, cx: e.clientX, cy: e.clientY});
    }

    if (pointers.size === 2 && pinchStart) {
      const [p1, p2] = [...pointers.values()];
      const dist = Math.max(10, Math.hypot(p2.cx - p1.cx, p2.cy - p1.cy));
      const scale = dist / pinchStart.dist;
      const startSpan = pinchStart.v1 - pinchStart.v0;
      const nextSpan = Math.max(0.025, Math.min(1, startSpan / scale));
      const midX = (p1.x + p2.x) / 2;
      const ratio = (midX - PAD_L) / geo.plotW;
      const newV0 = pinchStart.anchorU - ratio * nextSpan;
      setWindow(newV0, newV0 + nextSpan, null);
      return;
    }

    if (dragStart && dragStart.id === e.pointerId) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.hypot(dx, dy) > 5) dragStart.moved = true;
      if (!dragStart.nativeScroll && dragStart.moved && zoomLevel() > 1.01) {
        const span = dragStart.v1 - dragStart.v0;
        const du = -(dx / geo.plotW) * span;
        setWindow(dragStart.v0 + du, dragStart.v1 + du, null);
        return;
      }
    }

    if (e.pointerType !== "touch") {
      const hit = hitTest(pt.x, pt.y, 13);
      if (hit !== hovered) {
        hovered = hit;
        canvas.style.cursor = hit ? "pointer" : (zoomLevel() > 1.01 ? "grab" : "default");
        readout.textContent = describeItem(hit || selected);
        scheduleDraw();
      }
    }
  });

  function endPointer(e) {
    const wasDrag = dragStart && dragStart.id === e.pointerId ? dragStart : null;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (wasDrag) {
      dragStart = null;
      canvas.classList.remove("dragging");
      if (!wasDrag.moved && e.type === "pointerup") {
        const pt = canvasCoords(e);
        const hit = hitTest(pt.x, pt.y, e.pointerType === "touch" ? 22 : 14);
        if (hit) {
          if (hit.kind === "event") selectEvent(hit, {ensureVisible: false});
          else {
            const already = selected === hit;
            selectArticle(hit, {ensureVisible: false});
            if (already) ctx.openArticle(hit.slug, canvas);
          }
        }
      }
    }
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", () => {
    if (hovered) {
      hovered = null;
      readout.textContent = describeItem(selected);
      scheduleDraw();
    }
  });

  // Wheel zoom & horizontal trackpad pan
  canvas.addEventListener("wheel", e => {
    const pt = canvasCoords(e);
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey) {
      if (zoomLevel() <= 1.01) return;
      e.preventDefault();
      const span = v1 - v0;
      const du = (e.deltaX / geo.plotW) * span;
      setWindow(v0 + du, v1 + du, null);
      return;
    }
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.24 : 1 / 1.24;
    zoomAround(factor, xToU(pt.x));
  }, {passive: false});

  /* ——— keyboard on canvas ——— */
  canvas.addEventListener("keydown", e => {
    const k = e.key;
    if (k === "+" || k === "=") { e.preventDefault(); zoomAround(1.8); return; }
    if (k === "-" || k === "_") { e.preventDefault(); zoomAround(1 / 1.8); return; }
    if (k === "0") { e.preventDefault(); jumpToEra("all"); return; }

    if (k === "PageUp" || k === "PageDown") {
      e.preventDefault();
      const curEraIdx = activeEra
        ? ERAS.findIndex(er => er.id === activeEra)
        : (selected && selected.eraIdx >= 0 ? selected.eraIdx : 0);
      const nextIdx = Math.max(0, Math.min(ERAS.length - 1, curEraIdx + (k === "PageDown" ? 1 : -1)));
      jumpToEra(ERAS[nextIdx].id);
      return;
    }

    if (k === "ArrowUp" || k === "ArrowDown") {
      e.preventDefault();
      if (k === "ArrowDown" && (!selected || selected.kind === "event")) {
        const refU = selected ? selected.u0 : 0.5;
        let closest = datedArticles[0], bestD = Infinity;
        for (const a of datedArticles) {
          if (matchedArtSet && !matchedArtSet.has(a.ai)) continue;
          const d = Math.abs(a.u - refU);
          if (d < bestD) { bestD = d; closest = a; }
        }
        if (closest) selectArticle(closest);
      } else if (k === "ArrowUp" && selected?.kind === "article") {
        const refU = selected.u ?? 0.5;
        let closest = events[0], bestD = Infinity;
        for (const ev of events) {
          if (matchedEventSet && !matchedEventSet.has(ev.id)) continue;
          const d = Math.abs(ev.u0 - refU);
          if (d < bestD) { bestD = d; closest = ev; }
        }
        if (closest) selectEvent(closest);
      }
      return;
    }

    if (k === "ArrowLeft" || k === "ArrowRight" || k === "Home" || k === "End") {
      e.preventDefault();
      const inArt = selected?.kind === "article";
      const pool = inArt
        ? datedArticles.filter(a => !matchedArtSet || matchedArtSet.has(a.ai))
        : events.filter(ev => !matchedEventSet || matchedEventSet.has(ev.id));
      if (!pool.length) return;
      const curIdx = pool.indexOf(selected);
      let nextIdx = 0;
      if (k === "Home") nextIdx = 0;
      else if (k === "End") nextIdx = pool.length - 1;
      else if (curIdx < 0) nextIdx = 0;
      else nextIdx = Math.max(0, Math.min(pool.length - 1, curIdx + (k === "ArrowRight" ? 1 : -1)));
      const item = pool[nextIdx];
      if (inArt) selectArticle(item);
      else selectEvent(item);
      return;
    }

    if (k === "Enter" || k === " ") {
      if (selected?.kind === "article") {
        e.preventDefault();
        ctx.openArticle(selected.slug, canvas);
      } else if (selected?.kind === "event" && selected.slugs.length) {
        e.preventDefault();
        const btn = sel.root.querySelector(".cool-arts button");
        if (btn) btn.focus();
      }
    }
  });

  /* ——— List view rendering ——— */
  function renderListView() {
    listBuilt = true;
    let items;
    if (listMode === "events") {
      items = events.filter(ev => {
        if (matchedEventSet && !matchedEventSet.has(ev.id)) return false;
        if (listEra === "undated") return false;
        if (listEra !== "all" && ev.eraIdx !== Number(listEra)) return false;
        return true;
      });
    } else {
      items = articles.filter(a => {
        if (matchedArtSet && !matchedArtSet.has(a.ai)) return false;
        if (listEra === "undated") return !a.dated;
        if (listEra !== "all" && a.eraIdx !== Number(listEra)) return false;
        return true;
      }).sort((a, b) => (a.dated ? a.medianYear : 9999) - (b.dated ? b.medianYear : 9999));
    }

    lvCount.textContent = `${fmt(items.length)} ${listMode === "events" ? "events" : "articles"}`;
    const slice = items.slice(0, listLimit);
    lvList.replaceChildren(...slice.map(item => {
      if (item.kind === "event") {
        const n = item.slugs.length;
        const sub = `${item.duration !== "1D" ? fmtDuration(item.duration) + " · " : ""}${n} ${n === 1 ? "art." : "art."}`;
        return el("li", {}, el("button", {type: "button", onclick: () => selectEvent(item, {scrollToPanel: true})},
          el("span", {class: "yr", text: `~${fmtYear(item.startYear)}`}),
          el("span", {class: "nm", text: item.title}),
          el("span", {class: "sub", text: sub})));
      }
      const yrText = item.dated ? `~${fmtYear(item.medianYear)}` : "Undated";
      const subText = item.spansEras ? `${fmtYear(item.minYear)}–${fmtYear(item.maxYear)}` : item.date;
      return el("li", {}, el("button", {type: "button", onclick: e => {
        selectArticle(item, {scrollToPanel: false});
        ctx.openArticle(item.slug, e.currentTarget);
      }},
        el("span", {class: "yr", text: yrText}),
        el("span", {class: "nm", text: item.title}),
        el("span", {class: "sub", text: subText})));
    }));

    if (items.length > listLimit) {
      lvMore.hidden = false;
      lvMore.textContent = `Show ${Math.min(80, items.length - listLimit)} more (${items.length - listLimit} remaining)`;
    } else {
      lvMore.hidden = true;
    }
  }

  lv.root.addEventListener("toggle", () => {
    if (lv.root.open && !listBuilt) renderListView();
  });
  lvSeg.addEventListener("click", e => {
    const m = e.target.closest("[data-lm]")?.dataset.lm;
    if (!m || m === listMode) return;
    listMode = m;
    listLimit = 60;
    lvSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lm === listMode)));
    renderListView();
  });
  lvEraSel.addEventListener("change", () => {
    listEra = lvEraSel.value;
    listLimit = 60;
    renderListView();
  });
  lvMore.addEventListener("click", () => {
    listLimit += 80;
    renderListView();
  });

  /* ——— theme & resize ——— */
  ctx.onThemeChange(() => scheduleDraw());
  ro = new ResizeObserver(() => scheduleDraw());
  ro.observe(scroller);

  // Pick a representative default event with duration bar, participants, places, and Ben's articles
  const initialEvent = events.find(ev => ev.id === 159) || events.find(ev => ev.slugs.length > 0) || events[0];
  selectEvent(initialEvent, {ensureVisible: false});
  draw();
}

export function unmount() {
  ro?.disconnect();
  ro = null;
  cancelAnimationFrame(raf);
  raf = 0;
}
