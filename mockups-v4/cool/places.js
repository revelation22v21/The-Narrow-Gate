/* Places: dot map of Theographic Bible places with Natural Earth coastline outline and Ben's articles. */
export const meta = {
  title: "Places",
  shows: "The 1,272 Bible places with known coordinates from Theographic, sized by how many chapters mention them, with places Ben’s articles touch marked in a quiet accent.",
  leavesOut: "25 places with no known location (still searchable and listed below), modern political borders, terrain relief, and any external tile or map service.",
  credit: 'Places and verse links: <a href="https://github.com/robertrouse/theographic-bible-metadata">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0 (coordinates are best identifications; many are uncertain). Coastlines and lakes: <a href="https://www.naturalearthdata.com/">Natural Earth</a> (1:50m land, 1:10m lakes), public domain. Articles: B.J.E. (Ben) Van Noort.',
};

const DEG = Math.PI / 180;
const projY = lat => Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2)) / DEG;
const invY = my => (2 * Math.atan(Math.exp(my * DEG)) - Math.PI / 2) / DEG;

const REGION_ORDER = [
  "Israel & Judah",
  "Levant, Sinai & Aram",
  "Egypt & Nile",
  "Mesopotamia & Persia",
  "Asia Minor & Aegean",
  "Greece, Italy & Rome",
  "Wider ancient world",
  "Location unknown",
];

function classifyRegion(lat, lon) {
  if (lat == null || lon == null) return "Location unknown";
  if (lat >= 30.8 && lat <= 33.4 && lon >= 34.1 && lon <= 36.1) return "Israel & Judah";
  if (lat >= 28.0 && lat <= 37.2 && lon >= 32.5 && lon <= 39.0) return "Levant, Sinai & Aram";
  if (lat >= 21.0 && lat <= 32.0 && lon >= 25.0 && lon <= 34.5) return "Egypt & Nile";
  if (lat >= 29.0 && lat <= 38.5 && lon >= 39.0 && lon <= 53.0) return "Mesopotamia & Persia";
  if (lat >= 35.0 && lat <= 42.5 && lon >= 26.0 && lon <= 36.5) return "Asia Minor & Aegean";
  if (lat >= 35.0 && lat <= 44.0 && lon >= 10.0 && lon <= 26.0) return "Greece, Italy & Rome";
  return "Wider ancient world";
}

const PRESETS = [
  {id: "ne", label: "Near East", bounds: [22.0, 49.0, 25.5, 42.0]},
  {id: "levant", label: "Israel & Judah", bounds: [33.8, 36.4, 30.7, 33.5]},
  {id: "med", label: "Mediterranean", bounds: [10.0, 49.0, 24.5, 44.0]},
  {id: "all", label: "All", bounds: [-9.0, 79.0, 7.0, 48.0]},
];

const STYLE = `
.pl-controls{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin:0 0 14px;font:400 .875rem var(--ui);color:var(--ink-strong)}
.pl-search-wrap{position:relative;flex:1 1 220px;max-width:320px;min-width:0}
.pl-search-row{display:flex;align-items:center;gap:8px}
.pl-lbl{font:500 .875rem var(--ui);color:var(--muted);white-space:nowrap}
.pl-search-box{position:relative;flex:1 1 auto;min-width:0}
.pl-search-box input{width:100%;min-height:44px;padding:0 36px 0 12px;border:1px solid var(--rule);border-radius:8px;background:var(--leaf);color:var(--ink-strong);
  font:400 1rem var(--ui);appearance:none}
.pl-search-box input::placeholder{color:var(--muted)}
.pl-clear{position:absolute;right:0;top:0;width:44px;height:44px;border:0;background:none;color:var(--muted);cursor:pointer;display:flex;align-items:center;justify-content:center;border-radius:8px}
.pl-matches{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:15;margin:0;padding:4px 0;list-style:none;
  background:var(--leaf);border:1px solid var(--rule-strong);border-radius:8px;box-shadow:var(--shadow-float);max-height:290px;overflow:auto}
.pl-matches button{display:flex;width:100%;gap:10px;align-items:baseline;text-align:start;border:0;background:none;cursor:pointer;
  min-height:44px;padding:8px 12px;font:400 .9375rem var(--ui);color:var(--ink-strong)}
.pl-matches button[aria-selected="true"]{background:var(--sel-row)}
.pl-matches .pl-m-meta{margin-left:auto;font:400 .75rem var(--mono);color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}
.pl-matches .pl-m-ben{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--mark);flex:none;align-self:center}
.pl-matches .pl-m-empty{padding:10px 12px;font:400 .875rem var(--ui);color:var(--muted)}
.pl-field{display:inline-flex;align-items:center;gap:8px;min-height:44px}
.pl-field select{min-height:44px;padding:0 10px;border:1px solid var(--rule);border-radius:8px;background:var(--leaf);color:var(--ink-strong);font:400 .9375rem var(--ui);max-width:100%}
.pl-bar{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;margin:0 0 12px}
.pl-grid{display:grid;grid-template-columns:minmax(0,1.58fr) minmax(0,1fr);gap:24px 28px;align-items:start}
.pl-stage{position:relative;border:1px solid var(--rule);border-radius:10px;overflow:hidden;background:var(--leaf)}
.pl-canvas{display:block;width:100%;height:500px;touch-action:none;cursor:grab}
.pl-canvas.dragging{cursor:grabbing}
.pl-canvas.hovering{cursor:pointer}
.pl-canvas:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.pl-zoom{position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:4px;z-index:4}
.pl-zoom button{width:44px;height:44px;border:1px solid var(--rule);border-radius:8px;background:var(--leaf);color:var(--ink-strong);cursor:pointer;
  display:flex;align-items:center;justify-content:center;font:500 1.125rem/1 var(--ui);box-shadow:0 1px 3px rgb(0 0 0 / .08);transition:background-color .15s ease-out,transform .12s ease-out}
.pl-zoom button:active{transform:scale(.95)}
.pl-zoom-tag{position:absolute;bottom:10px;right:10px;padding:4px 9px;border-radius:6px;border:1px solid var(--rule);background:var(--leaf);
  font:400 .75rem/1.3 var(--mono);color:var(--muted);font-variant-numeric:tabular-nums;pointer-events:none}
.pl-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin:10px 0 0;font:400 .8125rem/1.5 var(--ui);color:var(--muted)}
.pl-legend .pl-lg{display:inline-flex;align-items:center;gap:6px}
.pl-legend .pl-dot{display:inline-block;border-radius:50%;flex:none}
.pl-legend .pl-dot-ben{width:10px;height:10px;background:var(--mark)}
.pl-legend .pl-dot-neu{width:9px;height:9px;background:var(--muted);opacity:.55}
.pl-legend .pl-dot-sm{width:6px;height:6px;border:1px solid var(--muted)}
.pl-legend .pl-dot-lg{width:14px;height:14px;border:1px solid var(--muted)}
.pl-ch-list{display:flex;flex-wrap:wrap;gap:6px;list-style:none;margin:6px 0 0;padding:0}
.pl-ch-list a{display:inline-flex;align-items:center;min-height:32px;padding:2px 8px;border:1px solid var(--rule);border-radius:6px;background:var(--bg);
  font:400 .8125rem var(--mono);color:var(--ink-strong);text-decoration:none}
.pl-more-btn{margin-top:8px;min-height:44px;padding:0 12px;border:1px solid var(--rule);border-radius:8px;background:none;cursor:pointer;
  font:500 .875rem var(--ui);color:var(--ink-strong)}
.pl-coloc{margin-top:14px;border-top:1px solid var(--rule-soft);padding-top:10px}
.pl-coloc summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font:500 .875rem var(--ui);color:var(--ink-strong)}
.pl-coloc-list{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0;padding:0;list-style:none}
.pl-coloc-list button{min-height:36px;padding:4px 10px;border:1px solid var(--rule);border-radius:6px;background:var(--bg);cursor:pointer;
  font:400 .8125rem var(--ui);color:var(--ink-strong);display:inline-flex;align-items:center;gap:6px}
.pl-coloc-list button .b{width:7px;height:7px;border-radius:50%;background:var(--mark)}
.pl-list-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px;margin:8px 0 12px}
.pl-list-count{font:400 .875rem var(--mono);color:var(--muted);font-variant-numeric:tabular-nums}
.pl-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px 28px}
.pl-group{border-top:1px solid var(--rule);padding-top:8px}
.pl-group>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:8px;font:600 1rem var(--read);color:var(--ink-strong)}
.pl-group>summary span{font:400 .8125rem var(--mono);color:var(--muted);font-variant-numeric:tabular-nums}
.pl-rows{list-style:none;margin:4px 0 0;padding:0}
.pl-rows button{display:flex;width:100%;gap:10px;align-items:baseline;border:0;border-top:1px solid var(--rule-soft);background:none;cursor:pointer;
  min-height:44px;padding:6px 4px;text-align:start;font:400 .9375rem var(--ui);color:var(--ink-strong)}
.pl-rows .pl-r-ben{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--mark);flex:none;align-self:center}
.pl-rows .pl-r-meta{margin-left:auto;font:400 .8125rem var(--mono);color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}
@media (hover:hover) and (pointer:fine){
  .pl-zoom button:hover,.pl-more-btn:hover,.pl-ch-list a:hover,.pl-coloc-list button:hover,.pl-clear:hover{background:var(--wash)}
  .pl-matches button:hover,.pl-rows button:hover{background:var(--hover-row)}
}
@media (max-width:960px){
  .pl-grid{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:600px){
  .pl-canvas{height:350px}
  .pl-search-wrap{flex:1 1 100%;max-width:none}
  .pl-bar .cool-seg{max-width:100%;overflow-x:auto}
  .pl-bar .cool-seg button{padding:0 9px;font-size:.8125rem;white-space:nowrap}
}`;

