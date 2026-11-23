/* ============================================================================
   CBC Map → Space (scripts/mockups_v4/space/map-space.js; build.py copies it to mockups-v4/)
   ----------------------------------------------------------------------------
   The site's Map → Space view: a header, the "Chord in space" scene from the
   lazy-loaded Harrison 3D engine (map-harrison-3d.js), a hover HUD and a legend.

   Public API:
     window.CBCMapSpace.mount(element, ctx) -> {
       destroy, setTheme, setQuery, setSelected,
       resetCamera, stepArticle, toggleXrefs, getDebugState, model, ready
     }
   ============================================================================ */
(function (global) {
  'use strict';

  const TOTAL_CHAPTERS = 1189;
  const LETTERS = 'ABCD';
  const REACH_LABEL = { near: 'Within one book', across: 'Across books', span: 'Old Testament to New' };
  const REACH_RANK = { near: 0, across: 1, span: 2 };
  const MAP_ABBR = [
    'Gen', 'Exod', 'Lev', 'Num', 'Deut', 'Josh', 'Judg', 'Ruth', '1 Sam', '2 Sam',
    '1 Kgs', '2 Kgs', '1 Chr', '2 Chr', 'Ezra', 'Neh', 'Esth', 'Job', 'Ps', 'Prov',
    'Eccl', 'Song', 'Isa', 'Jer', 'Lam', 'Ezek', 'Dan', 'Hos', 'Joel', 'Amos',
    'Obad', 'Jonah', 'Mic', 'Nah', 'Hab', 'Zeph', 'Hag', 'Zech', 'Mal', 'Matt',
    'Mark', 'Luke', 'John', 'Acts', 'Rom', '1 Cor', '2 Cor', 'Gal', 'Eph', 'Phil',
    'Col', '1 Thess', '2 Thess', '1 Tim', '2 Tim', 'Titus', 'Phlm', 'Heb', 'Jas', '1 Pet',
    '2 Pet', '1 John', '2 John', '3 John', 'Jude', 'Rev',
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

  const SECTIONS = [
    { id: 'law',        name: 'Law',        short: 'Law',      t: 'OT', groups: ['Pentateuch'],                           start: 0,    end: 187 },
    { id: 'history',    name: 'History',    short: 'History',  t: 'OT', groups: ['History'],                              start: 187,  end: 436 },
    { id: 'wisdom',     name: 'Wisdom',     short: 'Wisdom',   t: 'OT', groups: ['Wisdom'],                               start: 436,  end: 679 },
    { id: 'prophets',   name: 'Prophets',   short: 'Prophets', t: 'OT', groups: ['Major Prophets', 'Minor Prophets'],     start: 679,  end: 929 },
    { id: 'gospels',    name: 'Gospels',    short: 'Gospels',  t: 'NT', groups: ['Gospels'],                              start: 929,  end: 1018 },
    { id: 'acts',       name: 'Acts',       short: 'Acts',     t: 'NT', groups: ['Acts'],                                 start: 1018, end: 1046 },
    { id: 'letters',    name: 'Letters',    short: 'Letters',  t: 'NT', groups: ['Pauline Epistles', 'General Epistles'], start: 1046, end: 1167 },
    { id: 'revelation', name: 'Revelation', short: 'Rev',      t: 'NT', groups: ['Prophecy'],                             start: 1167, end: 1189 },
  ];

  /* The site's Map → Space view shows one layout: the Harrison engine's chord ring */
  const CHORD = {
    id: 'chord',
    name: 'Chord in space',
    summary: '66 canon books on a ring, with Ben’s bundles lifted by canon distance.',
  };

  const HISTORICAL_DATES = {
    'Genesis':         [-2000, -1805],
    'Exodus':          [-1526, -1445],
    'Leviticus':       [-1445, -1444],
    'Numbers':         [-1444, -1406],
    'Deuteronomy':     [-1406, -1406],
    'Joshua':          [-1406, -1375],
    'Judges':          [-1375, -1050],
    'Ruth':            [-1150, -1100],
    '1 Samuel':        [-1100, -1010],
    '2 Samuel':        [-1010,  -970],
    '1 Kings':         [ -970,  -853],
    '2 Kings':         [ -853,  -561],
    '1 Chronicles':    [-1010,  -970],
    '2 Chronicles':    [ -970,  -538],
    'Ezra':            [ -538,  -457],
    'Nehemiah':        [ -445,  -430],
    'Esther':          [ -483,  -473],
    'Job':             [-1950, -1850],
    'Psalms':          [-1010,  -500],
    'Proverbs':        [ -970,  -700],
    'Ecclesiastes':    [ -945,  -931],
    'Song of Solomon': [ -965,  -945],
    'Isaiah':          [ -740,  -681],
    'Jeremiah':        [ -627,  -580],
    'Lamentations':    [ -586,  -585],
    'Ezekiel':         [ -593,  -571],
    'Daniel':          [ -605,  -536],
    'Hosea':           [ -755,  -715],
    'Joel':            [ -835,  -800],
    'Amos':            [ -760,  -750],
    'Obadiah':         [ -586,  -580],
    'Jonah':           [ -780,  -760],
    'Micah':           [ -735,  -700],
    'Nahum':           [ -650,  -612],
    'Habakkuk':        [ -612,  -605],
    'Zephaniah':       [ -635,  -625],
    'Haggai':          [ -520,  -520],
    'Zechariah':       [ -520,  -480],
    'Malachi':         [ -440,  -430],
    'Matthew':         [   27,    33],
    'Mark':            [   27,    33],
    'Luke':            [   27,    33],
    'John':            [   27,    33],
    'Acts':            [   30,    62],
    'Romans':          [   57,    57],
    '1 Corinthians':   [   55,    55],
    '2 Corinthians':   [   55,    56],
    'Galatians':       [   49,    49],
    'Ephesians':       [   60,    62],
    'Philippians':     [   60,    62],
    'Colossians':      [   60,    62],
    '1 Thessalonians': [   51,    51],
    '2 Thessalonians': [   51,    52],
    '1 Timothy':       [   63,    65],
    '2 Timothy':       [   66,    67],
    'Titus':           [   63,    65],
    'Philemon':        [   60,    62],
    'Hebrews':         [   65,    69],
    'James':           [   45,    49],
    '1 Peter':         [   62,    64],
    '2 Peter':         [   65,    68],
    '1 John':          [   85,    90],
    '2 John':          [   85,    90],
    '3 John':          [   85,    90],
    'Jude':            [   65,    80],
    'Revelation':      [   95,    96],
  };

  /* ── Shared Caches & Lifecycle Stats ─────────────────────────────────── */
  let harrisonScriptPromise = null;

  const stats = { mounts: 0, active: 0, destroys: 0 };

  function loadHarrisonScript(url) {
    if (typeof global.mountHarrison3D === 'function') {
      return Promise.resolve(global.mountHarrison3D);
    }
    if (!harrisonScriptPromise) {
      const target = url || new URL('map-harrison-3d.js', SCRIPT_BASE).href;
      harrisonScriptPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector('script[data-map-harrison-3d]');
        if (existing) {
          existing.addEventListener('load', () => resolve(global.mountHarrison3D));
          existing.addEventListener('error', () => { harrisonScriptPromise = null; reject(new Error('Failed to load map-harrison-3d.js')); });
          return;
        }
        const s = document.createElement('script');
        s.src = target;
        s.dataset.mapHarrison3d = '';
        s.onload = () => {
          if (typeof global.mountHarrison3D === 'function') resolve(global.mountHarrison3D);
          else { harrisonScriptPromise = null; reject(new Error('mountHarrison3D missing after script load')); }
        };
        s.onerror = () => {
          harrisonScriptPromise = null;
          s.remove();
          reject(new Error('Failed to load map-harrison-3d.js'));
        };
        document.head.appendChild(s);
      });
    }
    return harrisonScriptPromise;
  }

  /* ── Helpers ─────────────────────────────────────────────────────────── */
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plural = (n, one, many) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
  const cleanRef = r => String(r || '').replace(/\s+(NASBu?|KJV|NIV|ESV|NKJV)\b.*$/, '').replace(/^(NASBu?|KJV)\s+/, '');

  function glyphSvg(reach, w, h) {
    const width = w || 24;
    const height = h || 12;
    if (!reach) {
      return `<svg class="sp-gl" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="2" y1="${height - 1}" x2="${width - 2}" y2="${height - 1}" stroke="currentColor" stroke-opacity=".35"/><circle cx="${width / 2}" cy="${height - 4}" r="2" fill="currentColor" opacity=".75"/></svg>`;
    }
    const spec = { near: [8, 4], across: [14, 7], span: [20, 10] }[reach] || [14, 7];
    const x1 = (width - spec[0]) / 2;
    return `<svg class="sp-gl ${reach}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><line x1="2" y1="${height - 1}" x2="${width - 2}" y2="${height - 1}" stroke="currentColor" stroke-opacity=".35"/><path d="M${x1} ${height - 1}A${spec[0] / 2} ${spec[1]} 0 0 1 ${x1 + spec[0]} ${height - 1}" fill="none" stroke-width="1.6"/></svg>`;
  }

  /* ── Scoped Stylesheet (site tokens + BRIEF.md dark legibility) ──────── */
  const STYLE_ID = 'cbc-map-space-css';
  const STYLES = `
.v-map .map-space[data-state="live"] {
  display: block;
  min-height: 0;
  border: 0;
  border-radius: 0;
  overflow: visible;
}
.v-map .map-space[data-state="live"] .space-stage {
  position: relative;
  inset: auto;
  width: 100%;
}

.cbc-sp {
  --sp-bg: var(--m-bg, var(--bg, #F2EADA));
  --sp-leaf: var(--m-leaf, var(--leaf, #FAF5EA));
  --sp-ink: var(--m-ink, var(--ink-strong, #2C251C));
  --sp-read-ink: var(--m-read-ink, var(--ink, #2C251C));
  --sp-muted: var(--m-muted, var(--muted, #655644));
  --sp-link: var(--m-link, var(--rubric, #9E2B1B));
  --sp-rule: var(--m-rule, var(--rule, #DDD0B4));
  --sp-rule-strong: var(--m-rule-strong, var(--rule-strong, #C2AE88));
  --sp-band-1: var(--m-band-1, var(--band-1, #E4D8BD));
  --sp-band-2: var(--m-band-2, var(--band-2, #D6C6A2));
  --sp-near: var(--m-near, var(--arc-near, #A27420));
  --sp-across: var(--m-across, var(--arc-across, #0F6A9A));
  --sp-span: var(--m-span, var(--arc-span, #B5361F));
  --sp-arc-rest: var(--m-arc-rest, var(--arc-rest, rgb(42 32 22 / 0.5)));
  --sp-focus: var(--m-focus, var(--focus, #2C251C));
  --sp-sel: var(--m-sel, var(--sel, rgb(158 43 27 / 0.16)));
  --sp-shadow: var(--m-shadow-float, var(--shadow-float, 0 2px 10px rgb(40 25 5 / 0.12)));
  --sp-stage-bg: color-mix(in srgb, var(--sp-bg) 84%, var(--sp-band-2));
  --sp-surface-2: color-mix(in srgb, var(--sp-bg) 55%, var(--sp-band-1));
  --sp-pin-bg: color-mix(in srgb, var(--sp-leaf) 94%, transparent);
  --sp-pin-ink: var(--sp-ink);
  --sp-active-bg: var(--sp-ink);
  --sp-active-fg: var(--sp-bg);
  --sp-read: var(--read, Georgia, serif);
  --sp-ui: var(--ui, ui-sans-serif, system-ui, sans-serif);
  --sp-mono: var(--mono, ui-monospace, Menlo, monospace);
  --sp-w: var(--body-w, 400);
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 100%;
  color: var(--sp-read-ink);
  font-family: var(--sp-ui);
  font-size: 14px;
  line-height: 1.5;
  box-sizing: border-box;
}
:root[data-theme="dark"] .cbc-sp {
  --sp-stage-bg: color-mix(in srgb, var(--sp-bg) 45%, var(--sp-leaf));
  --sp-surface-2: color-mix(in srgb, var(--sp-leaf) 72%, var(--sp-rule-strong));
  --sp-pin-bg: color-mix(in srgb, var(--sp-leaf) 95%, transparent);
  --sp-pin-ink: var(--sp-ink);
}
.cbc-sp *, .cbc-sp *::before, .cbc-sp *::after { box-sizing: border-box; }
.cbc-sp [hidden] { display: none !important; }

/* Header bar above stage: summary + counts */
.cbc-sp .sp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 18px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.cbc-sp .sp-head-meta {
  display: flex;
  align-items: baseline;
  gap: 6px 14px;
  flex-wrap: wrap;
  min-width: 0;
  flex: 1 1 280px;
  justify-content: space-between;
}
.cbc-sp .sp-desc {
  margin: 0;
  font-size: 13.5px;
  color: var(--sp-muted);
  line-height: 1.45;
  min-width: 0;
}
.cbc-sp .sp-pill {
  font-family: var(--sp-mono);
  font-size: 12.5px;
  color: var(--sp-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.cbc-sp .sp-viewport-slot {
  width: 100%;
  min-height: 410px;
}
.cbc-sp .sp-loading {
  display: grid;
  place-items: center;
  min-height: 410px;
  border: 1px solid var(--sp-rule-strong);
  border-radius: 8px;
  background: var(--sp-stage-bg);
  color: var(--sp-muted);
  font-size: 14px;
  padding: 24px;
  text-align: center;
}

/* Framed 3D stage + timeline bar (map-space engine) */
.cbc-sp .space-root {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--sp-rule-strong);
  border-radius: 8px;
  background: var(--sp-stage-bg);
  overflow: hidden;
  isolation: isolate;
  width: 100%;
}
.cbc-sp .stage-shell {
  position: relative;
  width: 100%;
  height: clamp(410px, 56vh, 580px);
  background: var(--sp-stage-bg);
  overflow: hidden;
}
.cbc-sp .canvas-wrap { position: absolute; inset: 0; }
.cbc-sp .canvas-wrap canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
  outline: none;
}
.cbc-sp .canvas-wrap canvas:active { cursor: grabbing; }
.cbc-sp .canvas-wrap canvas:focus-visible { box-shadow: inset 0 0 0 2px var(--sp-focus); }

.cbc-sp .pins {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
}
.cbc-sp .pin {
  position: absolute;
  left: 0;
  top: 0;
  font-family: var(--sp-mono);
  font-size: 12px;
  line-height: 1.25;
  letter-spacing: 0.01em;
  color: var(--sp-pin-ink);
  padding: 2px 6px;
  border-radius: 3px;
  background: var(--sp-pin-bg);
  white-space: nowrap;
}
.cbc-sp .pin.testament {
  font-family: var(--sp-ui);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--sp-ink);
  border: 1px solid var(--sp-rule-strong);
}
.cbc-sp .pin.axis-lbl {
  font-family: var(--sp-ui);
  font-size: 12px;
  font-weight: 500;
  color: var(--sp-ink);
}
.cbc-sp .pin.endpoint {
  font-family: var(--sp-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--sp-active-fg);
  background: var(--sp-active-bg);
  padding: 3px 8px;
  border-radius: 4px;
  box-shadow: var(--sp-shadow);
}

.cbc-sp .stage-tools {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 3px;
  background: var(--sp-leaf);
  border: 1px solid var(--sp-rule-strong);
  border-radius: 7px;
  padding: 3px;
  box-shadow: var(--sp-shadow);
}
.cbc-sp .tool-btn {
  font-family: var(--sp-ui);
  font-size: 13px;
  font-weight: 500;
  color: var(--sp-ink);
  background: transparent;
  border: 0;
  border-radius: 4px;
  min-width: 36px;
  min-height: 36px;
  padding: 0 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  user-select: none;
  transition: background-color 140ms ease-out, transform 140ms ease-out;
}
.cbc-sp .tool-btn:active { transform: scale(0.96); }
@media (hover: hover) and (pointer: fine) {
  .cbc-sp .tool-btn:hover { background: var(--sp-surface-2); }
}
.cbc-sp .tool-sep { width: 1px; height: 18px; background: var(--sp-rule-strong); margin: 0 2px; }

.cbc-sp .stage-hint {
  position: absolute;
  left: 12px;
  bottom: 10px;
  z-index: 10;
  font-size: 12px;
  color: var(--sp-muted);
  pointer-events: none;
  background: var(--sp-pin-bg);
  padding: 3px 8px;
  border-radius: 4px;
}

.cbc-sp .stage-bar {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  background: var(--sp-leaf);
  border-top: 1px solid var(--sp-rule);
  font-size: 13px;
  color: var(--sp-ink);
  min-height: 52px;
}
.cbc-sp .stage-bar-label {
  font-family: var(--sp-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--sp-ink);
  white-space: nowrap;
}
.cbc-sp .stage-bar-note {
  margin: 0;
  font-size: 13px;
  color: var(--sp-muted);
  line-height: 1.45;
  flex: 1 1 240px;
  min-width: 0;
}
.cbc-sp .stage-bar-note a {
  color: var(--sp-ink);
  text-underline-offset: 3px;
}
.cbc-sp .stage-bar-readout {
  font-family: var(--sp-mono);
  font-size: 12.5px;
  color: var(--sp-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  min-width: 160px;
  text-align: end;
}
.cbc-sp .bar-btn {
  font-family: var(--sp-ui);
  font-size: 13px;
  font-weight: 500;
  color: var(--sp-ink);
  background: var(--sp-bg);
  border: 1px solid var(--sp-rule-strong);
  border-radius: 5px;
  min-height: 36px;
  min-width: 36px;
  padding: 0 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease-out, transform 140ms ease-out;
}
.cbc-sp .bar-btn.primary,
.cbc-sp .bar-btn[aria-pressed="true"] {
  background: var(--sp-active-bg);
  color: var(--sp-active-fg);
  border-color: transparent;
}
.cbc-sp .bar-btn:disabled {
  color: var(--sp-muted);
  border-color: var(--sp-rule);
  cursor: default;
}
.cbc-sp .bar-btn:not(:disabled):active { transform: scale(0.96); }
@media (hover: hover) and (pointer: fine) {
  .cbc-sp .bar-btn:not(.primary):not([aria-pressed="true"]):not(:disabled):hover { background: var(--sp-surface-2); }
}
.cbc-sp .scrub-range {
  flex: 1 1 160px;
  min-width: 110px;
  height: 36px;
  accent-color: var(--sp-across);
  cursor: pointer;
  margin: 0;
}

.cbc-sp .fallback-wrap {
  position: absolute;
  inset: 0;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: auto;
  background: var(--sp-stage-bg);
}
.cbc-sp .fallback-banner {
  font-size: 13px;
  color: var(--sp-muted);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.cbc-sp .fallback-banner strong { color: var(--sp-ink); }
.cbc-sp .fallback-svg { width: 100%; flex: 1; min-height: 240px; display: block; }
.cbc-sp .fallback-svg .fb-arc { fill: none; stroke: var(--sp-arc-rest); stroke-width: 1.25; cursor: pointer; }
.cbc-sp .fallback-svg .fb-arc.near.hi { stroke: var(--sp-near); stroke-width: 2.4; }
.cbc-sp .fallback-svg .fb-arc.across.hi { stroke: var(--sp-across); stroke-width: 2.4; }
.cbc-sp .fallback-svg .fb-arc.span.hi { stroke: var(--sp-span); stroke-width: 2.4; }
.cbc-sp .fallback-svg .fb-arc.dim { opacity: 0.14; }
.cbc-sp .fallback-svg .fb-dot { fill: var(--sp-muted); opacity: 0.78; cursor: pointer; }
.cbc-sp .fallback-svg .fb-dot.hi { fill: var(--sp-ink); opacity: 1; }
.cbc-sp .fallback-svg .fb-dot.dim { opacity: 0.14; }
.cbc-sp .fallback-svg .fb-bk { fill: var(--sp-band-1); }
.cbc-sp .fallback-svg .fb-bk.alt { fill: var(--sp-band-2); }
.cbc-sp .fallback-svg text { font-family: var(--sp-mono); font-size: 12px; fill: var(--sp-muted); }

/* Live Readout HUD below stage (shared by both engines) */
.cbc-sp .sp-hud {
  min-height: 92px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px 24px;
  align-items: center;
  border-bottom: 1px solid var(--sp-rule);
  padding: 14px 0;
}
.cbc-sp .sp-hud-meta {
  font-family: var(--sp-mono);
  font-size: 12.5px;
  color: var(--sp-muted);
  font-variant-numeric: tabular-nums;
  display: flex;
  align-items: center;
  gap: 6px 10px;
  flex-wrap: wrap;
}
.cbc-sp .sp-hud-title {
  margin: 4px 0 4px;
  font-family: var(--sp-read);
  font-weight: 600;
  font-size: 20px;
  line-height: 1.24;
  color: var(--sp-ink);
  text-wrap: balance;
  max-width: 56ch;
}
.cbc-sp .sp-hud-title a { text-decoration: none; color: inherit; }
.cbc-sp .sp-hud-title a:hover { text-decoration: underline; text-underline-offset: 3px; }
.cbc-sp .sp-hud-sides {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
}
.cbc-sp .sp-hud-sides li {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  font-size: 14px;
  color: var(--sp-read-ink);
}
.cbc-sp .sp-hud-sides b {
  font-family: var(--sp-mono);
  font-size: 12px;
  font-weight: 500;
  min-width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid var(--sp-rule-strong);
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
}
.cbc-sp .sp-hud-sides span {
  font-family: var(--sp-read);
  font-style: italic;
  font-weight: var(--sp-w);
}
.cbc-sp .sp-hud-sides small {
  font-family: var(--sp-mono);
  font-size: 12px;
  color: var(--sp-muted);
}
.cbc-sp .sp-hud-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.cbc-sp .sp-hud-list a {
  display: inline-flex;
  align-items: center;
  font-family: var(--sp-read);
  font-size: 14.5px;
  color: var(--sp-ink);
  background: var(--sp-leaf);
  border: 1px solid var(--sp-rule-strong);
  border-radius: 5px;
  padding: 4px 10px;
  min-height: 36px;
  text-decoration: none;
}
.cbc-sp .sp-hud-list a:hover { background: var(--sp-surface-2); }
.cbc-sp .sp-hud-idle {
  margin: 0;
  font-size: 14px;
  color: var(--sp-muted);
  max-width: 72ch;
}
.cbc-sp .sp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 6px;
  background: var(--sp-active-bg);
  color: var(--sp-active-fg);
  text-decoration: none;
  font-family: var(--sp-ui);
  font-weight: 600;
  font-size: 14px;
  border: 0;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 140ms ease-out;
}
.cbc-sp .sp-btn:active { transform: scale(0.96); }
.cbc-sp .sp-gl { display: inline-block; vertical-align: middle; flex-shrink: 0; }
.cbc-sp .sp-gl.near path { stroke: var(--sp-near); }
.cbc-sp .sp-gl.across path { stroke: var(--sp-across); }
.cbc-sp .sp-gl.span path { stroke: var(--sp-span); }

.cbc-sp .sp-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  align-items: center;
  font-size: 13px;
  color: var(--sp-muted);
  padding: 12px 0 4px;
}
.cbc-sp .sp-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.cbc-sp .sp-swatch {
  width: 18px;
  height: 3px;
  border-radius: 2px;
  display: inline-block;
}
.cbc-sp .sp-swatch.near { background: var(--sp-near); }
.cbc-sp .sp-swatch.across { background: var(--sp-across); }
.cbc-sp .sp-swatch.span { background: var(--sp-span); }
.cbc-sp .sp-swatch.rest { background: var(--sp-arc-rest); }
.cbc-sp .sp-swatch-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--sp-ink);
  display: inline-block;
}
.cbc-sp .sp-credits {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--sp-muted);
  line-height: 1.5;
}
.cbc-sp .sp-credits a {
  color: var(--sp-ink);
  text-underline-offset: 3px;
}

@media (max-width: 720px) {
  .cbc-sp .sp-viewport-slot,
  .cbc-sp .sp-loading,
  .cbc-sp .stage-shell { min-height: 360px; }
  .cbc-sp .stage-shell { height: 360px; }
  .cbc-sp .stage-tools { top: 8px; right: 8px; padding: 2px; gap: 2px; }
  .cbc-sp .tool-btn { min-width: 38px; min-height: 42px; padding: 0 7px; font-size: 13px; }
  .cbc-sp .stage-hint { display: none; }
  .cbc-sp .stage-bar { padding: 10px 12px; gap: 8px 10px; }
  .cbc-sp .bar-btn { min-height: 42px; min-width: 42px; padding: 0 10px; }
  .cbc-sp .scrub-range { flex: 1 1 100%; height: 40px; }
  .cbc-sp .stage-bar-readout { text-align: start; min-width: 0; width: 100%; }
  .cbc-sp .sp-hud { grid-template-columns: minmax(0, 1fr); min-height: 0; padding: 12px 0; }
  .cbc-sp .sp-hud-title { font-size: 18px; }
  .cbc-sp .sp-hud-act .sp-btn { width: 100%; }
  .cbc-sp .sp-legend { font-size: 12.5px; gap: 6px 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .cbc-sp *, .cbc-sp *::before, .cbc-sp *::after { transition: none !important; animation: none !important; }
}
`;

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  /* ── Model Builder ───────────────────────────────────────────────────── */
  function prepareModel(rawData) {
    const books = rawData.books;
    const nt0 = books[39].start;
    const groupToSec = new Map();
    SECTIONS.forEach((sec, idx) => sec.groups.forEach(g => groupToSec.set(g, idx)));

    const secBooks = SECTIONS.map(() => []);
    const bookMeta = books.map((b, bi) => {
      const sIdx = groupToSec.get(b.group) ?? 0;
      const posInSec = secBooks[sIdx].length;
      secBooks[sIdx].push(bi);
      return { ...b, bi, sIdx, posInSec };
    });
    bookMeta.forEach(b => {
      const n = secBooks[b.sIdx].length;
      b.secFrac = n > 1 ? (b.posInSec / (n - 1)) - 0.5 : 0;
    });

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
    const refShort = p => {
      const b = books[bookIdx(p)];
      return `${b.abbr} ${chOf(p)}`;
    };

    const model = {
      books: bookMeta,
      nt0,
      articles: [],
      order: [],
      bySlug: new Map(),
      minTime: Infinity,
      maxTime: -Infinity,
      totalPoints: 0,
      chYears: Array.isArray(rawData.chYears) && rawData.chYears.length === TOTAL_CHAPTERS
        ? rawData.chYears
        : null,
      xrefs: Array.isArray(rawData.xrefs) ? rawData.xrefs : [],
      bookIdx,
      chOf,
      reachOf,
      refShort,
      yearOf(p) {
        const ci = Math.max(0, Math.min(TOTAL_CHAPTERS - 1, Math.floor(p)));
        if (model.chYears) return model.chYears[ci];
        const bi = bookIdx(p);
        const b = books[bi];
        const pair = HISTORICAL_DATES[b.name] || [0, 0];
        const frac = Math.max(0, Math.min(1, (p - b.start) / Math.max(1, b.ch)));
        return Math.round(pair[0] + frac * (pair[1] - pair[0]));
      },
      formatHistYear(yr) {
        return yr < 0 ? `${Math.abs(Math.round(yr))} BC` : `AD ${Math.max(1, Math.round(yr))}`;
      },
    };

    let minTime = Infinity, maxTime = -Infinity;
    const articles = rawData.articles.map(raw => {
      const a = { ...raw };
      const tMs = Date.parse((a.date || '2010-01-04') + 'T00:00:00Z');
      a.pubTime = Number.isFinite(tMs) ? tMs : Date.UTC(2010, 0, 4);
      if (a.pubTime < minTime) minTime = a.pubTime;
      if (a.pubTime > maxTime) maxTime = a.pubTime;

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
      a.reach = a.arcs.length
        ? a.arcs.reduce((m, r) => (REACH_RANK[r.reach] > REACH_RANK[m] ? r.reach : m), 'near')
        : null;
      a.span = a.arcs.reduce((m, r) => Math.max(m, Math.abs(r.p2 - r.p1)), 0);

      const primaryKeys = new Set();
      const allPoints = [];
      if (pts.length) {
        for (const q of pts) {
          const key = q.p.toFixed(2);
          if (!primaryKeys.has(key)) {
            primaryKeys.add(key);
            allPoints.push({ p: q.p, ref: q.ref, k: q.k, primary: true, slug: a.slug });
          }
        }
      } else if (a.anchor != null) {
        primaryKeys.add(a.anchor.toFixed(2));
        allPoints.push({ p: a.anchor, ref: (a.cites && a.cites[0] && a.cites[0][0]) || refShort(a.anchor), k: '', primary: true, slug: a.slug });
      }
      const seenCites = new Set(primaryKeys);
      for (const [refStr, p] of (a.cites || [])) {
        const key = p.toFixed(2);
        if (seenCites.has(key)) continue;
        seenCites.add(key);
        allPoints.push({ p, ref: refStr, k: '', primary: false, slug: a.slug });
      }
      a.allPoints = allPoints;

      a.hay = [
        a.title,
        a.sab && `sab ${a.sab}`,
        a.date,
        a.dd,
        ...(a.books || []),
        ...(a.sides || []).map(s => `${s.label || ''} ${s.ref || ''}`),
        ...(a.cites || []).map(c => c[0]),
      ].join(' ').toLowerCase().replace(/[’']/g, '');
      return a;
    });

    model.articles = articles;
    model.order = articles.slice().sort((x, y) => (x.anchor ?? 1e9) - (y.anchor ?? 1e9) || x.title.localeCompare(y.title));
    model.bySlug = new Map(articles.map(a => [a.slug, a]));
    model.minTime = minTime;
    model.maxTime = maxTime;
    model.totalPoints = articles.reduce((sum, a) => sum + a.allPoints.length, 0);
    return model;
  }

  /* ============================================================================
     Site adapter and Chord-in-space mount: window.CBCMapSpace.mount(el, ctx)
     ============================================================================ */
  function adaptContextData(ctx) {
    const c = ctx || {};
    const siteData = c.data || (global.CBC && global.CBC.data) || {};
    const siteArts = Array.isArray(siteData.arts) ? siteData.arts : [];
    const siteBooks = Array.isArray(siteData.books) ? siteData.books : [];
    const rawArtBySlug = new Map(siteArts.map(a => [a.s, a]));

    let books;
    if (Array.isArray(c.books) && c.books.length === 66 && typeof c.books[0].start === 'number') {
      books = c.books;
    } else {
      let ch0 = 0;
      books = siteBooks.map((b, i) => {
        const out = {
          name: b.n || b.name,
          slug: b.s || b.slug,
          abbr: b.abbr || MAP_ABBR[i] || b.ab || b.n,
          ch: b.ch,
          start: ch0,
          t: b.t,
          group: b.grp || b.group || b.g,
        };
        ch0 += b.ch;
        return out;
      });
    }

    let articles;
    if (Array.isArray(c.articles) && c.articles.length) {
      articles = c.articles.map(a => {
        const raw = rawArtBySlug.get(a.slug);
        return {
          slug: a.slug,
          title: a.title,
          date: a.date || (raw && raw.iso) || '2010-01-04',
          dd: a.dd || (raw && raw.d) || '',
          sab: a.sab || (raw && raw.sab) || '',
          books: a.books || [],
          words: a.words || (raw && raw.w) || 0,
          sides: (a.sides || []).map(s => ({ label: s.label || '', ref: s.ref || '', p: s.p })),
          cites: a.cites || [],
          kind: a.kind,
          anchor: a.anchor,
        };
      });
    } else {
      articles = siteArts.map(a => ({
        slug: a.s,
        title: a.t,
        date: a.iso || '2010-01-04',
        dd: a.d || '',
        sab: a.sab || '',
        books: (a.bk || []).map(i => (books[i] ? books[i].name : '')).filter(Boolean),
        words: a.w || 0,
        sides: ((a.m && a.m.sp) || []).map(([label, ref, p]) => ({ label: label || '', ref: ref || '', p })),
        cites: (a.m && a.m.c) || [],
        kind: (a.m && a.m.k) || 'tick',
        anchor: a.m ? a.m.a : null,
      }));
    }

    return {
      books,
      articles,
      chYears: c.chYears || null,
      xrefs: c.xrefs || [],
    };
  }

  function mount(element, ctx) {
    const c = ctx || {};
    ensureStyles();
    stats.mounts += 1;
    stats.active += 1;

    const adapted = adaptContextData(c);
    const model = prepareModel(adapted);
    const openArticle = c.onSelect || c.open || c.openArticle || (slug => { location.hash = '#a/' + slug; });
    const resolveTheme = () => {
      if (typeof c.theme === 'function') return (c.theme() === 'dark' ? 'dark' : 'light');
      if (typeof c.theme === 'string') return (c.theme === 'dark' ? 'dark' : 'light');
      return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    };

    const outer = {
      engine: null,
      theme: resolveTheme(),
      q: '',
      matchedSet: new Set(model.order.map(a => a.slug)),
      hoveredPayload: null,
      selectedPayload: null,
      destroyed: false,
      lastMetrics: null,
    };

    element.innerHTML = `
      <div class="cbc-sp">
        <div class="sp-head">
          <div class="sp-head-meta">
            <p class="sp-desc" data-sp-desc></p>
            <span class="sp-pill" data-sp-pill role="status" aria-live="polite"></span>
          </div>
        </div>
        <div class="sp-viewport-slot" data-sp-slot></div>
        <div class="sp-hud" data-sp-hud aria-live="polite"></div>
        <div class="sp-legend" aria-label="Color key">
          <span class="sp-legend-item"><i class="sp-swatch-dot" aria-hidden="true"></i>Cited passage</span>
          <span class="sp-legend-item"><i class="sp-swatch rest" aria-hidden="true"></i>Link at rest</span>
          <span class="sp-legend-item"><i class="sp-swatch near" aria-hidden="true"></i>Within one book</span>
          <span class="sp-legend-item"><i class="sp-swatch across" aria-hidden="true"></i>Across books</span>
          <span class="sp-legend-item"><i class="sp-swatch span" aria-hidden="true"></i>Old Testament to New</span>
        </div>
        <p class="sp-credits">Optional background cross-references: <a href="https://www.openbible.info/labs/cross-references/" target="_blank" rel="noopener">OpenBible.info</a> (CC BY 4.0, loaded on demand).</p>
      </div>`;

    const descEl = element.querySelector('[data-sp-desc]');
    const pillEl = element.querySelector('[data-sp-pill]');
    const slotEl = element.querySelector('[data-sp-slot]');
    const hudEl = element.querySelector('[data-sp-hud]');

    const outerCleanups = [];
    const listenOuter = (el, ev, fn, lOpts) => {
      if (!el) return;
      el.addEventListener(ev, fn, lOpts);
      outerCleanups.push(() => el.removeEventListener(ev, fn, lOpts));
    };

    const pairSummary = a => (a.kind === 'arc'
      ? (a.sides || []).map(s => s.label).filter(Boolean).join('  ·  ')
      : (a.cites && a.cites.length ? `Cites ${plural(a.cites.length, 'passage', 'passages')}` : 'Essay / overview'));

    const refsSummary = a => (a.pts && a.pts.length
      ? a.pts.map(q => model.refShort(q.p)).join(' → ')
      : (a.anchor != null ? `from ${model.refShort(a.anchor)}` : 'whole Bible'));

    function updateHeaderMeta() {
      descEl.textContent = CHORD.summary;
      const m = outer.lastMetrics;
      const hits = model.order.filter(a => outer.matchedSet.has(a.slug));
      const linked = hits.filter(a => a.arcs.length > 0).length;
      const bgBit = m && m.linksDrawn > 0 ? ` · ${m.linksDrawn.toLocaleString('en')} book pairs` : '';
      pillEl.textContent = outer.q
        ? `${hits.length} of ${model.order.length} match (${linked} linked)${bgBit}`
        : `${linked} linked · ${hits.length - linked} essays${bgBit}`;
    }

    function renderHud() {
      const p = outer.hoveredPayload || outer.selectedPayload;
      if (!p) {
        const hint = 'Hover a book cluster or lifted bundle to isolate its links. Click a single-article bundle to open it, or a book/bundle to list its articles below.';
        hudEl.innerHTML = `<div><p class="sp-hud-idle">${hint}</p></div><div></div>`;
        return;
      }

      if (p.kind === 'book' && p.book) {
        const b = p.book;
        const arts = p.articles || [];
        const linksHtml = arts.length
          ? `<ul class="sp-hud-list">${arts.slice(0, 6).map(a => `<li><a href="#a/${esc(a.slug)}" data-sp-open="${esc(a.slug)}">${esc(a.title)}</a></li>`).join('')}</ul>`
          : '<p class="sp-hud-idle">No Ben Van Noort articles anchored in this book.</p>';
        hudEl.innerHTML = `
          <div>
            <div class="sp-hud-meta"><span>${esc(b.group)}</span><span>·</span><span>${plural(b.ch, 'chapter', 'chapters')}</span><span>·</span><span>${plural(arts.length, 'article', 'articles')}</span></div>
            <div class="sp-hud-title">${esc(b.name)}</div>
            ${linksHtml}
          </div>
          <div class="sp-hud-act">
            <a class="sp-btn" href="#map/b/${esc(b.slug)}">Zoom book <span aria-hidden="true">→</span></a>
          </div>`;
        return;
      }

      if (p.kind === 'bundle') {
        const b1 = model.books[p.b1], b2 = model.books[p.b2];
        const label = p.b1 === p.b2 ? `${b1.name} (within book)` : `${b1.name} ↔ ${b2.name}`;
        const arts = p.articles || [];
        const linksHtml = `<ul class="sp-hud-list">${arts.slice(0, 6).map(a => `<li><a href="#a/${esc(a.slug)}" data-sp-open="${esc(a.slug)}">${esc(a.title)}</a></li>`).join('')}</ul>`;
        const firstSlug = arts[0] ? arts[0].slug : '';
        hudEl.innerHTML = `
          <div>
            <div class="sp-hud-meta">${glyphSvg(p.reach)}<span>${esc(label)}</span><span>·</span><span>${plural(arts.length, 'article', 'articles')}</span><span>·</span><span>${esc(REACH_LABEL[p.reach] || '')}</span></div>
            <div class="sp-hud-title">${esc(label)}</div>
            ${linksHtml}
          </div>
          <div class="sp-hud-act">
            ${firstSlug ? `<button type="button" class="sp-btn" data-sp-open="${esc(firstSlug)}">${arts.length === 1 ? 'Read Ben’s answer' : 'Open first article'} <span aria-hidden="true">→</span></button>` : ''}
          </div>`;
        return;
      }

      const slug = typeof p === 'string' ? p : p.slug;
      const a = (p && p.article) || (slug && model.bySlug.get(slug));
      if (!a) return;
      const reachTxt = a.reach ? REACH_LABEL[a.reach] : pairSummary(a);
      const refs = a.pts.length ? a.pts.map(q => esc(cleanRef(q.ref))).join(' → ') : esc(refsSummary(a));
      const sidesHtml = a.kind === 'arc'
        ? `<ol class="sp-hud-sides">${a.sides.map((s, i) => `<li><b>${LETTERS[i]}</b><span>${esc(s.label || 'Passage ' + LETTERS[i])}</span><small>${esc(cleanRef(s.ref))}</small></li>`).join('')}</ol>`
        : (a.cites.length ? `<ol class="sp-hud-sides">${a.cites.slice(0, 3).map((ci, i) => `<li><b>${LETTERS[i]}</b><small>${esc(ci[0])}</small></li>`).join('')}</ol>` : '');
      const dateBit = a.dd ? `<span>·</span><span>${esc(a.dd)}</span>` : '';
      hudEl.innerHTML = `
        <div>
          <div class="sp-hud-meta">${glyphSvg(a.reach)}<span>${refs}</span><span>·</span><span>${esc(reachTxt)}</span>${dateBit}</div>
          <div class="sp-hud-title"><a href="#a/${esc(a.slug)}" data-sp-open="${esc(a.slug)}">${esc(a.title)}</a></div>
          ${sidesHtml}
        </div>
        <div class="sp-hud-act">
          <button type="button" class="sp-btn" data-sp-open="${esc(a.slug)}">Read Ben’s answer <span aria-hidden="true">→</span></button>
        </div>`;
    }

    listenOuter(hudEl, 'click', e => {
      const btn = e.target.closest('[data-sp-open]');
      if (!btn) return;
      e.preventDefault();
      openArticle(btn.dataset.spOpen, btn);
    });

    function destroyActiveEngine() {
      if (outer.engine && typeof outer.engine.destroy === 'function') {
        try { outer.engine.destroy(); } catch (e) {}
      }
      outer.engine = null;
      outer.lastMetrics = null;
    }

    async function activate() {
      if (outer.destroyed) return;
      updateHeaderMeta();
      renderHud();
      slotEl.innerHTML = `<div class="sp-loading">Loading ${esc(CHORD.name)}…</div>`;
      let mountH3D;
      try {
        mountH3D = await loadHarrisonScript(c.harrisonUrl);
      } catch (err) {
        if (outer.destroyed) return;
        slotEl.innerHTML = `<div class="sp-loading">Could not load ${esc(CHORD.name)}. Reload the page to try again.</div>`;
        return;
      }
      if (outer.destroyed) return;

      outer.engine = mountH3D(slotEl, adapted, {
        variant: CHORD.id,
        theme: outer.theme,
        threshold: c.threshold || '10k',
        forceFallback: c.forceFallback,
        threeModuleUrl: c.threeUrl,
        xrefsUrl: c.xrefsUrl,
        chapterDatesUrl: c.chapterDatesUrl,
        onHover(payload) {
          outer.hoveredPayload = payload;
          renderHud();
          c.onHover?.(payload && payload.slug ? payload.slug : null);
        },
        onSelect(payload, triggerEl) {
          outer.selectedPayload = payload;
          renderHud();
          if (!payload) return;
          if (payload.kind === 'article' && payload.slug) {
            openArticle(payload.slug, triggerEl);
          } else if (payload.kind === 'bundle' && payload.articles && payload.articles.length === 1) {
            openArticle(payload.articles[0].slug, triggerEl);
          }
        },
        onStateChange(metrics) {
          outer.lastMetrics = metrics;
          updateHeaderMeta();
          c.onStateChange?.(metrics);
        },
      });
      if (outer.q) outer.engine.setQuery(outer.q, outer.matchedSet);
      await outer.engine.ready;
    }

    /* Follow document theme AND site version (01–07) token switches */
    if (c.followDocumentTheme !== false) {
      let lastVariantAttr = document.documentElement.getAttribute('data-variant');
      const mo = new MutationObserver(() => {
        if (outer.destroyed) return;
        const nextTheme = resolveTheme();
        const nextVariantAttr = document.documentElement.getAttribute('data-variant');
        if (nextTheme !== outer.theme || nextVariantAttr !== lastVariantAttr) {
          outer.theme = nextTheme;
          lastVariantAttr = nextVariantAttr;
          if (outer.engine && typeof outer.engine.setTheme === 'function') {
            outer.engine.setTheme(nextTheme);
          }
        }
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-variant'] });
      outerCleanups.push(() => mo.disconnect());
    }

    /* Sync with the Map page's #mapq filter input if present */
    let qTimer = 0;
    function applyOuterQuery(rawQ) {
      outer.q = String(rawQ || '').trim().toLowerCase().replace(/[’']/g, '');
      const hits = outer.q
        ? model.order.filter(a => outer.q.split(/\s+/).every(t => a.hay.includes(t)))
        : model.order;
      outer.matchedSet = new Set(hits.map(a => a.slug));
      if (outer.engine) {
        outer.engine.setQuery(outer.q, outer.matchedSet);
      }
      updateHeaderMeta();
      return hits;
    }

    const mapSection = element.closest('.map-view') || document;
    const filterInput = mapSection.querySelector('#mapq');
    if (filterInput) {
      const syncQ = () => applyOuterQuery(filterInput.value);
      if (filterInput.value.trim()) syncQ();
      listenOuter(filterInput, 'input', () => {
        clearTimeout(qTimer);
        qTimer = setTimeout(syncQ, 120);
      });
      listenOuter(filterInput, 'keydown', e => {
        if (e.key === 'Escape') { clearTimeout(qTimer); applyOuterQuery(''); }
      });
      const findForm = mapSection.querySelector('[data-find]');
      if (findForm) listenOuter(findForm, 'submit', () => { clearTimeout(qTimer); syncQ(); });
      const clearBtn = mapSection.querySelector('[data-clear]');
      if (clearBtn) listenOuter(clearBtn, 'click', () => { clearTimeout(qTimer); applyOuterQuery(''); });
    }

    const handle = {
      model,
      ready: null,
      setTheme(theme) {
        if (outer.destroyed) return;
        outer.theme = theme === 'dark' ? 'dark' : 'light';
        if (outer.engine && typeof outer.engine.setTheme === 'function') {
          outer.engine.setTheme(outer.theme);
        }
      },
      setQuery: applyOuterQuery,
      setSelected(slug) {
        if (outer.destroyed) return;
        outer.selectedPayload = slug ? { kind: 'article', slug } : null;
        renderHud();
        if (outer.engine) {
          outer.engine.selectArticle(slug);
        }
      },
      resetCamera() {
        outer.engine?.resetCamera?.();
      },
      stepArticle(dir) {
        outer.engine?.stepArticle?.(dir);
      },
      toggleXrefs() {
        return outer.engine?.toggleXrefs?.();
      },
      getDebugState() {
        const inner = outer.engine
          ? outer.engine.getMetrics()
          : null;
        return {
          variantId: CHORD.id,
          engine: outer.engine ? 'harrison' : null,
          theme: outer.theme,
          destroyed: outer.destroyed,
          webglReady: !!(inner && inner.webglReady),
          fallbackActive: !!(inner && (inner.fallbackActive || inner.fallback)),
          samplePoint: inner ? inner.samplePoint : null,
          inner,
          stats: { ...stats },
          harrisonStats: global.Harrison3D ? { ...global.Harrison3D._stats } : null,
        };
      },
      destroy() {
        if (outer.destroyed) return;
        outer.destroyed = true;
        stats.destroys += 1;
        stats.active = Math.max(0, stats.active - 1);
        clearTimeout(qTimer);
        outerCleanups.forEach(fn => { try { fn(); } catch (e) {} });
        outerCleanups.length = 0;
        destroyActiveEngine();
        element.innerHTML = '';
        if (global.CBCMapSpace._current === handle) global.CBCMapSpace._current = null;
      },
    };

    global.CBCMapSpace._current = handle;
    handle.ready = activate();
    return handle;
  }

  global.CBCMapSpace = {
    mount,
    VARIANTS: [CHORD],
    SECTIONS,
    HISTORICAL_DATES,
    _stats: stats,
    _current: null,
  };
})(window);
