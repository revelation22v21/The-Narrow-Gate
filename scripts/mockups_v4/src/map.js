/* Map page, from v3 07-arc-map: the band of 1,189 chapters, its list equivalent, book zoom and the books index.
   mountMap(root, D, sub) draws into root and returns {route(sub), title, destroy()}. Articles open in the reader's article view. */
function mountMap(root, DATA, sub) {
const ac = new AbortController(), sig = { signal: ac.signal };
const MAP_ABBR = ["Gen", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1 Sam", "2 Sam", "1 Kgs", "2 Kgs", "1 Chr", "2 Chr", "Ezra", "Neh", "Esth", "Job",
  "Ps", "Prov", "Eccl", "Song", "Isa", "Jer", "Lam", "Ezek", "Dan", "Hos", "Joel", "Amos", "Obad", "Jonah", "Mic", "Nah", "Hab", "Zeph", "Hag",
  "Zech", "Mal", "Matt", "Mark", "Luke", "John", "Acts", "Rom", "1 Cor", "2 Cor", "Gal", "Eph", "Phil", "Col", "1 Thess", "2 Thess", "1 Tim",
  "2 Tim", "Titus", "Phlm", "Heb", "Jas", "1 Pet", "2 Pet", "1 John", "2 John", "3 John", "Jude", "Rev"];
let chapter0 = 0;
const D = {
  books: DATA.books.map((b, i) => { const o = { name: b.n, slug: b.s, abbr: MAP_ABBR[i], ch: b.ch, start: chapter0, t: b.t, group: b.grp }; chapter0 += b.ch; return o; }),
  articles: DATA.arts.map(a => ({ slug: a.s, title: a.t, sab: a.sab, books: a.bk.map(i => DATA.books[i].n),
    sides: a.m.sp.map(([label, ref, p]) => ({ label, ref, p })), cites: a.m.c, kind: a.m.k, anchor: a.m.a })),
};
const VERSES = DATA.verses.map(v => ({ ref: v.r, text: v.t, svg: v.e, p: v.p }));
root.innerHTML = `
  <section id="v-home" class="wrap map-view" data-map-view="home" hidden>
    <div class="lede">
      <div><h1>Passage map</h1><p class="lede-sub">199 articles by Ben Van Noort, linked by the passages he compares.</p></div>
      <a class="jump" href="#atlas" data-jump>Browse as a list</a>
    </div>
    <div class="map-tools">
      <form class="find" role="search" data-find>
        <label class="vh" for="mapq">Filter the map</label>
        <svg class="glass" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.75"/><path d="m10.5 10.5 3.5 3.5"/></svg>
        <input id="mapq" type="search" placeholder="Filter, e.g. Josiah or Matthew 27" autocomplete="off" spellcheck="false" enterkeyhint="search">
        <button type="button" class="clear" aria-label="Clear filter" hidden data-clear><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m3 3 8 8M11 3l-8 8"/></svg></button>
      </form>
      <nav class="seg map-mode" aria-label="Map view"><a href="#map" data-mode="parallel">Parallel</a><a href="#map/space" data-mode="space">Space</a></nav>
      <a class="jump" href="#map/books">All 66 books</a>
    </div>
    <section id="map-space" class="map-space" data-map-space hidden aria-label="Space view">
      <div class="space-stage" data-space-stage></div>
      <p class="space-note">The 3D view could not load. Parallel and the list below show the same 199 articles.</p>
    </section>
    <figure class="verse verse-top" data-verse-top></figure>
    <div class="mapbox" data-mapbox></div>
    <div class="cap idle" data-cap aria-live="off"></div>
    <div class="legend" data-legend></div>
    <section class="atlas" id="atlas" aria-labelledby="atlas-h" tabindex="-1">
      <div class="sec-h"><h2 id="atlas-h">All articles</h2><p class="count" role="status" data-count></p></div>
      <div data-atlas></div>
    </section>
  </section>
  <section id="v-book" class="wrap map-view" data-map-view="book" hidden></section>
  <section id="v-books" class="wrap map-view" data-map-view="books" hidden></section>`;
const BOOKS = D.books, TOTAL = 1189, NT0 = BOOKS[39].start;
const SHORT = 'Gen Ex Lv Nu Dt Jos Jdg Ru 1S 2S 1K 2K 1Ch 2Ch Ezr Ne Es Jb Ps Pr Ec So Is Je La Ez Da Ho Jl Am Ob Jon Mi Na Hb Zp Hg Zc Ml Mt Mk Lk Jn Ac Ro 1Co 2Co Ga Ep Ph Col 1Th 2Th 1Ti 2Ti Ti Phm He Ja 1P 2P 1J 2J 3J Jd Re'.split(' ');
const GROUP = { 'Pentateuch': 'Law', 'History': 'History', 'Wisdom': 'Wisdom', 'Major Prophets': 'Prophets', 'Minor Prophets': 'The Twelve',
  'Gospels': 'Gospels', 'Acts': 'Acts', 'Pauline Epistles': 'Paul', 'General Epistles': 'Letters', 'Prophecy': 'Rev.' };
const REACH = { near: 'within one book', across: 'across books', span: 'Old Testament to New' };
const RANK = { near: 0, across: 1, span: 2 };
const LETTERS = 'ABCD';
const mqPhone = matchMedia('(max-width: 720px)');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, one, many) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const $ = (s, el = root) => el.querySelector(s);  // scoped to the map: the drawer's book links carry data-count too

const bookIdx = p => { let lo = 0, hi = 65; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (BOOKS[m].start <= p) lo = m; else hi = m - 1; } return lo; };
const chOf = p => Math.floor(p - BOOKS[bookIdx(p)].start) + 1;
const reachOf = (p, q) => bookIdx(p) === bookIdx(q) ? 'near' : ((p < NT0) === (q < NT0) ? 'across' : 'span');

