/* People: Who lived when (lifespan bars by era) and an interactive family-tree explorer, tied to Ben's articles. */
export const meta = {
  title: "People",
  shows: "Who lived when, as lifespan bars for the people with approximate birth or death years, and a family-tree explorer two generations each way around any selected person, linked to Ben’s articles.",
  leavesOut: "most of the 3,068 people in the lifespan chart, because the Bible does not give birth or death years for them; every person stays searchable in both views and in the family tree.",
  credit: 'People and verse links: <a href="https://github.com/robertrouse/theographic-bible-metadata">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0. Approximate years follow Floyd Nolen Jones’s chronology and are interpretive. Articles: B.J.E. (Ben) Van Noort. After <a href="https://viz.bible/interactive-bible-genealogies-gallery/">Interactive Bible Genealogies</a> and <a href="https://viz.bible/who-was-alive-in-jesus-day-gallery/">Who Was Alive in Jesus’ Day?</a>.',
};

const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v));
  if (text != null) n.textContent = text;
  return n;
};

/* Five chronological eras with scales tuned to their lifespan magnitudes. */
const ERAS = [
  {id: "primeval", label: "Primeval", sub: "Creation to Terah", maxAnchor: -2100, minY: -4050, maxY: -1800, step: 500, estSpan: 240},
  {id: "patriarchs", label: "Patriarchs", sub: "Abraham to Ephraim", maxAnchor: -1600, minY: -2010, maxY: -1560, step: 100, estSpan: 85},
  {id: "exodus", label: "Exodus & Judges", sub: "Aaron to Samson", maxAnchor: -1090, minY: -1590, maxY: -1040, step: 100, estSpan: 75},
  {id: "kings", label: "Kingdoms", sub: "David to the Exile", maxAnchor: -500, minY: -1100, maxY: -575, step: 100, estSpan: 55},
  {id: "nt", label: "New Testament", sub: "John the Baptist & Jesus", maxAnchor: 9999, minY: -10, maxY: 36, step: 10, estSpan: 34},
];

/* Notable figures Ben writes about, for quick jumps in the family tree. */
const FEATURED = [58, 994, 682, 2108, 905]; // Abraham, David, Jacob (Israel), Moses, Jesus Christ

const STYLE = `
.pp-bar{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin:0 0 16px;font:400 .875rem var(--ui);color:var(--ink-strong)}
.pp-search{position:relative;flex:1 1 240px;max-width:380px;min-width:0}
.pp-search-box{display:flex;align-items:center;border:1px solid var(--rule);border-radius:8px;background:var(--leaf);min-height:44px;padding:0 6px 0 12px;gap:4px}
.pp-search-box:focus-within{outline:2px solid var(--focus);outline-offset:1px}
.pp-search input{flex:1;min-width:0;border:0;background:none;color:var(--ink-strong);font:400 .9375rem var(--ui);padding:8px 0;outline:none}
.pp-search input::placeholder{color:var(--muted)}
.pp-clear{appearance:none;border:0;background:none;color:var(--muted);cursor:pointer;min-width:36px;min-height:36px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:1.125rem;line-height:1}
.pp-clear:hover{background:var(--wash);color:var(--ink-strong)}
.pp-results{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:25;max-height:320px;overflow:auto;margin:0;padding:4px;list-style:none;
  background:var(--leaf);border:1px solid var(--rule-strong);border-radius:10px;box-shadow:var(--shadow-float)}
.pp-results li{margin:0}
.pp-results .pp-res-div{padding:8px 10px 4px;font:400 .75rem var(--mono);color:var(--muted);border-top:1px solid var(--rule-soft);margin-top:4px}
.pp-results button{display:flex;flex-direction:column;width:100%;text-align:start;border:0;background:none;cursor:pointer;padding:8px 10px;min-height:44px;border-radius:6px;gap:2px}
.pp-results button .nm{font:500 .9375rem/1.3 var(--ui);color:var(--ink-strong)}
.pp-results button .sb{font:400 .75rem/1.35 var(--mono);color:var(--muted)}
.pp-results button[aria-selected="true"],.pp-results button:hover{background:var(--sel-row)}
.pp-results .pp-empty{padding:12px 10px;font:400 .875rem var(--ui);color:var(--muted)}

.pp-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,370px);gap:24px 32px;align-items:start}
.pp-main{min-width:0}
.pp-side{min-width:0;position:sticky;top:calc(var(--bar) + 16px)}

/* Era chips */
.pp-eras{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.pp-chip{appearance:none;border:1px solid var(--rule);background:var(--leaf);color:var(--ink-strong);border-radius:999px;cursor:pointer;
  min-height:36px;padding:4px 12px;font:500 .8125rem/1.2 var(--ui);display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.pp-chip span{font:400 .75rem var(--mono);color:var(--muted)}
.pp-chip[aria-pressed="true"]{border-color:var(--rubric);background:var(--sel-row);color:var(--rubric)}
.pp-chip[aria-pressed="true"] span{color:var(--rubric)}
.pp-note-banner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px;padding:10px 14px;margin:0 0 12px;
  border:1px solid var(--rule);border-radius:8px;background:var(--leaf);font:400 .875rem/1.45 var(--ui);color:var(--ink)}
.pp-link-btn{appearance:none;border:1px solid var(--rule-strong);background:var(--bg);color:var(--ink-strong);border-radius:7px;cursor:pointer;
  min-height:36px;padding:4px 12px;font:500 .8125rem var(--ui);white-space:nowrap}
.pp-link-btn:hover{background:var(--wash)}

/* Lifespan chart */
.pp-life-wrap{background:var(--leaf);border:1px solid var(--rule);border-radius:10px;padding:10px 12px 14px;overflow:hidden}
.pp-life-svg{display:block;width:100%;height:auto;outline:none}
.pp-life-svg:focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:6px}
.pp-life-svg .era-title{font:600 13px var(--ui);fill:var(--ink-strong)}
.pp-life-svg .era-range{font:400 12px var(--mono);fill:var(--muted)}
.pp-life-svg .axis-lbl{font:400 12px var(--mono);fill:var(--muted)}
.pp-life-svg .grid{stroke:var(--rule-soft);stroke-width:1}
.pp-life-svg .axis-line{stroke:var(--rule);stroke-width:1}
.pp-life-svg .row-bg{fill:transparent;cursor:pointer}
.pp-life-svg .row.is-hov .row-bg{fill:var(--hover-row)}
.pp-life-svg .row.is-sel .row-bg{fill:var(--sel-row)}
.pp-life-svg .row-lbl{font:400 12.5px var(--ui);fill:var(--ink-strong);cursor:pointer}
.pp-life-svg .row.is-sel .row-lbl{font-weight:600;fill:var(--rubric)}
.pp-life-svg .bar-span{fill:color-mix(in oklch,var(--second) 26%,var(--leaf));stroke:var(--second);stroke-width:1.25;cursor:pointer}
.pp-life-svg .bar-span.is-other{fill:var(--band-1);stroke:var(--rule-strong)}
.pp-life-svg .row.is-hov .bar-span{stroke:var(--ink-strong);stroke-width:1.5}
.pp-life-svg .row.is-sel .bar-span{fill:color-mix(in oklch,var(--rubric) 24%,var(--leaf));stroke:var(--rubric);stroke-width:2}
.pp-life-svg .bar-est{fill:color-mix(in oklch,var(--second) 12%,var(--leaf));stroke:var(--second);stroke-width:1.25;stroke-dasharray:4 3;cursor:pointer}
.pp-life-svg .bar-est.is-other{fill:var(--band-1);stroke:var(--rule-strong)}
.pp-life-svg .row.is-sel .bar-est{fill:color-mix(in oklch,var(--rubric) 14%,var(--leaf));stroke:var(--rubric);stroke-width:1.75}
.pp-life-svg .bar-pt{fill:var(--second);stroke:var(--leaf);stroke-width:1.25;pointer-events:none}
.pp-life-svg .bar-pt.is-other{fill:var(--muted)}
.pp-life-svg .row.is-sel .bar-pt{fill:var(--rubric)}
.pp-life-svg .ch-tick{stroke:var(--ink-strong);stroke-width:1.4;stroke-opacity:.72;pointer-events:none}
.pp-life-svg .row.is-sel .ch-tick{stroke:var(--rubric);stroke-opacity:.95}
.pp-life-svg .ben-dot{fill:var(--mark);pointer-events:none}

/* Family tree */
.pp-tree-head{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;margin:0 0 10px}
.pp-jumps{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.pp-zoom{display:inline-flex;border:1px solid var(--rule);border-radius:8px;background:var(--leaf);overflow:hidden}
.pp-zoom button{appearance:none;border:0;border-left:1px solid var(--rule-soft);background:none;color:var(--ink-strong);cursor:pointer;
  min-width:44px;min-height:44px;padding:0 10px;font:500 .875rem var(--mono)}
.pp-zoom button:first-child{border-left:0}
.pp-zoom button:hover{background:var(--wash)}
.pp-tree-wrap{position:relative;height:540px;background:var(--leaf);border:1px solid var(--rule);border-radius:10px;overflow:hidden;touch-action:none;user-select:none;cursor:grab}
.pp-tree-wrap.is-drag{cursor:grabbing}
.pp-tree-svg{display:block;width:100%;height:100%}
.pp-tree-svg .edge{fill:none;stroke:var(--rule-strong);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.pp-tree-svg .edge-main{stroke:var(--second);stroke-width:1.75}
.pp-tree-svg .edge-spouse{fill:none;stroke:var(--second);stroke-width:1.5;stroke-dasharray:5 3}
.pp-tree-svg .tier-lbl{font:400 12px var(--mono);fill:var(--muted)}
.pp-tree-svg .node{cursor:pointer;outline:none}
.pp-tree-svg .node rect{fill:var(--bg);stroke:var(--rule-strong);stroke-width:1.25;rx:8}
.pp-tree-svg .node:hover rect,.pp-tree-svg .node:focus-visible rect{stroke:var(--ink-strong);stroke-width:2}
.pp-tree-svg .node.is-focus rect{fill:var(--sel-row);stroke:var(--rubric);stroke-width:2.25}
.pp-tree-svg .node .n-name{font:500 13px var(--ui);fill:var(--ink-strong)}
.pp-tree-svg .node.is-focus .n-name{font-weight:600;fill:var(--rubric)}
.pp-tree-svg .node .n-sub{font:400 12px var(--mono);fill:var(--muted)}
.pp-tree-svg .node .n-ben{fill:var(--mark)}
.pp-tree-svg .node-more rect{fill:var(--leaf);stroke:var(--rule-strong);stroke-width:1.25;stroke-dasharray:4 3;rx:8}
.pp-tree-svg .node-more:hover rect,.pp-tree-svg .node-more:focus-visible rect{stroke:var(--ink-strong);fill:var(--hover-row)}
.pp-tree-svg .node-more text{font:500 12.5px var(--ui);fill:var(--ink-strong)}
.pp-tree-empty{font:400 13px var(--ui);fill:var(--muted)}
.pp-zoom-badge{position:absolute;right:10px;bottom:10px;padding:3px 8px;border-radius:6px;background:color-mix(in oklch,var(--bg) 88%,transparent);
  border:1px solid var(--rule-soft);font:400 .75rem var(--mono);color:var(--muted);pointer-events:none}

/* Legend */
.pp-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin:10px 0 0;font:400 .8125rem var(--ui);color:var(--muted)}
.pp-legend span{display:inline-flex;align-items:center;gap:6px}
.pp-leg-bar{display:inline-block;width:22px;height:10px;border-radius:3px;background:color-mix(in oklch,var(--second) 26%,var(--leaf));border:1.25px solid var(--second)}
.pp-leg-est{display:inline-block;width:22px;height:10px;border-radius:3px;background:color-mix(in oklch,var(--second) 12%,var(--leaf));border:1.25px dashed var(--second)}
.pp-leg-tick{display:inline-block;width:2px;height:12px;background:var(--ink-strong);opacity:.75}
.pp-leg-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--mark)}

/* Selection panel extras */
.pp-sel-act{margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px}
.pp-fam-grp{margin:8px 0 0}
.pp-fam-lbl{font:400 .75rem var(--mono);color:var(--muted);margin:0 0 4px}
.pp-pills{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.pp-pill{appearance:none;border:1px solid var(--rule);background:var(--bg);color:var(--ink-strong);border-radius:7px;cursor:pointer;
  min-height:36px;padding:4px 10px;font:400 .8125rem/1.25 var(--ui);display:inline-flex;align-items:center;gap:6px;text-align:start}
.pp-pill:hover{background:var(--hover-row);border-color:var(--rule-strong)}
.pp-pill i{width:7px;height:7px;border-radius:50%;background:var(--mark);flex:none}
.pp-chaps{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0;padding:0;list-style:none}
.pp-chaps a{display:inline-flex;align-items:center;min-height:34px;padding:2px 9px;border:1px solid var(--rule-soft);border-radius:6px;
  background:var(--bg);font:400 .8125rem var(--mono);color:var(--ink-strong);text-decoration:none}
.pp-chaps a:hover{border-color:var(--rule-strong);background:var(--hover-row)}
.pp-chaps .more{display:inline-flex;align-items:center;min-height:34px;padding:0 4px;font:400 .8125rem var(--mono);color:var(--muted)}

/* List view */
.pp-lv-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px 32px;align-items:start}
.pp-lv-grid h3{font:600 1rem var(--read);margin:8px 0 6px;color:var(--ink-strong)}
.pp-lv-tree,.pp-lv-tree ul{list-style:none;margin:0;padding:0}
.pp-lv-tree ul{padding-left:18px;border-left:1px solid var(--rule-soft);margin-left:8px}
.pp-lv-tree li{margin:2px 0}
.pp-lv-rel{font:400 .75rem var(--mono);color:var(--muted);margin-right:6px}
.pp-lv-btn{appearance:none;border:0;background:none;cursor:pointer;min-height:44px;padding:6px 6px;border-radius:6px;text-align:start;
  font:400 .9375rem/1.35 var(--ui);color:var(--ink-strong);display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px}
.pp-lv-btn .m{font:400 .8125rem var(--mono);color:var(--muted)}
.pp-lv-btn:hover{background:var(--hover-row)}
.pp-lv-era{margin:12px 0 4px;font:500 .8125rem var(--mono);color:var(--muted)}
.pp-lv-rows{list-style:none;margin:0;padding:0}
.pp-lv-rows button{display:flex;width:100%;gap:10px;align-items:baseline;border:0;border-top:1px solid var(--rule-soft);background:none;cursor:pointer;
  min-height:44px;padding:6px 4px;text-align:start;font:400 .9375rem var(--ui);color:var(--ink-strong)}
.pp-lv-rows button span{margin-left:auto;font:400 .8125rem var(--mono);color:var(--muted);white-space:nowrap}
.pp-lv-rows button:hover{background:var(--hover-row)}

@media (hover:hover) and (pointer:fine){
  .pp-chip:hover{background:var(--wash)}
}
@media (max-width:1040px){
  .pp-layout{grid-template-columns:minmax(0,1fr)}
  .pp-side{position:static}
  .pp-lv-grid{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:640px){
  .pp-search{flex:1 1 100%;max-width:none}
  .pp-tree-wrap{height:430px}
}
`;

