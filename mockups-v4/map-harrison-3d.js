/* ============================================================================
   CBC Harrison 3D Engine (scripts/mockups_v4/space/map-harrison-3d.js)
   ----------------------------------------------------------------------------
   Standalone extracted engine from mockups-v4/map-harrison-3d.html, lazy-loaded
   by map-space.js for the site's Map → Space view, which mounts "Chord in space" only.
   build.py copies this file to mockups-v4/.

   Public API:
     window.mountHarrison3D(container, rawData, options) -> {
       setVariant, setTheme, setThreshold, setQuery, selectArticle,
       clearSelection, stepArticle, resetCamera, setCameraPreset,
       setTimelineScrub, getMetrics, destroy
     }
     window.Harrison3D = { mountHarrison3D, VARIANTS, _stats }
   ============================================================================ */
(function (global) {
  'use strict';

  const THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.168.0/three.module.min.js';
  const TOTAL = 1189;
  const LETTERS = 'ABCD';
  const REACH_RANK = { near: 0, across: 1, span: 2 };
  const SHORT = 'Gen Ex Lv Nu Dt Jos Jdg Ru 1S 2S 1K 2K 1Ch 2Ch Ezr Ne Es Jb Ps Pr Ec So Is Je La Ez Da Ho Jl Am Ob Jon Mi Na Hb Zp Hg Zc Ml Mt Mk Lk Jn Ac Ro 1Co 2Co Ga Ep Ph Col 1Th 2Th 1Ti 2Ti Ti Phm He Ja 1P 2P 1J 2J 3J Jd Re'.split(' ');
  const SECTION_ORDER = [
    'Pentateuch', 'History', 'Wisdom', 'Major Prophets', 'Minor Prophets',
    'Gospels', 'Acts', 'Pauline Epistles', 'General Epistles', 'Prophecy',
  ];
  const SECTION_SHORT = {
    'Pentateuch': 'Law', 'History': 'History', 'Wisdom': 'Wisdom',
    'Major Prophets': 'Maj. Prophets', 'Minor Prophets': 'The Twelve',
    'Gospels': 'Gospels', 'Acts': 'Acts', 'Pauline Epistles': 'Paul',
    'General Epistles': 'Letters', 'Prophecy': 'Revelation',
  };

  const VARIANTS = [
    { id: 'chord', name: 'Chord in space' },
    { id: 'timeline', name: 'Harrison timeline' },
    { id: 'cylinder', name: 'Cylinder' },
    { id: 'sphere', name: 'Sphere' },
  ];

  const SCRIPT_BASE = (function () {
    try {
      if (document.currentScript && document.currentScript.src) {
        return new URL('.', document.currentScript.src).href;
      }
      return new URL('.', location.href).href;
    } catch (e) {
      return './';
    }
  })();

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cleanRef = r => String(r || '').replace(/\s+(NASBu?|KJV|NIV|ESV|NKJV)\b.*$/, '').replace(/^(NASBu?|KJV)\s+/, '');

  /* ── Shared Caches & Lifecycle Stats ─────────────────────────────────── */
  let cachedThreePromise = null;
  let cachedXref = null;
  let cachedXrefPromise = null;
  let cachedDates = null;
  let cachedDatesPromise = null;
  const stats = { mounts: 0, active: 0, destroys: 0 };

  function loadThree(url) {
    if (!cachedThreePromise) {
      cachedThreePromise = import(url || THREE_URL).catch(err => {
        cachedThreePromise = null;
        throw err;
      });
    }
    return cachedThreePromise;
  }

  function buildPackedXref(json) {
    const chapters = Array.isArray(json.chapters) ? json.chapters : [];
    const chBook = new Uint8Array(TOTAL);
    const chVerse = new Uint16Array(TOTAL);
    for (let i = 0; i < chapters.length && i < TOTAL; i++) {
      chBook[i] = chapters[i][0];
      chVerse[i] = chapters[i][2];
    }
    let linksU16 = null;
    let linkCount = 0;
    if (Array.isArray(json.links)) {
      const sorted = json.links.slice().sort((a, b) => (b[3] - a[3]) || (b[2] - a[2]));
      linkCount = sorted.length;
      linksU16 = new Uint16Array(linkCount * 4);
      for (let i = 0; i < linkCount; i++) {
        const r = sorted[i];
        linksU16[i * 4] = r[0];
        linksU16[i * 4 + 1] = r[1];
        linksU16[i * 4 + 2] = r[2];
        linksU16[i * 4 + 3] = r[3];
      }
    }
    return {
      chapters,
      linksU16: linksU16 || new Uint16Array(0),
      linkCount,
      chBook,
      chVerse,
      totalRefs: (json.stats && json.stats.totalLinks) || linkCount,
    };
  }

  function loadXrefData(url) {
    if (cachedXref) return Promise.resolve(cachedXref);
    if (!cachedXrefPromise) {
      const target = url || new URL('data/xref-chapters.json', SCRIPT_BASE).href;
      cachedXrefPromise = fetch(target)
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(json => {
          cachedXref = buildPackedXref(json);
          return cachedXref;
        })
        .catch(err => {
          cachedXrefPromise = null;
          throw err;
        });
    }
    return cachedXrefPromise;
  }

  function loadDatesData(url) {
    if (cachedDates) return Promise.resolve(cachedDates);
    if (!cachedDatesPromise) {
      const target = url || new URL('data/chapter-dates.json', SCRIPT_BASE).href;
      cachedDatesPromise = fetch(target)
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(json => {
          const rows = Array.isArray(json.chapters) ? json.chapters : [];
          if (rows.length !== TOTAL) throw new Error('Unexpected chapter-dates length');
          cachedDates = { years: rows.map(r => (typeof r[2] === 'number' ? r[2] : 0)) };
          return cachedDates;
        })
        .catch(err => {
          cachedDatesPromise = null;
          throw err;
        });
    }
    return cachedDatesPromise;
  }

  /* ── CSS Color Resolver ──────────────────────────────────────────────── */
  let probeCtx = null;
  function cssColorToHex(cssValue, fallbackHex) {
    if (!cssValue || typeof cssValue !== 'string') return fallbackHex;
    const v = cssValue.trim();
    if (!v) return fallbackHex;
    try {
      if (!probeCtx) {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        probeCtx = c.getContext('2d', { willReadFrequently: true });
      }
      probeCtx.clearRect(0, 0, 1, 1);
      probeCtx.fillStyle = '#000000';
      probeCtx.fillStyle = v;
      probeCtx.fillRect(0, 0, 1, 1);
      const d = probeCtx.getImageData(0, 0, 1, 1).data;
      return ((d[0] << 16) | (d[1] << 8) | d[2]) >>> 0;
    } catch (e) {
      return fallbackHex;
    }
  }

  /* ── Scoped Stylesheet (site tokens + BRIEF.md dark legibility) ──────── */
  const STYLE_ID = 'cbc-harrison-3d-css';
  const STYLES = `
.h3d-shell {
  --h3-bg: var(--sp-bg, var(--m-bg, var(--bg, #F2EADA)));
  --h3-leaf: var(--sp-leaf, var(--m-leaf, var(--leaf, #FAF5EA)));
  --h3-ink: var(--sp-ink, var(--m-ink, var(--ink-strong, #2C251C)));
  --h3-muted: var(--sp-muted, var(--m-muted, var(--muted, #655644)));
  --h3-rule: var(--sp-rule, var(--m-rule, var(--rule, #DDD0B4)));
  --h3-rule-strong: var(--sp-rule-strong, var(--m-rule-strong, var(--rule-strong, #C2AE88)));
  --h3-band-1: var(--sp-band-1, var(--m-band-1, #E4D8BD));
  --h3-band-2: var(--sp-band-2, var(--m-band-2, #D6C6A2));
  --h3-near: var(--sp-near, var(--m-near, #A27420));
  --h3-across: var(--sp-across, var(--m-across, #0F6A9A));
  --h3-span: var(--sp-span, var(--m-span, #B5361F));
  --h3-arc-rest: var(--sp-arc-rest, var(--m-arc-rest, rgb(42 32 22 / 0.5)));
  --h3-focus: var(--sp-focus, var(--m-focus, #2C251C));
  --h3-shadow: var(--sp-shadow, var(--m-shadow-float, 0 2px 10px rgb(40 25 5 / 0.12)));
  --h3-stage-bg: var(--sp-stage-bg, color-mix(in srgb, var(--h3-bg) 84%, var(--h3-band-2)));
  --h3-surface-2: var(--sp-surface-2, color-mix(in srgb, var(--h3-bg) 55%, var(--h3-band-1)));
  --h3-pin-bg: var(--sp-pin-bg, color-mix(in srgb, var(--h3-leaf) 94%, transparent));
  --h3-active-bg: var(--sp-active-bg, var(--h3-ink));
  --h3-active-fg: var(--sp-active-fg, var(--h3-bg));
  --h3-ui: var(--sp-ui, var(--ui, ui-sans-serif, system-ui, sans-serif));
  --h3-mono: var(--sp-mono, var(--mono, ui-monospace, Menlo, monospace));
  position: relative;
  width: 100%;
  background: var(--h3-stage-bg);
  border: 1px solid var(--h3-rule-strong);
  border-radius: 8px;
  overflow: hidden;
  isolation: isolate;
  font-family: var(--h3-ui);
  color: var(--h3-ink);
}
:root[data-theme="dark"] .h3d-shell {
  --h3-stage-bg: var(--sp-stage-bg, color-mix(in srgb, var(--h3-bg) 45%, var(--h3-leaf)));
  --h3-surface-2: var(--sp-surface-2, color-mix(in srgb, var(--h3-leaf) 72%, var(--h3-rule-strong)));
  --h3-pin-bg: var(--sp-pin-bg, color-mix(in srgb, var(--h3-leaf) 95%, transparent));
}
.h3d-shell *, .h3d-shell *::before, .h3d-shell *::after { box-sizing: border-box; }
.h3d-shell [hidden] { display: none !important; }

.h3d-viewport {
  position: relative;
  width: 100%;
  height: clamp(410px, 56vh, 580px);
  background: var(--h3-stage-bg);
}
.h3d-canvas-wrap { position: absolute; inset: 0; }
.h3d-canvas-wrap canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
  outline: none;
}
.h3d-canvas-wrap canvas:active { cursor: grabbing; }
.h3d-canvas-wrap canvas:focus-visible { box-shadow: inset 0 0 0 2px var(--h3-focus); }

.h3d-pins {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
}
.h3d-pin {
  position: absolute;
  left: 0;
  top: 0;
  font-family: var(--h3-mono);
  font-size: 12px;
  line-height: 1.25;
  letter-spacing: 0.01em;
  color: var(--h3-ink);
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--h3-pin-bg);
  white-space: nowrap;
}
.h3d-pin.testament {
  font-family: var(--h3-ui);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--h3-ink);
  border: 1px solid var(--h3-rule-strong);
}
.h3d-pin.endpoint {
  font-family: var(--h3-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--h3-active-fg);
  background: var(--h3-active-bg);
  padding: 3px 8px;
  border-radius: 4px;
  box-shadow: var(--h3-shadow);
}

.h3d-tools {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: nowrap;
  background: var(--h3-leaf);
  border: 1px solid var(--h3-rule-strong);
  border-radius: 7px;
  padding: 3px;
  box-shadow: var(--h3-shadow);
}
.h3d-tool-btn {
  font-family: var(--h3-ui);
  font-size: 13px;
  font-weight: 500;
  color: var(--h3-ink);
  background: transparent;
  border: 0;
  border-radius: 4px;
  min-width: 34px;
  min-height: 36px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: background-color 140ms ease-out, color 140ms ease-out, transform 140ms ease-out;
}
.h3d-tool-btn[aria-pressed="true"] {
  background: var(--h3-active-bg);
  color: var(--h3-active-fg);
}
.h3d-tool-btn:active { transform: scale(0.96); }
@media (hover: hover) and (pointer: fine) {
  .h3d-tool-btn:not([aria-pressed="true"]):hover { background: var(--h3-surface-2); }
}
.h3d-tool-sep { width: 1px; height: 18px; background: var(--h3-rule-strong); margin: 0 2px; flex-shrink: 0; }
.h3d-preset-group { display: inline-flex; align-items: center; gap: 2px; }

.h3d-hint {
  position: absolute;
  left: 12px;
  bottom: 10px;
  z-index: 10;
  font-size: 12px;
  color: var(--h3-muted);
  pointer-events: none;
  background: var(--h3-pin-bg);
  padding: 3px 8px;
  border-radius: 4px;
}

.h3d-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding: 10px 14px;
  background: var(--h3-leaf);
  border-top: 1px solid var(--h3-rule);
  min-height: 52px;
}
.h3d-ctrl-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.h3d-ctrl-lbl {
  font-family: var(--h3-mono);
  font-size: 12px;
  color: var(--h3-muted);
  white-space: nowrap;
}
.h3d-seg {
  display: inline-flex;
  border: 1px solid var(--h3-rule-strong);
  border-radius: 6px;
  padding: 2px;
  gap: 2px;
  background: var(--h3-bg);
}
.h3d-seg button {
  font-family: var(--h3-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--h3-muted);
  background: transparent;
  border: 0;
  border-radius: 4px;
  min-height: 32px;
  padding: 0 9px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  transition: color 140ms ease-out, background-color 140ms ease-out, transform 140ms ease-out;
}
.h3d-seg button[aria-pressed="true"] {
  background: var(--h3-active-bg);
  color: var(--h3-active-fg);
}
.h3d-seg button:active { transform: scale(0.96); }
@media (hover: hover) and (pointer: fine) {
  .h3d-seg button:not([aria-pressed="true"]):hover { color: var(--h3-ink); }
}

.h3d-scrub {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 260px;
  max-width: 520px;
}
.h3d-scrub label {
  font-family: var(--h3-mono);
  font-size: 12px;
  color: var(--h3-muted);
  white-space: nowrap;
}
.h3d-scrub input[type="range"] {
  flex: 1 1 110px;
  min-width: 90px;
  height: 32px;
  margin: 0;
  accent-color: var(--h3-across);
  cursor: pointer;
}
.h3d-scrub-readout {
  font-family: var(--h3-mono);
  font-size: 12px;
  color: var(--h3-ink);
  min-width: 92px;
  text-align: end;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.h3d-fallback {
  position: absolute;
  inset: 0;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: auto;
  background: var(--h3-stage-bg);
}
.h3d-fb-banner {
  font-size: 13px;
  color: var(--h3-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.h3d-fb-banner strong { color: var(--h3-ink); }
.h3d-fb-svg { width: 100%; flex: 1; min-height: 240px; display: block; }
.h3d-fb-svg .fb-bg-arc { fill: none; stroke: var(--h3-muted); stroke-opacity: 0.16; stroke-width: 0.8; pointer-events: none; }
.h3d-fb-svg .fb-arc { fill: none; stroke: var(--h3-arc-rest); stroke-width: 1.3; cursor: pointer; }
.h3d-fb-svg .fb-arc.near.hi { stroke: var(--h3-near); stroke-width: 2.6; }
.h3d-fb-svg .fb-arc.across.hi { stroke: var(--h3-across); stroke-width: 2.6; }
.h3d-fb-svg .fb-arc.span.hi { stroke: var(--h3-span); stroke-width: 2.6; }
.h3d-fb-svg .fb-arc.dim { opacity: 0.14; }
.h3d-fb-svg .fb-bk { fill: var(--h3-band-1); }
.h3d-fb-svg .fb-bk.alt { fill: var(--h3-band-2); }
.h3d-fb-svg text { font-family: var(--h3-mono); font-size: 12px; fill: var(--h3-muted); }

@media (max-width: 720px) {
  .h3d-viewport { height: 360px; }
  .h3d-tools { top: 8px; right: 8px; padding: 2px; gap: 2px; max-width: calc(100% - 16px); }
  .h3d-tool-btn { min-width: 36px; min-height: 40px; padding: 0 7px; font-size: 12.5px; }
  .h3d-tool-sep.mob-hide, .h3d-tool-btn.mob-hide { display: none; }
  .h3d-hint { display: none; }
  .h3d-bar { padding: 10px 12px; gap: 8px 10px; }
  .h3d-seg { max-width: 100%; flex-wrap: wrap; }
  .h3d-seg button { min-height: 36px; padding: 0 8px; }
  .h3d-scrub { flex-basis: 100%; max-width: none; }
  .h3d-scrub-readout { text-align: start; min-width: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .h3d-shell *, .h3d-shell *::before, .h3d-shell *::after { transition: none !important; animation: none !important; }
}
`;

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  /* ── Data Normalization ──────────────────────────────────────────────── */
  function decodeLinksB64(b64, expectedCount) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    const test = new Uint16Array(new Uint8Array([1, 0]).buffer)[0] === 1;
    if (test) return new Uint16Array(bytes.buffer);
    const dv = new DataView(bytes.buffer);
    const out = new Uint16Array(expectedCount * 4);
    for (let i = 0; i < out.length; i++) out[i] = dv.getUint16(i * 2, true);
    return out;
  }

  function makeFallbackXref(books) {
    const chBook = new Uint8Array(TOTAL);
    const chVerse = new Uint16Array(TOTAL);
    for (let bi = 0; bi < books.length; bi++) {
      const b = books[bi];
      for (let k = 0; k < b.ch; k++) {
        const ci = b.start + k;
        if (ci < TOTAL) {
          chBook[ci] = bi;
          chVerse[ci] = 24;
        }
      }
    }
    return { chapters: [], linksU16: new Uint16Array(0), linkCount: 0, chBook, chVerse, totalRefs: 0 };
  }

  function normalizeDataset(rawData) {
    const books = rawData.books;
    const nt0 = books[39].start;
    const bookIdx = p => {
      let lo = 0, hi = 65;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (books[m].start <= p) lo = m; else hi = m - 1;
      }
      return lo;
    };
    const chOf = p => Math.floor(p - books[bookIdx(p)].start) + 1;
    const reachOf = (p, q) => (bookIdx(p) === bookIdx(q) ? 'near' : ((p < nt0) === (q < nt0) ? 'across' : 'span'));
    const refShort = p => { const b = books[bookIdx(p)]; return `${b.abbr} ${chOf(p)}`; };

    const articles = rawData.articles.map(orig => {
      const a = { ...orig };
      const pts = [];
      if (a.kind === 'arc') {
        (a.sides || []).forEach((s, i) => {
          if (s.p != null) pts.push({ p: s.p, k: LETTERS[i], lbl: s.label, ref: s.ref });
        });
      } else if (a.kind === 'cite') {
        const seen = new Set();
        for (const [r, p] of (a.cites || [])) {
          if (!seen.has(p)) { seen.add(p); pts.push({ p, k: LETTERS[pts.length], lbl: '', ref: r }); }
        }
      }
      a.pts = pts;
      a.arcs = [];
      if (pts.length >= 2) {
        const o = pts.reduce((m, q) => (q.p < m.p ? q : m));
        for (const q of pts) {
          if (q !== o && q.p !== o.p) a.arcs.push({ a, p1: o.p, p2: q.p, from: o, to: q, reach: reachOf(o.p, q.p) });
        }
      }
      a.reach = a.arcs.length ? a.arcs.reduce((m, r) => (REACH_RANK[r.reach] > REACH_RANK[m] ? r.reach : m), 'near') : null;
      a.span = a.arcs.reduce((m, r) => Math.max(m, Math.abs(r.p2 - r.p1)), 0);
      a.hay = [
        a.title, a.sab && `sab ${a.sab}`, ...(a.books || []),
        ...(a.sides || []).map(s => `${s.label || ''} ${s.ref || ''}`),
        ...(a.cites || []).map(c => c[0]),
      ].join(' ').toLowerCase().replace(/[’']/g, '');
      a.bookSet = new Set([...a.pts.map(q => bookIdx(q.p)), ...(a.cites || []).map(c => bookIdx(c[1]))]);
      (a.books || []).forEach(n => { const i = books.findIndex(b => b.name === n); if (i >= 0) a.bookSet.add(i); });
      return a;
    });

    const order = articles.slice().sort((x, y) => (x.anchor ?? 1e9) - (y.anchor ?? 1e9) || x.title.localeCompare(y.title));
    const bySlug = new Map(order.map(a => [a.slug, a]));
    const arced = order.filter(a => a.arcs.length > 0);
    const ticked = order.filter(a => a.arcs.length === 0 && a.anchor != null);

    const benChapterHits = new Uint16Array(TOTAL);
    for (const a of order) {
      for (const q of a.pts) {
        const ci = Math.max(0, Math.min(TOTAL - 1, Math.floor(q.p)));
        benChapterHits[ci]++;
      }
      if (!a.pts.length && a.anchor != null) {
        const ci = Math.max(0, Math.min(TOTAL - 1, Math.floor(a.anchor)));
        benChapterHits[ci]++;
      }
    }

    const bundleMap = new Map();
    const bookArticles = Array.from({ length: 66 }, () => []);
    for (const a of order) {
      for (const bi of a.bookSet) bookArticles[bi].push(a);
      const seenPairs = new Set();
      for (const r of a.arcs) {
        const b1 = bookIdx(r.p1), b2 = bookIdx(r.p2);
        const lo = Math.min(b1, b2), hi = Math.max(b1, b2);
        const key = `${lo}-${hi}`;
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);
        let entry = bundleMap.get(key);
        if (!entry) {
          entry = {
            key, b1: lo, b2: hi,
            reach: lo === hi ? 'near' : ((lo < 39) === (hi < 39) ? 'across' : 'span'),
            articles: [],
          };
          bundleMap.set(key, entry);
        }
        entry.articles.push(a);
      }
    }
    const benBundles = [...bundleMap.values()].sort((a, b) => a.articles.length - b.articles.length);

    let xref = cachedXref || null;
    if (rawData.xref && (rawData.xref.linksU16 || rawData.xref.linksB64 || Array.isArray(rawData.xref.links))) {
      const rx = rawData.xref;
      if (rx.linksU16 && rx.chBook && rx.chVerse) {
        xref = rx;
      } else if (rx.linksB64) {
        const chapters = rx.chapters || [];
        const chBook = new Uint8Array(TOTAL);
        const chVerse = new Uint16Array(TOTAL);
        for (let i = 0; i < chapters.length && i < TOTAL; i++) {
          chBook[i] = chapters[i][0];
          chVerse[i] = chapters[i][2];
        }
        xref = {
          chapters,
          linksU16: decodeLinksB64(rx.linksB64, rx.linkCount),
          linkCount: rx.linkCount || 0,
          chBook,
          chVerse,
          totalRefs: rx.totalRefs || rx.linkCount || 0,
        };
      } else if (Array.isArray(rx.links)) {
        xref = buildPackedXref(rx);
      }
    }
    if (!xref) xref = makeFallbackXref(books);

    return {
      books, nt0, bookIdx, chOf, reachOf, refShort,
      articles: order, bySlug, arced, ticked, benChapterHits,
      benBundles, bookArticles,
      xref,
      xrefLoaded: xref.linkCount > 0,
      dates: rawData.dates || cachedDates || null,
    };
  }

  function getThemePalette(theme, rootEl) {
    const cs = rootEl ? getComputedStyle(rootEl) : null;
    const readHex = (prop, fallback) => cssColorToHex(cs ? cs.getPropertyValue(prop) : '', fallback);

    if (theme === 'dark') {
      /* Warm "midnight parchment": espresso stage, stone dots, cream labels, amber-gold accents (no cold greys, no red) */
      const near = readHex('--h3-near', 0x8EB29A);
      const across = readHex('--h3-across', 0xCFA170);
      const span = readHex('--h3-span', 0xB89BC9);
      return {
        bg: readHex('--h3-stage-bg', 0x201D19),
        dotOT1: 0x7A6F61,
        dotOT2: 0x94887A,
        dotNT1: 0x8C7B66,
        dotNT2: 0xA8957C,
        dotCited: 0xD4CCC0,
        axisLine: 0x51483E,
        ntLine: 0xB8A58C,
        xrefNear: [0.44, 0.40, 0.33],
        xrefMid:  [0.52, 0.44, 0.32],
        xrefFar:  [0.47, 0.41, 0.50],
        near,
        across,
        span,
        dimLine: 0x38322B,
        endpoint: 0xE0D9CE,
        sections: [
          0xCFA170, 0xC4A27A, 0x8EB29A, 0xA3B58F, 0xB8A58C,
          0xB89BC9, 0xA9A2BD, 0xBCA98F, 0xA8B39C, 0xD0B48C,
        ],
      };
    }

    const near = readHex('--h3-near', 0xA27420);
    const across = readHex('--h3-across', 0x0F6A9A);
    const span = readHex('--h3-span', 0xB5361F);
    return {
      bg: readHex('--h3-stage-bg', 0xEAE0CB),
      dotOT1: 0x7E6B52,
      dotOT2: 0x5C4B38,
      dotNT1: 0x4A6373,
      dotNT2: 0x2F4E62,
      dotCited: 0x261D14,
      axisLine: 0xB5A07D,
      ntLine: span,
      xrefNear: [0.54, 0.44, 0.30],
      xrefMid:  [0.24, 0.41, 0.50],
      xrefFar:  [0.55, 0.25, 0.22],
      near,
      across,
      span,
      dimLine: 0xBBA887,
      endpoint: 0x1F170F,
      sections: [
        0x8A4A30, 0x8A5D14, 0x506D46, 0x2C6664, 0x375C72,
        0x1B5A7A, 0x48547E, 0x684D76, 0x765843, 0x9A2B1B,
      ],
    };
  }

  /* ============================================================================
     MOUNTABLE 3D ENGINE: mountHarrison3D(container, rawData, options)
     ============================================================================ */
  function mountHarrison3D(container, rawData, options) {
    const opts = options || {};
    ensureStyles();
    stats.mounts += 1;
    stats.active += 1;

    const model = normalizeDataset(rawData);
    const { books, nt0, bookIdx, refShort, articles, bySlug, arced, ticked, benChapterHits, benBundles, bookArticles } = model;

    const st = {
      variant: opts.variant || 'chord',
      theme: (typeof opts.theme === 'function' ? opts.theme() : opts.theme)
        || document.documentElement.getAttribute('data-theme')
        || 'light',
      threshold: opts.threshold || '10k',
      axisMode: 'canon',
      scrubT: 0,
      scrubActive: false,
      chordPreset: 'angle',
      q: '',
      matchedSet: new Set(articles.map(a => a.slug)),
      hovered: null,
      selected: null,
      fallback: false,
      destroyed: false,
      firstRenderMs: null,
      lastBuildMs: 0,
      linksDrawn: 0,
      drawCalls: 0,
      xrefLoading: false,
    };
    st.theme = st.theme === 'dark' ? 'dark' : 'light';

    const onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : () => {};
    const onHover = typeof opts.onHover === 'function' ? opts.onHover : () => {};
    const onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : () => {};
    const onReady = typeof opts.onReady === 'function' ? opts.onReady : () => {};

    const ac = new AbortController();
    const sig = { signal: ac.signal };

    const hasDates = () => !!(model.dates && Array.isArray(model.dates.years) && model.dates.years.length === TOTAL);
    const yearToFrac = yr => {
      const knots = [[-4003, 0.0], [-1600, 0.10], [-1000, 0.36], [-400, 0.72], [0, 0.82], [100, 1.0]];
      if (yr <= knots[0][0]) return 0;
      for (let i = 1; i < knots.length; i++) {
        if (yr <= knots[i][0]) {
          const [y0, f0] = knots[i - 1], [y1, f1] = knots[i];
          return f0 + ((yr - y0) / (y1 - y0)) * (f1 - f0);
        }
      }
      return 1;
    };
    const fmtYear = yr => (yr < 0 ? `${Math.abs(yr)} BC` : `${yr} AD`);

    container.innerHTML = `
      <div class="h3d-shell">
        <div class="h3d-viewport" data-h3d-viewport>
          <div class="h3d-canvas-wrap" data-h3d-cwrap>
            <canvas data-h3d-canvas tabindex="0" role="application" aria-label="Interactive 3D cross-reference visualization of 1,189 Bible chapters and Ben Van Noort’s 199 articles. Drag to orbit, scroll or pinch to zoom, or use Arrow keys, plus, minus, zero to reset, and bracket keys to step through articles."></canvas>
          </div>
          <div class="h3d-pins" data-h3d-pins aria-hidden="true"></div>
          <div class="h3d-tools" role="toolbar" aria-label="3D view controls" data-h3d-tools>
            <span class="h3d-preset-group" data-h3d-presets hidden>
              <button type="button" class="h3d-tool-btn" data-preset="angle" aria-pressed="true" title="3/4 perspective view">3/4</button>
              <button type="button" class="h3d-tool-btn" data-preset="top" aria-pressed="false" title="Top-down flat chord view">Top</button>
              <button type="button" class="h3d-tool-btn" data-preset="side" aria-pressed="false" title="Side-on arc profile view">Side</button>
              <span class="h3d-tool-sep" aria-hidden="true"></span>
            </span>
            <button type="button" class="h3d-tool-btn" data-act="prev" aria-label="Previous article" title="Previous article ([)">‹</button>
            <button type="button" class="h3d-tool-btn" data-act="next" aria-label="Next article" title="Next article (])">›</button>
            <span class="h3d-tool-sep mob-hide" aria-hidden="true"></span>
            <button type="button" class="h3d-tool-btn mob-hide" data-act="zoom-out" aria-label="Zoom out" title="Zoom out (−)">−</button>
            <button type="button" class="h3d-tool-btn mob-hide" data-act="zoom-in" aria-label="Zoom in" title="Zoom in (+)">+</button>
            <button type="button" class="h3d-tool-btn" data-act="reset" aria-label="Reset camera view" title="Reset view (0)">Reset</button>
          </div>
          <div class="h3d-hint" data-h3d-hint aria-hidden="true">Drag to orbit · Shift-drag to pan · Scroll/pinch to zoom · Arrow / + − / 0 / [ ] keys</div>
          <div class="h3d-fallback" data-h3d-fallback hidden>
            <div class="h3d-fb-banner">
              <strong>2D cross-reference fallback</strong>
              <span data-h3d-fb-reason>WebGL is unavailable in this browser; showing the 2D arc map instead.</span>
            </div>
            <div data-h3d-fb-host style="flex:1;min-height:240px;"></div>
          </div>
        </div>
        <div class="h3d-bar" data-h3d-bar>
          <div class="h3d-ctrl-group">
            <span class="h3d-ctrl-lbl" data-h3d-bg-lbl>OpenBible field:</span>
            <div class="h3d-seg" role="group" aria-label="Cross-reference votes threshold" data-h3d-thresh>
              <button type="button" data-th="10k" aria-pressed="${st.threshold === '10k' ? 'true' : 'false'}">Top 10k</button>
              <button type="button" data-th="30k" aria-pressed="${st.threshold === '30k' ? 'true' : 'false'}">Top 30k</button>
              <button type="button" data-th="all" aria-pressed="${st.threshold === 'all' ? 'true' : 'false'}">All 141k</button>
              <button type="button" data-th="off" aria-pressed="${st.threshold === 'off' ? 'true' : 'false'}">Off</button>
            </div>
          </div>
          <div class="h3d-ctrl-group" data-h3d-axis-group hidden>
            <span class="h3d-ctrl-lbl">Axis:</span>
            <div class="h3d-seg" role="group" aria-label="Timeline axis order" data-h3d-axis>
              <button type="button" data-ax="canon" aria-pressed="true">Canon</button>
              <button type="button" data-ax="date" aria-pressed="false">Date</button>
            </div>
          </div>
          <div class="h3d-scrub" data-h3d-scrub>
            <label for="h3d-fly-range">Fly along timeline</label>
            <input id="h3d-fly-range" type="range" min="0" max="1188" step="1" value="0" data-h3d-range>
            <span class="h3d-scrub-readout" data-h3d-readout>Overview</span>
          </div>
        </div>
      </div>`;

    const qSel = s => container.querySelector(s);
    const shellEl = qSel('.h3d-shell');
    const cWrap = qSel('[data-h3d-cwrap]');
    const canvas = qSel('[data-h3d-canvas]');
    const pinsEl = qSel('[data-h3d-pins]');
    const toolsEl = qSel('[data-h3d-tools]');
    const presetsEl = qSel('[data-h3d-presets]');
    const hintEl = qSel('[data-h3d-hint]');
    const fbWrap = qSel('[data-h3d-fallback]');
    const fbHost = qSel('[data-h3d-fb-host]');
    const fbReason = qSel('[data-h3d-fb-reason]');
    const threshGroup = qSel('[data-h3d-thresh]');
    const axisGroupWrap = qSel('[data-h3d-axis-group]');
    const axisGroup = qSel('[data-h3d-axis]');
    const bgLbl = qSel('[data-h3d-bg-lbl]');
    const scrubWrap = qSel('[data-h3d-scrub]');
    const scrubRange = qSel('[data-h3d-range]');
    const scrubReadout = qSel('[data-h3d-readout]');

    let THREE = null;
    let renderer = null;
    let scene = null;
    let camera = null;
    let sceneRoot = null;
    let highlightGroup = null;
    let bgLinesMat = null;
    let fgLinesMat = null;
    let fgDotsMat = null;
    let baseBgOpacity = 0.22;
    let baseFgOpacity = 0.85;
    let rafId = null;
    let ro = null;

    let pickArcs = [];
    let pickDots = [];
    let pickBundles = [];
    let pickBooks = [];
    let landmarks = [];
    let defaults = { radius: 19, phi: 1.32, theta: 0.34, target: [0, 1.3, -0.6], minR: 4.5, maxR: 44 };
    let orbit = { radius: 19, phi: 1.32, theta: 0.34, target: null };
    let pinNodes = [];
    let timelineXFn = null;

    const b2bCache = new Map();
    function getBookToBook(threshold) {
      if (threshold === 'off' || !model.xref.linkCount) return [];
      if (b2bCache.has(threshold)) return b2bCache.get(threshold);
      const limit = threshold === '10k' ? 10000 : (threshold === '30k' ? 30000 : model.xref.linkCount);
      const n = Math.min(limit, model.xref.linkCount);
      const sums = new Map();
      const u16 = model.xref.linksU16;
      const chBook = model.xref.chBook;
      for (let i = 0; i < n; i++) {
        const a = u16[i * 4];
        const b = u16[i * 4 + 1];
        const cnt = u16[i * 4 + 2];
        const v = u16[i * 4 + 3];
        const ba = chBook[a], bb = chBook[b];
        if (ba === bb) continue;
        const lo = ba < bb ? ba : bb;
        const hi = ba < bb ? bb : ba;
        const key = lo * 66 + hi;
        let rec = sums.get(key);
        if (!rec) { rec = { b1: lo, b2: hi, refs: 0, votes: 0 }; sums.set(key, rec); }
        rec.refs += cnt;
        rec.votes += v;
      }
      const arr = [...sums.values()].sort((x, y) => y.votes - x.votes);
      b2bCache.set(threshold, arr);
      return arr;
    }

    function thresholdCount() {
      if (st.threshold === 'off' || !model.xref.linkCount) return 0;
      if (st.threshold === '10k') return Math.min(10000, model.xref.linkCount);
      if (st.threshold === '30k') return Math.min(30000, model.xref.linkCount);
      return model.xref.linkCount;
    }

    function requestRender() {
      if (st.destroyed || st.fallback || !renderer || rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (!st.destroyed) renderNow();
      });
    }

    function updateCamera() {
      if (!camera || !orbit.target) return;
      const sinPhi = Math.sin(orbit.phi);
      camera.position.set(
        orbit.target.x + orbit.radius * sinPhi * Math.sin(orbit.theta),
        orbit.target.y + orbit.radius * Math.cos(orbit.phi),
        orbit.target.z + orbit.radius * sinPhi * Math.cos(orbit.theta)
      );
      camera.lookAt(orbit.target);
      camera.updateMatrixWorld();
    }

    function resizeRenderer() {
      if (!renderer || !camera) return false;
      const w = cWrap.clientWidth || 320;
      const h = cWrap.clientHeight || 320;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const needW = Math.round(w * dpr);
      const needH = Math.round(h * dpr);
      if (canvas.width !== needW || canvas.height !== needH) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        return true;
      }
      return false;
    }

    function projectToScreen(vec3, w, h, out) {
      out.copy(vec3).project(camera);
      return {
        x: (out.x * 0.5 + 0.5) * w,
        y: (-out.y * 0.5 + 0.5) * h,
        z: out.z,
      };
    }

    function updatePins() {
      if (!camera || st.fallback || st.destroyed) return;
      const w = cWrap.clientWidth;
      const h = cWrap.clientHeight;
      if (!w || !h) return;
      const tmp = new THREE.Vector3();
      const active = st.hovered || st.selected;
      const entries = [];

      if (active) {
        if (active.kind === 'article' && active.slug) {
          const matching = pickArcs.filter(pa => pa.slug === active.slug);
          const seen = new Set();
          for (const pa of matching) {
            for (const ep of [
              { k: pa.fromK, ref: pa.fromRef, pos: pa.pts[0] },
              { k: pa.toK, ref: pa.toRef, pos: pa.pts[pa.pts.length - 1] },
            ]) {
              if (seen.has(ep.k)) continue;
              seen.add(ep.k);
              entries.push({ text: `${ep.k} · ${cleanRef(ep.ref)}`, pos: ep.pos, cls: 'h3d-pin endpoint', prio: 100 });
            }
          }
        } else if (active.kind === 'bundle' && active.key) {
          const bd = pickBundles.find(b => b.key === active.key);
          if (bd) {
            const bk1 = pickBooks[bd.b1], bk2 = pickBooks[bd.b2];
            if (bk1) entries.push({ text: bk1.name, pos: bk1.pos, cls: 'h3d-pin endpoint', prio: 100 });
            if (bk2 && bd.b2 !== bd.b1) entries.push({ text: bk2.name, pos: bk2.pos, cls: 'h3d-pin endpoint', prio: 100 });
          }
        } else if (active.kind === 'book' && active.bookIdx != null) {
          const bk = pickBooks[active.bookIdx];
          if (bk) entries.push({ text: `${bk.name} (${bk.articles.length})`, pos: bk.pos, cls: 'h3d-pin endpoint', prio: 100 });
        }
      }

      for (const lm of landmarks) {
        entries.push({
          text: lm.text, pos: lm.pos,
          cls: lm.kind === 'testament' ? 'h3d-pin testament' : 'h3d-pin',
          prio: lm.priority ?? (lm.kind === 'testament' ? 50 : 10),
        });
      }

      entries.sort((a, b) => b.prio - a.prio);

      const placed = [];
      const accepted = [];
      const padX = w < 520 ? 6 : 8;
      const padY = 4;
      for (const e of entries) {
        const p = projectToScreen(e.pos, w, h, tmp);
        if (p.z > 1 || p.z < -1 || p.x < 10 || p.x > w - 10 || p.y < 48 || p.y > h - 22) continue;
        const estW = e.text.length * 7.4 + 14;
        const estH = 20;
        const cx = Math.max(estW / 2 + 8, Math.min(w - estW / 2 - 8, p.x));
        const cy = Math.max(46, Math.min(h - 22, p.y));
        const inToolbar = (cx + estW / 2 > w - 300) && (cy - estH / 2 < 56);
        let collides = inToolbar;
        if (!collides && e.prio < 100) {
          for (const r of placed) {
            if (Math.abs(cx - r.x) < (estW + r.w) * 0.5 + padX && Math.abs(cy - r.y) < (estH + r.h) * 0.5 + padY) {
              collides = true;
              break;
            }
          }
        }
        if (collides) continue;
        placed.push({ x: cx, y: cy, w: estW, h: estH });
        accepted.push({ text: e.text, cls: e.cls, x: cx, y: cy });
      }

      while (pinNodes.length < accepted.length) {
        const d = document.createElement('div');
        pinsEl.appendChild(d);
        pinNodes.push(d);
      }
      for (let i = 0; i < pinNodes.length; i++) {
        const node = pinNodes[i];
        if (i >= accepted.length) { node.hidden = true; continue; }
        const a = accepted[i];
        node.hidden = false;
        if (node.className !== a.cls) node.className = a.cls;
        if (node.textContent !== a.text) node.textContent = a.text;
        node.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    }

    function renderNow() {
      if (!renderer || !scene || !camera || st.destroyed) return;
      resizeRenderer();
      updateCamera();
      renderer.render(scene, camera);
      st.drawCalls = renderer.info.render.calls;
      updatePins();
    }

    function disposeGroup(group) {
      if (!group) return;
      group.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
      while (group.children.length) group.remove(group.children[0]);
    }

    function resetCamera(shouldRender) {
      const w = cWrap.clientWidth || 1000;
      const h = cWrap.clientHeight || 540;
      const aspect = w / Math.max(1, h);
      const aspectScale = aspect < 1.75 ? Math.min(2.15, 1.80 / Math.max(aspect, 0.85)) : 1;
      orbit.radius = defaults.radius * aspectScale;
      orbit.phi = defaults.phi;
      orbit.theta = defaults.theta;
      if (THREE) orbit.target = new THREE.Vector3(...defaults.target);
      st.scrubActive = false;
      scrubRange.value = '0';
      scrubReadout.textContent = 'Overview';
      if (st.variant === 'chord') {
        st.chordPreset = 'angle';
        syncPresetButtons();
      }
      if (shouldRender !== false) requestRender();
    }

    function setCameraPreset(preset) {
      if (!THREE || st.fallback) return;
      const w = cWrap.clientWidth || 1000;
      const h = cWrap.clientHeight || 540;
      const aspect = w / Math.max(1, h);
      const aspectScale = aspect < 1.75 ? Math.min(2.0, 1.75 / Math.max(aspect, 0.85)) : 1;
      st.chordPreset = preset;
      if (preset === 'top') {
        orbit.radius = 15.8 * aspectScale;
        orbit.phi = 0.05;
        orbit.theta = 0.0;
        orbit.target = new THREE.Vector3(0, 0, 0);
      } else if (preset === 'side') {
        orbit.radius = 16.2 * aspectScale;
        orbit.phi = 1.48;
        orbit.theta = 0.0;
        orbit.target = new THREE.Vector3(0, 1.65, 0);
      } else {
        orbit.radius = defaults.radius * aspectScale;
        orbit.phi = defaults.phi;
        orbit.theta = defaults.theta;
        orbit.target = new THREE.Vector3(...defaults.target);
      }
      syncPresetButtons();
      requestRender();
    }

    function syncPresetButtons() {
      presetsEl.querySelectorAll('button[data-preset]').forEach(btn => {
        btn.setAttribute('aria-pressed', btn.dataset.preset === st.chordPreset ? 'true' : 'false');
      });
    }

    function appendRibbonSegments(outPos, outCol, pts, colA, colB, strandCount, spread, normalAxis) {
      const half = (strandCount - 1) * 0.5;
      const nPts = pts.length;
      const c1 = new THREE.Color(colA);
      const c2 = new THREE.Color(colB);
      const tmp = new THREE.Color();
      for (let s = 0; s < strandCount; s++) {
        const frac = strandCount === 1 ? 0 : (s - half) / Math.max(1, half);
        const off = frac * spread;
        for (let i = 0; i < nPts - 1; i++) {
          const p0 = pts[i], p1 = pts[i + 1];
          const t0 = i / (nPts - 1), t1 = (i + 1) / (nPts - 1);
          const env0 = Math.sin(t0 * Math.PI) * 0.7 + 0.3;
          const env1 = Math.sin(t1 * Math.PI) * 0.7 + 0.3;
          outPos.push(
            p0.x + normalAxis.x * off * env0, p0.y + normalAxis.y * off * env0, p0.z + normalAxis.z * off * env0,
            p1.x + normalAxis.x * off * env1, p1.y + normalAxis.y * off * env1, p1.z + normalAxis.z * off * env1
          );
          tmp.copy(c1).lerp(c2, t0);
          outCol.push(tmp.r, tmp.g, tmp.b);
          tmp.copy(c1).lerp(c2, t1);
          outCol.push(tmp.r, tmp.g, tmp.b);
        }
      }
    }

    function xrefColorInto(out, offset, d, weightNorm, pal) {
      let r, g, b;
      if (d < 0.5) {
        const t = d * 2;
        r = pal.xrefNear[0] + (pal.xrefMid[0] - pal.xrefNear[0]) * t;
        g = pal.xrefNear[1] + (pal.xrefMid[1] - pal.xrefNear[1]) * t;
        b = pal.xrefNear[2] + (pal.xrefMid[2] - pal.xrefNear[2]) * t;
      } else {
        const t = (d - 0.5) * 2;
        r = pal.xrefMid[0] + (pal.xrefFar[0] - pal.xrefMid[0]) * t;
        g = pal.xrefMid[1] + (pal.xrefFar[1] - pal.xrefMid[1]) * t;
        b = pal.xrefMid[2] + (pal.xrefFar[2] - pal.xrefMid[2]) * t;
      }
      const boost = st.theme === 'dark' ? (0.85 + 0.30 * weightNorm) : (1.05 - 0.22 * weightNorm);
      out[offset] = Math.min(1, r * boost);
      out[offset + 1] = Math.min(1, g * boost);
      out[offset + 2] = Math.min(1, b * boost);
    }

    function addBenForeground(pal) {
      const pos = [];
      const col = [];
      const cNear = new THREE.Color(pal.near);
      const cAcross = new THREE.Color(pal.across);
      const cSpan = new THREE.Color(pal.span);
      const reachCol = r => (r === 'near' ? cNear : (r === 'across' ? cAcross : cSpan));
      const offsetVec = new THREE.Vector3(0, 0.016, 0.016);

      for (const pa of pickArcs) {
        const c = reachCol(pa.reach);
        appendRibbonSegments(pos, col, pa.pts, c, c, 3, 0.018, offsetVec);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      baseFgOpacity = st.theme === 'dark' ? 0.94 : 0.90;
      fgLinesMat = new THREE.LineBasicMaterial({
        vertexColors: true, transparent: true, opacity: baseFgOpacity, depthWrite: false,
      });
      const fgObj = new THREE.LineSegments(g, fgLinesMat);
      fgObj.renderOrder = 2;
      sceneRoot.add(fgObj);

      if (pickDots.length) {
        const dotGeo = new THREE.IcosahedronGeometry(0.068, 1);
        fgDotsMat = new THREE.MeshBasicMaterial({ color: pal.across, transparent: true, opacity: 0.86 });
        const inst = new THREE.InstancedMesh(dotGeo, fgDotsMat, pickDots.length);
        const m4 = new THREE.Matrix4();
        for (let i = 0; i < pickDots.length; i++) {
          const p = pickDots[i].pos;
          m4.makeTranslation(p.x, p.y, p.z);
          inst.setMatrixAt(i, m4);
        }
        inst.instanceMatrix.needsUpdate = true;
        sceneRoot.add(inst);
      }
    }

    /* ── VARIANT: TIMELINE (Harrison in 3D) ────────────────────────────── */
    function buildTimeline(pal) {
      const W = 24.4;
      const ntGap = 0.72;
      const useDateAxis = st.axisMode === 'date' && hasDates();
      const chToX = p => {
        if (useDateAxis) {
          const ci = Math.max(0, Math.min(TOTAL - 1, Math.floor(p)));
          return -W / 2 + yearToFrac(model.dates.years[ci]) * W;
        }
        const u = p / TOTAL;
        return -W / 2 + u * (W - ntGap) + (p >= nt0 ? ntGap : 0);
      };
      timelineXFn = chToX;

      const guidePts = [
        new THREE.Vector3(chToX(0), 0, 0), new THREE.Vector3(chToX(nt0 - 1), 0, 0),
        new THREE.Vector3(chToX(nt0), 0, 0), new THREE.Vector3(chToX(TOTAL - 1), 0, 0),
      ];
      sceneRoot.add(new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(guidePts),
        new THREE.LineBasicMaterial({ color: pal.axisLine, transparent: true, opacity: 0.65 })
      ));
      if (!useDateAxis) {
        const xNT = (chToX(nt0 - 1) + chToX(nt0)) * 0.5;
        sceneRoot.add(new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(xNT, -1.7, 0), new THREE.Vector3(xNT, 0.9, 0),
          ]),
          new THREE.LineBasicMaterial({ color: pal.ntLine, transparent: true, opacity: 0.75 })
        ));
      }

      const dotPositions = [];
      const dotColors = [];
      const cOT1 = new THREE.Color(pal.dotOT1);
      const cOT2 = new THREE.Color(pal.dotOT2);
      const cNT1 = new THREE.Color(pal.dotNT1);
      const cNT2 = new THREE.Color(pal.dotNT2);
      const cCited = new THREE.Color(pal.dotCited);

      for (let c = 0; c < TOTAL; c++) {
        const bi = model.xref.chBook[c];
        const v = model.xref.chVerse[c] || 20;
        const nDots = Math.max(1, Math.min(16, Math.round(v / 10)));
        const x = chToX(c);
        const isNT = bi >= 39;
        const col = isNT ? (bi % 2 ? cNT2 : cNT1) : (bi % 2 ? cOT2 : cOT1);
        const cited = benChapterHits[c] > 0;
        for (let k = 0; k < nDots; k++) {
          dotPositions.push(x, -0.10 - k * 0.115, 0);
          const dc = (k === 0 && cited) ? cCited : col;
          dotColors.push(dc.r, dc.g, dc.b);
        }
      }
      const dotCount = dotPositions.length / 3;
      const dotGeo = new THREE.IcosahedronGeometry(0.036, 0);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const dotInst = new THREE.InstancedMesh(dotGeo, dotMat, dotCount);
      const m4 = new THREE.Matrix4();
      const tmpCol = new THREE.Color();
      for (let i = 0; i < dotCount; i++) {
        m4.makeTranslation(dotPositions[i * 3], dotPositions[i * 3 + 1], dotPositions[i * 3 + 2]);
        dotInst.setMatrixAt(i, m4);
        tmpCol.setRGB(dotColors[i * 3], dotColors[i * 3 + 1], dotColors[i * 3 + 2]);
        dotInst.setColorAt(i, tmpCol);
      }
      dotInst.instanceMatrix.needsUpdate = true;
      dotInst.instanceColor.needsUpdate = true;
      sceneRoot.add(dotInst);

      const nLinks = thresholdCount();
      st.linksDrawn = nLinks;
      if (nLinks > 0) {
        const segs = nLinks <= 10000 ? 10 : (nLinks <= 30000 ? 8 : 6);
        const vertsPerLink = segs * 2;
        const posArr = new Float32Array(nLinks * vertsPerLink * 3);
        const colArr = new Float32Array(nLinks * vertsPerLink * 3);
        const u16 = model.xref.linksU16;
        const tmpC = [0, 0, 0];
        let ptr = 0;

        for (let li = 0; li < nLinks; li++) {
          const a = u16[li * 4];
          const b = u16[li * 4 + 1];
          const votes = u16[li * 4 + 3];
          const x1 = chToX(a);
          const x2 = chToX(b);
          const d = Math.abs(b - a) / TOTAL;
          const hY = 0.25 + Math.pow(d, 0.70) * 6.4;
          const liftZ = -0.18 - Math.pow(d, 0.88) * 7.2;
          const mx = (x1 + x2) * 0.5;
          const wNorm = Math.min(1, Math.log1p(votes) / 7.2);
          xrefColorInto(tmpC, 0, d, wNorm, pal);
          const cr = tmpC[0], cg = tmpC[1], cb = tmpC[2];

          let px = x1, py = 0, pz = 0;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs;
            const u = 1 - t;
            const qx = u * u * x1 + 2 * u * t * mx + t * t * x2;
            const qy = 2 * u * t * hY;
            const qz = 2 * u * t * liftZ;

            posArr[ptr] = px; posArr[ptr + 1] = py; posArr[ptr + 2] = pz;
            colArr[ptr] = cr; colArr[ptr + 1] = cg; colArr[ptr + 2] = cb;
            ptr += 3;
            posArr[ptr] = qx; posArr[ptr + 1] = qy; posArr[ptr + 2] = qz;
            colArr[ptr] = cr; colArr[ptr + 1] = cg; colArr[ptr + 2] = cb;
            ptr += 3;

            px = qx; py = qy; pz = qz;
          }
        }
        const bgGeo = new THREE.BufferGeometry();
        bgGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        bgGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        baseBgOpacity = nLinks <= 10000
          ? (st.theme === 'dark' ? 0.085 : 0.11)
          : (nLinks <= 30000 ? (st.theme === 'dark' ? 0.045 : 0.06) : (st.theme === 'dark' ? 0.022 : 0.028));
        bgLinesMat = new THREE.LineBasicMaterial({
          vertexColors: true, transparent: true, opacity: baseBgOpacity, depthWrite: false,
        });
        const bgObj = new THREE.LineSegments(bgGeo, bgLinesMat);
        bgObj.renderOrder = 1;
        sceneRoot.add(bgObj);
      }

      for (const a of arced) {
        for (const r of a.arcs) {
          const x1 = chToX(r.p1), x2 = chToX(r.p2);
          const d = Math.abs(r.p2 - r.p1) / TOTAL;
          const hY = 0.45 + Math.pow(d, 0.70) * 5.6;
          const liftZ = 0.55 + Math.pow(d, 0.78) * 3.8;
          const p1 = new THREE.Vector3(x1, 0.02, 0.14);
          const p2 = new THREE.Vector3(x2, 0.02, 0.14);
          const mid = new THREE.Vector3((x1 + x2) * 0.5, hY, liftZ);
          const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
          pickArcs.push({
            slug: a.slug, reach: r.reach, pts: curve.getPoints(26), curve,
            fromK: r.from.k, fromRef: r.from.ref, toK: r.to.k, toRef: r.to.ref,
          });
        }
      }
      ticked.forEach((a, idx) => {
        const zOff = 0.36 + (idx % 3) * 0.16;
        pickDots.push({ slug: a.slug, pos: new THREE.Vector3(chToX(a.anchor), 0.06, zOff) });
      });
      addBenForeground(pal);

      landmarks = useDateAxis
        ? [
          { text: '4000 BC', pos: new THREE.Vector3(-W / 2 + yearToFrac(-4000) * W, -1.65, 0.3), priority: 45 },
          { text: '1500 BC', pos: new THREE.Vector3(-W / 2 + yearToFrac(-1500) * W, -1.65, 0.3), priority: 40 },
          { text: '1000 BC', pos: new THREE.Vector3(-W / 2 + yearToFrac(-1000) * W, -1.65, 0.3), priority: 42 },
          { text: '500 BC', pos: new THREE.Vector3(-W / 2 + yearToFrac(-500) * W, -1.65, 0.3), priority: 40 },
          { text: '1 AD', pos: new THREE.Vector3(-W / 2 + yearToFrac(1) * W, -1.65, 0.3), priority: 45 },
          { text: '96 AD', pos: new THREE.Vector3(-W / 2 + yearToFrac(96) * W, -1.65, 0.3), priority: 45 },
          { text: 'Historical date (approx.)', pos: new THREE.Vector3(0, 4.7, -2.0), kind: 'testament', priority: 60 },
        ]
        : [
          { text: 'Genesis', pos: new THREE.Vector3(chToX(12), -1.65, 0.3), priority: 40 },
          { text: '1–2 Kings', pos: new THREE.Vector3(chToX(315), -1.65, 0.3), priority: 20 },
          { text: 'Psalms (Ps 119)', pos: new THREE.Vector3(chToX(596), -2.05, 0.3), priority: 35 },
          { text: 'Isaiah', pos: new THREE.Vector3(chToX(710), -1.65, 0.3), priority: 25 },
          { text: 'Matthew', pos: new THREE.Vector3(chToX(944), -1.65, 0.3), priority: 38 },
          { text: 'Revelation', pos: new THREE.Vector3(chToX(1178), -1.65, 0.3), priority: 40 },
          { text: 'Old Testament · 929 ch', pos: new THREE.Vector3(chToX(440), 4.6, -2.2), kind: 'testament', priority: 60 },
          { text: 'New Testament · 260 ch', pos: new THREE.Vector3(chToX(1060), 3.2, -0.8), kind: 'testament', priority: 60 },
        ];
      defaults = { radius: 17.8, phi: 1.32, theta: 0.30, target: [0, 1.35, -0.7], minR: 4.5, maxR: 46 };
    }

    /* ── VARIANT: CHORD IN SPACE (66 Protestant books closed ring) ─────── */
    function buildChord(pal) {
      const R = 5.4;
      const secIdxOfBook = bi => Math.max(0, SECTION_ORDER.indexOf(books[bi].group));
      const secColors = pal.sections.map(h => new THREE.Color(h));

      const bookGap = 0.009;
      const weights = books.map(b => 0.65 + Math.pow(b.ch, 0.58) * 0.42);
      const totalW = weights.reduce((a, b) => a + b, 0);
      const usable = Math.PI * 2 - 66 * bookGap;

      let cursor = 0;
      const bookSpans = [];
      for (let bi = 0; bi < 66; bi++) {
        const span = (weights[bi] / totalW) * usable;
        const a0 = cursor;
        const a1 = cursor + span;
        const aMid = (a0 + a1) * 0.5;
        bookSpans.push({ a0, a1, aMid, span });
        cursor = a1 + bookGap;
      }

      const ringPt = (ang, rad, y) => new THREE.Vector3(Math.sin(ang) * (rad ?? R), y ?? 0, -Math.cos(ang) * (rad ?? R));

      const dotPos = [];
      const dotCol = [];
      const rimPos = [];
      const rimCol = [];

      books.forEach((b, bi) => {
        const sp = bookSpans[bi];
        const sc = secColors[secIdxOfBook(bi)];
        const nCh = b.ch;
        for (let k = 0; k < nCh; k++) {
          const ci = b.start + k;
          const frac = nCh === 1 ? 0.5 : k / (nCh - 1);
          const ang = sp.a0 + frac * sp.span;
          const row = (k % 3) - 1;
          const vNorm = Math.min(1, (model.xref.chVerse[ci] || 20) / 80);
          const r = R + row * 0.13 + (vNorm - 0.5) * 0.04;
          dotPos.push(Math.sin(ang) * r, 0, -Math.cos(ang) * r);
          dotCol.push(sc.r, sc.g, sc.b);
        }
        const arcSteps = Math.max(2, Math.ceil(sp.span * 24));
        const rOut = R + 0.24;
        for (let s = 0; s < arcSteps; s++) {
          const u0 = sp.a0 + (s / arcSteps) * sp.span;
          const u1 = sp.a0 + ((s + 1) / arcSteps) * sp.span;
          rimPos.push(
            Math.sin(u0) * rOut, 0, -Math.cos(u0) * rOut,
            Math.sin(u1) * rOut, 0, -Math.cos(u1) * rOut
          );
          rimCol.push(sc.r, sc.g, sc.b, sc.r, sc.g, sc.b);
        }
        pickBooks.push({
          bookIdx: bi,
          name: b.name,
          abbr: b.abbr,
          section: b.group,
          pos: ringPt(sp.aMid, R, 0),
          articles: bookArticles[bi],
        });
      });

      const tickAngles = [0 - bookGap * 0.5, bookSpans[39].a0 - bookGap * 0.5];
      const tickSegs = [];
      for (const ta of tickAngles) {
        tickSegs.push(
          Math.sin(ta) * (R - 0.34), 0, -Math.cos(ta) * (R - 0.34),
          Math.sin(ta) * (R + 0.55), 0, -Math.cos(ta) * (R + 0.55)
        );
      }
      const tickGeo = new THREE.BufferGeometry();
      tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickSegs, 3));
      sceneRoot.add(new THREE.LineSegments(tickGeo, new THREE.LineBasicMaterial({
        color: pal.ntLine, transparent: true, opacity: 0.72,
      })));

      const dotInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.044, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), TOTAL);
      const m4 = new THREE.Matrix4();
      const tmpCol = new THREE.Color();
      for (let i = 0; i < TOTAL; i++) {
        m4.makeTranslation(dotPos[i * 3], dotPos[i * 3 + 1], dotPos[i * 3 + 2]);
        dotInst.setMatrixAt(i, m4);
        tmpCol.setRGB(dotCol[i * 3], dotCol[i * 3 + 1], dotCol[i * 3 + 2]);
        dotInst.setColorAt(i, tmpCol);
      }
      dotInst.instanceMatrix.needsUpdate = true;
      dotInst.instanceColor.needsUpdate = true;
      sceneRoot.add(dotInst);

      const rimGeo = new THREE.BufferGeometry();
      rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3));
      rimGeo.setAttribute('color', new THREE.Float32BufferAttribute(rimCol, 3));
      sceneRoot.add(new THREE.LineSegments(rimGeo, new THREE.LineBasicMaterial({
        vertexColors: true, transparent: true, opacity: 0.92,
      })));

      const b2b = getBookToBook(st.threshold);
      st.linksDrawn = b2b.length;
      if (b2b.length > 0) {
        const cap = st.threshold === '10k' ? 500 : (st.threshold === '30k' ? 1100 : b2b.length);
        const count = Math.min(cap, b2b.length);
        const segs = 12;
        const posArr = new Float32Array(count * segs * 2 * 3);
        const colArr = new Float32Array(count * segs * 2 * 3);
        let ptr = 0;

        for (let i = 0; i < count; i++) {
          const pair = b2b[i];
          const a1 = bookSpans[pair.b1].aMid, a2 = bookSpans[pair.b2].aMid;
          const p1 = ringPt(a1, R - 0.16, -0.04);
          const p2 = ringPt(a2, R - 0.16, -0.04);
          const d = Math.abs(pair.b2 - pair.b1) / 65;
          const mx = (p1.x + p2.x) * 0.16;
          const mz = (p1.z + p2.z) * 0.16;
          const my = -0.18 - Math.pow(d, 0.75) * 1.45;
          const c1 = secColors[secIdxOfBook(pair.b1)];
          const c2 = secColors[secIdxOfBook(pair.b2)];

          let px = p1.x, py = p1.y, pz = p1.z;
          for (let s = 1; s <= segs; s++) {
            const t = s / segs, u = 1 - t;
            const qx = u * u * p1.x + 2 * u * t * mx + t * t * p2.x;
            const qy = u * u * p1.y + 2 * u * t * my + t * t * p2.y;
            const qz = u * u * p1.z + 2 * u * t * mz + t * t * p2.z;
            posArr[ptr] = px; posArr[ptr + 1] = py; posArr[ptr + 2] = pz;
            tmpCol.copy(c1).lerp(c2, (s - 1) / segs);
            colArr[ptr] = tmpCol.r; colArr[ptr + 1] = tmpCol.g; colArr[ptr + 2] = tmpCol.b;
            ptr += 3;
            posArr[ptr] = qx; posArr[ptr + 1] = qy; posArr[ptr + 2] = qz;
            tmpCol.copy(c1).lerp(c2, t);
            colArr[ptr] = tmpCol.r; colArr[ptr + 1] = tmpCol.g; colArr[ptr + 2] = tmpCol.b;
            ptr += 3;
            px = qx; py = qy; pz = qz;
          }
        }
        const bgGeo = new THREE.BufferGeometry();
        bgGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        bgGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        baseBgOpacity = st.theme === 'dark' ? 0.16 : 0.15;
        bgLinesMat = new THREE.LineBasicMaterial({
          vertexColors: true, transparent: true, opacity: baseBgOpacity, depthWrite: false,
        });
        sceneRoot.add(new THREE.LineSegments(bgGeo, bgLinesMat));
      }

      const fgPos = [];
      const fgCol = [];
      const maxBundleCount = Math.max(1, ...benBundles.map(b => b.articles.length));

      for (const bd of benBundles) {
        const sp1 = bookSpans[bd.b1], sp2 = bookSpans[bd.b2];
        const c1 = secColors[secIdxOfBook(bd.b1)];
        const c2 = secColors[secIdxOfBook(bd.b2)];
        const nArt = bd.articles.length;
        const d = bd.b1 === bd.b2 ? 0.04 : Math.abs(bd.b2 - bd.b1) / 65;
        const peakY = bd.b1 === bd.b2 ? (0.45 + Math.min(0.45, nArt * 0.06)) : (0.32 + Math.pow(d, 0.72) * 5.8);
        const strands = Math.min(13, 1 + Math.round(nArt * 1.35));
        const half = (strands - 1) * 0.5;
        const spread1 = Math.min(sp1.span * 0.38, 0.015 + nArt * 0.008);
        const spread2 = Math.min(sp2.span * 0.38, 0.015 + nArt * 0.008);
        const countWeight = 0.55 + 0.45 * (Math.log1p(nArt) / Math.log1p(maxBundleCount));
        const strandPtsList = [];
        let centerPts = null;

        for (let s = 0; s < strands; s++) {
          const f = strands === 1 ? 0 : (s - half) / Math.max(1, half);
          let p1, p2, mid;
          if (bd.b1 === bd.b2) {
            const aL = sp1.a0 + sp1.span * (0.18 + 0.14 * (f + 1) * 0.5);
            const aR = sp1.a1 - sp1.span * (0.18 + 0.14 * (f + 1) * 0.5);
            p1 = ringPt(aL, R - 0.12, 0.02);
            p2 = ringPt(aR, R - 0.12, 0.02);
            mid = ringPt(sp1.aMid, R - 0.45, peakY + f * 0.06);
          } else {
            p1 = ringPt(sp1.aMid + f * spread1, R - 0.14, 0.02);
            p2 = ringPt(sp2.aMid - f * spread2, R - 0.14, 0.02);
            const pullXZ = 0.18 + 0.14 * (1 - d);
            mid = new THREE.Vector3((p1.x + p2.x) * pullXZ, peakY + f * 0.04, (p1.z + p2.z) * pullXZ);
          }
          const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
          const pts = curve.getPoints(24);
          strandPtsList.push(pts);
          if (s === Math.floor(strands / 2)) centerPts = pts;

          for (let i = 0; i < pts.length - 1; i++) {
            const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
            fgPos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
            tmpCol.copy(c1).lerp(c2, t0);
            if (st.theme === 'dark') tmpCol.multiplyScalar(countWeight);
            fgCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
            tmpCol.copy(c1).lerp(c2, t1);
            if (st.theme === 'dark') tmpCol.multiplyScalar(countWeight);
            fgCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
          }
        }

        pickBundles.push({
          key: bd.key, b1: bd.b1, b2: bd.b2, reach: bd.reach,
          articles: bd.articles, pts: centerPts, strands: strandPtsList,
        });
      }

      const fgGeo = new THREE.BufferGeometry();
      fgGeo.setAttribute('position', new THREE.Float32BufferAttribute(fgPos, 3));
      fgGeo.setAttribute('color', new THREE.Float32BufferAttribute(fgCol, 3));
      baseFgOpacity = st.theme === 'dark' ? 0.88 : 0.84;
      fgLinesMat = new THREE.LineBasicMaterial({
        vertexColors: true, transparent: true, opacity: baseFgOpacity, depthWrite: false,
      });
      sceneRoot.add(new THREE.LineSegments(fgGeo, fgLinesMat));

      for (const bd of pickBundles) {
        for (const a of bd.articles) {
          const firstArc = a.arcs[0];
          pickArcs.push({
            slug: a.slug, reach: bd.reach, pts: bd.pts, bundleKey: bd.key,
            fromK: firstArc ? firstArc.from.k : 'A',
            fromRef: firstArc ? firstArc.from.ref : books[bd.b1].name,
            toK: firstArc ? firstArc.to.k : 'B',
            toRef: firstArc ? firstArc.to.ref : books[bd.b2].name,
          });
        }
      }

      ticked.forEach((a, idx) => {
        const bi = bookIdx(a.anchor);
        const sp = bookSpans[bi];
        const ang = sp.a0 + (((idx * 37) % 100) / 100) * sp.span;
        pickDots.push({ slug: a.slug, bi, pos: ringPt(ang, R - 0.36, 0.05) });
      });
      if (pickDots.length) {
        const dotGeo = new THREE.IcosahedronGeometry(0.06, 1);
        fgDotsMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.84 });
        const inst = new THREE.InstancedMesh(dotGeo, fgDotsMat, pickDots.length);
        for (let i = 0; i < pickDots.length; i++) {
          const d = pickDots[i];
          m4.makeTranslation(d.pos.x, d.pos.y, d.pos.z);
          inst.setMatrixAt(i, m4);
          inst.setColorAt(i, secColors[secIdxOfBook(d.bi)]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.instanceColor.needsUpdate = true;
        sceneRoot.add(inst);
      }

      const anchorPriority = new Set([0, 1, 9, 13, 18, 22, 23, 39, 40, 41, 42, 43, 44, 57, 65]);
      landmarks = books.map((b, bi) => {
        const sp = bookSpans[bi];
        const prio = (bi === 0 || bi === 65)
          ? 58
          : (anchorPriority.has(bi) ? 46 : Math.min(34, 10 + Math.round(b.ch / 9) + bookArticles[bi].length * 2));
        return {
          text: b.abbr,
          pos: ringPt(sp.aMid, R + 0.64, 0),
          priority: prio,
        };
      });
      defaults = { radius: 15.8, phi: 1.02, theta: 0.32, target: [0, 0.95, 0], minR: 6.0, maxR: 34 };
    }

    /* ── Highlights ────────────────────────────────────────────────────── */
    function refreshHighlights() {
      if (!THREE || !highlightGroup || st.fallback) return;
      disposeGroup(highlightGroup);

      const pal = getThemePalette(st.theme, shellEl);
      const active = st.hovered || st.selected;
      const filtering = !!st.q;
      const hasFocus = !!(active || filtering);

      if (bgLinesMat) {
        bgLinesMat.opacity = hasFocus ? baseBgOpacity * 0.25 : baseBgOpacity;
        bgLinesMat.needsUpdate = true;
      }
      if (fgLinesMat) {
        fgLinesMat.opacity = hasFocus ? 0.11 : baseFgOpacity;
        fgLinesMat.needsUpdate = true;
      }
      if (fgDotsMat) {
        fgDotsMat.opacity = hasFocus ? 0.16 : 0.84;
        fgDotsMat.needsUpdate = true;
      }

      const reachHex = r => (r === 'near' ? pal.near : (r === 'across' ? pal.across : pal.span));
      const secIdxOfBook = bi => Math.max(0, SECTION_ORDER.indexOf(books[bi].group));
      const offsetVec = new THREE.Vector3(0, 0.02, 0.02);

      if (filtering) {
        const pos = [], col = [];
        if (st.variant === 'chord') {
          for (const bd of pickBundles) {
            if (!bd.articles.some(a => st.matchedSet.has(a.slug))) continue;
            const c1 = pal.sections[secIdxOfBook(bd.b1)];
            const c2 = pal.sections[secIdxOfBook(bd.b2)];
            for (const sPts of bd.strands) appendRibbonSegments(pos, col, sPts, c1, c2, 1, 0, offsetVec);
          }
        } else {
          for (const pa of pickArcs) {
            if (!st.matchedSet.has(pa.slug)) continue;
            const c = reachHex(pa.reach);
            appendRibbonSegments(pos, col, pa.pts, c, c, 3, 0.022, offsetVec);
          }
        }
        if (pos.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
          highlightGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({
            vertexColors: true, transparent: true, opacity: 0.94, depthWrite: false,
          })));
        }
      }

      if (active) {
        const pos = [], col = [];
        const endpoints = [];

        if (active.kind === 'book' && st.variant === 'chord') {
          const bi = active.bookIdx;
          for (const bd of pickBundles) {
            if (bd.b1 !== bi && bd.b2 !== bi) continue;
            const c1 = pal.sections[secIdxOfBook(bd.b1)];
            const c2 = pal.sections[secIdxOfBook(bd.b2)];
            for (const sPts of bd.strands) appendRibbonSegments(pos, col, sPts, c1, c2, 3, 0.018, offsetVec);
            endpoints.push(bd.pts[0], bd.pts[bd.pts.length - 1]);
          }
          if (pickBooks[bi]) endpoints.push(pickBooks[bi].pos);
        } else if (active.kind === 'bundle' && st.variant === 'chord') {
          const bd = pickBundles.find(b => b.key === active.key);
          if (bd) {
            const c1 = pal.sections[secIdxOfBook(bd.b1)];
            const c2 = pal.sections[secIdxOfBook(bd.b2)];
            for (const sPts of bd.strands) appendRibbonSegments(pos, col, sPts, c1, c2, 5, 0.022, offsetVec);
            endpoints.push(bd.pts[0], bd.pts[bd.pts.length - 1]);
          }
        } else if (active.kind === 'article' && active.slug) {
          const matching = pickArcs.filter(pa => pa.slug === active.slug);
          for (const pa of matching) {
            const c = reachHex(pa.reach);
            appendRibbonSegments(pos, col, pa.pts, c, c, 7, 0.032, offsetVec);
            endpoints.push(pa.pts[0], pa.pts[pa.pts.length - 1]);
          }
          const dot = pickDots.find(d => d.slug === active.slug);
          if (dot) endpoints.push(dot.pos);
        }

        if (pos.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
          highlightGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({
            vertexColors: true, transparent: true, opacity: 1.0,
          })));
        }
        if (endpoints.length) {
          const epGeo = new THREE.IcosahedronGeometry(0.11, 1);
          const epMat = new THREE.MeshBasicMaterial({ color: pal.endpoint });
          const inst = new THREE.InstancedMesh(epGeo, epMat, endpoints.length);
          const m4 = new THREE.Matrix4();
          endpoints.forEach((p, i) => {
            m4.makeTranslation(p.x, p.y, p.z);
            inst.setMatrixAt(i, m4);
          });
          inst.instanceMatrix.needsUpdate = true;
          highlightGroup.add(inst);
        }
      }

      requestRender();
    }

    function syncBarVisibility() {
      scrubWrap.hidden = st.variant !== 'timeline' || st.fallback;
      if (axisGroupWrap) axisGroupWrap.hidden = st.variant !== 'timeline' || !hasDates() || st.fallback;
      presetsEl.hidden = st.variant !== 'chord' || st.fallback;
      const loadingSuffix = st.xrefLoading ? ' (loading…)' : '';
      bgLbl.textContent = (st.variant === 'chord' ? 'OpenBible book flow' : 'OpenBible field') + loadingSuffix + ':';
    }

    function rebuildScene(doResetCamera) {
      if (!THREE || !scene || st.fallback || st.destroyed) return;
      const t0 = performance.now();
      const pal = getThemePalette(st.theme, shellEl);
      scene.background = new THREE.Color(pal.bg);

      disposeGroup(sceneRoot);
      disposeGroup(highlightGroup);
      pickArcs = [];
      pickDots = [];
      pickBundles = [];
      pickBooks = [];
      landmarks = [];
      bgLinesMat = null;
      fgLinesMat = null;
      fgDotsMat = null;
      timelineXFn = null;

      if (st.variant === 'timeline') buildTimeline(pal);
      else buildChord(pal);

      syncBarVisibility();
      if (doResetCamera !== false) resetCamera(false);
      refreshHighlights();

      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      renderNow();
      st.lastBuildMs = Math.round(performance.now() - t0);
      if (st.firstRenderMs === null) {
        st.firstRenderMs = st.lastBuildMs;
        onReady(getMetrics());
      }
      onStateChange(getMetrics());
    }

    /* ── Picking ───────────────────────────────────────────────────────── */
    function distPointToSegSq(px, py, ax, ay, bx, by) {
      const vx = bx - ax, vy = by - ay;
      const wx = px - ax, wy = py - ay;
      const c1 = vx * wx + vy * wy;
      if (c1 <= 0) return wx * wx + wy * wy;
      const c2 = vx * vx + vy * vy;
      if (c2 <= c1) { const dx = px - bx, dy = py - by; return dx * dx + dy * dy; }
      const t = c1 / c2;
      const dx = px - (ax + t * vx), dy = py - (ay + t * vy);
      return dx * dx + dy * dy;
    }

    function pickAtClient(clientX, clientY, isTouch) {
      if (!camera || st.fallback) return null;
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const w = rect.width, h = rect.height;
      const thresh = isTouch ? 18 : 11;
      let best = null;
      let bestD2 = thresh * thresh;
      const tmp = new THREE.Vector3();

      if (st.variant === 'chord') {
        let bookBestD2 = (isTouch ? 22 : 16) ** 2;
        for (const bk of pickBooks) {
          const p = projectToScreen(bk.pos, w, h, tmp);
          if (p.z > 1) continue;
          const dx = px - p.x, dy = py - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bookBestD2) {
            bookBestD2 = d2;
            best = { kind: 'book', bookIdx: bk.bookIdx };
          }
        }
        if (best) return best;

        for (const bd of pickBundles) {
          if (st.q && !bd.articles.some(a => st.matchedSet.has(a.slug))) continue;
          let prev = null;
          for (let i = 0; i < bd.pts.length; i++) {
            const p = projectToScreen(bd.pts[i], w, h, tmp);
            if (prev && prev.z <= 1 && p.z <= 1) {
              const d2 = distPointToSegSq(px, py, prev.x, prev.y, p.x, p.y);
              if (d2 < bestD2) { bestD2 = d2; best = { kind: 'bundle', key: bd.key }; }
            }
            prev = p;
          }
        }
        for (const d of pickDots) {
          if (st.q && !st.matchedSet.has(d.slug)) continue;
          const p = projectToScreen(d.pos, w, h, tmp);
          if (p.z > 1) continue;
          const dx = px - p.x, dy = py - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) { bestD2 = d2; best = { kind: 'article', slug: d.slug }; }
        }
        return best;
      }

      for (const pa of pickArcs) {
        if (st.q && !st.matchedSet.has(pa.slug)) continue;
        let prev = null;
        for (let i = 0; i < pa.pts.length; i++) {
          const p = projectToScreen(pa.pts[i], w, h, tmp);
          if (prev && prev.z <= 1 && p.z <= 1) {
            const d2 = distPointToSegSq(px, py, prev.x, prev.y, p.x, p.y);
            if (d2 < bestD2) { bestD2 = d2; best = { kind: 'article', slug: pa.slug }; }
          }
          prev = p;
        }
      }
      for (const d of pickDots) {
        if (st.q && !st.matchedSet.has(d.slug)) continue;
        const p = projectToScreen(d.pos, w, h, tmp);
        if (p.z > 1) continue;
        const dx = px - p.x, dy = py - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = { kind: 'article', slug: d.slug }; }
      }
      return best;
    }

    function sameTarget(a, b) {
      if (!a && !b) return true;
      if (!a || !b || a.kind !== b.kind) return false;
      return a.slug === b.slug && a.key === b.key && a.bookIdx === b.bookIdx;
    }

    function enrichPayload(target) {
      if (!target) return null;
      if (target.kind === 'article') return { kind: 'article', slug: target.slug, article: bySlug.get(target.slug) };
      if (target.kind === 'bundle') {
        const bd = pickBundles.find(b => b.key === target.key);
        return bd ? { kind: 'bundle', key: bd.key, b1: bd.b1, b2: bd.b2, reach: bd.reach, articles: bd.articles } : null;
      }
      if (target.kind === 'book') {
        const bk = books[target.bookIdx];
        return bk ? { kind: 'book', bookIdx: target.bookIdx, book: bk, articles: bookArticles[target.bookIdx] } : null;
      }
      return null;
    }

    /* ── 2D Fallback ───────────────────────────────────────────────────── */
    function activate2DFallback(reason) {
      st.fallback = true;
      cWrap.hidden = true;
      pinsEl.hidden = true;
      toolsEl.hidden = true;
      hintEl.hidden = true;
      fbWrap.hidden = false;
      if (reason) fbReason.textContent = reason;
      syncBarVisibility();
      render2DFallback();
      if (st.firstRenderMs === null) {
        st.firstRenderMs = 0;
        onReady(getMetrics());
      }
      onStateChange(getMetrics());
    }

    function render2DFallback() {
      const W = Math.max(320, fbHost.clientWidth || 720);
      const H = Math.max(240, fbHost.clientHeight || 320);
      const base = H - 40;
      const hmax = base - 16;
      const fx = p => 10 + (p / TOTAL) * (W - 20);
      const active = st.hovered || st.selected;
      const activeSlug = active && active.kind === 'article' ? active.slug : null;
      const filtering = !!st.q;

      let rects = '';
      books.forEach((b, i) => {
        const x1 = fx(b.start), x2 = fx(b.start + b.ch);
        rects += `<rect class="fb-bk${i % 2 ? ' alt' : ''}" x="${x1.toFixed(1)}" y="${base}" width="${Math.max(0.8, x2 - x1).toFixed(1)}" height="10"/>`;
        if (x2 - x1 >= 34) {
          rects += `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${base + 26}" text-anchor="middle">${esc(SHORT[i])}</text>`;
        }
      });
      let bgArcs = '';
      const bgN = st.threshold === 'off' ? 0 : Math.min(600, model.xref.linkCount);
      for (let i = 0; i < bgN; i++) {
        const a = model.xref.linksU16[i * 4], b = model.xref.linksU16[i * 4 + 1];
        const x1 = fx(Math.min(a, b)), x2 = fx(Math.max(a, b));
        const rx = Math.max(1, (x2 - x1) / 2);
        const ry = Math.max(6, Math.min(hmax, hmax * Math.pow(Math.abs(b - a) / TOTAL, 0.7)));
        bgArcs += `<path class="fb-bg-arc" d="M${x1.toFixed(1)} ${base}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${base}"/>`;
      }
      let arcs = '';
      for (const a of arced) {
        const isHit = st.matchedSet.has(a.slug);
        const isHi = a.slug === activeSlug || (filtering && isHit);
        const isDim = (activeSlug && a.slug !== activeSlug) || (filtering && !isHit);
        for (const r of a.arcs) {
          const x1 = fx(Math.min(r.p1, r.p2)), x2 = fx(Math.max(r.p1, r.p2));
          const rx = Math.max(1, (x2 - x1) / 2);
          const ry = Math.max(8, Math.min(hmax, hmax * Math.sqrt(Math.abs(r.p2 - r.p1) / TOTAL)));
          const cls = `fb-arc ${r.reach}${isHi ? ' hi' : ''}${isDim ? ' dim' : ''}`;
          arcs += `<path class="${cls}" data-slug="${esc(a.slug)}" d="M${x1.toFixed(1)} ${base}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${base}"/>`;
        }
      }
      fbHost.innerHTML = `<svg class="h3d-fb-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="2D Harrison arc map fallback">${rects}${bgArcs}${arcs}</svg>`;
      const svg = fbHost.querySelector('svg');
      svg.addEventListener('pointerover', e => {
        const p = e.target.closest('path[data-slug]');
        if (!p || e.pointerType === 'touch') return;
        const next = { kind: 'article', slug: p.dataset.slug };
        if (!sameTarget(st.hovered, next)) {
          st.hovered = next;
          onHover(enrichPayload(next));
          render2DFallback();
        }
      });
      svg.addEventListener('pointerleave', () => {
        if (st.hovered) { st.hovered = null; onHover(null); render2DFallback(); }
      });
      svg.addEventListener('click', e => {
        const p = e.target.closest('path[data-slug]');
        if (p) {
          const sel = { kind: 'article', slug: p.dataset.slug };
          st.selected = sel;
          onSelect(enrichPayload(sel), svg);
          render2DFallback();
        }
      });
    }

    /* ── Controls ──────────────────────────────────────────────────────── */
    const pointers = new Map();
    let dragStart = null;
    let dragMoved = false;
    let pinchPrevDist = 0;

    function panTarget(dx, dy) {
      const scale = orbit.radius * 0.0014;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      orbit.target.addScaledVector(right, -dx * scale);
      orbit.target.addScaledVector(up, dy * scale);
    }

    canvas.addEventListener('pointerdown', e => {
      if (st.fallback) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      if (pointers.size === 1) {
        dragStart = { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey };
        dragMoved = false;
      } else if (pointers.size === 2) {
        const pts = [...pointers.values()];
        pinchPrevDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        dragMoved = true;
      }
    }, sig);

    canvas.addEventListener('pointermove', e => {
      if (st.fallback || !camera) return;
      if (pointers.has(e.pointerId)) {
        const prev = pointers.get(e.pointerId);
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });

        if (pointers.size === 1 && dragStart) {
          if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 5) dragMoved = true;
          if (dragMoved) {
            if (dragStart.button === 2 || dragStart.shift) panTarget(dx, dy);
            else {
              orbit.theta -= dx * 0.0068;
              orbit.phi = Math.max(0.04, Math.min(Math.PI - 0.08, orbit.phi - dy * 0.0068));
            }
            requestRender();
          }
        } else if (pointers.size === 2) {
          const pts = [...pointers.values()];
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (pinchPrevDist > 0 && dist > 0) {
            orbit.radius = Math.max(defaults.minR, Math.min(defaults.maxR, orbit.radius * (pinchPrevDist / dist)));
            requestRender();
          }
          pinchPrevDist = dist;
        }
        return;
      }

      if (e.pointerType !== 'touch') {
        const hit = pickAtClient(e.clientX, e.clientY, false);
        if (!sameTarget(hit, st.hovered)) {
          st.hovered = hit;
          canvas.style.cursor = hit ? 'pointer' : 'grab';
          onHover(enrichPayload(hit));
          refreshHighlights();
        }
      }
    }, sig);

    canvas.addEventListener('pointerup', e => {
      const pt = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchPrevDist = 0;
      if (!dragMoved && pt) {
        const hit = pickAtClient(e.clientX, e.clientY, pt.type === 'touch');
        if (hit) {
          st.selected = hit;
          refreshHighlights();
          onSelect(enrichPayload(hit), canvas);
        } else if (st.selected) {
          st.selected = null;
          refreshHighlights();
          onSelect(null, canvas);
        }
      }
      if (pointers.size === 0) dragStart = null;
    }, sig);

    canvas.addEventListener('pointercancel', e => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) dragStart = null;
    }, sig);
    canvas.addEventListener('pointerleave', () => {
      if (st.hovered) {
        st.hovered = null;
        canvas.style.cursor = 'grab';
        onHover(null);
        refreshHighlights();
      }
    }, sig);
    canvas.addEventListener('contextmenu', e => e.preventDefault(), sig);
    canvas.addEventListener('dblclick', () => resetCamera(true), sig);

    canvas.addEventListener('wheel', e => {
      if (st.fallback) return;
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.1 : 0.91;
      orbit.radius = Math.max(defaults.minR, Math.min(defaults.maxR, orbit.radius * factor));
      requestRender();
    }, { passive: false, signal: ac.signal });

    function stepArticle(dir) {
      const pool = articles.filter(a => st.matchedSet.has(a.slug) && a.arcs.length > 0);
      if (!pool.length) return;
      const curSlug = (st.selected && st.selected.slug) || (st.hovered && st.hovered.slug);
      const idx = pool.findIndex(a => a.slug === curSlug);
      const next = pool[(idx + dir + pool.length) % pool.length];
      st.selected = { kind: 'article', slug: next.slug };
      st.hovered = null;
      if (st.fallback) render2DFallback();
      else refreshHighlights();
      onHover(enrichPayload(st.selected));
    }

    canvas.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); orbit.theta -= 0.16; requestRender(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); orbit.theta += 0.16; requestRender(); }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { e.preventDefault(); orbit.phi = Math.max(0.05, orbit.phi - 0.14); requestRender(); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); orbit.phi = Math.min(Math.PI - 0.1, orbit.phi + 0.14); requestRender(); }
      else if (k === '+' || k === '=') { e.preventDefault(); orbit.radius = Math.max(defaults.minR, orbit.radius * 0.86); requestRender(); }
      else if (k === '-' || k === '_') { e.preventDefault(); orbit.radius = Math.min(defaults.maxR, orbit.radius * 1.16); requestRender(); }
      else if (k === '0' || k === 'Home' || k === 'r' || k === 'R') { e.preventDefault(); resetCamera(true); }
      else if (k === '[' || k === 'p' || k === 'P') { e.preventDefault(); stepArticle(-1); }
      else if (k === ']' || k === 'n' || k === 'N') { e.preventDefault(); stepArticle(1); }
      else if (k === 'Enter' || k === ' ') {
        const target = st.selected || st.hovered;
        if (target) { e.preventDefault(); onSelect(enrichPayload(target), canvas); }
      } else if (k === 'Escape' && st.selected) {
        st.selected = null;
        refreshHighlights();
        onSelect(null, canvas);
      }
    }, sig);

    toolsEl.addEventListener('click', e => {
      const presetBtn = e.target.closest('button[data-preset]');
      if (presetBtn) { setCameraPreset(presetBtn.dataset.preset); return; }
      const actBtn = e.target.closest('button[data-act]');
      if (!actBtn) return;
      const act = actBtn.dataset.act;
      if (act === 'prev') stepArticle(-1);
      else if (act === 'next') stepArticle(1);
      else if (act === 'zoom-in') { orbit.radius = Math.max(defaults.minR, orbit.radius * 0.85); requestRender(); }
      else if (act === 'zoom-out') { orbit.radius = Math.min(defaults.maxR, orbit.radius * 1.18); requestRender(); }
      else if (act === 'reset') resetCamera(true);
    }, sig);

    threshGroup.addEventListener('click', e => {
      const b = e.target.closest('button[data-th]');
      if (!b || b.dataset.th === st.threshold) return;
      setThreshold(b.dataset.th);
    }, sig);

    if (axisGroup) {
      axisGroup.addEventListener('click', e => {
        const b = e.target.closest('button[data-ax]');
        if (!b || b.dataset.ax === st.axisMode) return;
        st.axisMode = b.dataset.ax;
        axisGroup.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.ax === st.axisMode ? 'true' : 'false'));
        if (!st.fallback) rebuildScene(true);
      }, sig);
    }

    function setTimelineScrub(chIndex) {
      const ci = Math.max(0, Math.min(TOTAL - 1, Math.round(chIndex)));
      scrubRange.value = String(ci);
      if (!timelineXFn || st.variant !== 'timeline' || st.fallback || !orbit.target) return;
      st.scrubActive = true;
      const x = timelineXFn(ci);
      orbit.target.set(x, 0.85, -0.35);
      orbit.radius = 7.4;
      orbit.phi = 1.28;
      orbit.theta = 0.24;
      scrubReadout.textContent = (st.axisMode === 'date' && hasDates())
        ? `${refShort(ci)} · ${fmtYear(model.dates.years[ci])}`
        : refShort(ci);
      requestRender();
    }

    scrubRange.addEventListener('input', () => setTimelineScrub(Number(scrubRange.value)), sig);

    /* ── On-demand external OpenBible & Theographic data loaders ───────── */
    function ensureXrefsLoaded() {
      if (model.xrefLoaded || st.xrefLoading || st.threshold === 'off') return;
      st.xrefLoading = true;
      syncBarVisibility();
      loadXrefData(opts.xrefsUrl)
        .then(packed => {
          if (st.destroyed) return;
          model.xref = packed;
          model.xrefLoaded = true;
          st.xrefLoading = false;
          b2bCache.clear();
          syncBarVisibility();
          if (st.fallback) render2DFallback();
          else if (THREE && scene) rebuildScene(false);
        })
        .catch(() => {
          if (st.destroyed) return;
          st.xrefLoading = false;
          syncBarVisibility();
        });
    }

    function ensureDatesLoaded() {
      if (hasDates()) return;
      loadDatesData(opts.chapterDatesUrl)
        .then(d => {
          if (st.destroyed) return;
          model.dates = d;
          syncBarVisibility();
        })
        .catch(() => {});
    }

    function getSamplePickPoint() {
      if (!camera || !THREE || st.fallback) return null;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width, h = rect.height;
      if (!w || !h) return null;
      const tmp = new THREE.Vector3();
      if (st.variant === 'chord') {
        for (const bd of pickBundles) {
          if (bd.articles.length === 1 && bd.pts && bd.pts.length) {
            const pt = bd.pts[Math.floor(bd.pts.length / 2)];
            const p = projectToScreen(pt, w, h, tmp);
            if (p.z >= -1 && p.z <= 1 && p.x > 40 && p.x < w - 40 && p.y > 60 && p.y < h - 40) {
              return { kind: 'bundle', slug: bd.articles[0].slug, x: p.x, y: p.y, clientX: rect.left + p.x, clientY: rect.top + p.y };
            }
          }
        }
        for (const bk of pickBooks) {
          if (!bk.articles.length) continue;
          const p = projectToScreen(bk.pos, w, h, tmp);
          if (p.z >= -1 && p.z <= 1 && p.x > 40 && p.x < w - 40 && p.y > 60 && p.y < h - 40) {
            return { kind: 'book', bookIdx: bk.bookIdx, x: p.x, y: p.y, clientX: rect.left + p.x, clientY: rect.top + p.y };
          }
        }
      } else {
        for (const pa of pickArcs) {
          if (!pa.pts || !pa.pts.length) continue;
          const pt = pa.pts[Math.floor(pa.pts.length / 2)];
          const p = projectToScreen(pt, w, h, tmp);
          if (p.z >= -1 && p.z <= 1 && p.x > 40 && p.x < w - 40 && p.y > 60 && p.y < h - 40) {
            return { kind: 'article', slug: pa.slug, x: p.x, y: p.y, clientX: rect.left + p.x, clientY: rect.top + p.y };
          }
        }
      }
      return null;
    }

    function setVariant(v) {
      if (v !== 'chord' && v !== 'timeline') return;
      st.variant = v;
      st.hovered = null;
      if (st.selected && st.selected.kind !== 'article') st.selected = null;
      if (v === 'timeline') ensureDatesLoaded();
      if (st.fallback) { syncBarVisibility(); render2DFallback(); onStateChange(getMetrics()); }
      else if (THREE) rebuildScene(true);
    }

    function setTheme(theme) {
      st.theme = theme === 'dark' ? 'dark' : 'light';
      if (st.fallback) render2DFallback();
      else if (THREE) rebuildScene(false);
    }

    function setThreshold(th) {
      st.threshold = th;
      threshGroup.querySelectorAll('button[data-th]').forEach(btn => {
        btn.setAttribute('aria-pressed', btn.dataset.th === th ? 'true' : 'false');
      });
      if (th !== 'off' && !model.xrefLoaded) ensureXrefsLoaded();
      if (st.fallback) { render2DFallback(); onStateChange(getMetrics()); }
      else if (THREE) rebuildScene(false);
    }

    function setQuery(q, matchedSet) {
      st.q = String(q || '').trim().toLowerCase().replace(/[’']/g, '');
      if (matchedSet) {
        st.matchedSet = matchedSet;
      } else if (st.q) {
        st.matchedSet = new Set(articles.filter(a => st.q.split(/\s+/).every(t => a.hay.includes(t))).map(a => a.slug));
      } else {
        st.matchedSet = new Set(articles.map(a => a.slug));
      }
      if (st.fallback) render2DFallback();
      else refreshHighlights();
      onStateChange(getMetrics());
    }

    function selectArticle(slug) {
      st.selected = slug ? { kind: 'article', slug } : null;
      if (st.fallback) render2DFallback();
      else refreshHighlights();
    }

    function clearSelection() {
      st.selected = null;
      st.hovered = null;
      if (st.fallback) render2DFallback();
      else refreshHighlights();
    }

    function getMetrics() {
      return {
        engine: 'harrison',
        variant: st.variant,
        theme: st.theme,
        threshold: st.threshold,
        fallback: st.fallback,
        webglReady: !!(renderer && scene && camera),
        xrefLoaded: model.xrefLoaded,
        firstRenderMs: st.firstRenderMs,
        lastBuildMs: st.lastBuildMs,
        linksDrawn: st.linksDrawn,
        drawCalls: st.drawCalls,
        rafActive: rafId !== null,
        samplePoint: getSamplePickPoint(),
        stats: { ...stats },
      };
    }

    function destroy() {
      if (st.destroyed) return;
      st.destroyed = true;
      stats.destroys += 1;
      stats.active = Math.max(0, stats.active - 1);
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      ac.abort();
      if (ro) { ro.disconnect(); ro = null; }
      if (sceneRoot) disposeGroup(sceneRoot);
      if (highlightGroup) disposeGroup(highlightGroup);
      if (renderer) {
        try { renderer.dispose(); } catch (e) {}
        try { renderer.forceContextLoss(); } catch (e) {}
        renderer = null;
      }
      scene = null;
      camera = null;
      sceneRoot = null;
      highlightGroup = null;
      bgLinesMat = null;
      fgLinesMat = null;
      fgDotsMat = null;
      pickArcs = [];
      pickDots = [];
      pickBundles = [];
      pickBooks = [];
      landmarks = [];
      pinNodes = [];
      container.innerHTML = '';
    }

    syncBarVisibility();
    ensureXrefsLoaded();
    if (st.variant === 'timeline') ensureDatesLoaded();

    const ready = (async function init() {
      const urlFallback = (() => {
        try { return new URLSearchParams(location.search).get('fallback') === '1'; } catch (e) { return false; }
      })();
      if (opts.forceFallback || urlFallback) {
        activate2DFallback('2D fallback preview mode.');
        return;
      }
      let gl = null;
      try {
        gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'default' })
          || canvas.getContext('webgl', { antialias: true, powerPreference: 'default' });
      } catch (e) {}
      if (!gl) {
        activate2DFallback('WebGL is not supported on this device; showing the 2D arc map instead.');
        return;
      }
      try {
        THREE = await loadThree(opts.threeModuleUrl || opts.threeUrl || THREE_URL);
      } catch (err) {
        if (!st.destroyed) {
          activate2DFallback('Three.js could not be loaded (offline or blocked CDN); showing the 2D arc map instead.');
        }
        return;
      }
      if (st.destroyed) return;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, powerPreference: 'default' });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(42, (cWrap.clientWidth || 800) / (cWrap.clientHeight || 500), 0.1, 140);
        sceneRoot = new THREE.Group();
        highlightGroup = new THREE.Group();
        scene.add(sceneRoot, highlightGroup);

        canvas.addEventListener('webglcontextlost', e => {
          e.preventDefault();
          if (!st.destroyed) activate2DFallback('WebGL context was lost; switched to the 2D arc map.');
        }, sig);

        if (typeof ResizeObserver !== 'undefined') {
          ro = new ResizeObserver(() => {
            if (st.destroyed) return;
            if (st.fallback) render2DFallback();
            else requestRender();
          });
          ro.observe(cWrap);
        }
        rebuildScene(true);
      } catch (err) {
        if (!st.destroyed) {
          activate2DFallback('WebGL initialization failed; showing the 2D arc map instead.');
        }
      }
    })();

    return {
      model,
      ready,
      setVariant, setTheme, setThreshold, setQuery,
      selectArticle, clearSelection, stepArticle,
      resetCamera, setCameraPreset, setTimelineScrub,
      getMetrics, destroy,
    };
  }

  global.mountHarrison3D = mountHarrison3D;
  global.Harrison3D = { mountHarrison3D, VARIANTS, _stats: stats };
})(window);