/* ── model ───────────────────────────────────────── */
const ARTS = D.articles;
const BY = new Map(ARTS.map(a => [a.slug, a]));
for (const a of ARTS) {
  const pts = [];
  if (a.kind === 'arc') a.sides.forEach((s, i) => { if (s.p != null) pts.push({ p: s.p, k: LETTERS[i], lbl: s.label, ref: s.ref }); });
  else if (a.kind === 'cite') { const seen = new Set(); for (const [r, p] of a.cites) if (!seen.has(p)) { seen.add(p); pts.push({ p, k: LETTERS[pts.length], lbl: '', ref: r }); } }
  a.pts = pts;
  a.arcs = [];
  if (pts.length >= 2) {
    const o = pts.reduce((m, q) => q.p < m.p ? q : m);
    for (const q of pts) if (q !== o && q.p !== o.p) a.arcs.push({ a, p1: o.p, p2: q.p, from: o, to: q, reach: reachOf(o.p, q.p) });
  }
  a.reach = a.arcs.length ? a.arcs.reduce((m, r) => RANK[r.reach] > RANK[m] ? r.reach : m, 'near') : null;
  a.span = a.arcs.reduce((m, r) => Math.max(m, r.p2 - r.p1), 0);
  a.hay = [a.title, a.sab && `sab ${a.sab}`, ...a.books, ...a.sides.map(s => s.label + ' ' + s.ref), ...a.cites.map(c => c[0])].join(' ').toLowerCase().replace(/[’']/g, '');
  a.bookSet = new Set([...a.pts.map(q => bookIdx(q.p)), ...a.cites.map(c => bookIdx(c[1]))]);
  a.books.forEach(n => { const i = BOOKS.findIndex(b => b.name === n); if (i >= 0) a.bookSet.add(i); });
}
const ORDER = ARTS.slice().sort((x, y) => (x.anchor ?? 1e9) - (y.anchor ?? 1e9) || x.title.localeCompare(y.title));
const ORDER_IX = new Map(ORDER.map((a, i) => [a.slug, i]));
const ON_BAND = ORDER.filter(a => a.anchor != null);
BOOKS.forEach((b, i) => { b.i = i; b.arts = ORDER.filter(a => a.bookSet.has(i)); });

/* ── state ───────────────────────────────────────── */
const state = { q: '', active: null, pinned: null, view: '', mode: 'parallel', homeScroll: 0, ptr: 'mouse' };
const verse = VERSES[Math.floor(Math.random() * VERSES.length)];
const matches = a => { if (!state.q) return true; return state.q.split(/\s+/).every(t => a.hay.includes(t)); };

/* ── geometry ────────────────────────────────────── */
function axis(c0, c1, off, len, gap) {
  const useGap = gap && c0 < NT0 && c1 > NT0 ? gap : 0;
  const k = (len - useGap) / (c1 - c0);
  const f = p => off + (p - c0) * k + (useGap && p >= NT0 ? useGap : 0);
  f.k = k; return f;
}
function arcD(a1, a2, h, base, vertical, dir = 1) {
  const r = Math.max((a2 - a1) / 2, 0.4), sweep = dir > 0 ? 1 : 0;
  return vertical
    ? `M${base.toFixed(1)} ${a1.toFixed(1)}A${h.toFixed(1)} ${r.toFixed(2)} 0 0 ${sweep} ${base.toFixed(1)} ${(a1 + 2 * r).toFixed(1)}`
    : `M${a1.toFixed(1)} ${base.toFixed(1)}A${r.toFixed(2)} ${h.toFixed(1)} 0 0 ${sweep} ${(a1 + 2 * r).toFixed(1)} ${base.toFixed(1)}`;
}
const arcH = (spanCh, spanPx, hmax, total = TOTAL) => Math.max(5, Math.min(hmax * Math.sqrt(spanCh / total), spanPx * 1.6 + 7));

function glyph(reach, w = 26, h = 13) {
  if (!reach) return `<svg class="gl" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="2" y1="${h - 1}" x2="${w - 2}" y2="${h - 1}" stroke="currentColor" stroke-opacity=".35"/><circle cx="${w / 2}" cy="${h - 4}" r="2" fill="currentColor" opacity=".7"/></svg>`;
  const span = { near: [9, 4], across: [16, 8], span: [22, 11.5] }[reach];
  const x1 = (w - span[0]) / 2;
  return `<svg class="gl ${reach}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="2" y1="${h - 1}" x2="${w - 2}" y2="${h - 1}" stroke="currentColor" stroke-opacity=".35"/><path d="M${x1} ${h - 1}A${span[0] / 2} ${span[1]} 0 0 1 ${x1 + span[0]} ${h - 1}" fill="none" stroke-width="1.6"/></svg>`;
}
const pairText = a => a.kind === 'arc' ? a.sides.map(s => s.label).filter(Boolean).join('  ·  ') : (a.cites.length ? `Cites ${plural(a.cites.length, 'passage', 'passages')}` : 'No passage cited');
const refShort = p => { const b = BOOKS[bookIdx(p)]; return `${b.abbr} ${chOf(p)}`; };
const refsText = a => a.pts.length ? a.pts.map(q => refShort(q.p)).join(' → ') : (a.anchor != null ? `from ${refShort(a.anchor)}` : 'whole Bible');

/* ── the band (shared by home, article, book) ────── */
function bandLabels(f, base, vertical, opts) {
  let s = '';
  const minPx = vertical ? 11 : 0;
  BOOKS.forEach((b, i) => {
    const a = f(b.start), z = f(b.start + b.ch), w = z - a, mid = (a + z) / 2;
    if (vertical) {
      if (w >= minPx) s += `<text class="bk-l${opts.on === i ? ' on' : ''}" x="${base - 36}" y="${mid + 4}" text-anchor="end">${b.abbr}</text>`;
    } else {
      const label = w >= b.abbr.length * 6.2 + 6 ? b.abbr : (w >= SHORT[i].length * 6.4 + 3 ? SHORT[i] : '');
      if (label) s += `<text class="bk-l${opts.on === i ? ' on' : ''}" x="${mid}" y="${base + 30}" text-anchor="middle">${label}</text>`;
    }
  });
  if (!vertical && opts.groups) {
    let g0 = 0;
    for (let i = 1; i <= 66; i++) {
      if (i === 66 || BOOKS[i].group !== BOOKS[g0].group) {
        const a = f(BOOKS[g0].start) + 1, z = f(BOOKS[i - 1].start + BOOKS[i - 1].ch) - 1, name = GROUP[BOOKS[g0].group];
        const y = base + 44;
        s += `<path class="grp-r" d="M${a} ${y - 4}V${y}H${z}V${y - 4}"/>`;
        if (z - a >= name.length * 7.4 + 4) s += `<text class="grp-l" x="${(a + z) / 2}" y="${y + 15}" text-anchor="middle">${name}</text>`;
        g0 = i;
      }
    }
    s += `<text class="tst-l" x="${f(0)}" y="${base + 80}">Old Testament · 929 chapters</text>`;
    s += `<text class="tst-l" x="${f(TOTAL)}" y="${base + 80}" text-anchor="end">New Testament · 260 chapters</text>`;
  }
  return s;
}
function bandRects(f, base, vertical, bandW, opts) {
  let s = '';
  BOOKS.forEach((b, i) => {
    const a = f(b.start), z = f(b.start + b.ch);
    const cls = `bk-r${i % 2 ? ' alt' : ''}${opts.on === i ? ' on' : ''}`;
    s += vertical ? `<rect class="${cls}" x="${base - bandW}" y="${a}" width="${bandW}" height="${Math.max(z - a, 0.5)}"/>`
                  : `<rect class="${cls}" x="${a}" y="${base}" width="${Math.max(z - a, 0.5)}" height="${bandW}"/>`;
  });
  return s;
}
function bookHits(f, base, vertical, extent) {
  let s = '';
  BOOKS.forEach((b, i) => {
    const a = f(b.start), z = f(b.start + b.ch);
    const lab = `${b.name}, ${plural(b.ch, 'chapter', 'chapters')}, ${b.arts.length ? plural(b.arts.length, 'article', 'articles') : 'no articles'}`;
    const r = vertical ? `x="${base - extent}" y="${a}" width="${extent}" height="${Math.max(z - a, 1)}"` : `x="${a}" y="${base}" width="${Math.max(z - a, 1)}" height="${extent}"`;
    s += `<a class="bk" href="#map/b/${b.slug}" data-b="${i}" tabindex="-1" aria-label="${esc(lab)}"><rect class="bk-hit" ${r}/></a>`;
  });
  return s;
}
function arcsSvg(list, f, base, vertical, hmax, opts = {}) {
  const sorted = list.slice().sort((x, y) => y.span - x.span);
  let s = '';
  for (const a of sorted) {
    let paths = '';
    for (const r of a.arcs) {
      const a1 = f(r.p1), a2 = f(r.p2), lo = Math.min(a1, a2), hi = Math.max(a1, a2);
      const d = arcD(lo, hi, arcH(Math.abs(r.p2 - r.p1), hi - lo, hmax, opts.total), base, vertical);
      paths += `<path class="halo" d="${d}"/><path class="vis ${r.reach}" d="${d}"/><path class="hit" d="${d}"/>`;
    }
    const lab = `${a.title} ${a.sides.length ? a.sides.map((sd, i) => `${LETTERS[i]}: ${sd.label} (${sd.ref})`).join('; ') : a.pts.map(q => q.ref).join(', ')}. ${REACH[a.reach]}.`;
    s += `<a class="art" href="#a/${a.slug}" data-s="${a.slug}" tabindex="-1" aria-label="${esc(lab)}">${paths}</a>`;
  }
  return s;
}
function ticksSvg(list, f, base, vertical, dir, rows = 5, cell = 5) {
  const used = new Set();
  let s = '';
  for (const a of list) {
    const want = Math.round(f(a.anchor) / cell);
    let col = want, row = 0, found = false;
    for (let d = 0; d < 60 && !found; d++) for (const c of d ? [want + d, want - d] : [want]) {
      if (c < 0) continue;
      for (let r = 0; r < rows; r++) if (!used.has(c + ':' + r)) { col = c; row = r; found = true; break; }
      if (found) break;
    }
    used.add(col + ':' + row);
    const along = col * cell, perp = base + dir * (7 + row * cell);
    const [x, y] = vertical ? [perp, along] : [along, perp];
    const lab = `${a.title}. ${pairText(a)}.`;
    s += `<a class="art tick" href="#a/${a.slug}" data-s="${a.slug}" tabindex="-1" aria-label="${esc(lab)}"><circle class="halo" cx="${x}" cy="${y}" r="3"/><circle class="dot" cx="${x}" cy="${y}" r="1.9"/><circle class="dot-hit" cx="${x}" cy="${y}" r="5"/></a>`;
  }
  return s;
}

/* ── home map: parallel testament axes (owner pick from map-alternatives v4) ──
   OT track with within-OT loops above, NT track at its own wider scale with within-NT loops below,
   OT↔NT bridges across the middle; vertical axes on phones. */
let homeSvg = null, lastW = 0;
const OT_CH = NT0, NT_CH = TOTAL - NT0;
function renderMap(force) {
  const box = $('[data-mapbox]');
  if (!box || state.mode === 'space') return;
  const W = Math.round(box.clientWidth);
  if (!force && W === lastW && homeSvg) return;
  lastW = W;
  box.innerHTML = parallelSvg(Math.max(300, W), mqPhone.matches);
  homeSvg = $('svg', box);
  wireMap(homeSvg, { seq: ON_BAND });
  applyFilter();
  if (state.active) setActive(state.active, true);
}
const artLabel = a => `${a.title} ${a.sides.length ? a.sides.map((sd, i) => `${LETTERS[i]}: ${sd.label} (${sd.ref})`).join('; ') : a.pts.map(q => q.ref).join(', ')}. ${REACH[a.reach]}.`;
const bookHit = (b, r) => `<a class="bk" href="#map/b/${b.slug}" data-b="${b.i}" tabindex="-1" aria-label="${esc(`${b.name}, ${plural(b.ch, 'chapter', 'chapters')}, ${b.arts.length ? plural(b.arts.length, 'article', 'articles') : 'no articles'}`)}"><rect class="bk-hit" ${r}/></a>`;
function parallelSvg(W, phone) {
  const arced = ON_BAND.filter(a => a.arcs.length), ticked = ON_BAND.filter(a => !a.arcs.length);
  const nLinks = test => arced.reduce((n, a) => n + a.arcs.filter(r => test(r.p1 < NT0, r.p2 < NT0)).length, 0);
  const nOT = nLinks((x, y) => x && y), nNT = nLinks((x, y) => !x && !y), nX = nLinks((x, y) => x !== y);
  const sorted = arced.slice().sort((x, y) => y.span - x.span);
  const vp = verse.p;
  let rects = '', labels = '', hits = '', arcs = '', extra = '', H;
  if (!phone) {
    const loopH = 128, bandH = 11, gapY = 178, yOT = loopH + 30, yNT = yOT + bandH + gapY;
    H = yNT + bandH + loopH + 34;
    const fOT = p => (p / OT_CH) * W, fNT = p => ((p - NT0) / NT_CH) * W;
    BOOKS.forEach(b => {
      const nt = b.i >= 39, f = nt ? fNT : fOT, y = nt ? yNT : yOT;
      const a = f(b.start), z = f(b.start + b.ch), w = z - a, mid = (a + z) / 2;
      rects += `<rect class="bk-r${b.i % 2 ? ' alt' : ''}" data-b="${b.i}" x="${a.toFixed(2)}" y="${y}" width="${Math.max(w, 0.5).toFixed(2)}" height="${bandH}"/>`;
      const lbl = w >= b.abbr.length * 6.4 + 4 ? b.abbr : (w >= SHORT[b.i].length * 6.6 + 2 ? SHORT[b.i] : '');
      if (lbl) labels += `<text class="bk-l" data-bl="${b.i}" x="${mid.toFixed(1)}" y="${nt ? yNT - 7 : yOT + bandH + 15}" text-anchor="middle">${lbl}</text>`;
      hits += bookHit(b, `x="${a.toFixed(2)}" y="${nt ? yNT - 20 : yOT - 4}" width="${Math.max(w, 2).toFixed(2)}" height="30"`);
    });
    for (const a of sorted) {
      let paths = '';
      for (const r of a.arcs) {
        const ot1 = r.p1 < NT0, ot2 = r.p2 < NT0;
        let d;
        if (ot1 && ot2 || !ot1 && !ot2) {
          const f = ot1 ? fOT : fNT, x1 = f(r.p1), x2 = f(r.p2), lo = Math.min(x1, x2), hi = Math.max(x1, x2);
          const h = arcH(Math.abs(r.p2 - r.p1), hi - lo, loopH - 4, ot1 ? OT_CH : NT_CH);
          d = ot1 ? arcD(lo, hi, h, yOT, false, 1) : arcD(lo, hi, h, yNT + bandH, false, -1);
        } else {
          const xo = fOT(ot1 ? r.p1 : r.p2), xn = fNT(ot1 ? r.p2 : r.p1), y1 = yOT + bandH + 26, y2 = yNT - 24, m = (y1 + y2) / 2;
          d = `M${xo.toFixed(1)} ${y1}C${xo.toFixed(1)} ${m} ${xn.toFixed(1)} ${m} ${xn.toFixed(1)} ${y2}`;
        }
        paths += `<path class="halo" d="${d}"/><path class="vis ${r.reach}" d="${d}"/><path class="hit" d="${d}"/>`;
      }
      arcs += `<a class="art" href="#a/${a.slug}" data-s="${a.slug}" tabindex="-1" aria-label="${esc(artLabel(a))}">${paths}</a>`;
    }
    extra = ticksSvg(ticked.filter(a => a.anchor < NT0), fOT, yOT + bandH + 12, false, 1, 2, 4.5) + ticksSvg(ticked.filter(a => a.anchor >= NT0), fNT, yNT - 17, false, -1, 2, 4.5);
    labels += `<text class="tst-l" x="0" y="14">Old Testament · ${plural(OT_CH, 'chapter', 'chapters')} · ${nOT} links within it, above</text>
      <text class="tst-l" x="${W}" y="${yOT + bandH + gapY / 2 + 4}" text-anchor="end">${nX} links between the testaments</text>
      <text class="tst-l" x="0" y="${H - 6}">New Testament · ${NT_CH} chapters, drawn ${(OT_CH / NT_CH).toFixed(1)}× wider · ${nNT} links within it, below</text>`;
    extra += vp < NT0 ? `<path class="vmark" d="M${fOT(vp).toFixed(1)} ${yOT - 2}l4 -5 -4 -5 -4 5z" aria-hidden="true"/>` : `<path class="vmark" d="M${fNT(vp).toFixed(1)} ${yNT + bandH + 2}l4 5 -4 5 -4 -5z" aria-hidden="true"/>`;
  } else {
    const loopW = 76, bandW = 9, xOT = loopW + 10, xNT = W - loopW - 10 - bandW, padY = 30, len = 780;
    H = len + padY * 2;
    const fOT = p => padY + (p / OT_CH) * len, fNT = p => padY + ((p - NT0) / NT_CH) * len;
    BOOKS.forEach(b => {
      const nt = b.i >= 39, f = nt ? fNT : fOT, x = nt ? xNT : xOT;
      const a = f(b.start), z = f(b.start + b.ch), h = z - a, mid = (a + z) / 2;
      rects += `<rect class="bk-r${b.i % 2 ? ' alt' : ''}" data-b="${b.i}" x="${x}" y="${a.toFixed(1)}" width="${bandW}" height="${Math.max(h, 0.8).toFixed(1)}"/>`;
      if (h >= 13) labels += `<text class="bk-l" data-bl="${b.i}" x="${nt ? xNT - 5 : xOT + bandW + 5}" y="${(mid + 4).toFixed(1)}" text-anchor="${nt ? 'end' : 'start'}">${SHORT[b.i]}</text>`;
      hits += bookHit(b, `x="${nt ? xNT - 20 : xOT - 4}" y="${a.toFixed(1)}" width="32" height="${Math.max(h, 3).toFixed(1)}"`);
    });
    for (const a of sorted) {
      let paths = '';
      for (const r of a.arcs) {
        const ot1 = r.p1 < NT0, ot2 = r.p2 < NT0;
        let d;
        if (ot1 && ot2 || !ot1 && !ot2) {
          const f = ot1 ? fOT : fNT, y1 = f(r.p1), y2 = f(r.p2), lo = Math.min(y1, y2), hi = Math.max(y1, y2);
          const h = arcH(Math.abs(r.p2 - r.p1), hi - lo, loopW - 4, ot1 ? OT_CH : NT_CH);
          d = ot1 ? arcD(lo, hi, h, xOT, true, -1) : arcD(lo, hi, h, xNT + bandW, true, 1);
        } else {
          const yo = fOT(ot1 ? r.p1 : r.p2), yn = fNT(ot1 ? r.p2 : r.p1), x1 = xOT + bandW + 26, x2 = xNT - 26, m = (x1 + x2) / 2;
          d = `M${x1.toFixed(1)} ${yo.toFixed(1)}C${m.toFixed(1)} ${yo.toFixed(1)} ${m.toFixed(1)} ${yn.toFixed(1)} ${x2.toFixed(1)} ${yn.toFixed(1)}`;
        }
        paths += `<path class="halo" d="${d}"/><path class="vis ${r.reach}" d="${d}"/><path class="hit" d="${d}"/>`;
      }
      arcs += `<a class="art" href="#a/${a.slug}" data-s="${a.slug}" tabindex="-1" aria-label="${esc(artLabel(a))}">${paths}</a>`;
    }
    labels += `<text class="grp-l" x="2" y="16">Old Testament</text><text class="grp-l" x="${W - 2}" y="16" text-anchor="end">New Testament</text>`;
    extra = vp < NT0 ? `<path class="vmark" d="M${xOT - 2} ${fOT(vp).toFixed(1)}l-5 -4 -5 4 5 4z" aria-hidden="true"/>` : `<path class="vmark" d="M${xNT + bandW + 2} ${fNT(vp).toFixed(1)}l5 -4 5 4 -5 4z" aria-hidden="true"/>`;
  }
  return `<svg class="map" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${phone ? 'Old Testament down the left, New Testament down the right' : 'Old Testament track on top, New Testament track below'}: ${arced.length} articles drawn as links, ${ticked.length} as dots. Use arrow keys to move and Enter to open.">
    <g aria-hidden="true">${rects}${labels}</g><g>${hits}</g><g class="arcs">${arcs}</g><g class="ticks">${extra}</g></svg>`;
}

/* ── Space view: a mount point for a standalone 3D module (map-space.js), loaded only when chosen ── */
let space = null;
function showMode() {
  const sp = state.mode === 'space', slot = $('#map-space');
  ['[data-mapbox]', '[data-cap]', '[data-legend]'].forEach(s => { const n = $(s, root); if (n) n.hidden = sp; });
  slot.hidden = !sp;
  root.querySelectorAll('[data-mode]').forEach(a => { if (a.dataset.mode === state.mode) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  if (!sp && space) { if (space.destroy) space.destroy(); space = null; }
  if (sp) loadSpace(slot);
}
function loadSpace(slot) {
  const mount = () => {
    if (space || !window.CBCMapSpace || state.mode !== 'space') return;
    slot.dataset.state = 'live';
    space = window.CBCMapSpace.mount($('[data-space-stage]', slot), {
      data: DATA, books: BOOKS, articles: ARTS, verse,
      theme: () => document.documentElement.dataset.theme,
      open: slug => { location.hash = '#a/' + slug; },
    });
  };
  if (window.CBCMapSpace) return mount();
  if (document.querySelector('script[data-map-space]')) return;
  const s = document.createElement('script');
  s.src = 'map-space.js'; s.dataset.mapSpace = ''; s.onload = mount;
  s.onerror = () => { slot.dataset.state = 'missing'; };
  document.head.appendChild(s);
}

/* roving focus + hover for any band svg */
let lastDown = 0;
function wireMap(svg, { seq, caption = true }) {
  const arts = [...svg.querySelectorAll('.art')];
  const order = seq.map(a => arts.find(el => el.dataset.s === a.slug)).filter(Boolean);
  const bks = [...svg.querySelectorAll('.bk')];
  if (order[0]) order[0].tabIndex = 0;
  if (bks.length) (bks.find(b => b.classList.contains('cur')) || bks[0]).tabIndex = 0;
  svg.addEventListener('keydown', e => {
    const el = e.target.closest('.art, .bk'); if (!el) return;
    const list = el.classList.contains('bk') ? bks : order.filter(o => !svg.classList.contains('filtering') || o.classList.contains('match'));
    let i = list.indexOf(el), n = i;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = Math.min(list.length - 1, i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = Math.max(0, i - 1);
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = list.length - 1;
    else if (e.key === 'Escape') { setActive(null); state.pinned = null; return; }
    else return;
    e.preventDefault();
    if (n === i || n < 0) return;
    el.tabIndex = -1; list[n].tabIndex = 0; list[n].focus();
  });
  svg.addEventListener('focusin', e => {
    const el = e.target.closest('.art'); if (el && caption) { if (performance.now() - lastDown > 600) state.pinned = el.dataset.s; setActive(el.dataset.s); }
    const bk = e.target.closest('.bk'); if (bk) hiliteBook(svg, +bk.dataset.b);
  });
  svg.addEventListener('focusout', e => { const bk = e.target.closest('.bk'); if (bk) hiliteBook(svg, null); });
  svg.addEventListener('pointerdown', e => { state.ptr = e.pointerType; lastDown = performance.now(); });
  svg.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest('.art'); if (el && caption) setActive(el.dataset.s);
    const bk = e.target.closest('.bk'); hiliteBook(svg, bk ? +bk.dataset.b : null);
  });
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; hiliteBook(svg, null); if (caption) setActive(state.pinned); });
  svg.addEventListener('click', e => {
    const el = e.target.closest('.art'); if (!el || !caption) return;
    if (state.ptr === 'touch' && state.pinned !== el.dataset.s) { e.preventDefault(); state.pinned = el.dataset.s; setActive(el.dataset.s); }
  });
}
function hiliteBook(svg, i) {
  svg.querySelectorAll('.bk-r.on, .bk-l.on').forEach(n => n.classList.remove('on'));
  svg.querySelectorAll('.art.bk-hi').forEach(n => n.classList.remove('bk-hi'));
  svg.classList.remove('bk-on');
  if (i == null) return;
  if (svg === homeSvg) {  // isolate the book: its articles stay lit, the rest dim
    const mine = new Set(BOOKS[i].arts.map(a => a.slug));
    svg.classList.add('bk-on');
    svg.querySelectorAll('.art').forEach(n => { if (mine.has(n.dataset.s)) n.classList.add('bk-hi'); });
    svg.querySelectorAll(`.bk-r[data-b="${i}"], .bk-l[data-bl="${i}"]`).forEach(n => n.classList.add('on'));
    return;
  }
  const rects = svg.querySelectorAll('.bk-r'); if (rects[i]) rects[i].classList.add('on');
  [...svg.querySelectorAll('.bk-l')].filter(t => t.textContent === BOOKS[i].abbr || t.textContent === SHORT[i]).forEach(t => t.classList.add('on'));
}
function setActive(slug, quiet) {
  state.active = slug || null;
  document.querySelectorAll('svg.map').forEach(svg => {
    if (!svg.dataset.caption && svg !== homeSvg && !svg.closest('[data-bookmap]')) return;
    svg.querySelectorAll('.art.on').forEach(n => n.classList.remove('on'));
    svg.classList.toggle('has-on', !!slug);
    if (slug) svg.querySelectorAll(`.art[data-s="${slug}"]`).forEach(n => n.classList.add('on'));
  });
  renderCaption();
}

/* ── caption ─────────────────────────────────────── */
function renderCaption() {
  const cap = document.querySelector(`#v-${state.view} [data-cap]`); if (!cap) return;
  const a = state.active && BY.get(state.active);
  cap.classList.toggle('idle', !a); cap.classList.toggle('live', !!a);
  if (!a) {
    const hint = mqPhone.matches ? '' : `<p class="cap-hint">Hover an arc to preview its question. Click to open, or use the arrow keys.</p>`;
    cap.innerHTML = state.view === 'home' ? `${verseHtml()}${hint}` : `<p class="cap-hint" style="text-align:start;max-width:none">Hover an arc or use the arrow keys to preview its question.</p>`;
    return;
  }
  const k = a.arcs.length ? `${glyph(a.reach)}<span>${mqPhone.matches ? esc(a.pts.map(q => refShort(q.p)).join(' → ')) : a.pts.map(q => esc(q.ref.replace(/\s+(NASBu?|KJV|NIV|ESV|NKJV)\b.*$/, '').replace(/^(NASBu?|KJV)\s+/, ''))).join('  →  ')}</span><span>${REACH[a.reach]}</span>`
                         : `${glyph(null)}<span>${esc(pairText(a))}</span>`;
  const sides = a.kind === 'arc' ? `<ol>${a.sides.map((s, i) => `<li><b>${LETTERS[i]}</b><span>${esc(s.label || '(no label)')}</span></li>`).join('')}</ol>` : '';
  const close = mqPhone.matches ? `<button type="button" class="btn ghost" data-unpin>Close</button>` : '';
  cap.innerHTML = `<div><div class="k">${k}</div><h2><a href="#a/${a.slug}">${esc(a.title)}</a></h2>${sides}</div><div class="go">${close}<a class="btn" href="#a/${a.slug}">Read Ben’s answer <span aria-hidden="true">→</span></a></div>`;
}
function verseHtml() {
  return `<figure class="verse"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${verse.svg}</svg><blockquote><p>${verse.text}</p></blockquote><figcaption>${esc(verse.ref)} <span class="tr">KJV</span> · marked <span aria-hidden="true">◆</span> on the map</figcaption></figure>`;
}

/* ── legend + atlas list ─────────────────────────── */
function renderLegend() {
  const sw = r => `<svg width="30" height="12" viewBox="0 0 30 12" aria-hidden="true"><path class="gl ${r}" d="M3 11A12 ${r === 'near' ? 4 : r === 'across' ? 7 : 10} 0 0 1 27 11" fill="none" stroke-width="1.6"/></svg>`;
  const html = `<span>Highlighted arcs:</span><span>${sw('near')}Within one book</span><span>${sw('across')}Across books</span><span>${sw('span')}Old Testament to New</span>
    <span>Taller arcs span more chapters</span><span><i class="dotk" aria-hidden="true"></i>Dots mark articles without paired passages, like roundups and essays</span>`;
  document.querySelectorAll('[data-legend]').forEach(el => el.innerHTML = html);
}
function rowHtml(a) {
  return `<li class="row" data-s="${a.slug}">${glyph(a.reach)}<a class="t" href="#a/${a.slug}">${esc(a.title)}</a><span class="refs">${esc(refsText(a))}</span><span class="pair">${esc(pairText(a))}</span></li>`;
}
function renderAtlas() {
  const groups = new Map();
  for (const a of ORDER) { const k = a.anchor == null ? -1 : bookIdx(a.anchor); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); }
  let html = '';
  for (const [k, list] of groups) {
    const b = BOOKS[k];
    const head = b ? `<h3><a href="#map/b/${b.slug}">${esc(b.name)}</a><small>${plural(b.ch, 'chapter', 'chapters')}</small></h3>` : `<h3>Whole Bible<small>No single book</small></h3>`;
    html += `<div class="bgrp">${head}<ul class="rows">${list.map(rowHtml).join('')}</ul></div>`;
  }
  html += `<div class="empty" data-empty hidden></div>`;
  $('[data-atlas]').innerHTML = html;
}
function applyFilter() {
  const q = state.q;
  const hits = ORDER.filter(matches);
  const set = new Set(hits.map(a => a.slug));
  document.querySelectorAll('svg.map').forEach(svg => {
    svg.classList.toggle('filtering', !!q);
    svg.querySelectorAll('.art').forEach(el => el.classList.toggle('match', set.has(el.dataset.s)));
  });
  document.querySelectorAll('[data-atlas] .row').forEach(li => li.hidden = !set.has(li.dataset.s));
  document.querySelectorAll('[data-atlas] .bgrp').forEach(g => g.hidden = !g.querySelector('.row:not([hidden])'));
  const c = $('[data-count]');
  if (c) c.textContent = q ? `${hits.length} of 199 match “${state.q}”` : `199 articles, in Bible order by first passage`;
  const empty = $('[data-empty]');
  if (empty) {
    empty.hidden = hits.length > 0;
    if (!hits.length) empty.innerHTML = `<p>No articles match “${esc(q)}”. Try a name like Josiah or a reference like Matthew 27.</p><button type="button" class="linkish" data-clear>Clear search</button>`;
  }
  $('[data-clear]').hidden = !q;
}