let ro = null, raf = 0;

function fmtYear(y) {
  if (y == null) return "";
  if (y < 0) return `${Math.abs(y)} BC`;
  if (y === 0) return "1 BC";
  return `AD ${y}`;
}

function fmtSpan(p) {
  if (p.birth != null && p.death != null) {
    const yrs = p.death - p.birth;
    if (p.birth < 0 && p.death < 0) return `${Math.abs(p.birth)}–${Math.abs(p.death)} BC (${yrs} yrs)`;
    return `${fmtYear(p.birth)}–${fmtYear(p.death)} (${yrs} yrs)`;
  }
  if (p.birth != null) return `b. ${fmtYear(p.birth)}`;
  if (p.death != null) return `d. ${fmtYear(p.death)}`;
  return "dates unrecorded";
}

function fmtShortSpan(p) {
  if (p.birth != null && p.death != null) {
    if (p.birth < 0 && p.death < 0) return `${Math.abs(p.birth)}–${Math.abs(p.death)} BC`;
    return `${fmtYear(p.birth)}–${fmtYear(p.death)}`;
  }
  if (p.birth != null) return `b. ${fmtYear(p.birth)}`;
  if (p.death != null) return `d. ${fmtYear(p.death)}`;
  return "";
}

function clip(str, max) {
  return str.length > max ? str.slice(0, max - 1).trimEnd() + "…" : str;
}

function eraFor(p) {
  const a = p.birth ?? p.death;
  return ERAS.find(e => a <= e.maxAnchor) || ERAS[ERAS.length - 1];
}

