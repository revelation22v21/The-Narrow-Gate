/* Gospel parallels: four verse-scaled Gospel columns linked by derived cross-reference bands, with Ben's articles marked. */
import {ROUNDUP} from "./shell.js";
export const meta = {
  title: "Gospel parallels",
  shows: "Where Matthew, Mark, Luke and John tell the same events — a derived harmony built from OpenBible’s cross references among the four Gospels, not a scholarly synopsis, with Ben’s Gospel articles marked along each column.",
  leavesOut: "a scholarly synopsis, single-verse echoes and low-vote links, and the other 62 books.",
  credit: 'Cross references: <a href="https://www.openbible.info/labs/cross-references/">OpenBible.info</a>, CC BY 4.0. Event labels: <a href="https://github.com/robertrouse/theographic-bible-metadata">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0 (dates and event spans are approximate). Articles: B.J.E. (Ben) Van Noort.',
};

const PAIRS = [
  [0, 1, "Matthew ↔ Mark"],
  [1, 2, "Mark ↔ Luke"],
  [2, 3, "Luke ↔ John"],
  [0, 2, "Matthew ↔ Luke"],
  [0, 3, "Matthew ↔ John"],
  [1, 3, "Mark ↔ John"],
];
const SHORT = ["Mt", "Mk", "Lk", "Jn"];