/* ── book zoom ───────────────────────────────────── */
function renderBook(slug) {
  const i = BOOKS.findIndex(b => b.slug === slug), el = $('#v-book');
  if (i < 0) { el.innerHTML = `<div class="empty"><p>No book by that name.</p><a class="btn" href="#map/books">All books</a></div>`; return; }
  const b = BOOKS[i], prev = BOOKS[i - 1], next = BOOKS[i + 1];
  const arcsIn = b.arts.filter(a => a.arcs.some(r => bookIdx(r.p1) === i || bookIdx(r.p2) === i));
  const rest = b.arts.filter(a => !arcsIn.includes(a));
  el.innerHTML = `
    <nav class="crumbs" aria-label="Breadcrumb"><a href="#map">Map</a><span class="sep" aria-hidden="true">/</span><a href="#map/books">Books</a><span class="sep" aria-hidden="true">/</span><span aria-current="page">${esc(b.name)}</span></nav>
    <div class="bk-head"><div><h1>${esc(b.name)}</h1><p>${b.t === 'OT' ? 'Old Testament' : 'New Testament'} · ${esc(b.group)} · ${plural(b.ch, 'chapter', 'chapters')} · ${b.arts.length ? plural(b.arts.length, 'article', 'articles') : 'no articles'}</p></div>
      <div class="bk-nav">${prev ? `<a class="btn ghost" href="#map/b/${prev.slug}" aria-label="Previous book, ${esc(prev.name)}">← ${esc(prev.abbr)}</a>` : ''}${next ? `<a class="btn ghost" href="#map/b/${next.slug}" aria-label="Next book, ${esc(next.name)}">${esc(next.abbr)} →</a>` : ''}</div></div>
    <div class="mapbox" data-bookmap></div>
    <div class="edges" data-edges></div>
    <div class="cap idle" data-cap></div>
    <div class="legend" data-legend></div>
    <section class="atlas" aria-labelledby="bl-h"><div class="sec-h"><h2 id="bl-h">Articles citing ${esc(b.name)}</h2><p class="count">${b.arts.length ? `${arcsIn.length} with an arc here, ${rest.length} other` : '0 articles'}</p></div>
      ${b.arts.length ? `<ul class="rows" style="padding-top:8px">${arcsIn.map(rowHtml).join('')}${rest.map(rowHtml).join('')}</ul>`
        : `<div class="empty"><p>Ben didn’t write an article on ${esc(b.name)}.</p><p>${prev ? `<a class="btn ghost" href="#map/b/${prev.slug}">← ${esc(prev.name)}</a> ` : ''}${next ? `<a class="btn ghost" href="#map/b/${next.slug}">${esc(next.name)} →</a>` : ''}</p></div>`}</section>`;
  state.book = i;
  renderLegend();
  layoutBook();
}
function layoutBook() {
  const box = $('#v-book [data-bookmap]'); if (!box || state.book == null) return;
  const i = state.book, b = BOOKS[i], W = Math.round(box.clientWidth);
  const phone = mqPhone.matches;
  // canon thumb
  const tb = 26, f = axis(0, TOTAL, 0, W, 4);
  let s = `<g aria-hidden="true">${bandRects(f, tb, false, 8, { on: i })}</g>`;
  s += `<g>${bookHits(f, tb - 6, false, 22)}</g>`;
  s += `<text class="tst-l" x="0" y="12" aria-hidden="true">All 66 books · pick a book</text>`;
  // zoomed chapters
  const top = 64, hmax = !b.arts.some(a => a.arcs.length) ? 24 : phone ? 150 : 230, base = top + hmax + 8, bw = 16;
  const g = p => ((p - b.start) / b.ch) * W;
  s += `<path class="lens-edge" d="M${f(b.start)} ${tb + 10}L0 ${base - 2}M${f(b.start + b.ch)} ${tb + 10}L${W} ${base - 2}" opacity=".5" aria-hidden="true"/>`;
  let cells = '';
  const cw = W / b.ch, every = cw >= 22 ? 1 : cw >= 10 ? 5 : 10;
  for (let c = 0; c < b.ch; c++) {
    cells += `<rect class="bk-r${c % 2 ? ' alt' : ''}" x="${g(b.start + c) + 0.5}" y="${base}" width="${Math.max(cw - 1, 0.5)}" height="${bw}"/>`;
    if (c === 0 || (c + 1) % every === 0) cells += `<text class="ch-l" x="${g(b.start + c) + cw / 2}" y="${base + bw + 15}" text-anchor="middle">${c + 1}</text>`;
  }
  s += `<g aria-hidden="true">${cells}</g>`;
  const inside = p => bookIdx(p) === i;
  const left = new Map(), right = new Map();
  let arcs = '';
  const touching = b.arts.filter(a => a.arcs.some(r => inside(r.p1) || inside(r.p2)));
  for (const a of touching.slice().sort((x, y) => y.span - x.span)) {
    let paths = '';
    for (const r of a.arcs) {
      const ia = inside(r.p1), ib = inside(r.p2);
      if (!ia && !ib) continue;
      let x1 = g(r.p1), x2 = g(r.p2), h;
      if (ia && ib) h = arcH(Math.abs(r.p2 - r.p1), Math.abs(x2 - x1), hmax, b.ch);
      else {
        const out = ia ? r.p2 : r.p1, dist = Math.abs(r.p2 - r.p1), side = out < b.start ? -1 : 1;
        const vx = side < 0 ? -(30 + 34 * Math.log2(1 + dist / 8)) : W + 30 + 34 * Math.log2(1 + dist / 8);
        if (ia) x2 = vx; else x1 = vx;
        h = hmax * (0.35 + 0.65 * Math.sqrt(dist / TOTAL));
        const ob = BOOKS[bookIdx(out)], m = side < 0 ? left : right;
        m.set(ob.i, (m.get(ob.i) || 0) + 1);
      }
      const lo = Math.min(x1, x2), hi = Math.max(x1, x2), d = arcD(lo, hi, h, base, false);
      paths += `<path class="halo" d="${d}"/><path class="vis ${r.reach}" d="${d}"/><path class="hit" d="${d}"/>`;
    }
    const lab = `${a.title} ${a.sides.map((sd, k) => `${LETTERS[k]}: ${sd.label} (${sd.ref})`).join('; ')}`;
    arcs += `<a class="art" href="#a/${a.slug}" data-s="${a.slug}" tabindex="-1" aria-label="${esc(lab)}">${paths}</a>`;
  }
  const H = base + bw + 26;
  box.innerHTML = `<svg class="map" data-caption="1" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(b.name)}, ${plural(b.ch, 'chapter', 'chapters')}, with ${plural(touching.length, 'article', 'articles')} drawn as arcs. Arcs off the edges link to other books. Use arrow keys to move between them.">
    <defs><clipPath id="bkclip"><rect x="0" y="${top - 10}" width="${W}" height="${hmax + 30}"/></clipPath></defs>${s}<g class="arcs" clip-path="url(#bkclip)">${arcs}</g></svg>`;
  const svg = $('svg', box);
  svg.querySelectorAll('.bk')[i].classList.add('cur');
  wireMap(svg, { seq: touching.slice().sort((x, y) => Math.min(...x.pts.map(q => q.p)) - Math.min(...y.pts.map(q => q.p))) });
  const list = (m, dir) => [...m].sort((x, y) => x[0] - y[0]).map(([bi, n]) => `<a href="#map/b/${BOOKS[bi].slug}">${esc(BOOKS[bi].name)}</a>${n > 1 ? ` ×${n}` : ''}`).join(', ');
  $('#v-book [data-edges]').innerHTML = `<div>${left.size ? `← Arcs to earlier books: ${list(left)}` : ''}</div><div>${right.size ? `Arcs to later books: ${list(right)} →` : ''}</div>`;
  applyFilter();
  renderCaption();
}