export async function mount(container, ctx) {
  const {el, fmt, selection, listView, siteHref} = ctx.ui;
  const [peopleData, links, _articles, booksData, chDatesData] = await Promise.all([
    ctx.load("people"),
    ctx.load("ben-links"),
    ctx.load("articles"),
    ctx.load("books"),
    ctx.load("chapter-dates").catch(() => null),
  ]);
  if (ctx.signal.aborted) return;

  /* ——— chapter lookup 0..1188 → {osis, book, slug, ch, medianYear, minYear, maxYear} ——— */
  const chapters = [];
  const chDates = chDatesData?.chapters || [];
  booksData.rows.forEach(([osis, book, slug, _g, _t, count]) => {
    for (let c = 1; c <= count; c++) {
      const idx = chapters.length;
      const cd = chDates[idx];
      chapters.push({osis, book, slug, ch: c, med: cd ? cd[2] : null, min: cd ? cd[3] : null, max: cd ? cd[5] : null});
    }
  });
  const chLabel = g => { const c = chapters[g]; return c ? `${c.osis} ${c.ch}` : `Ch ${g}`; };
  const chHref = g => { const c = chapters[g]; return c ? siteHref(`#b/${c.slug}/${c.ch}`) : "#"; };

  /* ——— normalize people & build bidirectional safety indexes ——— */
  const artSlugs = links.articles;
  const benByPerson = links.people;
  const byId = new Map();
  const nameCounts = new Map();
  const allPeople = peopleData.rows.map(([id, name, gender, birth, death, father, mother, children, spouses, chs]) => {
    const artIdx = benByPerson[String(id)] || [];
    const baseName = name.replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
    nameCounts.set(baseName, (nameCounts.get(baseName) || 0) + 1);
    const p = {
      id, name, lower: name.toLowerCase(), baseName, gender, birth, death,
      father, mother,
      children: [...children],
      spouses: [...spouses],
      chapters: chs,
      artIdx,
      slugs: artIdx.map(i => artSlugs[i]),
      benCount: artIdx.length,
      dated: birth != null || death != null,
    };
    byId.set(id, p);
    return p;
  });

  /* Ensure symmetry for the 1 asymmetric spouse/child edge in upstream data */
  for (const p of allPeople) {
    for (const sid of p.spouses) {
      const sp = byId.get(sid);
      if (sp && !sp.spouses.includes(p.id)) sp.spouses.push(p.id);
    }
    for (const pid of [p.father, p.mother]) {
      const par = byId.get(pid);
      if (par && !par.children.includes(p.id)) par.children.push(p.id);
    }
  }

  /* Sort relatives by prominence: Ben articles desc, dated first, chapter count desc, name */
  const relRank = (a, b) =>
    (b.benCount - a.benCount) || (Number(b.dated) - Number(a.dated)) || (b.chapters.length - a.chapters.length) || a.name.localeCompare(b.name);
  for (const p of allPeople) {
    p.spouses = p.spouses.filter(id => byId.has(id)).sort((x, y) => relRank(byId.get(x), byId.get(y)));
    p.children = p.children.filter(id => byId.has(id)).sort((x, y) => relRank(byId.get(x), byId.get(y)));
  }

  const benTotal = allPeople.filter(p => p.benCount > 0).length;
  const datedAll = allPeople
    .filter(p => p.dated)
    .sort((a, b) => ((a.birth ?? a.death) - (b.birth ?? b.death)) || ((a.death ?? 9999) - (b.death ?? 9999)) || a.name.localeCompare(b.name));

  function disambig(p) {
    const parts = [];
    const yrs = fmtShortSpan(p);
    if (yrs) parts.push(yrs);
    if (p.father && byId.has(p.father) && !p.name.includes("(")) {
      const f = byId.get(p.father);
      if (f.name !== "God") parts.push(`${p.gender === "F" ? "dau." : "son"} of ${f.name.replace(/\s*\([^)]*\)$/, "")}`);
    }
    if (p.chapters.length) {
      const first = chLabel(p.chapters[0]);
      parts.push(p.chapters.length === 1 ? first : `${first} · ${p.chapters.length} ch.`);
    }
    if (p.benCount) parts.push(`${p.benCount} Ben ${p.benCount === 1 ? "art." : "arts."}`);
    return parts.join(" · ");
  }

  function siblingsOf(p) {
    const s = new Set();
    for (const pid of [p.father, p.mother]) {
      const par = byId.get(pid);
      if (par) for (const cid of par.children) if (cid !== p.id) s.add(cid);
    }
    return [...s].sort((x, y) => relRank(byId.get(x), byId.get(y)));
  }

  /* ——— state ——— */
  let view = "lifespans"; // "lifespans" | "tree"
  let benOnly = true;
  let eraFilter = "all";
  let selectedId = 58; // Abraham (45 Ben articles, rich 5-gen tree, dated Patriarch)
  let hoveredId = null;
  let historyStack = [];
  let expandedGroups = new Set(); // expanded "+N more" branches in the current tree
  let showAllChildrenInSel = false;
  let treeCam = {x: 0, y: 0, s: 1};
  let treeBounds = {minX: 0, maxX: 600, minY: 0, maxY: 400, focusX: 300, focusY: 200};
  let currentPlotted = [];

  /* ——— DOM skeleton ——— */
  container.append(el("style", {text: STYLE}));

  const viewSeg = el("div", {class: "cool-seg", role: "group", "aria-label": "People view"},
    el("button", {type: "button", "data-view": "lifespans", "aria-pressed": "true", text: "Who lived when"}),
    el("button", {type: "button", "data-view": "tree", "aria-pressed": "false", text: "Family tree"}),
  );

  /* Search combobox */
  const searchId = "pp-search-input";
  const listId = "pp-search-list";
  const searchInput = el("input", {
    id: searchId, type: "search", autocomplete: "off", spellcheck: "false",
    role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": listId,
    "aria-label": "Search Bible people by name",
    placeholder: `Search ${fmt(benTotal)} people (e.g. David, John, Mary)…`,
  });
  const clearBtn = el("button", {type: "button", class: "pp-clear", "aria-label": "Clear search", hidden: true, text: "×"});
  const resultsUl = el("ul", {id: listId, class: "pp-results", role: "listbox", hidden: true});
  const searchWrap = el("div", {class: "pp-search"},
    el("div", {class: "pp-search-box"}, searchInput, clearBtn),
    resultsUl,
  );

  const benCheck = el("input", {type: "checkbox", checked: true});
  const benLabel = el("label", {class: "cool-check"}, benCheck, `People Ben’s articles touch (${fmt(benTotal)})`);
  const topBar = el("div", {class: "pp-bar"}, viewSeg, searchWrap, benLabel);

  /* Main view hosts */
  const lifePanel = el("div", {class: "pp-life-panel"});
  const eraBar = el("div", {class: "pp-eras", role: "group", "aria-label": "Filter by era"});
  const undatedNote = el("div", {class: "pp-note-banner", hidden: true});
  const lifeWrap = el("div", {class: "pp-life-wrap"});
  const lifeSvg = svgEl("svg", {
    class: "pp-life-svg", tabindex: "0", role: "application",
    "aria-label": "Lifespan bars by era. Use Up and Down arrow keys to move between people, Page Up and Page Down to jump eras. Use the list view below for the full table.",
  });
  lifeWrap.append(lifeSvg);
  const lifeLegend = el("div", {class: "pp-legend", "aria-hidden": "true"},
    el("span", {}, el("i", {class: "pp-leg-bar"}), "Birth & death years"),
    el("span", {}, el("i", {class: "pp-leg-est"}), "Only birth or death recorded"),
    el("span", {}, el("i", {class: "pp-leg-tick"}), "Chapters in their lifetime"),
    el("span", {id: "pp-leg-ben", hidden: true}, el("i", {class: "pp-leg-dot"}), "Touched by Ben’s articles"),
  );
  lifePanel.append(eraBar, undatedNote, lifeWrap, lifeLegend);

  const treePanel = el("div", {class: "pp-tree-panel", hidden: true});
  const jumpBar = el("div", {class: "pp-jumps", role: "group", "aria-label": "Jump to a person’s family tree"});
  const zoomOutBtn = el("button", {type: "button", "aria-label": "Zoom out", text: "−"});
  const zoomInBtn = el("button", {type: "button", "aria-label": "Zoom in", text: "+"});
  const zoomFitBtn = el("button", {type: "button", "aria-label": "Fit family tree to view", text: "Fit"});
  const zoomResetBtn = el("button", {type: "button", "aria-label": "Center on selected person", text: "Center"});
  const zoomBar = el("div", {class: "pp-zoom"}, zoomOutBtn, zoomInBtn, zoomFitBtn, zoomResetBtn);
  const treeHead = el("div", {class: "pp-tree-head"}, jumpBar, zoomBar);
  const treeWrap = el("div", {class: "pp-tree-wrap"});
  const treeSvg = svgEl("svg", {class: "pp-tree-svg", role: "img", "aria-label": "Family tree around selected person"});
  const treeStage = svgEl("g", {class: "pp-tree-stage"});
  treeSvg.append(treeStage);
  const zoomBadge = el("span", {class: "pp-zoom-badge", "aria-hidden": "true", text: "100%"});
  treeWrap.append(treeSvg, zoomBadge);
  const treeLegend = el("div", {class: "pp-legend", "aria-hidden": "true"},
    el("span", {}, el("i", {class: "pp-leg-dot"}), "Touched by Ben’s articles"),
    el("span", {text: "Click any relative to recenter · drag to pan · use + / − / Fit to zoom"}),
  );
  treePanel.append(treeHead, treeWrap, treeLegend);

  const readout = el("p", {class: "cool-readout", "aria-live": "polite"});
  const mainCol = el("div", {class: "pp-main"}, lifePanel, treePanel, readout);
  const sel = selection("Select a person to see their family links, chapters and Ben’s articles.");
  const sideCol = el("div", {class: "pp-side"}, sel.root);
  const layout = el("div", {class: "pp-layout"}, mainCol, sideCol);

  const lv = listView("List view: family tree & dated lifespans");
  container.append(topBar, layout, lv.root);

  /* ——— search logic ——— */
  let searchMatches = [];
  let searchActive = -1;

  function findMatches(raw) {
    const q = raw.trim().toLowerCase();
    if (!q) return {primary: [], extra: []};
    const score = p => {
      const i = p.lower.indexOf(q);
      if (i < 0) return -1;
      let s = i === 0 ? 300 : (/\b/.test(p.lower[i - 1] || " ") || /[\s(]/.test(p.lower[i - 1]) ? 200 : 100);
      if (p.lower === q || p.baseName === q) s += 150;
      if (p.benCount > 0) s += 40 + Math.min(30, p.benCount);
      if (p.dated) s += 15;
      s += Math.min(20, p.chapters.length / 10);
      return s;
    };
    const primary = [], extra = [];
    for (const p of allPeople) {
      const sc = score(p);
      if (sc < 0) continue;
      if (!benOnly || p.benCount > 0) primary.push([sc, p]);
      else extra.push([sc, p]);
    }
    primary.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name));
    extra.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name));
    return {primary: primary.slice(0, 14).map(x => x[1]), extra: extra.slice(0, 8).map(x => x[1]), extraTotal: extra.length};
  }

  function closeResults() {
    resultsUl.hidden = true;
    searchInput.setAttribute("aria-expanded", "false");
    searchInput.removeAttribute("aria-activedescendant");
    searchActive = -1;
  }

  function renderResults() {
    const q = searchInput.value;
    clearBtn.hidden = !q;
    if (!q.trim()) { closeResults(); return; }
    const {primary, extra, extraTotal} = findMatches(q);
    searchMatches = [...primary, ...extra];
    searchActive = searchMatches.length ? 0 : -1;
    resultsUl.replaceChildren();
    if (!searchMatches.length) {
      resultsUl.append(el("li", {class: "pp-empty", text: `No people matching “${q.trim()}”.`}));
    } else {
      const makeItem = (p, idx) => el("li", {role: "presentation"},
        el("button", {
          type: "button", role: "option", id: `pp-opt-${p.id}`,
          "aria-selected": String(idx === searchActive),
          onclick: () => { pickFromSearch(p.id); },
        },
          el("span", {class: "nm", text: p.name}),
          el("span", {class: "sb", text: disambig(p) || "No chapters recorded"}),
        ),
      );
      primary.forEach((p, i) => resultsUl.append(makeItem(p, i)));
      if (extra.length) {
        resultsUl.append(el("li", {class: "pp-res-div", role: "presentation", text: `Outside Ben’s articles (${extraTotal} more)`}));
        extra.forEach((p, i) => resultsUl.append(makeItem(p, primary.length + i)));
      }
    }
    resultsUl.hidden = false;
    searchInput.setAttribute("aria-expanded", "true");
    if (searchActive >= 0) searchInput.setAttribute("aria-activedescendant", `pp-opt-${searchMatches[searchActive].id}`);
  }

  function updateSearchHighlight() {
    resultsUl.querySelectorAll("[role=option]").forEach((btn, i) => {
      const on = i === searchActive;
      btn.setAttribute("aria-selected", String(on));
      if (on) {
        searchInput.setAttribute("aria-activedescendant", btn.id);
        btn.scrollIntoView({block: "nearest"});
      }
    });
  }

  function pickFromSearch(id) {
    const p = byId.get(id);
    if (!p) return;
    closeResults();
    searchInput.value = p.name;
    clearBtn.hidden = false;
    if (benOnly && p.benCount === 0 && p.dated && view === "lifespans") {
      benOnly = false;
      benCheck.checked = false;
      syncPlaceholder();
    }
    if (view === "lifespans" && p.dated && eraFilter !== "all" && eraFor(p).id !== eraFilter) {
      eraFilter = "all";
    }
    selectPerson(id, {pushHistory: view === "tree", scrollRow: true, fromSearch: true});
  }

  function syncPlaceholder() {
    searchInput.placeholder = `Search ${fmt(benOnly ? benTotal : allPeople.length)} people (e.g. David, John, Mary)…`;
  }

  searchInput.addEventListener("input", renderResults);
  searchInput.addEventListener("focus", () => { if (searchInput.value.trim()) renderResults(); });
  searchInput.addEventListener("keydown", e => {
    if (resultsUl.hidden) {
      if (e.key === "ArrowDown" && searchInput.value.trim()) { renderResults(); e.preventDefault(); }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (searchMatches.length) { searchActive = (searchActive + 1) % searchMatches.length; updateSearchHighlight(); }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (searchMatches.length) { searchActive = (searchActive - 1 + searchMatches.length) % searchMatches.length; updateSearchHighlight(); }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = searchMatches[searchActive >= 0 ? searchActive : 0];
      if (hit) pickFromSearch(hit.id);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      closeResults();
    }
  });
  clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    clearBtn.hidden = true;
    closeResults();
    searchInput.focus();
  });
  document.addEventListener("pointerdown", e => {
    if (!searchWrap.contains(e.target)) closeResults();
  }, {signal: ctx.signal});

  /* ——— View 1: Who lived when (Lifespan bars by era) ——— */
  function datedPool() {
    return benOnly ? datedAll.filter(p => p.benCount > 0) : datedAll;
  }

  function drawEraChips() {
    const pool = datedPool();
    const counts = new Map(ERAS.map(e => [e.id, 0]));
    for (const p of pool) {
      const e = eraFor(p);
      counts.set(e.id, counts.get(e.id) + 1);
    }
    const chip = (id, label, n) => el("button", {
      type: "button", class: "pp-chip", "data-era": id, "aria-pressed": String(eraFilter === id),
    }, label, el("span", {text: String(n)}));
    eraBar.replaceChildren(
      chip("all", "All eras", pool.length),
      ...ERAS.map(e => chip(e.id, e.label, counts.get(e.id))),
    );
  }

  function chapterTicksFor(p, lo, hi) {
    const yrs = [];
    for (const chIdx of p.chapters) {
      const c = chapters[chIdx];
      if (!c) continue;
      if (c.med != null && c.med >= lo && c.med <= hi) {
        yrs.push(c.med);
      } else if (c.min != null && c.max != null && !(c.max < lo || c.min > hi)) {
        yrs.push(Math.max(lo, Math.min(hi, c.med ?? ((c.min + c.max) / 2))));
      }
    }
    return yrs;
  }

  function drawLifespans() {
    if (view !== "lifespans") return;
    const W = lifeWrap.clientWidth - 24;
    if (W <= 40) return;

    const pSel = byId.get(selectedId);
    if (pSel && !pSel.dated) {
      undatedNote.hidden = false;
      undatedNote.replaceChildren(
        el("span", {text: `${pSel.name} has no birth or death year in Theographic, so they are not plotted on the lifespan axis.`}),
        el("button", {type: "button", class: "pp-link-btn", text: "Open in family tree →", onclick: () => setView("tree")}),
      );
    } else {
      undatedNote.hidden = true;
    }

    const pool = datedPool();
    const activeEras = eraFilter === "all" ? ERAS : ERAS.filter(e => e.id === eraFilter);
    const narrow = W < 520;
    const L = narrow ? 116 : 186;
    const R = narrow ? 12 : 18;
    const plotW = Math.max(120, W - L - R);
    const rowH = narrow ? 30 : 25;
    const barH = 12;
    const maxLblChars = narrow ? 14 : 25;

    lifeSvg.replaceChildren();
    currentPlotted = [];

    let y = 4;
    for (const era of activeEras) {
      const items = pool.filter(p => eraFor(p).id === era.id);
      if (!items.length) continue;

      /* Era header */
      y += 18;
      lifeSvg.append(svgEl("text", {class: "era-title", x: 2, y}, `${era.label} (${items.length})`));
      const rangeText = `${fmtYear(era.minY)} – ${fmtYear(era.maxY)}`;
      lifeSvg.append(svgEl("text", {class: "era-range", x: W - R, y, "text-anchor": "end"}, narrow ? rangeText : `${era.sub} · ${rangeText}`));
      y += 12;

      const axisY = y + 14;
      const rowsTop = axisY + 8;
      const rowsBot = rowsTop + items.length * rowH;
      const xOf = yr => L + ((yr - era.minY) / (era.maxY - era.minY)) * plotW;

      /* Axis ticks & vertical gridlines */
      const firstTick = Math.ceil(era.minY / era.step) * era.step;
      let lastTickX = -999;
      const minGap = narrow ? 64 : 74;
      for (let t = firstTick; t <= era.maxY; t += era.step) {
        const tx = xOf(t);
        if (tx < L - 2 || tx > L + plotW + 2) continue;
        lifeSvg.append(svgEl("line", {class: "grid", x1: tx, x2: tx, y1: axisY + 2, y2: rowsBot}));
        if (tx - lastTickX >= minGap && tx <= W - R - 18) {
          lifeSvg.append(svgEl("text", {class: "axis-lbl", x: tx, y: axisY - 2, "text-anchor": "middle"}, fmtYear(t)));
          lastTickX = tx;
        }
      }
      lifeSvg.append(svgEl("line", {class: "axis-line", x1: L, x2: L + plotW, y1: axisY + 2, y2: axisY + 2}));

      /* Person rows */
      items.forEach((p, idx) => {
        currentPlotted.push(p.id);
        const ry = rowsTop + idx * rowH;
        const cy = ry + rowH / 2;
        const g = svgEl("g", {
          class: `row${p.id === selectedId ? " is-sel" : ""}${p.id === hoveredId ? " is-hov" : ""}`,
          "data-pid": p.id,
        });
        g.append(svgEl("rect", {class: "row-bg", x: 0, y: ry, width: W, height: rowH, rx: 4}));

        if (!benOnly && p.benCount > 0) {
          g.append(svgEl("circle", {class: "ben-dot", cx: 6, cy, r: 3}));
        }
        const shortName = p.name.replace(/\s*\([^)]*\)$/, "");
        const lblX = (!benOnly && p.benCount > 0) ? 14 : 4;
        g.append(svgEl("text", {class: "row-lbl", x: lblX, y: cy + 4}, clip(shortName, maxLblChars)));

        const otherCls = p.benCount === 0 ? " is-other" : "";
        let lo, hi;
        if (p.birth != null && p.death != null) {
          lo = p.birth; hi = p.death;
          const x1 = xOf(lo), x2 = xOf(hi);
          const bw = Math.max(8, x2 - x1);
          g.append(svgEl("rect", {class: `bar-span${otherCls}`, x: x1, y: cy - barH / 2, width: bw, height: barH, rx: 3}));
        } else if (p.birth != null) {
          lo = p.birth; hi = Math.min(era.maxY - 2, p.birth + era.estSpan);
          const x1 = xOf(lo), x2 = Math.max(x1 + 14, xOf(hi));
          g.append(svgEl("rect", {class: `bar-est${otherCls}`, x: x1, y: cy - barH / 2, width: x2 - x1, height: barH, rx: 3}));
          g.append(svgEl("circle", {class: `bar-pt${otherCls}`, cx: x1, cy, r: 4}));
        } else {
          hi = p.death; lo = Math.max(era.minY + 2, p.death - era.estSpan);
          const x2 = xOf(hi), x1 = Math.min(x2 - 14, xOf(lo));
          g.append(svgEl("rect", {class: `bar-est${otherCls}`, x: x1, y: cy - barH / 2, width: x2 - x1, height: barH, rx: 3}));
          g.append(svgEl("circle", {class: `bar-pt${otherCls}`, cx: x2, cy, r: 4}));
        }

        /* Chapter tick marks along the bar */
        const ticks = chapterTicksFor(p, lo, hi).map(xOf).sort((a, b) => a - b);
        let prevX = -999;
        for (const tx of ticks) {
          if (tx - prevX < 2.6) continue;
          g.append(svgEl("line", {class: "ch-tick", x1: tx, x2: tx, y1: cy - barH / 2 + 1.5, y2: cy + barH / 2 - 1.5}));
          prevX = tx;
        }
        g.append(svgEl("title", {}, `${p.name} · ${fmtSpan(p)} · ${p.chapters.length} chapters · ${p.benCount} Ben articles`));
        lifeSvg.append(g);
      });

      y = rowsBot + 14;
    }

    lifeSvg.setAttribute("viewBox", `0 0 ${W} ${Math.max(120, y)}`);
  }

  function highlightLifeRows() {
    lifeSvg.querySelectorAll(".row").forEach(row => {
      const id = Number(row.dataset.pid);
      row.classList.toggle("is-sel", id === selectedId);
      row.classList.toggle("is-hov", id === hoveredId);
    });
  }

  lifeSvg.addEventListener("pointermove", e => {
    const row = e.target.closest(".row");
    const id = row ? Number(row.dataset.pid) : null;
    if (id === hoveredId) return;
    hoveredId = id;
    highlightLifeRows();
    updateReadout(id ?? selectedId);
  });
  lifeSvg.addEventListener("pointerleave", () => {
    if (hoveredId == null) return;
    hoveredId = null;
    highlightLifeRows();
    updateReadout(selectedId);
  });
  lifeSvg.addEventListener("click", e => {
    const row = e.target.closest(".row");
    if (!row) return;
    selectPerson(Number(row.dataset.pid));
  });
  lifeSvg.addEventListener("keydown", e => {
    if (!currentPlotted.length) return;
    const idx = currentPlotted.indexOf(selectedId);
    let nextIdx = -1;
    if (e.key === "ArrowDown") nextIdx = Math.min(currentPlotted.length - 1, idx < 0 ? 0 : idx + 1);
    else if (e.key === "ArrowUp") nextIdx = Math.max(0, idx < 0 ? 0 : idx - 1);
    else if (e.key === "PageDown") nextIdx = Math.min(currentPlotted.length - 1, (idx < 0 ? 0 : idx) + 8);
    else if (e.key === "PageUp") nextIdx = Math.max(0, (idx < 0 ? 0 : idx) - 8);
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = currentPlotted.length - 1;
    else return;
    e.preventDefault();
    selectPerson(currentPlotted[nextIdx], {scrollRow: true});
  });

  eraBar.addEventListener("click", e => {
    const btn = e.target.closest("[data-era]");
    if (!btn || btn.dataset.era === eraFilter) return;
    eraFilter = btn.dataset.era;
    drawEraChips();
    drawLifespans();
  });

  /* ——— View 2: Family tree (tidy 5-generation SVG with pan & zoom) ——— */
  const CARD_W = 148, CARD_H = 52, GAP_X = 18, TIER_DY = 104;

  function drawJumpBar() {
    const items = [];
    if (historyStack.length) {
      const prev = byId.get(historyStack[historyStack.length - 1]);
      if (prev) {
        items.push(el("button", {
          type: "button", class: "pp-chip",
          onclick: () => {
            const backId = historyStack.pop();
            if (backId != null) selectPerson(backId, {pushHistory: false});
          },
          text: `← ${prev.name.replace(/\s*\([^)]*\)$/, "")}`,
        }));
      }
    }
    for (const id of FEATURED) {
      const p = byId.get(id);
      if (!p) continue;
      items.push(el("button", {
        type: "button", class: "pp-chip", "aria-pressed": String(id === selectedId),
        onclick: () => selectPerson(id, {pushHistory: id !== selectedId}),
        text: p.name.replace(/\s*\([^)]*\)$/, ""),
      }));
    }
    jumpBar.replaceChildren(...items);
  }

  function buildTreeModel(focusId) {
    const focus = byId.get(focusId);
    if (!focus) return null;
    const placed = new Set([focusId]);

    /* Gen 0: focus + spouses */
    const rawSpouses = focus.spouses.filter(id => !placed.has(id));
    const maxSpouses = expandedGroups.has("spouses") ? rawSpouses.length : 5;
    const spouses = rawSpouses.slice(0, maxSpouses);
    const hiddenSpouses = rawSpouses.length - spouses.length;
    spouses.forEach(id => placed.add(id));

    /* Gen -1: parents */
    const parents = [focus.father, focus.mother].filter(id => id && byId.has(id) && !placed.has(id));
    parents.forEach(id => placed.add(id));

    /* Gen -2: grandparents */
    const grandparents = [];
    for (const pid of parents) {
      const par = byId.get(pid);
      const gps = [par.father, par.mother].filter(id => id && byId.has(id) && !placed.has(id));
      gps.forEach(id => placed.add(id));
      grandparents.push({parentId: pid, ids: gps});
    }

    /* Gen +1: children */
    const rawChildren = focus.children.filter(id => !placed.has(id));
    const maxChildren = expandedGroups.has("children") ? rawChildren.length : 8;
    const children = rawChildren.slice(0, maxChildren);
    const hiddenChildren = rawChildren.length - children.length;
    children.forEach(id => placed.add(id));

    /* Gen +2: grandchildren per displayed child */
    const gcByChild = new Map();
    for (const cid of children) {
      const ch = byId.get(cid);
      const rawGc = ch.children.filter(id => !placed.has(id));
      const key = `gc-${cid}`;
      const cap = expandedGroups.has(key) ? rawGc.length : 3;
      const shown = rawGc.slice(0, cap);
      shown.forEach(id => placed.add(id));
      gcByChild.set(cid, {ids: shown, hidden: rawGc.length - shown.length, key});
    }

    return {focus, spouses, hiddenSpouses, parents, grandparents, children, hiddenChildren, gcByChild};
  }

  function applyTreeTransform() {
    treeStage.setAttribute("transform", `translate(${treeCam.x.toFixed(1)} ${treeCam.y.toFixed(1)}) scale(${treeCam.s.toFixed(3)})`);
    zoomBadge.textContent = `${Math.round(treeCam.s * 100)}%`;
  }

  function centerTree({fit = false} = {}) {
    const vw = treeWrap.clientWidth || 700;
    const vh = treeWrap.clientHeight || 500;
    const bw = Math.max(1, treeBounds.maxX - treeBounds.minX);
    const bh = Math.max(1, treeBounds.maxY - treeBounds.minY);
    const pad = 32;
    const fitScale = Math.min((vw - pad * 2) / bw, (vh - pad * 2) / bh, 1.05);
    if (fit) {
      treeCam.s = Math.max(0.32, Math.min(1.15, fitScale));
      treeCam.x = (vw - bw * treeCam.s) / 2 - treeBounds.minX * treeCam.s;
      treeCam.y = (vh - bh * treeCam.s) / 2 - treeBounds.minY * treeCam.s;
    } else {
      /* Legible default: fit when compact, otherwise keep text readable (~0.84x+) centered on focus person */
      const minReadable = vw < 520 ? 0.76 : 0.84;
      treeCam.s = fitScale >= minReadable ? fitScale : minReadable;
      if (fitScale >= minReadable) {
        treeCam.x = (vw - bw * treeCam.s) / 2 - treeBounds.minX * treeCam.s;
      } else {
        treeCam.x = vw / 2 - treeBounds.focusX * treeCam.s;
      }
      treeCam.y = (vh - bh * treeCam.s) / 2 - treeBounds.minY * treeCam.s;
      if (bh * treeCam.s > vh - pad) {
        treeCam.y = vh * 0.48 - treeBounds.focusY * treeCam.s;
      }
    }
    applyTreeTransform();
  }

  function zoomBy(factor, cx, cy) {
    const vw = treeWrap.clientWidth || 700;
    const vh = treeWrap.clientHeight || 500;
    const px = cx ?? vw / 2, py = cy ?? vh / 2;
    const nextS = Math.max(0.28, Math.min(2.2, treeCam.s * factor));
    const ratio = nextS / treeCam.s;
    treeCam.x = px - (px - treeCam.x) * ratio;
    treeCam.y = py - (py - treeCam.y) * ratio;
    treeCam.s = nextS;
    applyTreeTransform();
  }

  function drawTree({recenter = true} = {}) {
    if (view !== "tree") return;
    const model = buildTreeModel(selectedId);
    if (!model) return;
    treeStage.replaceChildren();

    const pos = new Map(); // id -> {x, y} (center of card)
    const nodes = [];      // {id, x, y, role}
    const moreNodes = [];  // {key, label, x, y, parentX, parentY, kind}
    const edges = [];      // {d, cls}

    const Y_GP = -2 * TIER_DY;
    const Y_P  = -1 * TIER_DY;
    const Y_0  = 0;
    const Y_C  = 1 * TIER_DY;
    const Y_GC = 2 * TIER_DY;
    const STEP = CARD_W + GAP_X;

    /* 1. Order children center-outward by prominence so key figures (e.g. Isaac, Ishmael, Solomon) sit directly under focus */
    const orderedChildren = [];
    model.children.forEach((cid, i) => {
      if (i % 2 === 0) orderedChildren.push(cid);
      else orderedChildren.unshift(cid);
    });
    const childBlocks = orderedChildren.map(cid => {
      const gc = model.gcByChild.get(cid);
      const gcSlots = gc.ids.length + (gc.hidden > 0 ? 1 : 0);
      const w = Math.max(1, gcSlots) * STEP - GAP_X;
      return {cid, gc, gcSlots, w};
    });
    if (model.hiddenChildren > 0) {
      childBlocks.push({more: true, count: model.hiddenChildren, w: CARD_W});
    }
    const totalChildW = childBlocks.length
      ? childBlocks.reduce((s, b) => s + b.w, 0) + (childBlocks.length - 1) * GAP_X
      : 0;
    /* Align the most prominent child's center near x = 0 so the main lineage flows straight down from focus */
    let leadOffset = totalChildW / 2;
    if (model.children.length) {
      let acc = 0;
      for (const blk of childBlocks) {
        if (blk.cid === model.children[0]) { leadOffset = acc + blk.w / 2; break; }
        acc += blk.w + GAP_X;
      }
    }

    /* 2. Place Gen 0: Focus at x = 0, spouses neatly to the right */
    pos.set(model.focus.id, {x: 0, y: Y_0});
    nodes.push({id: model.focus.id, x: 0, y: Y_0, isFocus: true});
    model.spouses.forEach((sid, i) => {
      const sx = (i + 1) * STEP;
      pos.set(sid, {x: sx, y: Y_0});
      nodes.push({id: sid, x: sx, y: Y_0, isSpouse: true});
    });
    if (model.hiddenSpouses > 0) {
      const mx = (model.spouses.length + 1) * STEP;
      moreNodes.push({key: "spouses", label: `+${model.hiddenSpouses} spouses`, x: mx, y: Y_0, kind: "spouse"});
    }
    if (model.spouses.length || model.hiddenSpouses > 0) {
      const rightMost = (model.spouses.length + (model.hiddenSpouses > 0 ? 1 : 0)) * STEP;
      edges.push({d: `M ${CARD_W / 2} ${Y_0} H ${rightMost - CARD_W / 2}`, cls: "edge-spouse"});
    }

    /* 3. Place Gen -1 (Parents) & Gen -2 (Grandparents) centered above Focus */
    if (model.parents.length) {
      const pSpan = (model.parents.length - 1) * (STEP + 36);
      const pStart = -pSpan / 2;
      model.parents.forEach((pid, i) => {
        const px = pStart + i * (STEP + 36);
        pos.set(pid, {x: px, y: Y_P});
        nodes.push({id: pid, x: px, y: Y_P});
      });
      if (model.parents.length === 2) {
        const a = pos.get(model.parents[0]), b = pos.get(model.parents[1]);
        edges.push({d: `M ${a.x + CARD_W / 2} ${Y_P} H ${b.x - CARD_W / 2}`, cls: "edge-spouse"});
        edges.push({d: `M ${(a.x + b.x) / 2} ${Y_P} V ${Y_0 - CARD_H / 2}`, cls: "edge edge-main"});
      } else {
        const a = pos.get(model.parents[0]);
        edges.push({d: `M ${a.x} ${Y_P + CARD_H / 2} V ${Y_0 - CARD_H / 2}`, cls: "edge edge-main"});
      }

      /* Grandparents */
      const gpSlots = [];
      for (const grp of model.grandparents) {
        const parPos = pos.get(grp.parentId);
        grp.ids.forEach((gpid, j) => {
          const off = grp.ids.length === 2 ? (j === 0 ? -STEP * 0.52 : STEP * 0.52) : 0;
          gpSlots.push({gpid, parentId: grp.parentId, targetX: parPos.x + off});
        });
      }
      /* Resolve any horizontal collisions between maternal & paternal grandparents */
      gpSlots.sort((a, b) => a.targetX - b.targetX);
      for (let i = 1; i < gpSlots.length; i++) {
        const need = gpSlots[i - 1].targetX + STEP;
        if (gpSlots[i].targetX < need) gpSlots[i].targetX = need;
      }
      if (gpSlots.length) {
        const mid = (gpSlots[0].targetX + gpSlots[gpSlots.length - 1].targetX) / 2;
        for (const s of gpSlots) {
          const gx = s.targetX - mid;
          pos.set(s.gpid, {x: gx, y: Y_GP});
          nodes.push({id: s.gpid, x: gx, y: Y_GP});
          const pp = pos.get(s.parentId);
          const ym = (Y_GP + Y_P) / 2;
          edges.push({d: `M ${gx} ${Y_GP + CARD_H / 2} V ${ym} H ${pp.x} V ${Y_P - CARD_H / 2}`, cls: "edge"});
        }
      }
    }

    /* 4. Place Gen +1 (Children) & Gen +2 (Grandchildren) with lead child anchored under Focus */
    if (childBlocks.length) {
      let curX = -leadOffset;
      const ymC = (Y_0 + Y_C) / 2;
      const childTopXs = [];
      for (const blk of childBlocks) {
        const cx = curX + blk.w / 2;
        childTopXs.push(cx);
        if (blk.more) {
          moreNodes.push({key: "children", label: `+${blk.count} children`, x: cx, y: Y_C, kind: "child"});
        } else {
          pos.set(blk.cid, {x: cx, y: Y_C});
          nodes.push({id: blk.cid, x: cx, y: Y_C});
          /* Place grandchildren for this child */
          if (blk.gcSlots > 0) {
            const gSpan = blk.gcSlots * STEP - GAP_X;
            let gx = cx - gSpan / 2 + CARD_W / 2;
            const ymG = (Y_C + Y_GC) / 2;
            const gXs = [];
            for (const gcid of blk.gc.ids) {
              pos.set(gcid, {x: gx, y: Y_GC});
              nodes.push({id: gcid, x: gx, y: Y_GC});
              gXs.push(gx);
              edges.push({d: `M ${gx} ${ymG} V ${Y_GC - CARD_H / 2}`, cls: "edge"});
              gx += STEP;
            }
            if (blk.gc.hidden > 0) {
              moreNodes.push({key: blk.gc.key, label: `+${blk.gc.hidden} more`, x: gx, y: Y_GC, kind: "gc"});
              gXs.push(gx);
              edges.push({d: `M ${gx} ${ymG} V ${Y_GC - CARD_H / 2}`, cls: "edge"});
            }
            edges.push({d: `M ${cx} ${Y_C + CARD_H / 2} V ${ymG}`, cls: "edge"});
            if (gXs.length > 1) {
              edges.push({d: `M ${Math.min(...gXs)} ${ymG} H ${Math.max(...gXs)}`, cls: "edge"});
            }
          }
        }
        edges.push({d: `M ${cx} ${ymC} V ${Y_C - CARD_H / 2}`, cls: "edge edge-main"});
        curX += blk.w + GAP_X;
      }
      edges.push({d: `M 0 ${Y_0 + CARD_H / 2} V ${ymC}`, cls: "edge edge-main"});
      const minCX = Math.min(0, ...childTopXs), maxCX = Math.max(0, ...childTopXs);
      if (maxCX > minCX) edges.push({d: `M ${minCX} ${ymC} H ${maxCX}`, cls: "edge edge-main"});
    }

    /* Compute bounds & place subtle generational tier labels on the left */
    const allPts = [...nodes, ...moreNodes];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of allPts) {
      minX = Math.min(minX, n.x - CARD_W / 2);
      maxX = Math.max(maxX, n.x + CARD_W / 2);
      minY = Math.min(minY, n.y - CARD_H / 2);
      maxY = Math.max(maxY, n.y + CARD_H / 2);
    }
    const tierNames = [
      [Y_GP, "Grandparents"],
      [Y_P, "Parents"],
      [Y_0, model.spouses.length ? "Selected & Spouses" : "Selected"],
      [Y_C, "Children"],
      [Y_GC, "Grandchildren"],
    ];
    const usedYs = new Set(allPts.map(n => n.y));
    const tierX = minX - 18;
    const tierG = svgEl("g", {"aria-hidden": "true"});
    let hasTierLbl = false;
    for (const [ty, tlbl] of tierNames) {
      if (!usedYs.has(ty)) continue;
      hasTierLbl = true;
      tierG.append(svgEl("text", {class: "tier-lbl", x: tierX, y: ty + 4, "text-anchor": "end"}, tlbl));
    }
    if (hasTierLbl) minX -= 136;

    /* Draw edges, then nodes */
    const edgeG = svgEl("g", {"aria-hidden": "true"});
    edges.forEach(ed => edgeG.append(svgEl("path", {class: ed.cls, d: ed.d})));
    treeStage.append(tierG, edgeG);

    const nodeG = svgEl("g", {});
    for (const nd of nodes) {
      const p = byId.get(nd.id);
      const sub = fmtShortSpan(p) || (p.benCount ? `${p.benCount} Ben ${p.benCount === 1 ? "art." : "arts."}` : `${p.chapters.length} ch.`);
      const g = svgEl("g", {
        class: `node${nd.isFocus ? " is-focus" : ""}`,
        tabindex: "0", role: "button",
        "data-pid": p.id,
        "aria-label": `${p.name}, ${fmtSpan(p)}, ${p.benCount} of Ben’s articles${nd.isFocus ? ", selected" : ", click to recenter"}`,
        transform: `translate(${nd.x - CARD_W / 2} ${nd.y - CARD_H / 2})`,
      });
      g.append(svgEl("rect", {width: CARD_W, height: CARD_H}));
      if (p.benCount > 0) g.append(svgEl("circle", {class: "n-ben", cx: CARD_W - 11, cy: 11, r: 3.5}));
      g.append(svgEl("text", {class: "n-name", x: 11, y: 22}, clip(p.name.replace(/\s*\([^)]*\)$/, ""), 17)));
      g.append(svgEl("text", {class: "n-sub", x: 11, y: 40}, clip(sub, 19)));
      g.append(svgEl("title", {}, `${p.name} · ${fmtSpan(p)} · ${p.chapters.length} chapters · ${p.benCount} Ben articles`));
      nodeG.append(g);
    }

    for (const mn of moreNodes) {
      const g = svgEl("g", {
        class: "node node-more", tabindex: "0", role: "button",
        "data-expand": mn.key,
        "aria-label": `Show ${mn.label}`,
        transform: `translate(${mn.x - CARD_W / 2} ${mn.y - CARD_H / 2})`,
      });
      g.append(svgEl("rect", {width: CARD_W, height: CARD_H}));
      g.append(svgEl("text", {x: CARD_W / 2, y: CARD_H / 2 + 4, "text-anchor": "middle"}, mn.label));
      nodeG.append(g);
    }

    if (nodes.length === 1 && !moreNodes.length) {
      nodeG.append(svgEl("text", {class: "pp-tree-empty", x: 0, y: CARD_H / 2 + 34, "text-anchor": "middle"},
        `No parents, spouses or children recorded for ${model.focus.name}.`));
      maxY += 46;
    }

    treeStage.append(nodeG);
    treeBounds = {minX: minX - 16, maxX: maxX + 16, minY: minY - 16, maxY: maxY + 16, focusX: 0, focusY: Y_0};
    treeSvg.setAttribute("aria-label", `Family tree centered on ${model.focus.name}: ${model.parents.length} parents, ${model.spouses.length + model.hiddenSpouses} spouses, ${model.children.length + model.hiddenChildren} children.`);
    if (recenter) centerTree();
    else applyTreeTransform();
  }

  /* Pan & zoom interactions on treeWrap */
  let drag = null;
  let moved = false;
  treeWrap.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    drag = {id: e.pointerId, sx: e.clientX, sy: e.clientY, cx: treeCam.x, cy: treeCam.y};
    moved = false;
  });
  treeWrap.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!moved && Math.hypot(dx, dy) > 5) {
      moved = true;
      treeWrap.classList.add("is-drag");
      try { treeWrap.setPointerCapture(e.pointerId); } catch {}
    }
    if (moved) {
      treeCam.x = drag.cx + dx;
      treeCam.y = drag.cy + dy;
      applyTreeTransform();
    }
  });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (moved) { try { treeWrap.releasePointerCapture(drag.id); } catch {} }
    treeWrap.classList.remove("is-drag");
    drag = null;
  }
  treeWrap.addEventListener("pointerup", endDrag);
  treeWrap.addEventListener("pointercancel", endDrag);

  treeWrap.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = treeWrap.getBoundingClientRect();
    zoomBy(e.deltaY < 0 ? 1.15 : 0.87, e.clientX - r.left, e.clientY - r.top);
  }, {passive: false});

  function activateTreeNode(target) {
    const more = target.closest("[data-expand]");
    if (more) {
      expandedGroups.add(more.dataset.expand);
      drawTree({recenter: false});
      return;
    }
    const nd = target.closest("[data-pid]");
    if (!nd) return;
    const id = Number(nd.dataset.pid);
    if (id !== selectedId) {
      selectPerson(id, {pushHistory: true});
    } else {
      centerTree();
    }
  }

  treeSvg.addEventListener("click", e => {
    if (moved) { moved = false; return; }
    activateTreeNode(e.target);
  });
  treeSvg.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const nd = e.target.closest("[data-pid],[data-expand]");
    if (!nd) return;
    e.preventDefault();
    activateTreeNode(nd);
  });

  zoomInBtn.addEventListener("click", () => zoomBy(1.22));
  zoomOutBtn.addEventListener("click", () => zoomBy(0.82));
  zoomFitBtn.addEventListener("click", () => centerTree({fit: true}));
  zoomResetBtn.addEventListener("click", () => centerTree({fit: false}));

  /* ——— Selection panel & readout ——— */
  function updateReadout(id) {
    const p = byId.get(id);
    if (!p) { readout.textContent = ""; return; }
    readout.textContent = `${p.name} · ${fmtSpan(p)} · ${fmt(p.chapters.length)} ${p.chapters.length === 1 ? "chapter" : "chapters"} · Ben: ${p.benCount} ${p.benCount === 1 ? "article" : "articles"}`;
  }

  function personPill(id) {
    const p = byId.get(id);
    if (!p) return null;
    return el("li", {},
      el("button", {
        type: "button", class: "pp-pill",
        onclick: () => selectPerson(p.id, {pushHistory: view === "tree", scrollRow: true}),
      },
        p.benCount > 0 ? el("i", {"aria-hidden": "true"}) : null,
        p.name.replace(/\s*\([^)]*\)$/, ""),
      ),
    );
  }

  function renderSelection() {
    const p = byId.get(selectedId);
    if (!p) { sel.clear(); return; }

    const parents = [p.father, p.mother].filter(id => id && byId.has(id));
    const sibs = siblingsOf(p);
    const famCount = parents.length + p.spouses.length + p.children.length;

    const extras = [];
    /* Cross-view jump button */
    if (view === "lifespans") {
      extras.push(el("div", {class: "pp-sel-act"},
        el("button", {type: "button", class: "pp-link-btn", text: famCount ? "Explore family tree →" : "View in family tree →", onclick: () => setView("tree")}),
      ));
    } else if (p.dated) {
      extras.push(el("div", {class: "pp-sel-act"},
        el("button", {type: "button", class: "pp-link-btn", text: "Show on lifespan chart →", onclick: () => {
          if (benOnly && p.benCount === 0) { benOnly = false; benCheck.checked = false; syncPlaceholder(); }
          if (eraFilter !== "all" && eraFor(p).id !== eraFilter) eraFilter = "all";
          setView("lifespans");
        }}),
      ));
    }

    /* Family links */
    const famWrap = el("div", {});
    const addFamGroup = (label, ids, cap = 8, isChildren = false) => {
      if (!ids.length) return;
      const limit = (isChildren && showAllChildrenInSel) ? ids.length : cap;
      const ul = el("ul", {class: "pp-pills"}, ids.slice(0, limit).map(personPill));
      if (ids.length > limit) {
        ul.append(el("li", {}, el("button", {
          type: "button", class: "pp-pill",
          text: isChildren ? `Show all ${ids.length}` : `+${ids.length - limit} more`,
          onclick: () => {
            if (isChildren) { showAllChildrenInSel = true; renderSelection(); }
            else setView("tree");
          },
        })));
      }
      famWrap.append(el("div", {class: "pp-fam-grp"}, el("p", {class: "pp-fam-lbl", text: `${label} (${ids.length})`}), ul));
    };
    addFamGroup("PARENTS", parents, 4);
    addFamGroup("SPOUSES", p.spouses, 8);
    addFamGroup("CHILDREN", p.children, 8, true);
    addFamGroup("SIBLINGS", sibs, 6);
    if (famWrap.childNodes.length) {
      extras.push(el("div", {}, el("h4", {text: "FAMILY LINKS"}), famWrap));
    }

    /* Key chapters */
    if (p.chapters.length) {
      const chUl = el("ul", {class: "pp-chaps"}, p.chapters.slice(0, 8).map(g =>
        el("li", {}, el("a", {href: chHref(g), text: chLabel(g)})),
      ));
      if (p.chapters.length > 8) {
        chUl.append(el("li", {class: "more", text: `+${p.chapters.length - 8} more`}));
      }
      extras.push(el("div", {}, el("h4", {text: `CHAPTERS · ${fmt(p.chapters.length)}`}), chUl));
    }

    const metaParts = [
      p.dated ? `${fmtSpan(p)} (approx., Jones chronology)` : "Birth & death years unrecorded",
      `${fmt(p.chapters.length)} ${p.chapters.length === 1 ? "chapter" : "chapters"}`,
      `${p.benCount} of Ben’s ${p.benCount === 1 ? "articles" : "articles"}`,
    ];

    sel.set({
      title: p.name,
      meta: metaParts.join(" · "),
      extra: extras.length ? el("div", {}, ...extras) : null,
      slugs: p.slugs,
    });
  }

  /* ——— List-view equivalent (lazy rendered when opened) ——— */
  function renderListView() {
    if (!lv.root.open) return;
    const p = byId.get(selectedId);
    const pickBtn = (id, rel) => {
      const person = byId.get(id);
      if (!person) return null;
      return el("button", {
        type: "button", class: "pp-lv-btn",
        onclick: () => { selectPerson(id, {pushHistory: view === "tree", scrollRow: true}); sel.root.scrollIntoView({block: "nearest"}); },
      },
        rel ? el("span", {class: "pp-lv-rel", text: rel}) : null,
        person.name,
        el("span", {class: "m", text: fmtShortSpan(person) || `${person.chapters.length} ch.`}),
      );
    };

    /* Left column: nested list of the current family tree */
    const treeCol = el("div", {}, el("h3", {text: `Family tree around ${p.name}`}));
    const rootUl = el("ul", {class: "pp-lv-tree"});
    const parents = [p.father, p.mother].filter(id => id && byId.has(id));
    if (parents.length) {
      const pUl = el("ul", {});
      parents.forEach(pid => {
        const par = byId.get(pid);
        const gps = [par.father, par.mother].filter(id => id && byId.has(id));
        const li = el("li", {}, pickBtn(pid, pid === p.father ? "Father" : "Mother"));
        if (gps.length) {
          li.append(el("ul", {}, gps.map(g => el("li", {}, pickBtn(g, "Grandparent")))));
        }
        pUl.append(li);
      });
      rootUl.append(el("li", {}, el("span", {class: "pp-lv-rel", text: "Ancestors"}), pUl));
    }
    const selfLi = el("li", {}, pickBtn(p.id, "Selected"));
    if (p.spouses.length) {
      selfLi.append(el("ul", {}, p.spouses.map(sid => el("li", {}, pickBtn(sid, "Spouse")))));
    }
    if (p.children.length) {
      const cUl = el("ul", {});
      p.children.forEach(cid => {
        const ch = byId.get(cid);
        const li = el("li", {}, pickBtn(cid, "Child"));
        if (ch.children.length) {
          li.append(el("ul", {}, ch.children.slice(0, 12).map(gc => el("li", {}, pickBtn(gc, "Grandchild")))));
        }
        cUl.append(li);
      });
      selfLi.append(cUl);
    }
    rootUl.append(selfLi);
    treeCol.append(rootUl);

    /* Right column: dated people by era */
    const pool = datedPool();
    const eraCol = el("div", {}, el("h3", {text: `Dated lifespans (${pool.length})`}));
    for (const era of ERAS) {
      const items = pool.filter(x => eraFor(x).id === era.id);
      if (!items.length) continue;
      eraCol.append(
        el("p", {class: "pp-lv-era", text: `${era.label} · ${items.length}`}),
        el("ul", {class: "pp-lv-rows"}, items.map(x => el("li", {},
          el("button", {
            type: "button",
            onclick: () => { selectPerson(x.id, {scrollRow: true}); sel.root.scrollIntoView({block: "nearest"}); },
          }, x.name, el("span", {text: `${fmtShortSpan(x)} · ${x.benCount} art.`})),
        ))),
      );
    }
    lv.body.replaceChildren(el("div", {class: "pp-lv-grid"}, treeCol, eraCol));
  }
  lv.root.addEventListener("toggle", renderListView);

  /* ——— State transitions ——— */
  function selectPerson(id, {pushHistory = false, scrollRow = false, fromSearch = false} = {}) {
    if (!byId.has(id)) return;
    if (!fromSearch && searchInput.value) {
      searchInput.value = "";
      clearBtn.hidden = true;
      closeResults();
    }
    if (pushHistory && id !== selectedId) {
      historyStack.push(selectedId);
      if (historyStack.length > 20) historyStack.shift();
    }
    selectedId = id;
    showAllChildrenInSel = false;
    expandedGroups = new Set();
    const legBen = lifeLegend.querySelector("#pp-leg-ben");
    if (legBen) legBen.hidden = benOnly;
    updateReadout(id);
    renderSelection();
    if (view === "lifespans") {
      drawEraChips();
      drawLifespans();
      if (scrollRow) {
        const row = lifeSvg.querySelector(`.row[data-pid="${id}"]`);
        row?.scrollIntoView({block: "nearest"});
      }
    } else {
      drawJumpBar();
      drawTree({recenter: true});
    }
    renderListView();
  }

  function setView(next) {
    if (next === view) return;
    view = next;
    viewSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
    lifePanel.hidden = view !== "lifespans";
    treePanel.hidden = view !== "tree";
    renderSelection();
    if (view === "lifespans") {
      drawEraChips();
      drawLifespans();
    } else {
      drawJumpBar();
      drawTree({recenter: true});
    }
  }

  viewSeg.addEventListener("click", e => {
    const b = e.target.closest("[data-view]");
    if (b) setView(b.dataset.view);
  });

  benCheck.addEventListener("change", () => {
    benOnly = benCheck.checked;
    const legBen = lifeLegend.querySelector("#pp-leg-ben");
    if (legBen) legBen.hidden = benOnly;
    syncPlaceholder();
    if (!resultsUl.hidden) renderResults();
    if (view === "lifespans") {
      drawEraChips();
      drawLifespans();
    }
    renderListView();
  });

  /* ——— Resize observer (render on demand) ——— */
  ro = new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (view === "lifespans") drawLifespans();
      else centerTree({fit: false});
    });
  });
  ro.observe(mainCol);

  /* Initial render */
  drawEraChips();
  selectPerson(selectedId);
}

export function unmount() {
  ro?.disconnect();
  ro = null;
  cancelAnimationFrame(raf);
}