const STYLE = `
.gp-note{margin:0 0 14px;padding:10px 14px;border-left:2px solid var(--rule-strong);border-radius:0 8px 8px 0;background:var(--leaf);
  font:400 .875rem/1.5 var(--ui);color:var(--ink);max-width:74ch;text-wrap:pretty}
.gp-note strong{color:var(--ink-strong);font-weight:600}
.gp-wrap{display:grid;grid-template-columns:minmax(0,740px) minmax(0,1fr);gap:24px 32px;align-items:start}
.gp-side{position:sticky;top:calc(var(--bar) + 16px)}
.gp-stage{background:var(--leaf);border:1px solid var(--rule);border-radius:10px;padding:14px 12px 10px}
.gp-stage svg{display:block;width:100%;height:auto;touch-action:manipulation}
.gp-stage svg:focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:6px}
.gp-pair-bar{display:none;align-items:center;gap:10px;margin:0 0 12px;font:500 .875rem var(--ui);color:var(--ink-strong)}
.gp-pair-bar select{min-height:44px;flex:1;max-width:240px;font:400 1rem var(--ui);padding:0 10px;border:1px solid var(--rule);border-radius:8px;background:var(--leaf);color:var(--ink-strong)}
.gp-seg{flex-wrap:wrap}
.gp-seg button .c{font:400 .75rem var(--mono);font-variant-numeric:tabular-nums;color:var(--muted);margin-left:5px}
.gp-seg button[aria-pressed="true"] .c{color:inherit}

/* SVG diagram classes (all tokens; zero reds in dark) */
.gp-col-title{fill:var(--ink-strong);font:600 14px var(--ui)}
.gp-col-sub{fill:var(--muted);font:400 12px var(--mono);font-variant-numeric:tabular-nums}
.gp-ch-a{fill:var(--band-1);stroke:var(--leaf);stroke-width:.6}
.gp-ch-b{fill:var(--band-2);stroke:var(--leaf);stroke-width:.6}
.gp-ch-hit{fill:transparent;cursor:pointer}
.gp-ch-lbl{fill:var(--muted);font:400 12px var(--mono);font-variant-numeric:tabular-nums;pointer-events:none}
.gp-ben-bar{fill:var(--mark);opacity:.85;pointer-events:none}
.gp-band{cursor:pointer;transition:opacity 120ms ease-out}
.gp-band .rib{stroke-width:.75;stroke-linejoin:round}
.gp-band.k-2 .rib{fill:var(--arc-rest);fill-opacity:.22;stroke:var(--arc-rest);stroke-opacity:.38}
.gp-band.k-3 .rib{fill:var(--second);fill-opacity:.22;stroke:var(--second);stroke-opacity:.42}
.gp-band.k-4 .rib{fill:var(--rubric);fill-opacity:.24;stroke:var(--rubric);stroke-opacity:.45}
.gp-band.k-ben .rib{fill:var(--mark);fill-opacity:.24;stroke:var(--mark);stroke-opacity:.45}
.gp-band .cap{stroke-width:1}
.gp-band.k-2 .cap{fill:var(--arc-rest);fill-opacity:.32;stroke:var(--arc-rest);stroke-opacity:.5}
.gp-band.k-3 .cap{fill:var(--second);fill-opacity:.36;stroke:var(--second);stroke-opacity:.55}
.gp-band.k-4 .cap{fill:var(--rubric);fill-opacity:.38;stroke:var(--rubric);stroke-opacity:.6}
.gp-band.k-ben .cap{fill:var(--mark);fill-opacity:.38;stroke:var(--mark);stroke-opacity:.6}
.gp-stage.has-sel .gp-band:not(.is-sel):not(.is-hov){opacity:.18}
.gp-band.is-hov{opacity:1}
.gp-band.is-hov .rib{fill:var(--ink-strong);fill-opacity:.28;stroke:var(--ink-strong);stroke-opacity:.7;stroke-width:1.25}
.gp-band.is-hov .cap{fill:var(--ink-strong);fill-opacity:.55;stroke:var(--ink-strong);stroke-opacity:.85}
.gp-band.is-sel{opacity:1}
.gp-band.is-sel .rib{fill:var(--rubric);fill-opacity:.42;stroke:var(--rubric);stroke-opacity:.92;stroke-width:1.6}
.gp-band.is-sel .cap{fill:var(--rubric);fill-opacity:.9;stroke:var(--ink-strong);stroke-opacity:.75;stroke-width:1.2}
.gp-jblock{cursor:pointer;transition:opacity 120ms ease-out}
.gp-jblock .jbar{fill:var(--second);fill-opacity:.45;stroke:var(--second);stroke-width:1.2;rx:3}
.gp-jblock .jlead{stroke:var(--rule-strong);stroke-width:1;stroke-dasharray:2 2}
.gp-jblock .jlbl{fill:var(--ink-strong);font:500 12px var(--ui)}
.gp-stage.has-sel .gp-jblock:not(.is-sel):not(.is-hov){opacity:.35}
.gp-jblock.is-hov .jbar{fill:var(--ink-strong);fill-opacity:.42;stroke:var(--ink-strong)}
.gp-jblock.is-sel .jbar{fill:var(--rubric);fill-opacity:.82;stroke:var(--ink-strong);stroke-width:1.5}
.gp-jblock.is-sel .jlead{stroke:var(--rubric);stroke-dasharray:none;stroke-width:1.4}
.gp-jblock.is-sel .jlbl{fill:var(--rubric);font-weight:600}
.gp-callout-bg{fill:var(--leaf);stroke:var(--rubric);stroke-width:1.2;rx:4}
.gp-callout-tx{fill:var(--ink-strong);font:500 12px var(--mono);font-variant-numeric:tabular-nums}

/* Legend */
.gp-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin:10px 0 0;font:400 .8125rem var(--ui);color:var(--muted)}
.gp-legend span{display:inline-flex;align-items:center;gap:6px}
.gp-legend i{display:inline-block;width:14px;height:10px;border-radius:3px}
.gp-legend .l2{background:var(--arc-rest);opacity:.55}
.gp-legend .l3{background:var(--second);opacity:.65}
.gp-legend .l4{background:var(--rubric);opacity:.72}
.gp-legend .lm{width:6px;height:12px;border-radius:2px;background:var(--mark)}

/* Selection side-by-side passage grid */
.gp-passages{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0 4px}
.gp-pcell{padding:8px 10px;border:1px solid var(--rule-soft);border-radius:8px;background:var(--bg)}
.gp-pcell.empty{opacity:.65}
.gp-pcell .gn{display:block;font:500 .75rem var(--ui);color:var(--muted);margin-bottom:2px}
.gp-pcell a{display:inline-flex;align-items:center;min-height:28px;font:500 .875rem var(--mono);font-variant-numeric:tabular-nums;color:var(--ink-strong)}
.gp-pcell .dash{font:400 .875rem var(--mono);color:var(--muted)}

/* List view equivalent */
.gp-rows{list-style:none;margin:0;padding:0}
.gp-rows li{border-top:1px solid var(--rule-soft)}
.gp-rows li:first-child{border-top:0}
.gp-rows button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:baseline;width:100%;
  border:0;background:none;cursor:pointer;min-height:44px;padding:10px 6px;text-align:start;color:var(--ink-strong);border-radius:6px}
.gp-rows button[aria-current="true"]{background:var(--sel-row)}
.gp-rows .rt{font:500 .9375rem/1.35 var(--read);color:var(--ink-strong)}
.gp-rows .rr{font:400 .8125rem/1.4 var(--mono);font-variant-numeric:tabular-nums;color:var(--muted);grid-column:1 / -1}
.gp-rows .rm{font:400 .8125rem var(--mono);font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap;text-align:end}
.gp-pills{display:inline-flex;gap:3px;margin-right:8px;vertical-align:1px}
.gp-pill{display:inline-block;padding:1px 5px;border-radius:4px;font:500 .75rem/1.25 var(--mono);background:var(--bg);color:var(--ink-strong);border:1px solid var(--rule)}
.gp-pill.off{opacity:.38;border-style:dashed}
@media (hover:hover) and (pointer:fine){
  .gp-rows button:hover{background:var(--hover-row)}
}
@media (max-width:1040px){
  .gp-wrap{grid-template-columns:minmax(0,1fr)}
  .gp-side{position:static}
}
@media (max-width:640px){
  .gp-pair-bar{display:flex}
  .gp-stage{padding:10px 6px 8px}
}
`;

