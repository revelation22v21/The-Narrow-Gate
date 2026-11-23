/* Books × books: OpenBible's chapter links summed into a 66 × 66 book matrix, with Ben's article pairs on top. */
export const meta = {
  title: "Books × books",
  shows: "How often each pair of the 66 books cross-reference each other, summed from OpenBible’s chapter links, with a dot where Ben’s articles set passages from the two books side by side.",
  leavesOut: "links inside a single chapter, links readers voted down, and which way a reference points.",
  credit: 'Cross references: <a href="https://www.openbible.info/labs/cross-references/">OpenBible.info</a>, CC BY 4.0. Articles: B.J.E. (Ben) Van Noort. After <a href="https://viz.bible/bible-cross-references-between-books-gallery/">OpenBible’s Bible Cross References Between Books</a>.',
};

const N = 66;
const SECTION = {"Pentateuch": "Law", "History": "History", "Wisdom": "Wisdom", "Major Prophets": "Prophets", "Minor Prophets": "Prophets",
  "Gospels": "Gospels", "Acts": "Acts", "Pauline Epistles": "Paul", "General Epistles": "Letters", "Prophecy": "Revelation"};
const STYLE = `
.bx{display:grid;grid-template-columns:minmax(0,720px) minmax(0,1fr);gap:24px 32px;align-items:start}
.bx-matrix svg{display:block;width:100%;height:auto;touch-action:manipulation;border-radius:6px}
.bx-matrix svg:focus-visible{outline:2px solid var(--focus);outline-offset:3px}
.bx .s1{fill:var(--heat-1)}.bx .s2{fill:var(--heat-2)}.bx .s3{fill:var(--heat-3)}.bx .s4{fill:var(--heat-4)}.bx .s5{fill:var(--heat-5)}
.bx .bg{fill:var(--leaf)}.bx .sep{stroke:var(--rule-strong);stroke-width:1}
.bx .lbl{fill:var(--muted);font:400 12px var(--ui)}
.bx .dot{fill:var(--mark);stroke:var(--leaf);stroke-width:1}
.bx .hov{fill:none;stroke:var(--ink-strong);stroke-width:1.5}
.bx .cur{fill:none;stroke:var(--focus);stroke-width:2}
.bx .band{fill:var(--sel)}
.bx-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin:10px 0 0;font:400 .8125rem var(--ui);color:var(--muted)}
.bx-legend i{display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;margin-right:4px;box-shadow:inset 0 0 0 1px var(--rule-soft)}
.bx-legend .d{width:9px;height:9px;border-radius:50%;background:var(--mark);box-shadow:none;margin:0 6px 0 2px}
.bx-pairs{list-style:none;margin:6px 0 0;padding:0}
.bx-pairs li{display:flex;gap:6px 10px;align-items:baseline;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--rule-soft)}
.bx-pairs a{font:400 .875rem var(--mono);color:var(--ink-strong)}
.bx-pairs .n{margin-left:auto;font:400 .8125rem var(--mono);color:var(--muted)}
.bx-tables{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:8px 32px}
.bx-tables h3{font:600 1rem var(--read);margin:12px 0 4px;color:var(--ink-strong)}
.bx-rows{list-style:none;margin:0;padding:0}
.bx-rows button{display:flex;width:100%;gap:12px;align-items:baseline;border:0;border-top:1px solid var(--rule-soft);background:none;cursor:pointer;
  min-height:44px;padding:6px 0;text-align:start;font:400 .9375rem var(--ui);color:var(--ink-strong)}
.bx-rows button span{margin-left:auto;font:400 .8125rem var(--mono);color:var(--muted);white-space:nowrap}
.bx-pick{display:flex;align-items:center;gap:8px;margin:12px 0 4px;font:400 .875rem var(--ui)}
.bx-pick select{min-height:44px;font:400 1rem var(--ui);padding:0 8px;border:1px solid var(--rule);border-radius:8px;background:var(--bg);color:var(--ink-strong)}
@media (hover:hover) and (pointer:fine){.bx-rows button:hover{background:var(--hover-row)}}
@media (max-width:1040px){.bx{grid-template-columns:minmax(0,1fr)}}`;

let ro = null, raf = 0;