/* ── books index ─────────────────────────────────── */
function renderBooks() {
  const el = $('#v-books');
  let html = `<nav class="crumbs" aria-label="Breadcrumb"><a href="#map">Map</a><span class="sep" aria-hidden="true">/</span><span aria-current="page">Books</span></nav>
    <div class="bk-head"><div><h1>All 66 books</h1><p>Bar length matches chapter count. Dark ticks mark chapters compared in an article.</p></div></div><div class="shelf">`;
  let grp = '';
  for (const b of BOOKS) {
    if (b.group !== grp) { grp = b.group; html += `<h2>${esc(grp)}</h2>`; }
    html += `<div class="brow"><a href="#map/b/${b.slug}">${esc(b.name)}</a><div data-bar="${b.i}"></div><span class="n${b.arts.length ? '' : ' zero'}">${b.arts.length ? plural(b.arts.length, 'article', 'articles') : 'none'}</span></div>`;
  }
  el.innerHTML = html + '</div>';
  layoutBooks();
}
function layoutBooks() {
  const cells = document.querySelectorAll('#v-books [data-bar]'); if (!cells.length) return;
  const W = Math.round(cells[0].clientWidth);
  cells.forEach(c => {
    const b = BOOKS[+c.dataset.bar], k = W / 150, w = Math.max(2, b.ch * k);
    const hit = new Set();
    for (const a of b.arts) for (const q of a.pts) if (bookIdx(q.p) === b.i) hit.add(chOf(q.p));
    let s = `<rect class="bk-r" x="0" y="5" width="${w}" height="8"/>`;
    for (const ch of hit) s += `<rect x="${(ch - 0.5) * k - 1}" y="2" width="2" height="14" style="fill:var(--m-ink)"/>`;
    c.innerHTML = `<svg class="map" width="${W}" height="18" viewBox="0 0 ${W} 18" aria-hidden="true">${s}</svg>`;
  });
}