let ro = null, raf = 0;

export async function mount(container, ctx) {
  const {el, fmt, selection, listView, siteHref} = ctx.ui;
  const [data, links, articles] = await Promise.all([
    ctx.load("gospel-parallels"),
    ctx.load("ben-links"),
    ctx.load("articles"),
  ]);
  if (ctx.signal.aborted) return;

  const gospels = data.gospels;
  const artSlugs = links.articles;
  const bands = data.bands;
  const johnOnly = data.johnOnly;
  const maxVerses = Math.max(...gospels.map(g => g.verses));
  /* Open on the item with the most of Ben's own Gospel articles, not one that only series roundups cite */
  const titleOf = new Map(articles.rows.map(r => [r[0], r[1]]));
  const ownArticles = item => item.ben.filter(i => !ROUNDUP.test(titleOf.get(artSlugs[i]) || "")).length;
  const pickDefault = items => items.reduce((best, it) => (!best || ownArticles(it) > ownArticles(best) ? it : best), null);

  const counts = {
    all: bands.length,
    triple: bands.filter(b => b.triple).length,
    john: johnOnly.length,
    ben: bands.filter(b => b.ben.length > 0).length,
  };

  let filter = "all";       // "all" | "triple" | "john" | "ben"
  let showBen = true;
  let pairIdx = 0;          // used when viewport < 640px
  let selectedId = null;    // band.id (number) or johnOnly.id (string like "j1") or chapter key "ch:gi:c"
  let hoverId = null;

  const visibleItems = () => {
    if (filter === "john") return johnOnly;
    if (filter === "triple") return bands.filter(b => b.triple);
    if (filter === "ben") return bands.filter(b => b.ben.length > 0);
    return bands;
  };

  /* ——— DOM ——— */
  container.append(el("style", {text: STYLE}));

  const makeSegBtn = (key, label) => el("button", {
    type: "button",
    "aria-pressed": String(filter === key),
    "data-filter": key,
  }, label, el("span", {class: "c", text: String(counts[key])}));

  const seg = el("div", {class: "cool-seg gp-seg", role: "group", "aria-label": "Filter Gospel parallels"},
    makeSegBtn("all", "All parallels"),
    makeSegBtn("triple", "Triple tradition"),
    makeSegBtn("john", "Only in John"),
    makeSegBtn("ben", "Ben touches"),
  );
  const benBox = el("input", {type: "checkbox", checked: true});
  const controls = el("div", {class: "cool-controls"},
    seg,
    el("label", {class: "cool-check"}, benBox, "Ben’s Gospel marks"),
  );

  const note = el("p", {class: "gp-note"},
    el("strong", {text: "Derived harmony, not a scholarly synopsis. "}),
    "Bands link mutual, mostly in-order OpenBible cross references merged into pericope blocks; labels come from Theographic events where chapters overlap, otherwise chapter ranges.",
  );

  const pairSelect = el("select", {"aria-label": "Gospel columns shown"},
    PAIRS.map((p, i) => el("option", {value: i, text: p[2]})),
  );
  const pairBar = el("label", {class: "gp-pair-bar"}, "Columns", pairSelect);

  const stage = el("div", {class: "gp-stage"});
  const ns = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs = {}) => {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null) n.setAttribute(k, String(v));
    }
    return n;
  };
  const svg = svgEl("svg", {
    tabindex: "0",
    role: "application",
    "aria-label": "Four parallel Gospel columns scaled by verse count with cross-reference bands. Use Up and Down arrow keys to step through passages, Home and End for first and last. The list view below holds the same items.",
  });
  stage.append(svg);

  const legend = el("div", {class: "gp-legend", "aria-hidden": "true"});
  const readout = el("p", {class: "cool-readout", "aria-live": "polite"});
  const sel = selection("Select any band or passage block to compare its parallel references and read Ben’s articles.");
  const side = el("div", {class: "gp-side"}, sel.root);
  const wrap = el("div", {class: "gp-wrap"}, el("div", {}, pairBar, stage, legend, readout), side);

  const lv = listView("List view: Gospel parallels");
  const listUl = el("ul", {class: "gp-rows"});
  lv.body.append(listUl);

  container.append(controls, note, wrap, lv.root);

  /* ——— helpers ——— */
  const isPhone = () => stage.clientWidth > 0 && stage.clientWidth < 560;
  const activeCols = () => isPhone() ? [PAIRS[pairIdx][0], PAIRS[pairIdx][1]] : [0, 1, 2, 3];

  function findItem(id) {
    if (typeof id === "number") return bands.find(b => b.id === id) || null;
    if (typeof id === "string" && id.startsWith("j")) return johnOnly.find(j => j.id === id) || null;
    return null;
  }

  function itemSummary(item) {
    if (!item) return "";
    if (item.span) {
      const n = item.ben.length;
      return `${item.label} · ${item.span[2]} (only in John) · Ben: ${n} ${n === 1 ? "article" : "articles"}`;
    }
    const refs = item.spans.filter(Boolean).map(s => s[2]).join(" · ");
    const n = item.ben.length;
    return `${item.label} · ${refs} · ${fmt(item.votes)} votes · Ben: ${n} ${n === 1 ? "article" : "articles"}`;
  }

  function renderLegend() {
    if (filter === "john") {
      legend.replaceChildren(
        el("span", {}, el("i", {class: "l3"}), "Unique to John (no strong Synoptic parallel)"),
        showBen ? el("span", {}, el("i", {class: "lm"}), "Ben cites these verses") : null,
      );
      return;
    }
    legend.replaceChildren(
      el("span", {}, el("i", {class: "l2"}), "2 Gospels"),
      el("span", {}, el("i", {class: "l3"}), "3 Gospels (Synoptics)"),
      el("span", {}, el("i", {class: "l4"}), "All 4 Gospels"),
      showBen ? el("span", {}, el("i", {class: "lm"}), "Ben cites these verses") : null,
    );
  }

  function renderSelection(item) {
    if (!item) {
      sel.clear();
      return;
    }
    if (item.span) {
      const [s, e, ref, ch] = item.span;
      const vCount = e - s + 1;
      const grid = el("div", {class: "gp-passages"}, gospels.map((g, gi) => {
        if (gi === 3) {
          return el("div", {class: "gp-pcell"},
            el("span", {class: "gn", text: g.name}),
            el("a", {href: siteHref(`#b/${g.slug}/${ch}`), text: ref}),
          );
        }
        return el("div", {class: "gp-pcell empty"},
          el("span", {class: "gn", text: g.name}),
          el("span", {class: "dash", text: "—"}),
        );
      }));
      sel.set({
        title: item.label,
        meta: `Only in John · ${vCount} verses with no strong parallel band in Matthew, Mark or Luke.${item.labelSource === "event" ? " Event label from Theographic Bible Metadata." : ""}`,
        extra: el("div", {}, el("h4", {text: "PASSAGE"}), grid),
        slugs: item.ben.map(i => artSlugs[i]),
      });
      return;
    }

    const kindLabel = item.gospels === 4
      ? "All 4 Gospels (triple tradition + John)"
      : item.triple
        ? "Triple tradition (Matthew, Mark, Luke)"
        : `${item.gospels} Gospels`;
    const labelNote = item.labelSource === "event"
      ? " Event label from Theographic Bible Metadata."
      : " Labelled by chapter range (no multi-Gospel Theographic event matched).";
    const grid = el("div", {class: "gp-passages"}, gospels.map((g, gi) => {
      const sp = item.spans[gi];
      if (!sp) {
        return el("div", {class: "gp-pcell empty"},
          el("span", {class: "gn", text: g.name}),
          el("span", {class: "dash", text: "—"}),
        );
      }
      return el("div", {class: "gp-pcell"},
        el("span", {class: "gn", text: g.name}),
        el("a", {href: siteHref(`#b/${g.slug}/${sp[3]}`), text: sp[2]}),
      );
    }));
    sel.set({
      title: item.label,
      meta: `${kindLabel} · ${fmt(item.votes)} mutual OpenBible votes across ${fmt(item.pairs)} verse pairs.${labelNote}`,
      extra: el("div", {}, el("h4", {text: "PARALLEL PASSAGES"}), grid),
      slugs: item.ben.map(i => artSlugs[i]),
    });
  }

  function renderChapterSelection(gi, chRow) {
    const [c, verses, _s0, _gch, benIdx] = chRow;
    const g = gospels[gi];
    const grid = el("div", {class: "gp-passages"},
      el("div", {class: "gp-pcell"},
        el("span", {class: "gn", text: g.name}),
        el("a", {href: siteHref(`#b/${g.slug}/${c}`), text: `${g.osis} ${c}:1–${verses}`}),
      ),
    );
    readout.textContent = `${g.name} ${c} · ${verses} verses · Ben: ${benIdx.length} ${benIdx.length === 1 ? "article" : "articles"}`;
    sel.set({
      title: `${g.name} ${c}`,
      meta: `${verses} verses in ${g.name}. Select a parallel band to compare across Gospels.`,
      extra: el("div", {}, el("h4", {text: "CHAPTER"}), grid),
      slugs: benIdx.map(i => artSlugs[i]),
    });
  }

  function renderList() {
    const items = visibleItems();
    const filterName = {all: "all derived parallels", triple: "triple tradition", john: "only in John", ben: "passages Ben touches"}[filter];
    lv.root.querySelector("summary").textContent = `List view: ${filterName} (${items.length})`;
    listUl.replaceChildren(...items.map(item => {
      const isJohn = Boolean(item.span);
      const present = isJohn ? [false, false, false, true] : item.spans.map(Boolean);
      const refs = isJohn ? item.span[2] : item.spans.filter(Boolean).map(s => s[2]).join(" · ");
      const pills = el("span", {class: "gp-pills", "aria-hidden": "true"},
        SHORT.map((s, gi) => el("span", {class: present[gi] ? "gp-pill" : "gp-pill off", text: s})),
      );
      const benTxt = item.ben.length ? `${item.ben.length} Ben` : "0 Ben";
      const rightTxt = isJohn ? `${item.span[1] - item.span[0] + 1} v · ${benTxt}` : `${fmt(item.votes)} vts · ${benTxt}`;
      return el("li", {},
        el("button", {
          type: "button",
          "data-item": String(item.id),
          "aria-current": selectedId === item.id ? "true" : null,
          onclick: () => selectItem(item.id, {scrollToPanel: true}),
        },
          el("span", {class: "rt"}, pills, item.label),
          el("span", {class: "rm", text: rightTxt}),
          el("span", {class: "rr", text: refs}),
        ),
      );
    }));
  }

  function updateHighlights() {
    const hasActive = selectedId != null && findItem(selectedId) != null;
    stage.classList.toggle("has-sel", hasActive || hoverId != null);
    svg.querySelectorAll("[data-band-id]").forEach(g => {
      const raw = g.dataset.bandId;
      const id = raw.startsWith("j") ? raw : Number(raw);
      g.classList.toggle("is-sel", id === selectedId);
      g.classList.toggle("is-hov", id === hoverId && id !== selectedId);
    });
    // Reorder active band to top of bands layer so its stroke sits cleanly above neighbours
    const layer = svg.querySelector("#gp-bands-layer");
    if (layer && selectedId != null) {
      const activeNode = layer.querySelector(`[data-band-id="${selectedId}"]`);
      if (activeNode) layer.append(activeNode);
    }
    if (layer && hoverId != null && hoverId !== selectedId) {
      const hovNode = layer.querySelector(`[data-band-id="${hoverId}"]`);
      if (hovNode) layer.append(hovNode);
    }
    // Update selected callout badges
    drawCallouts();
    listUl.querySelectorAll("button[data-item]").forEach(b => {
      b.setAttribute("aria-current", b.dataset.item === String(selectedId) ? "true" : "false");
    });
  }

  let layout = null;

  function drawCallouts() {
    const gCall = svg.querySelector("#gp-callouts");
    if (!gCall || !layout) return;
    gCall.replaceChildren();
    const item = findItem(hoverId ?? selectedId);
    if (!item || item.span) return;
    const {cols, colX, colW, topY, scale, W} = layout;
    cols.forEach((gi, ci) => {
      const sp = item.spans[gi];
      if (!sp) return;
      const yMid = topY + ((sp[0] + sp[1]) / 2) * scale;
      const txt = sp[2];
      const padX = 6, h = 20, w = Math.max(66, txt.length * 7.2 + padX * 2);
      // Place badge centered over the column, clamped cleanly inside viewBox
      let x = colX[ci] + colW / 2 - w / 2;
      x = Math.max(4, Math.min(W - w - 4, x));
      const y = Math.max(topY - 2, yMid - h / 2);
      gCall.append(
        svgEl("rect", {class: "gp-callout-bg", x, y, width: w, height: h}),
      );
      const t = svgEl("text", {class: "gp-callout-tx", x: x + w / 2, y: y + 14, "text-anchor": "middle"});
      t.textContent = txt;
      gCall.append(t);
    });
  }

  function draw() {
    const W = Math.max(300, stage.clientWidth - 24);
    const phone = W < 560;
    const cols = phone ? [PAIRS[pairIdx][0], PAIRS[pairIdx][1]] : [0, 1, 2, 3];
    const nCols = cols.length;
    const topY = 48;
    const colH = phone ? 560 : 620;
    const scale = colH / maxVerses;
    const colW = phone ? 44 : 40;
    const benTrackW = 6;
    const padL = phone ? 42 : 38;
    const padR = phone ? 34 : 34;
    const usable = W - padL - padR - nCols * colW;
    const gap = nCols > 1 ? usable / (nCols - 1) : 0;
    const colX = cols.map((_, i) => padL + i * (colW + gap));
    const H = topY + colH + 18;
    layout = {cols, colX, colW, topY, scale, W, H};

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.replaceChildren();

    const gCols = svgEl("g", {id: "gp-cols-layer"});
    const gBands = svgEl("g", {id: "gp-bands-layer"});
    const gCallouts = svgEl("g", {id: "gp-callouts", "pointer-events": "none"});
    svg.append(gCols, gBands, gCallouts);

    /* 1. Draw the Gospel columns scaled by verse count */
    cols.forEach((gi, ci) => {
      const g = gospels[gi];
      const x = colX[ci];
      const cx = x + colW / 2;
      const subText = `${g.chapters.length} ch · ${g.benTotal} Ben`;
      const halfSub = subText.length * 3.8 + 4;
      const hx = Math.max(halfSub, Math.min(W - halfSub, cx));
      const title = svgEl("text", {class: "gp-col-title", x: hx, y: 17, "text-anchor": "middle"});
      title.textContent = g.name;
      const sub = svgEl("text", {class: "gp-col-sub", x: hx, y: 34, "text-anchor": "middle"});
      sub.textContent = subText;
      gCols.append(title, sub);

      let lastLblY = -99;
      g.chapters.forEach((chRow, chIdx) => {
        const [cNum, vCount, startV] = chRow;
        const y = topY + startV * scale;
        const h = Math.max(1.5, vCount * scale);
        gCols.append(svgEl("rect", {
          class: chIdx % 2 === 0 ? "gp-ch-a" : "gp-ch-b",
          x, y, width: colW, height: h,
        }));
        // Clickable hit target on chapter
        const hit = svgEl("rect", {
          class: "gp-ch-hit", x, y, width: colW, height: h,
          "data-ch-g": gi, "data-ch-i": chIdx,
        });
        gCols.append(hit);

        // Chapter number inside or beside column at >= 12px with collision avoidance
        const midY = y + h / 2;
        if (chIdx === 0 || chIdx === g.chapters.length - 1 || midY - lastLblY >= 17) {
          const tx = svgEl("text", {
            class: "gp-ch-lbl",
            x: x - (showBen ? benTrackW + 5 : 5),
            y: midY + 4,
            "text-anchor": "end",
          });
          tx.textContent = String(cNum);
          gCols.append(tx);
          lastLblY = midY;
        }
      });

      // Outer border around the scaled column
      gCols.append(svgEl("rect", {
        x, y: topY, width: colW, height: g.verses * scale,
        fill: "none", stroke: "var(--rule-strong)", "stroke-width": 1, rx: 3, "pointer-events": "none",
      }));

      // Ben's Gospel citation marks along the left margin of each column
      if (showBen) {
        const bx = x - benTrackW - 2;
        // Merge overlapping/adjacent marks visually into crisp ticks while keeping exact verse positions
        g.benMarks.forEach(([sv, ev]) => {
          const y = topY + sv * scale;
          const h = Math.max(2.2, (ev - sv + 1) * scale);
          gCols.append(svgEl("rect", {
            class: "gp-ben-bar", x: bx, y, width: benTrackW - 1.5, height: h, rx: 1,
          }));
        });
      }
    });

    /* 2. Draw either John-only blocks or parallel cross-Gospel bands */
    if (filter === "john") {
      const jCi = cols.indexOf(3);
      if (jCi >= 0) {
        const jx = colX[jCi];
        // Compute non-overlapping Y label positions in the open channel to the left of John
        const labelX = jx - (showBen ? benTrackW + 26 : 20);
        const minGap = 17;
        const placed = johnOnly.map(jb => {
          const [s, e] = jb.span;
          const y1 = topY + s * scale;
          const y2 = topY + (e + 1) * scale;
          return {jb, y1, y2, mid: (y1 + y2) / 2, ly: (y1 + y2) / 2};
        });
        for (let i = 1; i < placed.length; i++) {
          if (placed[i].ly - placed[i - 1].ly < minGap) {
            placed[i].ly = placed[i - 1].ly + minGap;
          }
        }
        for (let i = placed.length - 2; i >= 0; i--) {
          if (placed[i + 1].ly - placed[i].ly < minGap) {
            placed[i].ly = placed[i + 1].ly - minGap;
          }
        }
        placed.forEach(({jb, y1, y2, mid, ly}) => {
          const grp = svgEl("g", {class: "gp-jblock", "data-band-id": jb.id});
          const h = Math.max(6, y2 - y1);
          grp.append(svgEl("rect", {class: "jbar", x: jx + 2, y: y1, width: colW - 4, height: h}));
          // Leader line and readable 12px label placed cleanly to the left of John's column
          const shortLbl = jb.label.length > 26 ? jb.label.slice(0, 25).trimEnd() + "…" : jb.label;
          grp.append(svgEl("path", {
            class: "jlead",
            d: `M${jx + 1},${mid.toFixed(1)} L${(labelX + 4).toFixed(1)},${ly.toFixed(1)}`,
          }));
          const t = svgEl("text", {class: "jlbl", x: labelX, y: (ly + 4).toFixed(1), "text-anchor": "end"});
          t.textContent = shortLbl;
          grp.append(t);
          gBands.append(grp);
        });
      }
    } else {
      const items = visibleItems();
      // Draw 2-Gospel bands first, then 3-Gospel, then 4-Gospel on top
      const ordered = [...items].sort((a, b) => a.gospels - b.gospels || a.votes - b.votes);
      ordered.forEach(bd => {
        const present = [];
        cols.forEach((gi, ci) => {
          if (bd.spans[gi]) present.push({gi, ci, sp: bd.spans[gi]});
        });
        if (!present.length) return;
        // On phone 2-column view, only draw ribbons that connect BOTH visible columns (keeps view super clean)
        if (phone && present.length < 2) return;

        const kindClass = filter === "ben" ? "k-ben" : `k-${bd.gospels}`;
        const grp = svgEl("g", {class: `gp-band ${kindClass}`, "data-band-id": bd.id});

        // Draw smooth cubic Bezier ribbons between consecutive present columns
        for (let k = 0; k < present.length - 1; k++) {
          const L = present[k], R = present[k + 1];
          const x1 = colX[L.ci] + colW;
          const x2 = colX[R.ci];
          const y1a = topY + L.sp[0] * scale;
          const y1b = Math.max(y1a + 3.5, topY + (L.sp[1] + 1) * scale);
          const y2a = topY + R.sp[0] * scale;
          const y2b = Math.max(y2a + 3.5, topY + (R.sp[1] + 1) * scale);
          const dx = (x2 - x1) * 0.48;
          const d = [
            `M${x1.toFixed(1)},${y1a.toFixed(1)}`,
            `C${(x1 + dx).toFixed(1)},${y1a.toFixed(1)} ${(x2 - dx).toFixed(1)},${y2a.toFixed(1)} ${x2.toFixed(1)},${y2a.toFixed(1)}`,
            `L${x2.toFixed(1)},${y2b.toFixed(1)}`,
            `C${(x2 - dx).toFixed(1)},${y2b.toFixed(1)} ${(x1 + dx).toFixed(1)},${y1b.toFixed(1)} ${x1.toFixed(1)},${y1b.toFixed(1)}`,
            "Z",
          ].join(" ");
          grp.append(svgEl("path", {class: "rib", d}));
        }

        // Draw passage caps inside each participating column
        present.forEach(({ci, sp}) => {
          const y = topY + sp[0] * scale;
          const h = Math.max(3.5, (sp[1] - sp[0] + 1) * scale);
          grp.append(svgEl("rect", {
            class: "cap", x: colX[ci] + 1, y, width: colW - 2, height: h, rx: 1.5,
          }));
        });

        gBands.append(grp);
      });
    }

    updateHighlights();
  }

  function selectItem(id, {scrollToPanel = false} = {}) {
    const item = findItem(id);
    if (!item) return;
    selectedId = id;
    // On phone 2-column view, switch to a column pair that actually displays this item
    if (isPhone()) {
      if (item.span) {
        if (!PAIRS[pairIdx].slice(0, 2).includes(3)) {
          pairIdx = 2; // Luke ↔ John
          pairSelect.value = String(pairIdx);
          draw();
        }
      } else {
        const curCols = PAIRS[pairIdx].slice(0, 2);
        if (!(item.spans[curCols[0]] && item.spans[curCols[1]])) {
          const best = PAIRS.findIndex(([a, b]) => item.spans[a] && item.spans[b]);
          if (best >= 0) {
            pairIdx = best;
            pairSelect.value = String(pairIdx);
            draw();
          }
        }
      }
    }
    readout.textContent = itemSummary(item);
    renderSelection(item);
    updateHighlights();
    if (scrollToPanel) sel.root.scrollIntoView({block: "nearest"});
  }

  function applyFilter(next) {
    filter = next;
    seg.querySelectorAll("button").forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.filter === filter));
    });
    if (filter === "john" && isPhone() && !PAIRS[pairIdx].slice(0, 2).includes(3)) {
      pairIdx = 2; // Luke ↔ John so John's column is on screen
      pairSelect.value = String(pairIdx);
    }
    const items = visibleItems();
    const stillHere = items.some(it => it.id === selectedId);
    if (!stillHere && items.length) {
      // The current item left the filter: open on the one with the most of Ben’s own articles
      selectedId = pickDefault(items).id;
    }
    renderLegend();
    renderList();
    draw();
    const cur = findItem(selectedId);
    if (cur) {
      readout.textContent = itemSummary(cur);
      renderSelection(cur);
    }
  }

  /* ——— events ——— */
  seg.addEventListener("click", e => {
    const f = e.target.closest("[data-filter]")?.dataset.filter;
    if (f && f !== filter) applyFilter(f);
  });

  benBox.addEventListener("change", () => {
    showBen = benBox.checked;
    renderLegend();
    draw();
  });

  pairSelect.addEventListener("change", () => {
    pairIdx = Number(pairSelect.value);
    draw();
  });

  svg.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const node = e.target.closest("[data-band-id]");
    const next = node ? (node.dataset.bandId.startsWith("j") ? node.dataset.bandId : Number(node.dataset.bandId)) : null;
    if (next === hoverId) return;
    hoverId = next;
    updateHighlights();
    const shown = findItem(hoverId ?? selectedId);
    if (shown) readout.textContent = itemSummary(shown);
  });

  svg.addEventListener("pointerleave", () => {
    if (hoverId == null) return;
    hoverId = null;
    updateHighlights();
    const shown = findItem(selectedId);
    if (shown) readout.textContent = itemSummary(shown);
  });

  svg.addEventListener("click", e => {
    const bandNode = e.target.closest("[data-band-id]");
    if (bandNode) {
      const raw = bandNode.dataset.bandId;
      selectItem(raw.startsWith("j") ? raw : Number(raw));
      return;
    }
    const chNode = e.target.closest("[data-ch-g]");
    if (chNode) {
      const gi = Number(chNode.dataset.chG);
      const ci = Number(chNode.dataset.chI);
      selectedId = null;
      hoverId = null;
      updateHighlights();
      renderChapterSelection(gi, gospels[gi].chapters[ci]);
    }
  });

  svg.addEventListener("keydown", e => {
    const items = visibleItems();
    if (!items.length) return;
    const curIdx = Math.max(0, items.findIndex(it => it.id === selectedId));
    const delta = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 8, PageUp: -8}[e.key];
    let nextIdx = null;
    if (delta != null) nextIdx = Math.max(0, Math.min(items.length - 1, curIdx + delta));
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = items.length - 1;
    if (nextIdx == null) return;
    e.preventDefault();
    selectItem(items[nextIdx].id);
  });

  /* ——— initial render & resize observer (on-demand only) ——— */
  const defaultBand = pickDefault(bands);
  selectedId = defaultBand ? defaultBand.id : null;

  ro = new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(draw);
  });
  ro.observe(stage);

  renderLegend();
  renderList();
  draw();
  if (defaultBand) {
    readout.textContent = itemSummary(defaultBand);
    renderSelection(defaultBand);
  }
}

export function unmount() {
  ro?.disconnect();
  ro = null;
  cancelAnimationFrame(raf);
}