export async function mount(container, ctx) {
  const {el, fmt, selection, listView, siteHref} = ctx.ui;
  const [xref, booksData, links] = await Promise.all([ctx.load("xref-chapters"), ctx.load("books"), ctx.load("ben-links")]);
  if (ctx.signal.aborted) return;
  const books = booksData.rows.map(([osis, name, slug, group, t, chapters, start]) => ({osis, name, slug, group, chapters, start, sec: SECTION[group]}));
  const art = links.articles;

  /* ——— data: cell = a * 66 + b, symmetric ——— */
  const bookOf = xref.chapters.map(c => c[0]);
  const count = new Float64Array(N * N), pairs = new Uint32Array(N * N), top = new Map();
  for (const [ca, cb, n] of xref.links) {  // links arrive strongest first, so the first five per cell are its top five
    const a = bookOf[ca], b = bookOf[cb];
    for (const cell of a === b ? [a * N + a] : [a * N + b, b * N + a]) {
      count[cell] += n; pairs[cell]++;
      const t = top.get(cell) || [];
      if (t.length < 5) { t.push([ca, cb, n]); top.set(cell, t); }
    }
  }
  const benPair = new Map();
  links.sideBooks.forEach((bs, ai) => {
    const cells = bs.length === 1 ? [bs[0] * N + bs[0]] : bs.flatMap((a, i) => bs.slice(i + 1).flatMap(b => [a * N + b, b * N + a]));
    cells.forEach(c => { if (!benPair.has(c)) benPair.set(c, []); benPair.get(c).push(ai); });
  });
  const citeBoth = (a, b) => { const s = new Set(links.books[a]); return links.books[b].filter(i => s.has(i)); };

  /* ——— heat steps: quantiles of the non-zero cells, so colour lands on the top few percent only ——— */
  let mode = "links", showBen = true;
  const value = c => mode === "links" ? count[c] : count[c] / (books[(c / N) | 0].chapters * books[c % N].chapters);
  let cuts = [];
  function computeCuts() {
    const v = [];
    for (let c = 0; c < N * N; c++) if (count[c]) v.push(value(c));
    v.sort((x, y) => x - y);
    cuts = [0.5, 0.8, 0.93, 0.98].map(q => v[Math.floor(q * (v.length - 1))]);
  }
  const step = c => { const x = value(c); let s = 1; for (const k of cuts) if (x > k) s++; return s; };

  /* ——— DOM ——— */
  container.append(el("style", {text: STYLE}));
  const segBtn = (m, label) => el("button", {type: "button", "aria-pressed": String(mode === m), "data-mode": m, text: label});
  const seg = el("div", {class: "cool-seg", role: "group", "aria-label": "Shade cells by"}, segBtn("links", "Total links"), segBtn("density", "Links per chapter pair"));
  const benBox = el("input", {type: "checkbox", checked: true});
  const controls = el("div", {class: "cool-controls"}, seg, el("label", {class: "cool-check"}, benBox, "Ben’s article pairs"));
  const matrix = el("div", {class: "bx-matrix"});
  const readout = el("p", {class: "cool-readout", "aria-live": "polite"});
  const legend = el("div", {class: "bx-legend", "aria-hidden": "true"});
  const sel = selection("Select a cell to see the two books’ strongest chapter links and Ben’s articles.");
  container.append(controls, el("div", {class: "bx"}, el("div", {}, matrix, legend, readout), sel.root));

  const ns = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const svg = svgEl("svg", {tabindex: "0", role: "application",
    "aria-label": "Book by book matrix, Genesis top left. Arrow keys move between cells, Page Up and Page Down jump by section. The list view below has the same pairs."});
  matrix.append(svg);
  let geo = null, cur = null, hov = null;

  const sections = [];
  books.forEach((b, i) => { if (!sections.length || sections.at(-1).name !== b.sec) sections.push({name: b.sec, start: i, end: i}); else sections.at(-1).end = i; });

  function draw() {
    const W = matrix.clientWidth;
    if (!W) return;
    const wide = W >= 560;
    const L = wide ? 78 : 64, T = wide ? 22 : 4;
    const cell = Math.max(3, (W - L - 2) / N);
    const S = cell * N;
    geo = {L, T, cell};
    svg.setAttribute("viewBox", `0 0 ${L + S + 2} ${T + S + 2}`);
    svg.replaceChildren();
    const g = svgEl("g", {});
    g.append(svgEl("rect", {class: "bg", x: L, y: T, width: S, height: S}));
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const c = a * N + b;
      if (count[c]) g.append(svgEl("rect", {class: "s" + step(c), x: L + b * cell, y: T + a * cell, width: cell + 0.3, height: cell + 0.3}));
    }
    let lastY = -99, lastX = -99;
    sections.forEach(s => {
      const p0 = s.start * cell;
      if (s.start) {
        g.append(svgEl("line", {class: "sep", x1: L, x2: L + S, y1: T + p0, y2: T + p0}));
        g.append(svgEl("line", {class: "sep", y1: T, y2: T + S, x1: L + p0, x2: L + p0}));
      }
      const mid = (s.start + s.end + 1) / 2 * cell;
      if (mid - lastY >= 15) { const t = svgEl("text", {class: "lbl", x: L - 6, y: T + mid + 4, "text-anchor": "end"}); t.textContent = s.name; g.append(t); lastY = mid; }
      const w = s.name.length * 6.6;
      if (wide && mid - w / 2 - lastX >= 6) { const t = svgEl("text", {class: "lbl", x: L + mid, y: T - 7, "text-anchor": "middle"}); t.textContent = s.name; g.append(t); lastX = mid + w / 2; }
    });
    svg.append(g);
    if (showBen) {
      const dots = svgEl("g", {});
      benPair.forEach((list, c) => {
        const a = (c / N) | 0, b = c % N;
        dots.append(svgEl("circle", {class: "dot", cx: L + (b + 0.5) * cell, cy: T + (a + 0.5) * cell, r: Math.min(cell * 0.48, 1.4 + Math.sqrt(list.length) * cell * 0.16)}));
      });
      svg.append(dots);
    }
    svg.append(svgEl("rect", {class: "hov", id: "bx-hov", visibility: "hidden", width: cell, height: cell}));
    svg.append(svgEl("rect", {class: "cur", id: "bx-cur", visibility: "hidden", width: cell, height: cell}));
    place("bx-hov", hov); place("bx-cur", cur);
  }
  function place(id, c) {
    const r = svg.querySelector("#" + id);
    if (!r || !geo) return;
    if (c == null) { r.setAttribute("visibility", "hidden"); return; }
    r.setAttribute("x", geo.L + (c % N) * geo.cell);
    r.setAttribute("y", geo.T + ((c / N) | 0) * geo.cell);
    r.setAttribute("visibility", "visible");
  }
  function drawLegend() {
    const lab = mode === "links" ? "cross references" : "links per chapter pair";
    const f = x => mode === "links" ? fmt(Math.round(x)) : x.toFixed(2);
    legend.replaceChildren(
      el("span", {}, el("i", {style: "background:var(--heat-1)"}), `fewer ${lab}`),
      el("span", {}, el("i", {style: "background:var(--heat-3)"}), `above ${f(cuts[1])}`),
      el("span", {}, el("i", {style: "background:var(--heat-5)"}), `top 2%, above ${f(cuts[3])}`),
      showBen ? el("span", {}, el("i", {class: "d"}), "Ben sets the two books side by side") : null);
  }

  const name = c => { const a = (c / N) | 0, b = c % N; return a === b ? `Within ${books[a].name}` : `${books[a].name} × ${books[b].name}`; };
  const describe = c => {
    const n = (benPair.get(c) || []).length;
    return `${name(c)} · ${fmt(count[c])} cross references across ${fmt(pairs[c])} chapter pairs · Ben: ${n} ${n === 1 ? "article" : "articles"}`;
  };
  const chRef = g => { const [b, c] = xref.chapters[g]; return {text: `${books[b].osis} ${c}`, href: siteHref(`#b/${books[b].slug}/${c}`)}; };

  function select(c, {focus = false} = {}) {
    cur = c;
    place("bx-cur", c);
    readout.textContent = describe(c);
    const a = (c / N) | 0, b = c % N;
    const sideArts = benPair.get(c) || [];
    const side = new Set(sideArts);
    const both = citeBoth(a, b).filter(i => !side.has(i));
    const list = el("ul", {class: "bx-pairs"}, (top.get(c) || []).map(([x, y, n]) => {
      const p = chRef(x), q = chRef(y);
      return el("li", {}, el("a", {href: p.href, text: p.text}), "↔", el("a", {href: q.href, text: q.text}), el("span", {class: "n", text: fmt(n)}));
    }));
    sel.set({
      title: name(c),
      meta: `${fmt(count[c])} cross references across ${fmt(pairs[c])} chapter pairs. ${sideArts.length} of Ben’s articles set the two side by side${both.length ? `; ${both.length} more cite both` : ""}.`,
      extra: count[c] ? el("div", {}, el("h4", {text: "STRONGEST CHAPTER LINKS"}), list) : null,
      slugs: [...sideArts, ...both].map(i => art[i]),
    });
    if (focus) sel.root.scrollIntoView({block: "nearest"});
  }
  function cellAt(e) {
    const r = svg.getBoundingClientRect(), k = r.width / svg.viewBox.baseVal.width;
    const b = Math.floor(((e.clientX - r.left) / k - geo.L) / geo.cell), a = Math.floor(((e.clientY - r.top) / k - geo.T) / geo.cell);
    return a >= 0 && a < N && b >= 0 && b < N ? a * N + b : null;
  }
  svg.addEventListener("pointermove", e => {
    const c = cellAt(e);
    if (c === hov) return;
    hov = c; place("bx-hov", c);
    readout.textContent = describe(c ?? cur);
  });
  svg.addEventListener("pointerleave", () => { hov = null; place("bx-hov", null); if (cur != null) readout.textContent = describe(cur); });
  svg.addEventListener("click", e => { const c = cellAt(e); if (c != null) select(c); });
  svg.addEventListener("keydown", e => {
    const c = cur ?? 0, a = (c / N) | 0, b = c % N;
    const secOf = i => sections.findIndex(s => i >= s.start && i <= s.end);
    const jump = (i, d) => sections[Math.max(0, Math.min(sections.length - 1, secOf(i) + d))].start;
    const next = {ArrowUp: [a - 1, b], ArrowDown: [a + 1, b], ArrowLeft: [a, b - 1], ArrowRight: [a, b + 1],
      PageUp: [jump(a, -1), b], PageDown: [jump(a, 1), b], Home: [a, 0], End: [a, N - 1]}[e.key];
    if (!next) return;
    e.preventDefault();
    const [na, nb] = next.map(v => Math.max(0, Math.min(N - 1, v)));
    select(na * N + nb);
  });
  seg.addEventListener("click", e => {
    const m = e.target.closest("[data-mode]")?.dataset.mode;
    if (!m || m === mode) return;
    mode = m;
    seg.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.mode === mode)));
    computeCuts(); draw(); drawLegend();
  });
  benBox.addEventListener("change", () => { showBen = benBox.checked; draw(); drawLegend(); });

  /* ——— list equivalent ——— */
  const lv = listView("List view: book pairs");
  const rowBtn = (c, right) => el("li", {}, el("button", {type: "button", onclick: () => select(c, {focus: true})}, name(c), el("span", {text: right})));
  const upper = [];
  for (let a = 0; a < N; a++) for (let b = a; b < N; b++) upper.push(a * N + b);
  const benRows = upper.filter(c => benPair.has(c)).sort((x, y) => benPair.get(y).length - benPair.get(x).length || count[y] - count[x]);
  const strong = upper.filter(c => (c / N | 0) !== c % N).sort((x, y) => count[y] - count[x]).slice(0, 30);
  const pick = el("select", {"aria-label": "Book"}, books.map((b, i) => el("option", {value: i, text: b.name})));
  const partners = el("ul", {class: "bx-rows"});
  const showPartners = () => {
    const a = +pick.value;
    const row = [...Array(N).keys()].map(b => a * N + b).filter(c => count[c]).sort((x, y) => count[y] - count[x]).slice(0, 15);
    partners.replaceChildren(...row.map(c => rowBtn(c, `${fmt(count[c])} links · Ben ${(benPair.get(c) || []).length}`)));
  };
  pick.addEventListener("change", showPartners);
  lv.body.append(el("div", {class: "bx-tables"},
    el("div", {}, el("h3", {text: `Pairs Ben sets side by side (${benRows.length})`}),
      el("ul", {class: "bx-rows"}, benRows.map(c => rowBtn(c, `${benPair.get(c).length} art. · ${fmt(count[c])} links`)))),
    el("div", {}, el("h3", {text: "Strongest pairs of different books"}), el("ul", {class: "bx-rows"}, strong.map(c => rowBtn(c, `${fmt(count[c])} links`)))),
    el("div", {}, el("h3", {text: "One book’s partners"}), el("label", {class: "bx-pick"}, "Book", pick), partners)));
  container.append(lv.root);
  showPartners();

  computeCuts();
  ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); });
  ro.observe(matrix);
  draw(); drawLegend();
  select(benRows[0]);
}

export function unmount() {
  ro?.disconnect();
  ro = null;
  cancelAnimationFrame(raf);
}