/* ── router: #map, #map/b/<slug>, #map/books ─────── */
function route(sub) {
  const [v = '', s = ''] = (sub || '').split('/');
  const prev = state.view;
  if (prev === 'home') state.homeScroll = scrollY;
  const view = v === 'b' ? 'book' : v === 'books' ? 'books' : 'home';
  state.mode = v === 'space' ? 'space' : 'parallel';
  state.view = view; state.slug = s; state.pinned = null; state.active = null;
  root.querySelectorAll('.map-view').forEach(sec => sec.hidden = sec.id !== 'v-' + view);
  let title = 'Map';
  if (view === 'home') { showMode(); renderMap(true); renderCaption(); if (state.mode === 'space') title = 'Map in space'; }
  if (view === 'book') { renderBook(s); const b = BOOKS.find(x => x.slug === s); title = b ? `${b.name} on the map` : title; }
  if (view === 'books') { renderBooks(); title = 'Books on the map'; }
  if (view === 'home' && prev !== view) requestAnimationFrame(() => scrollTo(0, state.homeScroll));
  else if (prev !== view || view !== 'home') scrollTo(0, 0);
  return title;
}

/* ── wiring ──────────────────────────────────────── */
const input = $('#mapq');
let qTimer = 0;
input.addEventListener('input', () => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => { state.q = input.value.trim().toLowerCase().replace(/[’']/g, ''); applyFilter(); }, 120);
});
input.addEventListener('keydown', e => { if (e.key === 'Escape') { input.value = ''; state.q = ''; applyFilter(); } });
$('[data-find]').addEventListener('submit', e => {
  e.preventDefault();
  state.q = input.value.trim().toLowerCase().replace(/[’']/g, ''); applyFilter();
  if (state.view !== 'home' && state.view !== 'book') location.hash = '#map';
  else if (state.view === 'home' && mqPhone.matches) $('#atlas').scrollIntoView();
  input.blur();
});
document.addEventListener('click', e => {
  if (e.target.closest('[data-clear]')) { input.value = ''; state.q = ''; applyFilter(); input.focus(); }
  if (e.target.closest('[data-unpin]')) { state.pinned = null; setActive(null); }
  if (e.target.closest('[data-jump]')) { e.preventDefault(); const at = $('#atlas'); at.scrollIntoView(); at.focus({ preventScroll: true }); }
}, sig);
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== input && !e.metaKey && !e.ctrlKey) { e.preventDefault(); input.focus(); }
  if (e.key === 'Escape' && state.pinned) { state.pinned = null; setActive(null); }
}, sig);
let raf = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    if (state.view === 'home') renderMap();
    if (state.view === 'book') layoutBook();
    if (state.view === 'books') layoutBooks();
  });
}, sig);
mqPhone.addEventListener('change', () => { if (state.view === 'home') { renderMap(true); renderCaption(); } }, sig);

$('[data-verse-top]').innerHTML = verseHtml().replace(/^<figure class="verse">|<\/figure>$/g, '');
renderLegend();
renderAtlas();
const firstTitle = route(sub);
return { route, title: firstTitle, destroy: () => { ac.abort(); if (space && space.destroy) space.destroy(); } };
}