let ro = null;
let raf = 0;
let unsubTheme = null;

export async function mount(container, ctx) {
  const {el, fmt, selection, listView, siteHref} = ctx.ui;
  const [placesData, links, _articles, booksData, outline] = await Promise.all([
    ctx.load("places"),
    ctx.load("ben-links"),
    ctx.load("articles"),
    ctx.load("books"),
    ctx.load("land-outline"),
  ]);
  if (ctx.signal.aborted) return;

  /* ——— chapter lookup (0..1188 → book + chapter) ——— */
  const chMeta = new Array(1189);
  for (const [osis, name, slug, _group, _t, chapters, start] of booksData.rows) {
    for (let c = 1; c <= chapters; c++) chMeta[start + c - 1] = {osis, name, slug, ch: c};
  }

  /* ——— places model ——— */
  const artSlugs = links.articles;
  const benPlaces = links.places;
  const places = placesData.rows.map(([id, name, lat, lon, type, chapters]) => {
    const aIdx = benPlaces[String(id)] || [];
    const slugs = aIdx.map(i => artSlugs[i]);
    const hasCoord = lat != null && lon != null;
    const mx = hasCoord ? lon : null;
    const my = hasCoord ? projY(lat) : null;
    const typeLabel = type || "Untyped";
    const region = classifyRegion(lat, lon);
    const chCount = chapters.length;
    return {
      id,
      name,
      nameLower: name.toLowerCase(),
      lat,
      lon,
      hasCoord,
      mx,
      my,
      type: typeLabel,
      region,
      chapters,
      chCount,
      slugs,
      benCount: slugs.length,
      importance: chCount + (slugs.length ? 18 + slugs.length * 2.5 : 0),
    };
  });

  const byId = new Map(places.map(p => [p.id, p]));
  const mappedPlaces = places.filter(p => p.hasCoord);
  // Draw order: neutral places first (smallest → largest), then Ben's places (smallest → largest)
  mappedPlaces.sort((a, b) => (a.benCount > 0) - (b.benCount > 0) || a.chCount - b.chCount || a.id - b.id);

  // Co-located places index (rounded to ~0.005 deg ≈ 0.5 km)
  const coordBuckets = new Map();
  for (const p of mappedPlaces) {
    const key = `${Math.round(p.lat * 200)},${Math.round(p.lon * 200)}`;
    let arr = coordBuckets.get(key);
    if (!arr) { arr = []; coordBuckets.set(key, arr); }
    arr.push(p);
  }
  for (const arr of coordBuckets.values()) {
    arr.sort((a, b) => b.importance - a.importance || a.name.localeCompare(b.name));
  }
  const colocated = p => {
    if (!p.hasCoord) return [];
    const key = `${Math.round(p.lat * 200)},${Math.round(p.lon * 200)}`;
    return (coordBuckets.get(key) || []).filter(x => x.id !== p.id);
  };

  /* ——— pre-project Natural Earth outline polygons ——— */
  const preProject = rings => rings.map(flat => {
    const n = flat.length >> 1;
    const pts = new Float32Array(n * 2);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = flat[i * 2];
      const y = projY(flat[i * 2 + 1]);
      pts[i * 2] = x;
      pts[i * 2 + 1] = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return {pts, n, minX, maxX, minY, maxY};
  });
  const landPolys = preProject(outline.land);
  const lakePolys = preProject(outline.lakes);

  /* ——— type counts ——— */
  const typeCounts = new Map();
  for (const p of places) typeCounts.set(p.type, (typeCounts.get(p.type) || 0) + 1);
  const typeList = [...typeCounts.entries()]
    .sort((a, b) => (a[0] === "Untyped") - (b[0] === "Untyped") || b[1] - a[1]);
  const totalBen = places.filter(p => p.benCount > 0).length;

  /* ——— state ——— */
  let query = "";
  let typeFilter = "all";
  let benOnly = false;
  let activePreset = "ne";
  let listGroup = "region";
  let filtered = places;
  let filteredMapped = mappedPlaces;
  let selected = places.find(p => p.name === "Jerusalem") || mappedPlaces.at(-1);
  let hovered = null;
  let searchIdx = -1;
  let searchMatches = [];

  // Camera state: center in Mercator degrees + scale (px per degree lon)
  const view = {mx: 35.5, my: projY(33.8), scale: 24, w: 680, h: 500, dpr: 1, baseScale: 24};

  /* ——— DOM ——— */
  container.append(el("style", {text: STYLE}));

  const searchInput = el("input", {
    id: "pl-search",
    type: "search",
    placeholder: "Search places…",
    autocomplete: "off",
    "aria-autocomplete": "list",
    "aria-controls": "pl-matches",
    "aria-expanded": "false",
  });
  const clearBtn = el("button", {
    type: "button",
    class: "pl-clear",
    "aria-label": "Clear search",
    hidden: true,
    html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  });
  const matchesList = el("ul", {id: "pl-matches", class: "pl-matches", role: "listbox", "aria-label": "Matching places", hidden: true});
  const searchWrap = el("div", {class: "pl-search-wrap"},
    el("div", {class: "pl-search-row"},
      el("label", {class: "pl-lbl", for: "pl-search", text: "Find"}),
      el("div", {class: "pl-search-box"}, searchInput, clearBtn)),
    matchesList);

  const typeSelect = el("select", {id: "pl-type"},
    el("option", {value: "all", text: `All types (${fmt(places.length)})`}),
    ...typeList.map(([t, c]) => el("option", {value: t, text: `${t} (${fmt(c)})`})));
  const benCheck = el("input", {type: "checkbox", id: "pl-ben"});

  const controls = el("div", {class: "pl-controls"},
    searchWrap,
    el("label", {class: "pl-field", for: "pl-type"}, el("span", {class: "pl-lbl", text: "Type"}), typeSelect),
    el("label", {class: "cool-check", for: "pl-ben"}, benCheck, `Ben touches (${fmt(totalBen)})`));

  const presetSeg = el("div", {class: "cool-seg", role: "group", "aria-label": "Map region"},
    ...PRESETS.map(pr => el("button", {
      type: "button",
      "data-preset": pr.id,
      "aria-pressed": String(pr.id === activePreset),
      text: pr.label,
    })));
  const filterSummary = el("span", {class: "pl-list-count", "aria-live": "polite"});
  const subBar = el("div", {class: "pl-bar"}, presetSeg, filterSummary);

  const canvas = el("canvas", {
    class: "pl-canvas",
    tabindex: "0",
    role: "application",
    "aria-label": "Map of Bible places. Drag or use arrow keys to pan, scroll or press plus and minus to zoom, 0 to reset, bracket keys to step through places. The list view below has the same places.",
  });
  const zoomInBtn = el("button", {type: "button", "data-zoom": "in", "aria-label": "Zoom in", title: "Zoom in (+)", text: "+"});
  const zoomOutBtn = el("button", {type: "button", "data-zoom": "out", "aria-label": "Zoom out", title: "Zoom out (−)", text: "−"});
  const zoomResetBtn = el("button", {
    type: "button",
    "data-zoom": "reset",
    "aria-label": "Reset view",
    title: "Reset view (0)",
    html: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  });
  const zoomTag = el("div", {class: "pl-zoom-tag", "aria-hidden": "true", text: "1.0×"});
  const stage = el("div", {class: "pl-stage"},
    canvas,
    el("div", {class: "pl-zoom"}, zoomInBtn, zoomOutBtn, zoomResetBtn),
    zoomTag);

  const legend = el("div", {class: "pl-legend", "aria-hidden": "true"},
    el("span", {class: "pl-lg"}, el("i", {class: "pl-dot pl-dot-ben"}), "Ben’s articles touch"),
    el("span", {class: "pl-lg"}, el("i", {class: "pl-dot pl-dot-neu"}), "Other Bible places"),
    el("span", {class: "pl-lg"}, el("i", {class: "pl-dot pl-dot-sm"}), el("i", {class: "pl-dot pl-dot-lg"}), "Dot size = chapters mentioning place"));
  const readout = el("p", {class: "cool-readout", "aria-live": "polite"});
  const sel = selection("Select a dot on the map or search a place to see its chapters and Ben’s articles.");

  container.append(controls, subBar, el("div", {class: "pl-grid"}, el("div", {}, stage, legend, readout), sel.root));

  /* ——— list view equivalent (lazy-rendered when opened) ——— */
  const lv = listView("List view: all places by region or type");
  const groupSeg = el("div", {class: "cool-seg", role: "group", "aria-label": "Group list by"},
    el("button", {type: "button", "data-group": "region", "aria-pressed": "true", text: "By region"}),
    el("button", {type: "button", "data-group": "type", "aria-pressed": "false", text: "By type"}));
  const listCount = el("span", {class: "pl-list-count"});
  const listGroupsEl = el("div", {class: "pl-groups"});
  lv.body.append(el("div", {class: "pl-list-bar"}, groupSeg, listCount), listGroupsEl);
  container.append(lv.root);

  /* ——— camera & projection helpers ——— */
  const c2d = canvas.getContext("2d");

  function fitBounds(bounds, pad = 24) {
    const [minLon, maxLon, minLat, maxLat] = bounds;
    const minY = projY(minLat), maxY = projY(maxLat);
    const spanX = Math.max(0.2, maxLon - minLon);
    const spanY = Math.max(0.2, maxY - minY);
    const availW = Math.max(120, view.w - pad * 2);
    const availH = Math.max(120, view.h - pad * 2);
    view.mx = (minLon + maxLon) / 2;
    view.my = (minY + maxY) / 2;
    view.scale = Math.min(availW / spanX, availH / spanY);
  }

  function updateBaseScale() {
    const [minLon, maxLon, minLat, maxLat] = PRESETS[0].bounds;
    const spanX = maxLon - minLon;
    const spanY = projY(maxLat) - projY(minLat);
    view.baseScale = Math.min(Math.max(120, view.w - 48) / spanX, Math.max(120, view.h - 48) / spanY);
  }

  function clampCamera() {
    const [aMinX, aMaxX, aMinLat, aMaxLat] = PRESETS[3].bounds;
    const allSpanX = aMaxX - aMinX;
    const allSpanY = projY(aMaxLat) - projY(aMinLat);
    const minScale = Math.min(view.w / allSpanX, view.h / allSpanY) * 0.85;
    const maxScale = view.baseScale * 60;
    view.scale = Math.max(minScale, Math.min(maxScale, view.scale));
    view.mx = Math.max(-18, Math.min(86, view.mx));
    view.my = Math.max(projY(2), Math.min(projY(54), view.my));
  }

  const toScreenX = mx => view.w / 2 + (mx - view.mx) * view.scale;
  const toScreenY = my => view.h / 2 - (my - view.my) * view.scale;
  const dotRadius = p => {
    const zBoost = Math.max(0.88, Math.min(1.5, 1 + 0.13 * Math.log2(Math.max(0.5, view.scale / view.baseScale))));
    return (2.6 + Math.sqrt(p.chCount) * 0.72) * zBoost;
  };

  function setPreset(id) {
    const pr = PRESETS.find(x => x.id === id) || PRESETS[0];
    activePreset = pr.id;
    presetSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.preset === activePreset)));
    fitBounds(pr.bounds);
    clampCamera();
    scheduleDraw();
  }

  function zoomBy(factor, cx = view.w / 2, cy = view.h / 2) {
    const worldX = view.mx + (cx - view.w / 2) / view.scale;
    const worldY = view.my - (cy - view.h / 2) / view.scale;
    view.scale *= factor;
    clampCamera();
    view.mx = worldX - (cx - view.w / 2) / view.scale;
    view.my = worldY + (cy - view.h / 2) / view.scale;
    clampCamera();
    activePreset = "";
    presetSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false"));
    scheduleDraw();
  }

  /* ——— palette (per BRIEF.md: quiet neutral land & water, no blue-heavy dark ocean, no red in dark) ——— */
  function palette() {
    const t = ctx.tokens;
    if (ctx.theme === "dark") {
      return {
        water: "#121212",
        land: "#1F1F1F",
        coast: "#424242",
        grid: "rgba(255, 255, 255, 0.055)",
        dot: "rgba(181, 181, 181, 0.34)",
        dotStroke: "rgba(218, 218, 218, 0.48)",
        ben: t.mark || "#B4C6AE",
        benStroke: "#121212",
        sel: t.rubric || "#A7B9CB",
        selHalo: "rgba(167, 185, 203, 0.28)",
        hov: t.inkStrong || "#E8E8E8",
        label: "#C4C4C4",
        labelBen: "#DCEAD7",
        labelSel: "#F0F0F0",
        halo: "rgba(24, 24, 24, 0.92)",
        scaleText: "#B5B5B5",
        scaleBar: "#8E8E8E",
        uiFont: t.ui || "system-ui, sans-serif",
        monoFont: t.mono || "monospace",
      };
    }
    return {
      water: "#E6DEC9",
      land: "#F7F1E2",
      coast: "#B6A484",
      grid: "rgba(101, 86, 68, 0.14)",
      dot: "rgba(101, 86, 68, 0.40)",
      dotStroke: "rgba(44, 37, 28, 0.34)",
      ben: t.mark || "#2D5847",
      benStroke: "#FAF5EA",
      sel: t.rubric || "#9E2B1B",
      selHalo: "rgba(158, 43, 27, 0.22)",
      hov: t.inkStrong || "#2C251C",
      label: "#473B2D",
      labelBen: "#1F4234",
      labelSel: t.rubric || "#9E2B1B",
      halo: "rgba(247, 241, 226, 0.92)",
      scaleText: "#5A4C3C",
      scaleBar: "#85735D",
      uiFont: t.ui || "system-ui, sans-serif",
      monoFont: t.mono || "monospace",
    };
  }

  /* ——— render on demand ——— */
  function drawPolys(polys, fill, stroke, minX, maxX, minY, maxY) {
    c2d.fillStyle = fill;
    c2d.strokeStyle = stroke;
    c2d.lineWidth = 1;
    c2d.lineJoin = "round";
    for (const poly of polys) {
      if (poly.maxX < minX || poly.minX > maxX || poly.maxY < minY || poly.minY > maxY) continue;
      const pts = poly.pts;
      c2d.beginPath();
      c2d.moveTo(toScreenX(pts[0]), toScreenY(pts[1]));
      for (let i = 2; i < pts.length; i += 2) {
        c2d.lineTo(toScreenX(pts[i]), toScreenY(pts[i + 1]));
      }
      c2d.closePath();
      c2d.fill();
      c2d.stroke();
    }
  }

  function drawGraticule(pal, minX, maxX, minY, maxY) {
    const lonSpan = maxX - minX;
    const step = lonSpan > 40 ? 10 : lonSpan > 16 ? 5 : lonSpan > 6 ? 2 : lonSpan > 2 ? 1 : 0.5;
    c2d.strokeStyle = pal.grid;
    c2d.lineWidth = 1;
    c2d.beginPath();
    const startLon = Math.ceil(minX / step) * step;
    for (let lon = startLon; lon <= maxX; lon += step) {
      const sx = Math.round(toScreenX(lon)) + 0.5;
      c2d.moveTo(sx, 0);
      c2d.lineTo(sx, view.h);
    }
    const minLat = Math.max(-60, invY(minY));
    const maxLat = Math.min(70, invY(maxY));
    const startLat = Math.ceil(minLat / step) * step;
    for (let lat = startLat; lat <= maxLat; lat += step) {
      const sy = Math.round(toScreenY(projY(lat))) + 0.5;
      c2d.moveTo(0, sy);
      c2d.lineTo(view.w, sy);
    }
    c2d.stroke();
  }

  function drawScaleBar(pal) {
    const centerLat = Math.max(-60, Math.min(70, invY(view.my)));
    const kmPerDeg = 111.32 * Math.cos(centerLat * DEG);
    const kmPerPx = kmPerDeg / view.scale;
    const targetKm = kmPerPx * 84;
    const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
    let km = steps[steps.length - 1];
    for (const s of steps) { if (s >= targetKm * 0.72) { km = s; break; } }
    const barPx = km / kmPerPx;
    if (barPx < 24 || barPx > view.w * 0.42) return;
    const x = 16, y = view.h - 16;
    c2d.save();
    c2d.font = `400 12px ${pal.monoFont}`;
    const label = `${fmt(km)} km`;
    const tw = c2d.measureText(label).width;
    const bx = x - 6, by = y - 24, bw = Math.max(barPx, tw) + 14, bh = 30, rad = 6;
    c2d.beginPath();
    c2d.roundRect(bx, by, bw, bh, rad);
    c2d.fillStyle = ctx.tokens.leaf || pal.land;
    c2d.fill();
    c2d.strokeStyle = ctx.tokens.rule || pal.coast;
    c2d.lineWidth = 1;
    c2d.stroke();
    c2d.strokeStyle = pal.scaleBar;
    c2d.lineWidth = 1.5;
    c2d.beginPath();
    c2d.moveTo(x, y - 4);
    c2d.lineTo(x, y);
    c2d.lineTo(x + barPx, y);
    c2d.lineTo(x + barPx, y - 4);
    c2d.stroke();
    c2d.fillStyle = pal.scaleText;
    c2d.textAlign = "left";
    c2d.textBaseline = "bottom";
    c2d.fillText(label, x, y - 6);
    c2d.restore();
  }

  function draw() {
    raf = 0;
    const W = view.w, H = view.h;
    if (!W || !H) return;
    const pal = palette();
    c2d.save();
    c2d.scale(view.dpr, view.dpr);

    // 1. Water background
    c2d.fillStyle = pal.water;
    c2d.fillRect(0, 0, W, H);

    const minX = view.mx - W / (2 * view.scale);
    const maxX = view.mx + W / (2 * view.scale);
    const minY = view.my - H / (2 * view.scale);
    const maxY = view.my + H / (2 * view.scale);

    // 2. Land & inland lakes
    drawPolys(landPolys, pal.land, pal.coast, minX, maxX, minY, maxY);
    drawPolys(lakePolys, pal.water, pal.coast, minX, maxX, minY, maxY);

    // 3. Subtle graticule
    drawGraticule(pal, minX, maxX, minY, maxY);

    // 4. Collect visible dots & draw (neutral first, then Ben's places)
    const padX = 24 / view.scale, padY = 24 / view.scale;
    const vis = [];
    for (const p of filteredMapped) {
      if (p.mx < minX - padX || p.mx > maxX + padX || p.my < minY - padY || p.my > maxY + padY) continue;
      const sx = toScreenX(p.mx);
      const sy = toScreenY(p.my);
      const r = dotRadius(p);
      vis.push({p, sx, sy, r});
    }

    for (const {p, sx, sy, r} of vis) {
      c2d.beginPath();
      c2d.arc(sx, sy, r, 0, Math.PI * 2);
      if (p.benCount > 0) {
        c2d.fillStyle = pal.ben;
        c2d.fill();
        c2d.strokeStyle = pal.benStroke;
        c2d.lineWidth = 1.1;
        c2d.stroke();
      } else {
        c2d.fillStyle = pal.dot;
        c2d.fill();
        c2d.strokeStyle = pal.dotStroke;
        c2d.lineWidth = 0.8;
        c2d.stroke();
      }
    }

    // 5. Hover & selection rings
    const drawRing = (p, isSel) => {
      if (!p || !p.hasCoord) return;
      const sx = toScreenX(p.mx), sy = toScreenY(p.my);
      if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) return;
      const r = dotRadius(p);
      if (isSel) {
        c2d.beginPath();
        c2d.arc(sx, sy, r + 6, 0, Math.PI * 2);
        c2d.fillStyle = pal.selHalo;
        c2d.fill();
        c2d.beginPath();
        c2d.arc(sx, sy, r + 3, 0, Math.PI * 2);
        c2d.strokeStyle = pal.sel;
        c2d.lineWidth = 2.2;
        c2d.stroke();
      } else {
        c2d.beginPath();
        c2d.arc(sx, sy, r + 2.5, 0, Math.PI * 2);
        c2d.strokeStyle = pal.hov;
        c2d.lineWidth = 1.6;
        c2d.stroke();
      }
    };
    if (hovered && (!selected || hovered.id !== selected.id)) drawRing(hovered, false);
    if (selected) drawRing(selected, true);

    // 6. Collision-avoiding labels (>= 12px always!)
    const maxLabels = W < 540 ? 14 : 24;
    const placed = [];
    const labeledPts = [];
    // Reserve top-right zoom button area & bottom corners (scale bar + zoom tag)
    placed.push([W - 64, 0, W, 160]);
    placed.push([0, H - 48, 148, H]);
    placed.push([W - 76, H - 42, W, H]);

    const candidates = [];
    const seenIds = new Set();
    const pushCand = (p, priority) => {
      if (!p || !p.hasCoord || seenIds.has(p.id)) return;
      const sx = toScreenX(p.mx), sy = toScreenY(p.my);
      if (sx < 8 || sx > W - 8 || sy < 14 || sy > H - 10) return;
      seenIds.add(p.id);
      candidates.push({p, sx, sy, r: dotRadius(p), priority});
    };
    if (selected) pushCand(selected, 1e9);
    if (hovered) pushCand(hovered, 5e8);
    const ranked = vis.slice().sort((a, b) => b.p.importance - a.p.importance || a.p.id - b.p.id);
    for (const item of ranked) {
      if (candidates.length >= 160) break;
      pushCand(item.p, item.p.importance);
    }

    const overlaps = (a, b) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
    let labelCount = 0;

    c2d.lineJoin = "round";
    c2d.miterLimit = 2;
    for (const {p, sx, sy, r} of candidates) {
      if (labelCount >= maxLabels) break;
      const isSel = selected && p.id === selected.id;
      const isHov = hovered && p.id === hovered.id;
      // Keep co-located or tightly clustered labels from crowding the same spot
      if (!isSel && !isHov) {
        let tooClose = false;
        for (const pt of labeledPts) {
          if (Math.hypot(sx - pt[0], sy - pt[1]) < 24) { tooClose = true; break; }
        }
        if (tooClose) continue;
      }
      const isMajor = p.chCount >= 20 || p.benCount > 0;
      const fontSize = isSel || isHov ? 13 : (isMajor ? 12.5 : 12);
      const weight = isSel ? 600 : (isHov || isMajor ? 500 : 400);
      c2d.font = `${weight} ${fontSize}px ${pal.uiFont}`;
      const text = p.name;
      const tw = c2d.measureText(text).width;
      const th = fontSize + 3;
      const gap = r + 6;
      const px = 6, py = 4;

      // Try 4 anchor positions: right, above, left, below
      const tries = [
        {x: sx + gap, y: sy, align: "left", base: "middle", box: [sx + gap - px, sy - th / 2 - py, sx + gap + tw + px, sy + th / 2 + py]},
        {x: sx, y: sy - gap, align: "center", base: "bottom", box: [sx - tw / 2 - px, sy - gap - th - py, sx + tw / 2 + px, sy - gap + py]},
        {x: sx - gap, y: sy, align: "right", base: "middle", box: [sx - gap - tw - px, sy - th / 2 - py, sx - gap + px, sy + th / 2 + py]},
        {x: sx, y: sy + gap, align: "center", base: "top", box: [sx - tw / 2 - px, sy + gap - py, sx + tw / 2 + px, sy + gap + th + py]},
      ];

      let chosen = null;
      for (const tr of tries) {
        const [x0, y0, x1, y1] = tr.box;
        if (x0 < 4 || x1 > W - 4 || y0 < 4 || y1 > H - 4) continue;
        let hit = false;
        for (const pb of placed) { if (overlaps(tr.box, pb)) { hit = true; break; } }
        if (!hit) { chosen = tr; break; }
      }
      if (!chosen && isSel) chosen = tries[0];
      if (!chosen) continue;

      placed.push(chosen.box);
      labeledPts.push([sx, sy]);
      labelCount++;
      c2d.textAlign = chosen.align;
      c2d.textBaseline = chosen.base;
      c2d.strokeStyle = pal.halo;
      c2d.lineWidth = 3.5;
      c2d.strokeText(text, chosen.x, chosen.y);
      c2d.fillStyle = isSel ? pal.labelSel : (p.benCount > 0 ? pal.labelBen : pal.label);
      c2d.fillText(text, chosen.x, chosen.y);
    }

    // 7. Scale bar
    drawScaleBar(pal);
    c2d.restore();

    const zRatio = view.scale / view.baseScale;
    zoomTag.textContent = `${zRatio >= 10 ? Math.round(zRatio) : zRatio.toFixed(1)}×`;
  }

  function scheduleDraw() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  /* ——— formatting & selection ——— */
  const fmtCoord = p => p.hasCoord
    ? `${Math.abs(p.lat).toFixed(2)}° ${p.lat >= 0 ? "N" : "S"}, ${Math.abs(p.lon).toFixed(2)}° ${p.lon >= 0 ? "E" : "W"}`
    : "Location unknown";

  const describe = p => {
    if (!p) return `${fmt(filteredMapped.length)} mapped places shown.`;
    const ch = p.chCount === 1 ? "1 chapter" : `${fmt(p.chCount)} chapters`;
    const ben = p.benCount === 1 ? "1 of Ben’s articles" : `${fmt(p.benCount)} of Ben’s articles`;
    return `${p.name} (${p.type}) · ${p.region} · ${ch} · ${ben}`;
  };

  function buildChaptersExtra(p) {
    const wrap = el("div");
    if (p.chapters.length) {
      wrap.append(el("h4", {text: `CHAPTERS MENTIONING ${p.name.toUpperCase()} · ${fmt(p.chapters.length)}`}));
      const ul = el("ul", {class: "pl-ch-list"});
      const INITIAL = 24;
      const renderCh = slice => slice.map(g => {
        const m = chMeta[g];
        if (!m) return null;
        return el("li", {}, el("a", {href: siteHref(`#b/${m.slug}/${m.ch}`), text: `${m.osis} ${m.ch}`}));
      });
      ul.append(...renderCh(p.chapters.slice(0, INITIAL)));
      wrap.append(ul);
      if (p.chapters.length > INITIAL) {
        const moreBtn = el("button", {type: "button", class: "pl-more-btn", text: `Show all ${fmt(p.chapters.length)} chapters`});
        moreBtn.addEventListener("click", () => {
          ul.append(...renderCh(p.chapters.slice(INITIAL)));
          moreBtn.remove();
        });
        wrap.append(moreBtn);
      }
    } else {
      wrap.append(el("p", {class: "meta", text: "No chapter verse links recorded in Theographic for this entry."}));
    }

    const peers = colocated(p);
    if (peers.length) {
      const chips = el("ul", {class: "pl-coloc-list"});
      const LIMIT = 30;
      const addPeers = list => list.map(q => el("li", {}, el("button", {
        type: "button",
        onclick: () => selectPlace(q, {pan: false}),
      }, q.benCount > 0 ? el("span", {class: "b", "aria-hidden": "true"}) : null, q.name)));
      chips.append(...addPeers(peers.slice(0, LIMIT)));
      const det = el("details", {class: "pl-coloc"},
        el("summary", {text: `Also at this coordinate (${fmt(peers.length)})`}),
        chips);
      if (peers.length > LIMIT) {
        const btn = el("button", {type: "button", class: "pl-more-btn", text: `Show all ${fmt(peers.length)} co-located sites`});
        btn.addEventListener("click", () => { chips.append(...addPeers(peers.slice(LIMIT))); btn.remove(); });
        det.append(btn);
      }
      wrap.append(det);
    }
    return wrap;
  }

  function selectPlace(p, {pan = false, focus = false} = {}) {
    if (!p) return;
    selected = p;
    readout.textContent = describe(p);
    if (pan && p.hasCoord) {
      view.mx = p.mx;
      view.my = p.my;
      if (view.scale < view.baseScale * 2.2) view.scale = view.baseScale * 3.2;
      clampCamera();
      activePreset = "";
      presetSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false"));
    }
    const chLabel = p.chCount === 1 ? "1 chapter" : `${fmt(p.chCount)} chapters`;
    sel.set({
      title: p.name,
      meta: `${p.type} · ${fmtCoord(p)} · ${p.region} · ${chLabel}.`,
      extra: buildChaptersExtra(p),
      slugs: p.slugs,
    });
    scheduleDraw();
    if (focus) sel.root.scrollIntoView({block: "nearest"});
  }

  /* ——— filtering & search ——— */
  function applyFilters() {
    const q = query.trim().toLowerCase();
    const matchPlace = p => {
      if (benOnly && p.benCount === 0) return false;
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (q && !p.nameLower.includes(q)) return false;
      return true;
    };
    filtered = places.filter(matchPlace);
    filteredMapped = mappedPlaces.filter(matchPlace);

    const benMapped = filteredMapped.filter(p => p.benCount > 0).length;
    filterSummary.textContent = `${fmt(filteredMapped.length)} on map · ${fmt(benMapped)} Ben`;
    readout.textContent = selected && matchPlace(selected)
      ? describe(selected)
      : `${fmt(filteredMapped.length)} places shown on map (${fmt(filtered.length)} total matching).`;

    scheduleDraw();
    if (lv.root.open) renderList();
  }

  function updateSearchDropdown(show) {
    const q = query.trim().toLowerCase();
    clearBtn.hidden = !q;
    if (!show || !q) {
      matchesList.hidden = true;
      searchInput.setAttribute("aria-expanded", "false");
      searchIdx = -1;
      searchMatches = [];
      return;
    }
    // Rank: exact match → startsWith → includes, then importance
    searchMatches = places
      .filter(p => (!benOnly || p.benCount > 0) && (typeFilter === "all" || p.type === typeFilter) && p.nameLower.includes(q))
      .sort((a, b) => {
        const ae = a.nameLower === q ? 2 : (a.nameLower.startsWith(q) ? 1 : 0);
        const be = b.nameLower === q ? 2 : (b.nameLower.startsWith(q) ? 1 : 0);
        return be - ae || b.importance - a.importance || a.name.localeCompare(b.name);
      })
      .slice(0, 8);
    searchIdx = searchMatches.length ? 0 : -1;
    renderSearchMatches();
    matchesList.hidden = false;
    searchInput.setAttribute("aria-expanded", "true");
  }

  function renderSearchMatches() {
    if (!searchMatches.length) {
      matchesList.replaceChildren(el("li", {class: "pl-m-empty", text: "No places match this filter."}));
      return;
    }
    matchesList.replaceChildren(...searchMatches.map((p, i) => el("li", {role: "option", "aria-selected": String(i === searchIdx)},
      el("button", {
        type: "button",
        "aria-selected": String(i === searchIdx),
        "data-place-id": p.id,
        onclick: () => {
          selectPlace(p, {pan: true});
          matchesList.hidden = true;
          searchInput.setAttribute("aria-expanded", "false");
        },
      },
      p.benCount > 0 ? el("span", {class: "pl-m-ben", "aria-hidden": "true"}) : null,
      el("span", {text: p.name}),
      el("span", {class: "pl-m-meta", text: `${p.type} · ${fmt(p.chCount)} ch${p.benCount ? ` · Ben ${p.benCount}` : ""}`}),
      ))));
  }

  searchInput.addEventListener("input", () => {
    query = searchInput.value;
    applyFilters();
    updateSearchDropdown(true);
  });
  searchInput.addEventListener("focus", () => {
    if (query.trim()) updateSearchDropdown(true);
  });
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (!matchesList.hidden) {
        matchesList.hidden = true;
        searchInput.setAttribute("aria-expanded", "false");
        e.stopPropagation();
      } else if (query) {
        query = "";
        searchInput.value = "";
        applyFilters();
        updateSearchDropdown(false);
      }
      return;
    }
    if (!searchMatches.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      searchIdx = (searchIdx + 1) % searchMatches.length;
      renderSearchMatches();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      searchIdx = (searchIdx - 1 + searchMatches.length) % searchMatches.length;
      renderSearchMatches();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = searchMatches[Math.max(0, searchIdx)];
      if (target) {
        selectPlace(target, {pan: true});
        matchesList.hidden = true;
        searchInput.setAttribute("aria-expanded", "false");
      }
    }
  });
  clearBtn.addEventListener("click", () => {
    query = "";
    searchInput.value = "";
    applyFilters();
    updateSearchDropdown(false);
    searchInput.focus();
  });
  document.addEventListener("pointerdown", e => {
    if (!searchWrap.contains(e.target)) {
      matchesList.hidden = true;
      searchInput.setAttribute("aria-expanded", "false");
    }
  }, {signal: ctx.signal});

  typeSelect.addEventListener("change", () => {
    typeFilter = typeSelect.value;
    applyFilters();
    if (document.activeElement === searchInput) updateSearchDropdown(true);
  });
  benCheck.addEventListener("change", () => {
    benOnly = benCheck.checked;
    applyFilters();
    if (document.activeElement === searchInput) updateSearchDropdown(true);
  });

  presetSeg.addEventListener("click", e => {
    const id = e.target.closest("[data-preset]")?.dataset.preset;
    if (id) setPreset(id);
  });
  zoomInBtn.addEventListener("click", () => zoomBy(1.6));
  zoomOutBtn.addEventListener("click", () => zoomBy(1 / 1.6));
  zoomResetBtn.addEventListener("click", () => setPreset("ne"));

  /* ——— hit testing ——— */
  function hitTest(cx, cy, touch = false) {
    let best = null;
    let bestScore = Infinity;
    const extra = touch ? 14 : 7;
    for (let i = filteredMapped.length - 1; i >= 0; i--) {
      const p = filteredMapped[i];
      const sx = toScreenX(p.mx);
      const sy = toScreenY(p.my);
      const r = dotRadius(p);
      const dist = Math.hypot(cx - sx, cy - sy);
      const tol = Math.max(r + extra, touch ? 20 : 11);
      if (dist <= tol) {
        // Favor closer points, breaking near-ties by importance (so Jerusalem wins over co-located gates)
        const score = dist - Math.min(8, Math.log1p(p.importance) * 1.4);
        if (score < bestScore) { bestScore = score; best = p; }
      }
    }
    return best;
  }

  /* ——— pan, zoom, pinch & click on canvas ——— */
  const pointers = new Map();
  let dragStart = null;
  let moved = false;
  let lastPinchDist = 0;
  let lastPinchMid = null;

  const localPos = e => {
    const r = canvas.getBoundingClientRect();
    return {x: e.clientX - r.left, y: e.clientY - r.top};
  };

  canvas.addEventListener("pointerdown", e => {
    if (e.button && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const pos = localPos(e);
    pointers.set(e.pointerId, pos);
    if (pointers.size === 1) {
      dragStart = {x: pos.x, y: pos.y, mx: view.mx, my: view.my};
      moved = false;
      canvas.classList.add("dragging");
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
      lastPinchMid = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
      moved = true;
    }
  });

  canvas.addEventListener("pointermove", e => {
    const pos = localPos(e);
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, pos);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const mid = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
        if (lastPinchDist > 8 && lastPinchMid) {
          const factor = dist / lastPinchDist;
          view.mx -= (mid.x - lastPinchMid.x) / view.scale;
          view.my += (mid.y - lastPinchMid.y) / view.scale;
          zoomBy(factor, mid.x, mid.y);
        }
        lastPinchDist = dist;
        lastPinchMid = mid;
        return;
      }
      if (dragStart && pointers.size === 1) {
        const dx = pos.x - dragStart.x;
        const dy = pos.y - dragStart.y;
        if (!moved && Math.hypot(dx, dy) > 4) moved = true;
        if (moved) {
          view.mx = dragStart.mx - dx / view.scale;
          view.my = dragStart.my + dy / view.scale;
          clampCamera();
          activePreset = "";
          presetSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false"));
          scheduleDraw();
        }
        return;
      }
    }
    if (e.pointerType === "mouse") {
      const hit = hitTest(pos.x, pos.y, false);
      if (hit !== hovered) {
        hovered = hit;
        canvas.classList.toggle("hovering", Boolean(hit));
        readout.textContent = describe(hit || selected);
        scheduleDraw();
      }
    }
  });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    const pos = localPos(e);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) { lastPinchDist = 0; lastPinchMid = null; }
    if (pointers.size === 0) {
      canvas.classList.remove("dragging");
      if (!moved && e.type === "pointerup") {
        const hit = hitTest(pos.x, pos.y, e.pointerType !== "mouse");
        if (hit) selectPlace(hit);
      }
      dragStart = null;
    } else if (pointers.size === 1) {
      const rem = [...pointers.values()][0];
      dragStart = {x: rem.x, y: rem.y, mx: view.mx, my: view.my};
    }
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", () => {
    if (hovered) {
      hovered = null;
      canvas.classList.remove("hovering");
      readout.textContent = describe(selected);
      scheduleDraw();
    }
  });

  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const pos = localPos(e);
    const factor = e.deltaY < 0 ? 1.28 : 1 / 1.28;
    zoomBy(factor, pos.x, pos.y);
  }, {passive: false});

  canvas.addEventListener("dblclick", e => {
    const pos = localPos(e);
    zoomBy(2, pos.x, pos.y);
  });

  /* ——— keyboard navigation on map ——— */
  canvas.addEventListener("keydown", e => {
    const panStep = 64 / view.scale;
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomBy(1.5); return; }
    if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomBy(1 / 1.5); return; }
    if (e.key === "0") { e.preventDefault(); setPreset("ne"); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); view.mx -= panStep; clampCamera(); scheduleDraw(); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); view.mx += panStep; clampCamera(); scheduleDraw(); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); view.my += panStep; clampCamera(); scheduleDraw(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); view.my -= panStep; clampCamera(); scheduleDraw(); return; }
    if (e.key === "]" || e.key === "[" || e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      if (!filteredMapped.length) return;
      const ordered = filteredMapped.slice().sort((a, b) => b.importance - a.importance || a.name.localeCompare(b.name));
      const idx = selected ? ordered.findIndex(p => p.id === selected.id) : -1;
      const delta = (e.key === "]" || e.key === "PageDown") ? 1 : -1;
      const next = ordered[(idx + delta + ordered.length) % ordered.length];
      selectPlace(next, {pan: true});
    }
  });

  /* ——— list view rendering ——— */
  function renderList() {
    listCount.textContent = `${fmt(filtered.length)} places (${fmt(filtered.filter(p => p.benCount > 0).length)} touched by Ben)`;
    const groups = new Map();
    for (const p of filtered) {
      const k = listGroup === "region" ? p.region : p.type;
      let arr = groups.get(k);
      if (!arr) { arr = []; groups.set(k, arr); }
      arr.push(p);
    }
    const keys = [...groups.keys()].sort((a, b) => {
      if (listGroup === "region") return REGION_ORDER.indexOf(a) - REGION_ORDER.indexOf(b);
      return (a === "Untyped") - (b === "Untyped") || groups.get(b).length - groups.get(a).length;
    });

    const PAGE = 35;
    const makeRow = p => el("li", {}, el("button", {
      type: "button",
      onclick: () => selectPlace(p, {pan: p.hasCoord, focus: true}),
    },
    p.benCount > 0 ? el("span", {class: "pl-r-ben", "aria-hidden": "true"}) : null,
    el("span", {text: p.name}),
    el("span", {
      class: "pl-r-meta",
      text: `${listGroup === "region" ? p.type : p.region} · ${fmt(p.chCount)} ch${p.benCount ? ` · Ben ${p.benCount}` : ""}`,
    })));

    listGroupsEl.replaceChildren(...keys.map((k, gi) => {
      const items = groups.get(k).sort((a, b) => b.importance - a.importance || a.name.localeCompare(b.name));
      const ul = el("ul", {class: "pl-rows"}, items.slice(0, PAGE).map(makeRow));
      const det = el("details", {class: "pl-group", open: gi < 2},
        el("summary", {}, k, el("span", {text: fmt(items.length)})),
        ul);
      if (items.length > PAGE) {
        const more = el("button", {type: "button", class: "pl-more-btn", text: `Show all ${fmt(items.length)} in ${k}`});
        more.addEventListener("click", () => {
          ul.append(...items.slice(PAGE).map(makeRow));
          more.remove();
        });
        det.append(more);
      }
      return det;
    }));
  }

  lv.root.addEventListener("toggle", () => { if (lv.root.open) renderList(); });
  groupSeg.addEventListener("click", e => {
    const g = e.target.closest("[data-group]")?.dataset.group;
    if (!g || g === listGroup) return;
    listGroup = g;
    groupSeg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.group === listGroup)));
    renderList();
  });

  /* ——— sizing & theme ——— */
  let sizedOnce = false;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w !== view.w || h !== view.h || dpr !== view.dpr || !sizedOnce) {
      view.w = w;
      view.h = h;
      view.dpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      updateBaseScale();
      if (!sizedOnce) {
        sizedOnce = true;
        fitBounds(PRESETS[0].bounds);
        clampCamera();
      } else {
        clampCamera();
      }
      scheduleDraw();
    }
  }

  ro = new ResizeObserver(resize);
  ro.observe(stage);
  unsubTheme = ctx.onThemeChange(() => scheduleDraw());

  resize();
  applyFilters();
  if (selected) selectPlace(selected);
}

export function unmount() {
  ro?.disconnect();
  ro = null;
  cancelAnimationFrame(raf);
  raf = 0;
  unsubTheme?.();
  unsubTheme = null;
}
