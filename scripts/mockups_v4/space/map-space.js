/* ============================================================================
   CBC 3D Spatial Map Module (scripts/mockups_v4/space/map-space.js)
   ----------------------------------------------------------------------------
   Standalone mountable 3D engine extracted from mockups-v4/map-space.html,
   with lazy-loaded Harrison 3D engine (map-harrison-3d.js) for "Chord in space"
   and "Harrison timeline".

   In-view layout order:
     1. Cylinder          (default; map-space engine)
     2. Chord in space    (lazy-loads map-harrison-3d.js)
     3. Harrison timeline (lazy-loads map-harrison-3d.js)
     4. Sphere            (map-space engine)
     5. 3-Axis            (map-space engine)
     6. Historical        (map-space engine)

   Public API:
     window.CBCMapSpace.mount(element, ctx) -> {
       destroy, setVariant, setTheme, setQuery, setSelected,
       resetCamera, stepArticle, toggleXrefs, getDebugState, model, ready
     }
     window.CBCSpaceMap.mountSpace(container, rawData, options)
   ============================================================================ */
(function (global) {
  'use strict';

  const DEFAULT_THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.168.0/three.module.min.js';
  const TOTAL_CHAPTERS = 1189;
  const LETTERS = 'ABCD';
  const REACH_LABEL = { near: 'Within one book', across: 'Across books', span: 'Old Testament to New' };
  const REACH_RANK = { near: 0, across: 1, span: 2 };
  const SHORT = 'Gen Ex Lv Nu Dt Jos Jdg Ru 1S 2S 1K 2K 1Ch 2Ch Ezr Ne Es Jb Ps Pr Ec So Is Je La Ez Da Ho Jl Am Ob Jon Mi Na Hb Zp Hg Zc Ml Mt Mk Lk Jn Ac Ro 1Co 2Co Ga Ep Ph Col 1Th 2Th 1Ti 2Ti Ti Phm He Ja 1P 2P 1J 2J 3J Jd Re'.split(' ');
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

  const SPACE_VARIANTS = [
    {
      id: 'cylinder',
      engine: 'space',
      name: 'Cylinder',
      summary: '1,189 chapters along the axis, 8 sections around the rim.',
    },
    {
      id: 'sphere',
      engine: 'space',
      name: 'Sphere',
      summary: 'Canon longitude around the globe; Old Testament north, New Testament south.',
    },
    {
      id: 'cloud',
      engine: 'space',
      name: '3-Axis',
      summary: 'Canon (X), section (Y), and Ben’s publication date 2010–2016 (Z).',
    },
    {
      id: 'historical',
      engine: 'space',
      name: 'Historical',
      summary: 'Passages placed by approximate traditional date (Theographic chronology).',
    },
  ];

  /* Full 6-way comparison switch order for the site's Map → Space view */
  const ALL_VARIANTS = [
    SPACE_VARIANTS[0],
    {
      id: 'chord',
      engine: 'harrison',
      name: 'Chord in space',
      summary: '66 canon books on a ring, with Ben’s bundles lifted by canon distance.',
    },
    {
      id: 'timeline',
      engine: 'harrison',
      name: 'Harrison timeline',
      summary: '1,189 chapters on Harrison’s axis with OpenBible cross-references lifted into depth.',
    },
    SPACE_VARIANTS[1],
    SPACE_VARIANTS[2],
    SPACE_VARIANTS[3],
  ];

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
  let threeModulePromise = null;
  let xrefsCache = null;
  let xrefsPromise = null;
  let chYearsCache = null;
  let chYearsPromise = null;
  let harrisonScriptPromise = null;

  const stats = { mounts: 0, active: 0, destroys: 0, spaceMounts: 0, spaceDestroys: 0 };

  function loadThree(url) {
    const target = url || DEFAULT_THREE_URL;
    if (!threeModulePromise) {
      threeModulePromise = import(target).catch(err => {
        threeModulePromise = null;
        throw err;
      });
    }
    return threeModulePromise;
  }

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

  function loadXrefs(url) {
    if (xrefsCache) return Promise.resolve(xrefsCache);
    if (!xrefsPromise) {
      const target = url || new URL('data/xref-chapters.json', SCRIPT_BASE).href;
      xrefsPromise = fetch(target)
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(json => {
          const links = Array.isArray(json.links) ? json.links : [];
          const picked = [];
          for (let i = 0; i < links.length && picked.length < 480; i++) {
            const pair = links[i];
            if (!pair || pair.length < 2) continue;
            if (Math.abs(pair[0] - pair[1]) <= 1) continue;
            picked.push([pair[0], pair[1]]);
          }
          xrefsCache = picked;
          return xrefsCache;
        })
        .catch(err => {
          xrefsPromise = null;
          throw err;
        });
    }
    return xrefsPromise;
  }

  function loadChapterDates(url) {
    if (chYearsCache) return Promise.resolve(chYearsCache);
    if (!chYearsPromise) {
      const target = url || new URL('data/chapter-dates.json', SCRIPT_BASE).href;
      chYearsPromise = fetch(target)
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(json => {
          const rows = Array.isArray(json.chapters) ? json.chapters : [];
          if (rows.length !== TOTAL_CHAPTERS) throw new Error('Unexpected chapter count');
          chYearsCache = rows.map(r => (typeof r[2] === 'number' ? r[2] : 0));
          return chYearsCache;
        })
        .catch(err => {
          chYearsPromise = null;
          throw err;
        });
    }
    return chYearsPromise;
  }

  /* ── Helpers ─────────────────────────────────────────────────────────── */
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plural = (n, one, many) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
  const cleanRef = r => String(r || '').replace(/\s+(NASBu?|KJV|NIV|ESV|NKJV)\b.*$/, '').replace(/^(NASBu?|KJV)\s+/, '');

  function hash01(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 10000) / 10000;
  }

  function formatMonthYear(ms) {
    const d = new Date(ms);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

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

  let colorProbeCtx = null;
  function cssColorToHex(cssValue, fallbackHex) {
    if (!cssValue || typeof cssValue !== 'string') return fallbackHex;
    const v = cssValue.trim();
    if (!v) return fallbackHex;
    try {
      if (!colorProbeCtx) {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        colorProbeCtx = c.getContext('2d', { willReadFrequently: true });
      }
      colorProbeCtx.clearRect(0, 0, 1, 1);
      colorProbeCtx.fillStyle = '#000000';
      colorProbeCtx.fillStyle = v;
      colorProbeCtx.fillRect(0, 0, 1, 1);
      const d = colorProbeCtx.getImageData(0, 0, 1, 1).data;
      return ((d[0] << 16) | (d[1] << 8) | d[2]) >>> 0;
    } catch (e) {
      return fallbackHex;
    }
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

/* Header bar above stage: in-view 6-way switch + summary + counts */
.cbc-sp .sp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 18px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.cbc-sp .sp-seg {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  border: 1px solid var(--sp-rule-strong);
  border-radius: 6px;
  padding: 2px;
  gap: 2px;
  background: var(--sp-leaf);
  max-width: 100%;
}
.cbc-sp .sp-seg button {
  font-family: var(--sp-ui);
  font-size: 13.5px;
  font-weight: 500;
  color: var(--sp-muted);
  background: transparent;
  border: 0;
  border-radius: 4px;
  min-height: 36px;
  padding: 0 11px;
  cursor: pointer;
  white-space: nowrap;
  transition: color 140ms ease-out, background-color 140ms ease-out, transform 140ms ease-out;
}
.cbc-sp .sp-seg button[aria-pressed="true"] {
  background: var(--sp-active-bg);
  color: var(--sp-active-fg);
}
.cbc-sp .sp-seg button:active { transform: scale(0.97); }
@media (hover: hover) and (pointer: fine) {
  .cbc-sp .sp-seg button:not([aria-pressed="true"]):hover { color: var(--sp-ink); }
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
  .cbc-sp .sp-seg { width: 100%; }
  .cbc-sp .sp-seg button {
    flex: 1 1 auto;
    min-height: 40px;
    padding: 0 8px;
    font-size: 13px;
  }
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
        : (chYearsCache || null),
      xrefs: Array.isArray(rawData.xrefs) ? rawData.xrefs : (xrefsCache || []),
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

  /* ── Palette derived from live site CSS tokens (zero red in dark) ─────── */
  function getSpacePalette(theme, rootEl) {
    const cs = rootEl ? getComputedStyle(rootEl) : null;
    const readHex = (prop, fallback) => cssColorToHex(cs ? cs.getPropertyValue(prop) : '', fallback);

    if (theme === 'dark') {
      const near = readHex('--sp-near', 0xB4C6AE);
      const across = readHex('--sp-across', 0xA7B9CB);
      const span = readHex('--sp-span', 0xBFB5D6);
      return {
        bg: readHex('--sp-stage-bg', 0x151515),
        axis: 0x626262,
        grid: 0x343434,
        gridStrong: 0x525252,
        divider: span,
        scanner: across,
        lineRest: 0xBEBEBE,
        lineDim: 0x626262,
        ptPrimaryRest: 0xDADADA,
        ptSupportRest: 0xA4A4A4,
        ptDim: 0x585858,
        near,
        across,
        span,
        frontier: across,
        endpoint: 0xEAEAEA,
      };
    }

    const near = readHex('--sp-near', 0xA27420);
    const across = readHex('--sp-across', 0x0F6A9A);
    const span = readHex('--sp-span', 0xB5361F);
    return {
      bg: readHex('--sp-stage-bg', 0xEAE0CB),
      axis: 0x7A6648,
      grid: 0xC6B48F,
      gridStrong: 0x9F8A64,
      divider: span,
      scanner: across,
      lineRest: 0x4E3F2E,
      lineDim: 0x9A896F,
      ptPrimaryRest: 0x2C251C,
      ptSupportRest: 0x655644,
      ptDim: 0xA8987E,
      near,
      across,
      span,
      frontier: across,
      endpoint: 0x1F170F,
    };
  }

  function makeCircleTexture(THREE, hollow) {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    if (hollow) {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 23, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function yearToHistX(yr) {
    if (yr <= -2100) {
      const t = Math.max(0, Math.min(1, (yr - (-4004)) / 1904));
      return -7.5 + t * 1.7;
    }
    if (yr <= -1400) {
      const t = (yr - (-2100)) / 700;
      return -5.8 + t * 2.0;
    }
    if (yr <= -400) {
      const t = (yr - (-1400)) / 1000;
      return -3.8 + t * 5.8;
    }
    if (yr < -5) {
      const t = (yr - (-400)) / 395;
      return 2.0 + t * 0.85;
    }
    const t = Math.max(0, Math.min(1, (yr - (-5)) / 102));
    return 2.85 + t * 4.65;
  }

  /* ============================================================================
     Core Map-Space Engine: mountSpace(container, rawData, options)
     Renders the 4 point-and-line variants: cylinder, sphere, cloud, historical
     ============================================================================ */
  function mountSpace(container, rawData, options) {
    const opts = options || {};
    ensureStyles();
    stats.spaceMounts += 1;

    const model = opts.preparedModel || prepareModel(rawData);
    const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const initialVariant = SPACE_VARIANTS.some(v => v.id === opts.variant) ? opts.variant : 'cylinder';
    const initialTheme = (typeof opts.theme === 'function' ? opts.theme() : opts.theme)
      || document.documentElement.getAttribute('data-theme')
      || 'light';

    const state = {
      variantId: initialVariant,
      theme: initialTheme === 'dark' ? 'dark' : 'light',
      q: '',
      matchedSet: new Set(model.order.map(a => a.slug)),
      hoveredSlug: null,
      selectedSlug: null,
      fallbackActive: false,
      destroyed: false,
      flyActive: false,
      flyProgress: 0,
      flyPlaying: false,
      timeProgress: 1,
      timePlaying: false,
      showXrefs: opts.showXrefs === true && model.xrefs.length > 0,
      xrefsLoading: false,
      xrefsError: false,
    };

    const standalone = !opts.embedded;
    const innerHtml = `
      <div class="space-root">
        <div class="stage-shell">
          <div class="canvas-wrap">
            <canvas tabindex="0" role="application" aria-label="Interactive 3D spatial map of Ben Van Noort’s 199 Bible articles. Drag to orbit, scroll to zoom, or use Arrow keys, plus, minus, zero to reset, and bracket keys to step through articles."></canvas>
          </div>
          <div class="pins" aria-hidden="true"></div>
          <div class="stage-tools" role="toolbar" aria-label="3D view controls">
            <button type="button" class="tool-btn" data-act="prev" aria-label="Previous article" title="Previous article ([)">‹</button>
            <button type="button" class="tool-btn" data-act="next" aria-label="Next article" title="Next article (])">›</button>
            <span class="tool-sep" aria-hidden="true"></span>
            <button type="button" class="tool-btn" data-act="zoom-out" aria-label="Zoom out" title="Zoom out (−)">−</button>
            <button type="button" class="tool-btn" data-act="zoom-in" aria-label="Zoom in" title="Zoom in (+)">+</button>
            <button type="button" class="tool-btn" data-act="reset" aria-label="Reset camera view" title="Reset view (0)">Reset</button>
          </div>
          <div class="stage-hint" aria-hidden="true">Drag to orbit · Scroll or pinch to zoom · Click a point to read · Keys 1–6 switch views</div>
          <div class="fallback-wrap" hidden>
            <div class="fallback-banner">
              <strong>2D spatial fallback</strong>
              <span class="fallback-reason">WebGL is unavailable; showing the 2D dot-and-arc view instead.</span>
            </div>
            <div class="fallback-svg-host" style="flex:1;min-height:240px;"></div>
          </div>
        </div>
        <div class="stage-bar" aria-label="View timeline controls"></div>
      </div>`;

    container.innerHTML = standalone ? `<div class="cbc-sp">${innerHtml}</div>` : innerHtml;

    const paletteEl = container.closest('.cbc-sp') || container.querySelector('.cbc-sp') || container;
    const stageShell = container.querySelector('.stage-shell');
    const canvasWrap = container.querySelector('.canvas-wrap');
    const canvas = container.querySelector('canvas');
    const pinsEl = container.querySelector('.pins');
    const toolsEl = container.querySelector('.stage-tools');
    const hintEl = container.querySelector('.stage-hint');
    const fallbackWrap = container.querySelector('.fallback-wrap');
    const fallbackReasonEl = container.querySelector('.fallback-reason');
    const fallbackHost = container.querySelector('.fallback-svg-host');
    const stageBarEl = container.querySelector('.stage-bar');

    let THREE = null;
    let renderer = null;
    let scene = null;
    let camera = null;
    let frameGroup = null;
    let dataGroup = null;
    let highlightGroup = null;
    let dynamicGroup = null;
    let discTex = null;
    let ringTex = null;

    let baseLinesMat = null;
    let baseXrefsMat = null;
    let basePrimaryPtsMat = null;
    let baseSupportPtsMat = null;

    let rafId = null;
    let playRafId = null;
    let playTimerId = null;
    let playLastTs = 0;

    let currentPickArcs = [];
    let currentPickPoints = [];
    let currentLandmarks = [];
    let currentDefaults = { radius: 16, phi: 1.2, theta: 0.35, target: [0, 0, 0], minR: 3.5, maxR: 38 };
    let orbit = { radius: 16, phi: 1.2, theta: 0.35, target: null };
    let pinNodes = [];

    const cleanupFns = [];
    const listen = (el, ev, fn, listenerOpts) => {
      if (!el) return;
      el.addEventListener(ev, fn, listenerOpts);
      cleanupFns.push(() => el.removeEventListener(ev, fn, listenerOpts));
    };

    function cutoffTimeMs() {
      if (state.variantId !== 'cloud') return Infinity;
      return model.minTime + state.timeProgress * (model.maxTime - model.minTime);
    }

    function isArticleVisible(a) {
      if (state.variantId === 'cloud' && a.pubTime > cutoffTimeMs() + 1000) return false;
      return true;
    }

    function notifyStateChange() {
      const matched = model.order.filter(a => state.matchedSet.has(a.slug) && isArticleVisible(a));
      const linked = matched.filter(a => a.arcs.length > 0).length;
      opts.onStateChange?.({
        engine: 'space',
        variantId: state.variantId,
        matchedCount: matched.length,
        linkedCount: linked,
        essayCount: matched.length - linked,
        totalCount: model.order.length,
        fallbackActive: state.fallbackActive,
        flyActive: state.flyActive,
        flyProgress: state.flyProgress,
        timeProgress: state.timeProgress,
        showXrefs: state.showXrefs,
      });
    }

    function stopPlayback() {
      state.flyPlaying = false;
      state.timePlaying = false;
      if (playRafId !== null) { cancelAnimationFrame(playRafId); playRafId = null; }
      if (playTimerId !== null) { clearInterval(playTimerId); playTimerId = null; }
      updateBarControls();
    }

    function requestRender() {
      if (state.destroyed || state.fallbackActive || !renderer || rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (!state.destroyed) renderNow();
      });
    }

    function disposeGroup(group) {
      if (!group) return;
      group.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.dispose();
        }
      });
      while (group.children.length) group.remove(group.children[0]);
    }

    function updateCameraFromOrbit() {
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
      const w = canvasWrap.clientWidth || 320;
      const h = canvasWrap.clientHeight || 320;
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
      return { x: (out.x * 0.5 + 0.5) * w, y: (-out.y * 0.5 + 0.5) * h, z: out.z };
    }

    function updatePins() {
      if (!camera || !THREE || state.fallbackActive) return;
      const w = canvasWrap.clientWidth;
      const h = canvasWrap.clientHeight;
      if (!w || !h) return;
      const tmp = new THREE.Vector3();
      const activeSlug = state.hoveredSlug || state.selectedSlug;
      const entries = [];

      if (activeSlug) {
        const a = model.bySlug.get(activeSlug);
        if (a && isArticleVisible(a)) {
          const seen = new Set();
          const pts = currentPickPoints.filter(pt => pt.slug === activeSlug && pt.primary);
          for (const pt of pts) {
            const tag = pt.k ? `${pt.k} · ${cleanRef(pt.ref)}` : cleanRef(pt.ref);
            if (seen.has(tag)) continue;
            seen.add(tag);
            entries.push({ text: tag, pos: pt.pos, cls: 'pin endpoint', pri: 0 });
          }
        }
      }
      for (const lm of currentLandmarks) {
        const cls = lm.kind === 'testament' ? 'pin testament' : (lm.kind === 'axis' ? 'pin axis-lbl' : 'pin');
        const pri = lm.pri ?? (lm.kind === 'testament' ? 1 : 2);
        entries.push({ text: lm.text, pos: lm.pos, cls, pri });
      }
      entries.sort((a, b) => a.pri - b.pri);

      while (pinNodes.length < entries.length) {
        const d = document.createElement('div');
        pinsEl.appendChild(d);
        pinNodes.push(d);
      }

      const placed = [];
      for (let i = 0; i < pinNodes.length; i++) {
        const node = pinNodes[i];
        if (i >= entries.length) { node.hidden = true; continue; }
        const e = entries[i];
        const p = projectToScreen(e.pos, w, h, tmp);
        if (p.z > 1 || p.z < -1 || p.x < -8 || p.x > w + 8 || p.y < 14 || p.y > h - 12) {
          node.hidden = true;
          continue;
        }
        if (node.className !== e.cls) node.className = e.cls;
        if (node.textContent !== e.text) node.textContent = e.text;
        node.hidden = false;
        const bw = Math.max(36, node.offsetWidth || (e.text.length * 7.5 + 12));
        const bh = Math.max(18, node.offsetHeight || 20);
        const halfW = bw / 2 + 6;
        const halfH = bh / 2 + 3;
        const cx = Math.max(halfW, Math.min(w - halfW, p.x));
        const cy = Math.max(halfH + 4, Math.min(h - halfH - 4, p.y));

        const inToolbar = (cx + halfW > w - 245) && (cy - halfH < 58);
        const collides = inToolbar || placed.some(r =>
          !(cx + halfW < r.x1 || cx - halfW > r.x2 || cy + halfH < r.y1 || cy - halfH > r.y2)
        );
        if (collides && e.pri > 0) {
          node.hidden = true;
          continue;
        }
        placed.push({ x1: cx - halfW, y1: cy - halfH, x2: cx + halfW, y2: cy + halfH });
        node.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    }

    function renderNow() {
      if (!renderer || !scene || !camera) return;
      resizeRenderer();
      updateCameraFromOrbit();
      renderer.render(scene, camera);
      updatePins();
    }

    function resetCamera(shouldRender) {
      stopPlayback();
      state.flyActive = false;
      const w = canvasWrap.clientWidth || 1000;
      const h = canvasWrap.clientHeight || 540;
      const aspect = w / Math.max(1, h);
      const aspectScale = aspect < 1.65 ? Math.min(2.1, 1.75 / Math.max(aspect, 0.85)) : 1;
      orbit.radius = currentDefaults.radius * aspectScale;
      orbit.phi = currentDefaults.phi;
      orbit.theta = currentDefaults.theta;
      if (THREE) orbit.target = new THREE.Vector3(...currentDefaults.target);
      updateDynamicOverlay();
      updateBarControls();
      if (shouldRender !== false) requestRender();
    }

    /* ── Coordinate Mappers ────────────────────────────────────────────── */
    const CYL_L = 16.0;
    const CYL_R = 3.15;
    const cylX = p => -CYL_L / 2 + (p / TOTAL_CHAPTERS) * CYL_L;

    function pointPosCylinder(p, slug, primary) {
      const b = model.books[model.bookIdx(p)];
      const x = cylX(p);
      const sectorBase = -Math.PI * 0.72 + (b.sIdx / 8) * Math.PI * 2;
      const jitter = hash01(slug + ':' + p.toFixed(2)) - 0.5;
      const ang = sectorBase + b.secFrac * 0.44 + jitter * (primary ? 0.08 : 0.14);
      const rad = primary ? CYL_R : CYL_R + jitter * 0.24;
      return new THREE.Vector3(x, Math.sin(ang) * rad, Math.cos(ang) * rad);
    }

    const SPH_R = 4.95;
    const SPH_LAT = [62, 46, 30, 15, -18, -33, -48, -64];
    function pointPosSphere(p, slug, primary) {
      const b = model.books[model.bookIdx(p)];
      const lon = (-168 + (p / TOTAL_CHAPTERS) * 336) * (Math.PI / 180);
      const jitter = hash01(slug + ':' + p.toFixed(2)) - 0.5;
      const latDeg = SPH_LAT[b.sIdx] + b.secFrac * 9.5 + jitter * (primary ? 2.2 : 3.8);
      const lat = latDeg * (Math.PI / 180);
      const r = primary ? SPH_R : SPH_R - 0.08 + jitter * 0.16;
      const cosL = Math.cos(lat);
      return new THREE.Vector3(r * cosL * Math.sin(lon), r * Math.sin(lat), r * cosL * Math.cos(lon));
    }

    const CLOUD_W = 14.2;
    const CLOUD_H = 6.4;
    const CLOUD_D = 8.4;
    const cloudX = p => -CLOUD_W / 2 + (p / TOTAL_CHAPTERS) * CLOUD_W;
    const cloudY = sIdx => {
      const gap = sIdx >= 4 ? 0.45 : 0;
      return -CLOUD_H / 2 + 0.35 + (sIdx / 7) * (CLOUD_H - 0.7 - 0.45) + gap;
    };
    const cloudZ = pubTime => {
      const t = (pubTime - model.minTime) / Math.max(1, model.maxTime - model.minTime);
      return -CLOUD_D / 2 + t * CLOUD_D;
    };
    function pointPosCloud(p, slug, pubTime, primary) {
      const b = model.books[model.bookIdx(p)];
      const jitter = hash01(slug + ':' + p.toFixed(2)) - 0.5;
      return new THREE.Vector3(
        cloudX(p),
        cloudY(b.sIdx) + b.secFrac * 0.32 + jitter * (primary ? 0.08 : 0.14),
        cloudZ(pubTime)
      );
    }

    function pointPosHistorical(p, slug, primary) {
      const bi = model.bookIdx(p);
      const b = model.books[bi];
      const yr = model.yearOf(p);
      const jitter = hash01(slug + ':' + p.toFixed(2)) - 0.5;
      return new THREE.Vector3(
        yearToHistX(yr) + (primary ? 0 : jitter * 0.08),
        cloudY(b.sIdx) + b.secFrac * 0.28 + jitter * (primary ? 0.07 : 0.12),
        (b.secFrac * 3.2) + ((bi % 3) - 1) * 0.45 + jitter * 0.36
      );
    }

    function addLine(group, pts, color, opacity) {
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: opacity ?? 0.5, depthWrite: false });
      group.add(new THREE.Line(g, m));
    }
    function addSegments(group, pts, color, opacity) {
      if (!pts.length) return;
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: opacity ?? 0.5, depthWrite: false });
      group.add(new THREE.LineSegments(g, m));
    }

    function buildCylinderFrame(pal) {
      addLine(frameGroup, [new THREE.Vector3(-CYL_L / 2 - 0.4, 0, 0), new THREE.Vector3(CYL_L / 2 + 0.4, 0, 0)], pal.axis, 0.72);
      const ticks = [];
      for (let ch = 0; ch <= TOTAL_CHAPTERS; ch += 100) {
        const x = cylX(ch);
        ticks.push(new THREE.Vector3(x, -0.18, 0), new THREE.Vector3(x, 0.18, 0));
      }
      addSegments(frameGroup, ticks, pal.axis, 0.65);

      const rails = [];
      for (let s = 0; s < 8; s++) {
        const ang = -Math.PI * 0.72 + (s / 8) * Math.PI * 2;
        const y = Math.sin(ang) * CYL_R;
        const z = Math.cos(ang) * CYL_R;
        rails.push(new THREE.Vector3(-CYL_L / 2, y, z), new THREE.Vector3(CYL_L / 2, y, z));
      }
      addSegments(frameGroup, rails, pal.grid, 0.42);

      const ringChs = [0, 187, 436, 679, 929, 1018, 1046, 1167, 1189];
      for (const ch of ringChs) {
        const x = cylX(ch);
        const isNT = ch === model.nt0;
        const pts = [];
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          pts.push(new THREE.Vector3(x, Math.sin(a) * CYL_R, Math.cos(a) * CYL_R));
        }
        addLine(frameGroup, pts, isNT ? pal.divider : pal.gridStrong, isNT ? 0.85 : 0.4);
      }

      currentLandmarks = [
        { text: 'Genesis 1', pos: new THREE.Vector3(cylX(0), -CYL_R - 0.55, 0), pri: 2 },
        { text: 'History', pos: new THREE.Vector3(cylX(310), -CYL_R - 0.55, 0), pri: 3 },
        { text: 'Psalms', pos: new THREE.Vector3(cylX(550), -CYL_R - 0.55, 0), pri: 2 },
        { text: 'Prophets', pos: new THREE.Vector3(cylX(800), -CYL_R - 0.55, 0), pri: 3 },
        { text: 'OT | NT', pos: new THREE.Vector3(cylX(model.nt0), CYL_R + 0.55, 0), kind: 'testament', pri: 1 },
        { text: 'Gospels', pos: new THREE.Vector3(cylX(975), -CYL_R - 0.55, 0), pri: 3 },
        { text: 'Revelation', pos: new THREE.Vector3(cylX(1189), -CYL_R - 0.55, 0), pri: 2 },
      ];
      currentDefaults = { radius: 16.4, phi: 1.24, theta: 0.34, target: [0, 0, 0], minR: 3.4, maxR: 38 };
    }

    function buildSphereFrame(pal) {
      addLine(frameGroup, [new THREE.Vector3(0, -SPH_R - 0.65, 0), new THREE.Vector3(0, SPH_R + 0.65, 0)], pal.axis, 0.55);

      const eqPts = [];
      const eqTicks = [];
      for (let i = 0; i <= 96; i++) {
        const lon = (-168 + (i / 96) * 336) * (Math.PI / 180);
        eqPts.push(new THREE.Vector3(SPH_R * Math.sin(lon), 0, SPH_R * Math.cos(lon)));
      }
      addLine(frameGroup, eqPts, pal.divider, 0.82);

      for (let ch = 0; ch <= TOTAL_CHAPTERS; ch += 100) {
        const lon = (-168 + (ch / TOTAL_CHAPTERS) * 336) * (Math.PI / 180);
        const sx = Math.sin(lon), cz = Math.cos(lon);
        eqTicks.push(
          new THREE.Vector3(sx * (SPH_R - 0.14), 0, cz * (SPH_R - 0.14)),
          new THREE.Vector3(sx * (SPH_R + 0.18), 0, cz * (SPH_R + 0.18))
        );
      }
      addSegments(frameGroup, eqTicks, pal.axis, 0.72);

      for (const latDeg of SPH_LAT) {
        const lat = latDeg * (Math.PI / 180);
        const y = SPH_R * Math.sin(lat);
        const r = SPH_R * Math.cos(lat);
        const pts = [];
        for (let i = 0; i <= 72; i++) {
          const lon = (-168 + (i / 72) * 336) * (Math.PI / 180);
          pts.push(new THREE.Vector3(r * Math.sin(lon), y, r * Math.cos(lon)));
        }
        addLine(frameGroup, pts, pal.grid, 0.42);
      }

      for (let m = 0; m <= 8; m++) {
        const lon = (-168 + (m / 8) * 336) * (Math.PI / 180);
        const pts = [];
        for (let j = 0; j <= 40; j++) {
          const lat = (-74 + (j / 40) * 148) * (Math.PI / 180);
          pts.push(new THREE.Vector3(SPH_R * Math.cos(lat) * Math.sin(lon), SPH_R * Math.sin(lat), SPH_R * Math.cos(lat) * Math.cos(lon)));
        }
        addLine(frameGroup, pts, pal.grid, 0.32);
      }

      const eqAt = ch => {
        const lon = (-168 + (ch / TOTAL_CHAPTERS) * 336) * (Math.PI / 180);
        return new THREE.Vector3((SPH_R + 0.55) * Math.sin(lon), 0, (SPH_R + 0.55) * Math.cos(lon));
      };
      currentLandmarks = [
        { text: 'Old Testament · North', pos: new THREE.Vector3(0, SPH_R + 0.72, 0), kind: 'testament', pri: 1 },
        { text: 'New Testament · South', pos: new THREE.Vector3(0, -SPH_R - 0.72, 0), kind: 'testament', pri: 1 },
        { text: 'OT | NT', pos: eqAt(model.nt0), kind: 'axis', pri: 2 },
        { text: 'Psalms', pos: eqAt(540), pri: 2 },
        { text: 'Genesis', pos: eqAt(30), pri: 3 },
        { text: 'Revelation', pos: eqAt(1180), pri: 3 },
      ];
      currentDefaults = { radius: 17.2, phi: 1.26, theta: 0.52, target: [0, 0, 0], minR: 6.2, maxR: 34 };
    }

    function buildCloudFrame(pal) {
      const x0 = -CLOUD_W / 2, x1 = CLOUD_W / 2;
      const y0 = -CLOUD_H / 2, y1 = CLOUD_H / 2;
      const z0 = -CLOUD_D / 2, z1 = CLOUD_D / 2;

      addLine(frameGroup, [new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y0, z0)], pal.axis, 0.8);
      addLine(frameGroup, [new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x0, y1, z0)], pal.axis, 0.8);
      addLine(frameGroup, [new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x0, y0, z1)], pal.axis, 0.8);
      addLine(frameGroup, [new THREE.Vector3(x0, y0, z1), new THREE.Vector3(x1, y0, z1)], pal.gridStrong, 0.55);

      const floorGrid = [];
      for (let yr = 2010; yr <= 2016; yr++) {
        const z = cloudZ(Date.UTC(yr, 0, 1));
        if (z < z0 - 0.05 || z > z1 + 0.05) continue;
        floorGrid.push(new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y0, z));
      }
      addSegments(frameGroup, floorGrid, pal.grid, 0.45);

      const wallGrid = [];
      for (let s = 0; s < 8; s++) {
        const y = cloudY(s);
        wallGrid.push(new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y, z0));
      }
      addSegments(frameGroup, wallGrid, pal.grid, 0.36);

      const xNT = cloudX(model.nt0);
      addLine(frameGroup, [new THREE.Vector3(xNT, y0, z0), new THREE.Vector3(xNT, y0, z1)], pal.divider, 0.78);
      addLine(frameGroup, [new THREE.Vector3(xNT, y0, z0), new THREE.Vector3(xNT, y1, z0)], pal.divider, 0.65);

      currentLandmarks = [
        { text: 'OT | NT', pos: new THREE.Vector3(xNT, y0 - 0.45, z1 + 0.2), kind: 'testament', pri: 1 },
        { text: 'Genesis', pos: new THREE.Vector3(cloudX(10), y0 - 0.45, z1 + 0.2), pri: 2 },
        { text: 'Psalms', pos: new THREE.Vector3(cloudX(550), y0 - 0.45, z1 + 0.2), pri: 3 },
        { text: 'Revelation', pos: new THREE.Vector3(cloudX(1189), y0 - 0.45, z1 + 0.2), pri: 2 },
        { text: '2010', pos: new THREE.Vector3(x0 - 0.85, y0 - 0.15, cloudZ(Date.UTC(2010, 0, 4))), kind: 'axis', pri: 2 },
        { text: '2013', pos: new THREE.Vector3(x0 - 0.85, y0 - 0.15, cloudZ(Date.UTC(2013, 0, 1))), kind: 'axis', pri: 3 },
        { text: '2016', pos: new THREE.Vector3(x0 - 0.85, y0 - 0.15, cloudZ(Date.UTC(2016, 6, 14))), kind: 'axis', pri: 2 },
        { text: 'Law', pos: new THREE.Vector3(x0 - 0.8, cloudY(0) + 0.35, z0), pri: 3 },
        { text: 'Prophets', pos: new THREE.Vector3(x0 - 0.85, cloudY(3), z0), pri: 3 },
        { text: 'Gospels', pos: new THREE.Vector3(x0 - 0.85, cloudY(4), z0), pri: 3 },
        { text: 'Letters', pos: new THREE.Vector3(x0 - 0.85, cloudY(6), z0), pri: 3 },
      ];
      currentDefaults = { radius: 19.6, phi: 1.18, theta: 0.46, target: [0, -0.3, 0], minR: 5.5, maxR: 38 };
    }

    function buildHistoricalFrame(pal) {
      const y0 = -CLOUD_H / 2 - 0.2;
      const y1 = CLOUD_H / 2 + 0.1;
      const zBack = -2.6;
      const zFront = 2.6;

      addLine(frameGroup, [new THREE.Vector3(-7.6, y0, zFront), new THREE.Vector3(2.0, y0, zFront)], pal.axis, 0.82);
      addLine(frameGroup, [new THREE.Vector3(2.85, y0, zFront), new THREE.Vector3(7.6, y0, zFront)], pal.axis, 0.82);
      const gapTicks = [
        new THREE.Vector3(2.18, y0 - 0.24, zFront), new THREE.Vector3(2.38, y0 + 0.24, zFront),
        new THREE.Vector3(2.44, y0 - 0.24, zFront), new THREE.Vector3(2.64, y0 + 0.24, zFront),
      ];
      addSegments(frameGroup, gapTicks, pal.divider, 0.9);

      const eras = [
        { yr: -4003, lbl: '4003 BC', pri: 2 },
        { yr: -2000, lbl: '2000 BC', pri: 3 },
        { yr: -1491, lbl: '1491 BC', pri: 3 },
        { yr: -1000, lbl: '1000 BC', pri: 2 },
        { yr:  -586, lbl: '586 BC',  pri: 2 },
        { yr:  -430, lbl: '430 BC',  pri: 4 },
        { yr:    30, lbl: 'AD 30',   pri: 2 },
        { yr:    60, lbl: 'AD 60',   pri: 3 },
        { yr:    96, lbl: 'AD 96',   pri: 2 },
      ];
      const eraSegs = [];
      for (const e of eras) {
        const x = yearToHistX(e.yr);
        eraSegs.push(
          new THREE.Vector3(x, y0, zFront), new THREE.Vector3(x, y0, zBack),
          new THREE.Vector3(x, y0, zBack), new THREE.Vector3(x, y1, zBack)
        );
      }
      addSegments(frameGroup, eraSegs, pal.grid, 0.42);

      const rails = [];
      for (let s = 0; s < 8; s++) {
        const y = cloudY(s);
        rails.push(new THREE.Vector3(-7.6, y, zBack), new THREE.Vector3(7.6, y, zBack));
      }
      addSegments(frameGroup, rails, pal.grid, 0.34);

      const xGap = 2.42;
      addLine(frameGroup, [new THREE.Vector3(xGap, y0, zBack), new THREE.Vector3(xGap, y1, zBack)], pal.divider, 0.7);

      currentLandmarks = [
        { text: '400-yr gap', pos: new THREE.Vector3(xGap, y1 + 0.35, zBack), kind: 'testament', pri: 1 },
        ...eras.map(e => ({ text: e.lbl, pos: new THREE.Vector3(yearToHistX(e.yr), y0 - 0.46, zFront), kind: 'axis', pri: e.pri })),
        { text: 'Law', pos: new THREE.Vector3(-8.05, cloudY(0), zBack), pri: 3 },
        { text: 'History', pos: new THREE.Vector3(-8.05, cloudY(1), zBack), pri: 3 },
        { text: 'Prophets', pos: new THREE.Vector3(-8.05, cloudY(3), zBack), pri: 3 },
        { text: 'Gospels', pos: new THREE.Vector3(7.95, cloudY(4), zBack), pri: 3 },
        { text: 'Letters', pos: new THREE.Vector3(7.95, cloudY(6), zBack), pri: 3 },
      ];
      currentDefaults = { radius: 17.8, phi: 1.24, theta: 0.14, target: [0, -0.1, 0], minR: 5.5, maxR: 38 };
    }

    function mapPoint(p, slug, pubTime, primary) {
      if (state.variantId === 'cylinder') return pointPosCylinder(p, slug, primary);
      if (state.variantId === 'sphere') return pointPosSphere(p, slug, primary);
      if (state.variantId === 'cloud') return pointPosCloud(p, slug, pubTime, primary);
      return pointPosHistorical(p, slug, primary);
    }

    function buildLinkCurve(p1, p2, reach) {
      if (state.variantId === 'cylinder') {
        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        const inward = reach === 'near' ? 0.84 : (reach === 'across' ? 0.54 : 0.32);
        mid.y *= inward;
        mid.z *= inward;
        return new THREE.QuadraticBezierCurve3(p1, mid, p2).getPoints(20);
      }
      if (state.variantId === 'sphere') {
        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        const len = mid.length();
        if (reach === 'near' && len > 0.1) mid.normalize().multiplyScalar(SPH_R * 1.045);
        else if (reach === 'across') mid.multiplyScalar(0.76);
        else mid.multiplyScalar(0.42);
        return new THREE.QuadraticBezierCurve3(p1, mid, p2).getPoints(20);
      }
      if (state.variantId === 'cloud') {
        const mid = p1.clone().add(p2).multiplyScalar(0.5);
        const dist = p1.distanceTo(p2);
        mid.y += Math.min(0.95, 0.16 + dist * 0.08);
        return new THREE.QuadraticBezierCurve3(p1, mid, p2).getPoints(18);
      }
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      const dist = p1.distanceTo(p2);
      mid.y += Math.min(1.1, 0.2 + dist * 0.09);
      mid.z += (reach === 'span' ? 0.55 : 0.25);
      return new THREE.QuadraticBezierCurve3(p1, mid, p2).getPoints(18);
    }

    function buildDataGeometry() {
      if (!THREE || !dataGroup) return;
      disposeGroup(dataGroup);
      currentPickArcs = [];
      currentPickPoints = [];

      const pal = getSpacePalette(state.theme, paletteEl);
      const cutoff = cutoffTimeMs();

      const linePositions = [];
      const primaryPos = [];
      const supportPos = [];

      for (const a of model.order) {
        if (a.pubTime > cutoff + 1000) continue;

        for (const pt of a.allPoints) {
          const pos = mapPoint(pt.p, a.slug, a.pubTime, pt.primary);
          currentPickPoints.push({ slug: a.slug, pubTime: a.pubTime, primary: pt.primary, pos, ref: pt.ref, k: pt.k });
          if (pt.primary) primaryPos.push(pos.x, pos.y, pos.z);
          else supportPos.push(pos.x, pos.y, pos.z);
        }

        for (const r of a.arcs) {
          const v1 = mapPoint(r.p1, a.slug, a.pubTime, true);
          const v2 = mapPoint(r.p2, a.slug, a.pubTime, true);
          const pts = buildLinkCurve(v1, v2, r.reach);
          currentPickArcs.push({
            slug: a.slug, pubTime: a.pubTime, reach: r.reach, pts,
            fromK: r.from.k, fromRef: r.from.ref, toK: r.to.k, toRef: r.to.ref,
          });
          for (let i = 0; i < pts.length - 1; i++) {
            linePositions.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
          }
        }
      }

      if (linePositions.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
        baseLinesMat = new THREE.LineBasicMaterial({
          color: pal.lineRest,
          transparent: true,
          opacity: state.theme === 'dark' ? 0.50 : 0.40,
          depthWrite: false,
        });
        dataGroup.add(new THREE.LineSegments(g, baseLinesMat));
      } else {
        baseLinesMat = null;
      }

      baseXrefsMat = null;
      if (state.showXrefs && model.xrefs.length && (state.variantId === 'cylinder' || state.variantId === 'sphere')) {
        const xPos = [];
        for (const [cA, cB] of model.xrefs) {
          const v1 = mapPoint(cA + 0.5, 'xref', model.minTime, true);
          const v2 = mapPoint(cB + 0.5, 'xref', model.minTime, true);
          const mid = v1.clone().add(v2).multiplyScalar(0.5);
          if (state.variantId === 'cylinder') { mid.y *= 0.48; mid.z *= 0.48; }
          else { mid.multiplyScalar(0.58); }
          const pts = new THREE.QuadraticBezierCurve3(v1, mid, v2).getPoints(10);
          for (let i = 0; i < pts.length - 1; i++) {
            xPos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
          }
        }
        if (xPos.length) {
          const xg = new THREE.BufferGeometry();
          xg.setAttribute('position', new THREE.Float32BufferAttribute(xPos, 3));
          baseXrefsMat = new THREE.LineBasicMaterial({
            color: pal.gridStrong,
            transparent: true,
            opacity: state.theme === 'dark' ? 0.16 : 0.13,
            depthWrite: false,
          });
          dataGroup.add(new THREE.LineSegments(xg, baseXrefsMat));
        }
      }

      if (supportPos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(supportPos, 3));
        baseSupportPtsMat = new THREE.PointsMaterial({
          color: pal.ptSupportRest,
          size: 0.16,
          sizeAttenuation: true,
          map: discTex,
          alphaTest: 0.5,
          transparent: true,
          opacity: state.theme === 'dark' ? 0.62 : 0.48,
          depthWrite: false,
        });
        dataGroup.add(new THREE.Points(g, baseSupportPtsMat));
      } else {
        baseSupportPtsMat = null;
      }

      if (primaryPos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(primaryPos, 3));
        basePrimaryPtsMat = new THREE.PointsMaterial({
          color: pal.ptPrimaryRest,
          size: 0.32,
          sizeAttenuation: true,
          map: discTex,
          alphaTest: 0.5,
          transparent: true,
          opacity: state.theme === 'dark' ? 0.92 : 0.88,
        });
        dataGroup.add(new THREE.Points(g, basePrimaryPtsMat));
      } else {
        basePrimaryPtsMat = null;
      }
    }

    function refreshHighlights() {
      if (!THREE || !highlightGroup || state.fallbackActive) return;
      disposeGroup(highlightGroup);

      const pal = getSpacePalette(state.theme, paletteEl);
      const activeSlug = state.hoveredSlug || state.selectedSlug;
      const filtering = !!state.q;
      const reachCol = r => (r === 'near' ? pal.near : (r === 'across' ? pal.across : pal.span));
      const dimRest = !!(activeSlug || filtering);

      if (baseLinesMat) {
        baseLinesMat.opacity = dimRest ? 0.12 : (state.theme === 'dark' ? 0.50 : 0.40);
        baseLinesMat.color.setHex(dimRest ? pal.lineDim : pal.lineRest);
        baseLinesMat.needsUpdate = true;
      }
      if (baseXrefsMat) {
        baseXrefsMat.opacity = dimRest ? 0.03 : (state.theme === 'dark' ? 0.16 : 0.13);
        baseXrefsMat.needsUpdate = true;
      }
      if (basePrimaryPtsMat) {
        basePrimaryPtsMat.opacity = dimRest ? 0.18 : (state.theme === 'dark' ? 0.92 : 0.88);
        basePrimaryPtsMat.color.setHex(dimRest ? pal.ptDim : pal.ptPrimaryRest);
        basePrimaryPtsMat.needsUpdate = true;
      }
      if (baseSupportPtsMat) {
        baseSupportPtsMat.opacity = dimRest ? 0.09 : (state.theme === 'dark' ? 0.60 : 0.46);
        baseSupportPtsMat.color.setHex(dimRest ? pal.ptDim : pal.ptSupportRest);
        baseSupportPtsMat.needsUpdate = true;
      }

      if (state.variantId === 'cloud' && state.timeProgress < 0.995 && !dimRest) {
        const cutoff = cutoffTimeMs();
        const windowMs = 95 * 86400 * 1000;
        const frontierLines = [];
        const frontierPts = [];
        for (const pa of currentPickArcs) {
          if (cutoff - pa.pubTime <= windowMs) {
            for (let i = 0; i < pa.pts.length - 1; i++) frontierLines.push(pa.pts[i], pa.pts[i + 1]);
          }
        }
        for (const pt of currentPickPoints) {
          if (pt.primary && cutoff - pt.pubTime <= windowMs) frontierPts.push(pt.pos.x, pt.pos.y, pt.pos.z);
        }
        if (frontierLines.length) addSegments(highlightGroup, frontierLines, pal.frontier, 0.92);
        if (frontierPts.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(frontierPts, 3));
          highlightGroup.add(new THREE.Points(g, new THREE.PointsMaterial({
            color: pal.frontier, size: 0.34, sizeAttenuation: true, map: discTex, alphaTest: 0.5, transparent: true, opacity: 0.96,
          })));
        }
      }

      if (filtering) {
        const byReach = { near: [], across: [], span: [] };
        const matchPts = [];
        for (const pa of currentPickArcs) {
          if (!state.matchedSet.has(pa.slug) || pa.slug === activeSlug) continue;
          for (let i = 0; i < pa.pts.length - 1; i++) byReach[pa.reach].push(pa.pts[i], pa.pts[i + 1]);
        }
        for (const r of ['near', 'across', 'span']) {
          if (byReach[r].length) addSegments(highlightGroup, byReach[r], reachCol(r), 0.9);
        }
        for (const pt of currentPickPoints) {
          if (state.matchedSet.has(pt.slug) && pt.slug !== activeSlug && pt.primary) {
            matchPts.push(pt.pos.x, pt.pos.y, pt.pos.z);
          }
        }
        if (matchPts.length) {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(matchPts, 3));
          highlightGroup.add(new THREE.Points(g, new THREE.PointsMaterial({
            color: pal.across, size: 0.34, sizeAttenuation: true, map: discTex, alphaTest: 0.5, transparent: true, opacity: 0.95,
          })));
        }
      }

      if (activeSlug) {
        const art = model.bySlug.get(activeSlug);
        if (art && isArticleVisible(art)) {
          const matchingArcs = currentPickArcs.filter(pa => pa.slug === activeSlug);
          const accentHex = art.reach ? reachCol(art.reach) : pal.across;

          for (const pa of matchingArcs) {
            const col = reachCol(pa.reach);
            addLine(highlightGroup, pa.pts, col, 1.0);
            for (const dy of [-0.016, 0.016]) {
              const offPts = pa.pts.map(v => new THREE.Vector3(v.x, v.y + dy, v.z));
              addLine(highlightGroup, offPts, col, 0.72);
            }
          }

          const artPts = currentPickPoints.filter(pt => pt.slug === activeSlug);
          const priPos = [];
          const supPos = [];
          for (const pt of artPts) {
            if (pt.primary) priPos.push(pt.pos.x, pt.pos.y, pt.pos.z);
            else supPos.push(pt.pos.x, pt.pos.y, pt.pos.z);
          }

          if (!matchingArcs.length && priPos.length >= 3 && supPos.length >= 3) {
            const anchorVec = new THREE.Vector3(priPos[0], priPos[1], priPos[2]);
            const raySegs = [];
            for (let i = 0; i < supPos.length; i += 3) {
              raySegs.push(anchorVec, new THREE.Vector3(supPos[i], supPos[i + 1], supPos[i + 2]));
            }
            addSegments(highlightGroup, raySegs, accentHex, 0.45);
          }

          if (supPos.length) {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(supPos, 3));
            highlightGroup.add(new THREE.Points(g, new THREE.PointsMaterial({
              color: accentHex, size: 0.24, sizeAttenuation: true, map: discTex, alphaTest: 0.5, transparent: true, opacity: 0.88,
            })));
          }
          if (priPos.length) {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(priPos, 3));
            highlightGroup.add(new THREE.Points(g, new THREE.PointsMaterial({
              color: pal.endpoint, size: 0.36, sizeAttenuation: true, map: discTex, alphaTest: 0.5, transparent: true, opacity: 1.0,
            })));
            highlightGroup.add(new THREE.Points(g.clone(), new THREE.PointsMaterial({
              color: accentHex, size: 0.62, sizeAttenuation: true, map: ringTex, alphaTest: 0.45, transparent: true, opacity: 0.96,
            })));
          }
        }
      }

      requestRender();
    }

    function updateDynamicOverlay() {
      if (!THREE || !dynamicGroup) return;
      disposeGroup(dynamicGroup);
      const pal = getSpacePalette(state.theme, paletteEl);

      if (state.variantId === 'cylinder' && state.flyActive) {
        const ch = state.flyProgress * TOTAL_CHAPTERS;
        const x = cylX(ch);
        const pts = [];
        for (let i = 0; i <= 72; i++) {
          const a = (i / 72) * Math.PI * 2;
          pts.push(new THREE.Vector3(x, Math.sin(a) * (CYL_R + 0.16), Math.cos(a) * (CYL_R + 0.16)));
        }
        addLine(dynamicGroup, pts, pal.scanner, 0.95);
      } else if (state.variantId === 'cloud' && state.timeProgress < 0.999) {
        const z = cloudZ(cutoffTimeMs());
        const x0 = -CLOUD_W / 2, x1 = CLOUD_W / 2;
        const y0 = -CLOUD_H / 2, y1 = CLOUD_H / 2;
        addLine(dynamicGroup, [
          new THREE.Vector3(x0, y0, z),
          new THREE.Vector3(x1, y0, z),
          new THREE.Vector3(x1, y1, z),
          new THREE.Vector3(x0, y1, z),
          new THREE.Vector3(x0, y0, z),
        ], pal.scanner, 0.82);
      }
    }

    function applyFlyCamera() {
      if (!THREE || state.variantId !== 'cylinder') return;
      const ch = state.flyProgress * TOTAL_CHAPTERS;
      const x = cylX(ch);
      orbit.target = new THREE.Vector3(Math.min(CYL_L / 2, x + 0.9), 0, 0);
      orbit.radius = 6.6;
      orbit.phi = 1.38;
      orbit.theta = -0.78;
      updateDynamicOverlay();
      requestRender();
    }

    /* ── On-Demand Xrefs Toggle & Historical Dates Loader ──────────────── */
    async function toggleXrefs() {
      if (state.xrefsLoading) return;
      if (state.showXrefs) {
        state.showXrefs = false;
        if (!state.fallbackActive) { buildDataGeometry(); refreshHighlights(); }
        updateBarControls();
        notifyStateChange();
        return;
      }
      if (model.xrefs.length) {
        state.showXrefs = true;
        if (!state.fallbackActive) { buildDataGeometry(); refreshHighlights(); }
        updateBarControls();
        notifyStateChange();
        return;
      }
      state.xrefsLoading = true;
      state.xrefsError = false;
      updateBarControls();
      try {
        const pairs = await loadXrefs(opts.xrefsUrl);
        if (state.destroyed) return;
        model.xrefs = pairs;
        state.xrefsLoading = false;
        state.showXrefs = true;
        if (!state.fallbackActive) { buildDataGeometry(); refreshHighlights(); }
        updateBarControls();
        notifyStateChange();
      } catch (e) {
        if (state.destroyed) return;
        state.xrefsLoading = false;
        state.xrefsError = true;
        state.showXrefs = false;
        updateBarControls();
      }
    }

    function ensureHistoricalDates() {
      if (model.chYears) return;
      loadChapterDates(opts.chapterDatesUrl)
        .then(years => {
          if (state.destroyed) return;
          model.chYears = years;
          if (state.variantId === 'historical' && !state.fallbackActive) {
            buildDataGeometry();
            refreshHighlights();
          }
          notifyStateChange();
        })
        .catch(() => {});
    }

    function xrefButtonLabel() {
      if (state.xrefsLoading) return 'Xrefs: Loading…';
      if (state.xrefsError) return 'Xrefs: Offline';
      return `Xrefs: ${state.showXrefs ? 'On' : 'Off'}`;
    }

    function renderStageBar() {
      const xrefBtnHtml = `<button type="button" class="bar-btn" data-bar="toggle-xrefs" aria-pressed="${state.showXrefs ? 'true' : 'false'}" title="Toggle OpenBible.info cross-reference web (CC BY 4.0)">${esc(xrefButtonLabel())}</button>`;
      if (state.variantId === 'cylinder') {
        stageBarEl.innerHTML = `
          <span class="stage-bar-label">Fly along canon</span>
          <button type="button" class="bar-btn" data-bar="fly-play" aria-label="Play fly-along">Play</button>
          <input type="range" class="scrub-range" data-bar="fly-range" min="0" max="1189" step="1" value="${Math.round(state.flyProgress * TOTAL_CHAPTERS)}" aria-label="Fly along cylinder chapters from Genesis to Revelation">
          <button type="button" class="bar-btn" data-bar="fly-overview">Overview</button>
          ${xrefBtnHtml}
          <span class="stage-bar-readout" data-bar="fly-readout">Overview · 1,189 chapters</span>`;
      } else if (state.variantId === 'sphere') {
        stageBarEl.innerHTML = `
          <span class="stage-bar-label">Sphere axes</span>
          <p class="stage-bar-note">Longitude runs Genesis → Revelation around the equator; latitude separates Old Testament (North) from New Testament (South). Toggle Xrefs for OpenBible.info chords (CC BY 4.0).</p>
          ${xrefBtnHtml}`;
      } else if (state.variantId === 'cloud') {
        const reducedNote = reducedMotionMq.matches ? ' (step mode)' : '';
        stageBarEl.innerHTML = `
          <span class="stage-bar-label">Published 2010→2016${reducedNote}</span>
          <button type="button" class="bar-btn primary" data-bar="time-play" aria-label="Play publication timeline">Play</button>
          <button type="button" class="bar-btn" data-bar="time-prev" aria-label="Step back three months">−3m</button>
          <button type="button" class="bar-btn" data-bar="time-next" aria-label="Step forward three months">+3m</button>
          <input type="range" class="scrub-range" data-bar="time-range" min="0" max="1000" step="1" value="${Math.round(state.timeProgress * 1000)}" aria-label="Reveal articles by Ben’s publication date from 2010 to 2016">
          <span class="stage-bar-readout" data-bar="time-readout">Through Jul 2016 · 199 / 199</span>`;
      } else {
        stageBarEl.innerHTML = `
          <span class="stage-bar-label">Dating note</span>
          <p class="stage-bar-note">Dates: <a href="https://github.com/robertrouse/theographic-bible-metadata" target="_blank" rel="noopener">Theographic Bible Metadata</a> (CC BY-SA 4.0), after Floyd Nolen Jones’s chronology; approximate. Piecewise scale expands the New Testament century for legibility.</p>`;
      }
      updateBarControls();
    }

    function updateBarControls() {
      const xrefBtn = stageBarEl.querySelector('[data-bar="toggle-xrefs"]');
      if (xrefBtn) {
        xrefBtn.setAttribute('aria-pressed', state.showXrefs ? 'true' : 'false');
        xrefBtn.disabled = state.xrefsLoading;
        xrefBtn.textContent = xrefButtonLabel();
      }
      if (state.variantId === 'cylinder') {
        const playBtn = stageBarEl.querySelector('[data-bar="fly-play"]');
        const range = stageBarEl.querySelector('[data-bar="fly-range"]');
        const readout = stageBarEl.querySelector('[data-bar="fly-readout"]');
        const ovBtn = stageBarEl.querySelector('[data-bar="fly-overview"]');
        const ch = Math.min(TOTAL_CHAPTERS - 1, Math.max(0, Math.round(state.flyProgress * (TOTAL_CHAPTERS - 1))));
        if (playBtn) {
          playBtn.textContent = state.flyPlaying ? 'Pause' : 'Play';
          playBtn.classList.toggle('primary', state.flyPlaying);
        }
        if (range) range.value = String(Math.round(state.flyProgress * TOTAL_CHAPTERS));
        if (ovBtn) ovBtn.disabled = !state.flyActive;
        if (readout) {
          readout.textContent = state.flyActive
            ? `${model.refShort(ch)} · ch ${ch + 1} / ${TOTAL_CHAPTERS}`
            : 'Overview · 1,189 chapters';
        }
      } else if (state.variantId === 'cloud') {
        const playBtn = stageBarEl.querySelector('[data-bar="time-play"]');
        const range = stageBarEl.querySelector('[data-bar="time-range"]');
        const readout = stageBarEl.querySelector('[data-bar="time-readout"]');
        const cutoff = cutoffTimeMs();
        const visibleCount = model.articles.filter(a => a.pubTime <= cutoff + 1000).length;
        if (playBtn) playBtn.textContent = state.timePlaying ? 'Pause' : 'Play';
        if (range) range.value = String(Math.round(state.timeProgress * 1000));
        if (readout) readout.textContent = `Through ${formatMonthYear(cutoff)} · ${visibleCount} / ${model.articles.length}`;
      }
    }

    function setFlyProgress(t) {
      state.flyProgress = Math.max(0, Math.min(1, t));
      state.flyActive = true;
      if (state.variantId === 'cylinder' && !state.fallbackActive) applyFlyCamera();
      updateBarControls();
      notifyStateChange();
    }

    function setTimeCutoff(t) {
      state.timeProgress = Math.max(0, Math.min(1, t));
      if (state.variantId === 'cloud') {
        if (state.fallbackActive) render2DFallback();
        else {
          buildDataGeometry();
          updateDynamicOverlay();
          refreshHighlights();
        }
      }
      updateBarControls();
      notifyStateChange();
    }

    function toggleFlyPlay() {
      if (state.flyPlaying) { stopPlayback(); return; }
      stopPlayback();
      if (!state.flyActive || state.flyProgress >= 0.995) state.flyProgress = 0;
      state.flyActive = true;
      state.flyPlaying = true;
      applyFlyCamera();
      updateBarControls();

      if (reducedMotionMq.matches) {
        playTimerId = setInterval(() => {
          if (!state.flyPlaying || state.destroyed) { stopPlayback(); return; }
          const next = state.flyProgress + (42 / TOTAL_CHAPTERS);
          if (next >= 1) { setFlyProgress(1); stopPlayback(); }
          else setFlyProgress(next);
        }, 450);
      } else {
        playLastTs = performance.now();
        const tick = now => {
          if (!state.flyPlaying || state.destroyed) { playRafId = null; return; }
          const dt = Math.min(0.1, (now - playLastTs) / 1000);
          playLastTs = now;
          const next = state.flyProgress + dt * 0.085;
          if (next >= 1) { setFlyProgress(1); stopPlayback(); return; }
          setFlyProgress(next);
          playRafId = requestAnimationFrame(tick);
        };
        playRafId = requestAnimationFrame(tick);
      }
    }

    function toggleTimePlay() {
      if (state.timePlaying) { stopPlayback(); return; }
      stopPlayback();
      if (state.timeProgress >= 0.995) state.timeProgress = 0;
      state.timePlaying = true;
      setTimeCutoff(state.timeProgress);
      updateBarControls();

      if (reducedMotionMq.matches) {
        playTimerId = setInterval(() => {
          if (!state.timePlaying || state.destroyed) { stopPlayback(); return; }
          const next = state.timeProgress + 0.075;
          if (next >= 1) { setTimeCutoff(1); stopPlayback(); }
          else setTimeCutoff(next);
        }, 520);
      } else {
        playLastTs = performance.now();
        const tick = now => {
          if (!state.timePlaying || state.destroyed) { playRafId = null; return; }
          const dt = Math.min(0.1, (now - playLastTs) / 1000);
          playLastTs = now;
          const next = state.timeProgress + dt * 0.11;
          if (next >= 1) { setTimeCutoff(1); stopPlayback(); return; }
          setTimeCutoff(next);
          playRafId = requestAnimationFrame(tick);
        };
        playRafId = requestAnimationFrame(tick);
      }
    }

    listen(stageBarEl, 'click', e => {
      const btn = e.target.closest('[data-bar]');
      if (!btn) return;
      const act = btn.dataset.bar;
      if (act === 'fly-play') toggleFlyPlay();
      else if (act === 'fly-overview') resetCamera(true);
      else if (act === 'toggle-xrefs') toggleXrefs();
      else if (act === 'time-play') toggleTimePlay();
      else if (act === 'time-prev') { stopPlayback(); setTimeCutoff(state.timeProgress - 0.04); }
      else if (act === 'time-next') { stopPlayback(); setTimeCutoff(state.timeProgress + 0.04); }
    });

    listen(stageBarEl, 'input', e => {
      const el = e.target;
      const rawVal = Number(el.value);
      if (el.dataset.bar === 'fly-range') {
        stopPlayback();
        setFlyProgress(rawVal / TOTAL_CHAPTERS);
      } else if (el.dataset.bar === 'time-range') {
        stopPlayback();
        setTimeCutoff(rawVal / 1000);
      }
    });

    listen(document, 'visibilitychange', () => {
      if (document.hidden && (state.flyPlaying || state.timePlaying)) stopPlayback();
    });

    function rebuildScene(doResetCamera) {
      if (state.destroyed || state.fallbackActive || !THREE || !scene) return;
      const pal = getSpacePalette(state.theme, paletteEl);
      scene.background = new THREE.Color(pal.bg);

      disposeGroup(frameGroup);
      disposeGroup(dataGroup);
      disposeGroup(highlightGroup);
      disposeGroup(dynamicGroup);
      currentLandmarks = [];

      if (state.variantId === 'cylinder') buildCylinderFrame(pal);
      else if (state.variantId === 'sphere') buildSphereFrame(pal);
      else if (state.variantId === 'cloud') buildCloudFrame(pal);
      else buildHistoricalFrame(pal);

      buildDataGeometry();
      if (doResetCamera !== false) resetCamera(false);
      updateDynamicOverlay();
      refreshHighlights();
      notifyStateChange();
      requestRender();
    }

    function activate2DFallback(reason) {
      stopPlayback();
      state.fallbackActive = true;
      canvasWrap.hidden = true;
      pinsEl.hidden = true;
      toolsEl.hidden = true;
      hintEl.hidden = true;
      fallbackWrap.hidden = false;
      if (reason) fallbackReasonEl.textContent = reason;
      render2DFallback();
      notifyStateChange();
    }

    function render2DFallback() {
      const W = Math.max(320, fallbackHost.clientWidth || 720);
      const H = Math.max(240, fallbackHost.clientHeight || 300);
      const base = H - 40;
      const hmax = base - 22;
      const fx = p => 10 + (p / TOTAL_CHAPTERS) * (W - 20);
      const activeSlug = state.hoveredSlug || state.selectedSlug;
      const filtering = !!state.q;
      const cutoff = cutoffTimeMs();

      let rects = '';
      model.books.forEach((b, i) => {
        const x1 = fx(b.start), x2 = fx(b.start + b.ch);
        rects += `<rect class="fb-bk${i % 2 ? ' alt' : ''}" x="${x1.toFixed(1)}" y="${base}" width="${Math.max(0.8, x2 - x1).toFixed(1)}" height="10"/>`;
        if (x2 - x1 >= 34) {
          rects += `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${base + 26}" text-anchor="middle">${esc(SHORT[i])}</text>`;
        }
      });

      let arcs = '';
      let dots = '';
      for (const a of model.order) {
        if (a.pubTime > cutoff + 1000) continue;
        const isHit = state.matchedSet.has(a.slug);
        const isHi = a.slug === activeSlug || (filtering && isHit);
        const isDim = (activeSlug && a.slug !== activeSlug) || (filtering && !isHit);

        for (const r of a.arcs) {
          const x1 = fx(Math.min(r.p1, r.p2)), x2 = fx(Math.max(r.p1, r.p2));
          const rx = Math.max(1, (x2 - x1) / 2);
          const ry = Math.max(10, Math.min(hmax, hmax * Math.sqrt(Math.abs(r.p2 - r.p1) / TOTAL_CHAPTERS)));
          arcs += `<path class="fb-arc ${r.reach}${isHi ? ' hi' : ''}${isDim ? ' dim' : ''}" data-slug="${esc(a.slug)}" d="M${x1.toFixed(1)} ${base}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${base}"/>`;
        }
        for (const pt of a.allPoints) {
          if (!pt.primary) continue;
          const cx = fx(pt.p);
          const cy = base - 5;
          dots += `<circle class="fb-dot${isHi ? ' hi' : ''}${isDim ? ' dim' : ''}" data-slug="${esc(a.slug)}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isHi ? 3.5 : 2.2}"/>`;
        }
      }
      fallbackHost.innerHTML = `<svg class="fallback-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="2D spatial dot-and-arc fallback">${rects}${arcs}${dots}</svg>`;
      const svg = fallbackHost.querySelector('svg');
      svg.addEventListener('pointerover', e => {
        const t = e.target.closest('[data-slug]');
        if (!t || e.pointerType === 'touch') return;
        if (state.hoveredSlug !== t.dataset.slug) {
          state.hoveredSlug = t.dataset.slug;
          opts.onHover?.(state.hoveredSlug);
          render2DFallback();
        }
      });
      svg.addEventListener('pointerleave', () => {
        if (state.hoveredSlug) {
          state.hoveredSlug = null;
          opts.onHover?.(null);
          render2DFallback();
        }
      });
      svg.addEventListener('click', e => {
        const t = e.target.closest('[data-slug]');
        if (t) {
          state.selectedSlug = t.dataset.slug;
          opts.onSelect?.(t.dataset.slug, svg);
          render2DFallback();
        }
      });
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
      if (!camera || !THREE || state.fallbackActive) return null;
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const w = rect.width, h = rect.height;
      const thresh = isTouch ? 18 : 11;
      let bestSlug = null;
      let bestD2 = thresh * thresh;
      const tmp = new THREE.Vector3();

      for (const pt of currentPickPoints) {
        if (!pt.primary) continue;
        if (state.q && !state.matchedSet.has(pt.slug)) continue;
        const p = projectToScreen(pt.pos, w, h, tmp);
        if (p.z > 1 || p.z < -1) continue;
        const dx = px - p.x, dy = py - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; bestSlug = pt.slug; }
      }

      for (const pa of currentPickArcs) {
        if (state.q && !state.matchedSet.has(pa.slug)) continue;
        let prev = null;
        for (let i = 0; i < pa.pts.length; i++) {
          const p = projectToScreen(pa.pts[i], w, h, tmp);
          if (prev && prev.z <= 1 && p.z <= 1) {
            const d2 = distPointToSegSq(px, py, prev.x, prev.y, p.x, p.y);
            if (d2 < bestD2) { bestD2 = d2; bestSlug = pa.slug; }
          }
          prev = p;
        }
      }

      if (!bestSlug) {
        let supD2 = (thresh * 0.85) * (thresh * 0.85);
        for (const pt of currentPickPoints) {
          if (pt.primary) continue;
          if (state.q && !state.matchedSet.has(pt.slug)) continue;
          const p = projectToScreen(pt.pos, w, h, tmp);
          if (p.z > 1 || p.z < -1) continue;
          const dx = px - p.x, dy = py - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < supD2) { supD2 = d2; bestSlug = pt.slug; }
        }
      }
      return bestSlug;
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

    listen(canvas, 'pointerdown', e => {
      if (state.fallbackActive) return;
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
    });

    listen(canvas, 'pointermove', e => {
      if (state.fallbackActive || !camera) return;
      if (pointers.has(e.pointerId)) {
        const prev = pointers.get(e.pointerId);
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });

        if (pointers.size === 1 && dragStart) {
          if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 5) dragMoved = true;
          if (dragMoved) {
            if (state.flyPlaying) stopPlayback();
            if (dragStart.button === 2 || dragStart.shift) panTarget(dx, dy);
            else {
              orbit.theta -= dx * 0.0068;
              orbit.phi = Math.max(0.14, Math.min(Math.PI - 0.14, orbit.phi - dy * 0.0068));
            }
            requestRender();
          }
        } else if (pointers.size === 2) {
          const pts = [...pointers.values()];
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (pinchPrevDist > 0 && dist > 0) {
            orbit.radius = Math.max(currentDefaults.minR, Math.min(currentDefaults.maxR, orbit.radius * (pinchPrevDist / dist)));
            requestRender();
          }
          pinchPrevDist = dist;
        }
        return;
      }

      if (e.pointerType !== 'touch') {
        const hit = pickAtClient(e.clientX, e.clientY, false);
        if (hit !== state.hoveredSlug) {
          state.hoveredSlug = hit;
          canvas.style.cursor = hit ? 'pointer' : 'grab';
          opts.onHover?.(hit);
          refreshHighlights();
        }
      }
    });

    listen(canvas, 'pointerup', e => {
      const pt = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchPrevDist = 0;
      if (!dragMoved && pt) {
        const hit = pickAtClient(e.clientX, e.clientY, pt.type === 'touch');
        if (hit) {
          state.selectedSlug = hit;
          refreshHighlights();
          opts.onSelect?.(hit, canvas);
        } else if (state.selectedSlug) {
          state.selectedSlug = null;
          opts.onHover?.(null);
          refreshHighlights();
        }
      }
      if (pointers.size === 0) dragStart = null;
    });

    listen(canvas, 'pointercancel', e => {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) dragStart = null;
    });

    listen(canvas, 'pointerleave', () => {
      if (state.hoveredSlug) {
        state.hoveredSlug = null;
        canvas.style.cursor = 'grab';
        opts.onHover?.(null);
        refreshHighlights();
      }
    });

    listen(canvas, 'contextmenu', e => e.preventDefault());
    listen(canvas, 'dblclick', () => resetCamera(true));
    listen(canvas, 'wheel', e => {
      if (state.fallbackActive) return;
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.1 : 0.91;
      orbit.radius = Math.max(currentDefaults.minR, Math.min(currentDefaults.maxR, orbit.radius * factor));
      requestRender();
    }, { passive: false });

    function stepArticle(dir) {
      const pool = model.order.filter(a => state.matchedSet.has(a.slug) && isArticleVisible(a) && a.allPoints.length > 0);
      if (!pool.length) return;
      const cur = state.selectedSlug || state.hoveredSlug;
      const idx = pool.findIndex(a => a.slug === cur);
      const next = pool[(idx + dir + pool.length) % pool.length];
      state.selectedSlug = next.slug;
      state.hoveredSlug = null;
      opts.onHover?.(next.slug);
      if (state.fallbackActive) render2DFallback();
      else refreshHighlights();
    }

    listen(toolsEl, 'click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'prev') stepArticle(-1);
      else if (act === 'next') stepArticle(1);
      else if (act === 'zoom-in') { orbit.radius = Math.max(currentDefaults.minR, orbit.radius * 0.85); requestRender(); }
      else if (act === 'zoom-out') { orbit.radius = Math.min(currentDefaults.maxR, orbit.radius * 1.18); requestRender(); }
      else if (act === 'reset') resetCamera(true);
    });

    listen(canvas, 'keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); orbit.theta -= 0.16; requestRender(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); orbit.theta += 0.16; requestRender(); }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { e.preventDefault(); orbit.phi = Math.max(0.14, orbit.phi - 0.14); requestRender(); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); orbit.phi = Math.min(Math.PI - 0.14, orbit.phi + 0.14); requestRender(); }
      else if (k === '+' || k === '=') { e.preventDefault(); orbit.radius = Math.max(currentDefaults.minR, orbit.radius * 0.86); requestRender(); }
      else if (k === '-' || k === '_') { e.preventDefault(); orbit.radius = Math.min(currentDefaults.maxR, orbit.radius * 1.16); requestRender(); }
      else if (k === '0' || k === 'Home' || k === 'r' || k === 'R') { e.preventDefault(); resetCamera(true); }
      else if (k === '[' || k === 'p' || k === 'P') { e.preventDefault(); stepArticle(-1); }
      else if (k === ']' || k === 'n' || k === 'N') { e.preventDefault(); stepArticle(1); }
      else if (k === 'Enter' || k === ' ') {
        const slug = state.selectedSlug || state.hoveredSlug;
        if (slug) { e.preventDefault(); opts.onSelect?.(slug, canvas); }
      } else if (k === 'Escape' && state.selectedSlug) {
        state.selectedSlug = null;
        opts.onHover?.(null);
        refreshHighlights();
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (state.destroyed) return;
        if (state.fallbackActive) render2DFallback();
        else requestRender();
      });
      ro.observe(stageShell);
      cleanupFns.push(() => ro.disconnect());
    }

    if (opts.followDocumentTheme) {
      let lastVariantAttr = document.documentElement.getAttribute('data-variant');
      const mo = new MutationObserver(() => {
        if (state.destroyed) return;
        const nextTheme = (typeof opts.theme === 'function' ? opts.theme() : null)
          || document.documentElement.getAttribute('data-theme')
          || 'light';
        const nextVariantAttr = document.documentElement.getAttribute('data-variant');
        const resolved = nextTheme === 'dark' ? 'dark' : 'light';
        if (resolved !== state.theme || nextVariantAttr !== lastVariantAttr) {
          lastVariantAttr = nextVariantAttr;
          controller.setTheme(resolved);
        }
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-variant'] });
      cleanupFns.push(() => mo.disconnect());
    }

    function getSamplePickPoint() {
      if (!camera || !THREE || state.fallbackActive || !currentPickPoints.length) return null;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width, h = rect.height;
      if (!w || !h) return null;
      const tmp = new THREE.Vector3();
      for (const pt of currentPickPoints) {
        if (!pt.primary) continue;
        if (state.q && !state.matchedSet.has(pt.slug)) continue;
        const p = projectToScreen(pt.pos, w, h, tmp);
        if (p.z >= -1 && p.z <= 1 && p.x > 40 && p.x < w - 40 && p.y > 60 && p.y < h - 40) {
          return { slug: pt.slug, x: p.x, y: p.y, clientX: rect.left + p.x, clientY: rect.top + p.y };
        }
      }
      return null;
    }

    const controller = {
      model,
      ready: null,
      setVariant(variantId) {
        if (!SPACE_VARIANTS.some(v => v.id === variantId) || state.destroyed) return;
        stopPlayback();
        state.variantId = variantId;
        state.flyActive = false;
        if (variantId === 'historical') ensureHistoricalDates();
        renderStageBar();
        if (state.fallbackActive) { render2DFallback(); notifyStateChange(); }
        else rebuildScene(true);
      },
      setTheme(theme) {
        if (state.destroyed) return;
        state.theme = theme === 'dark' ? 'dark' : 'light';
        if (state.fallbackActive) render2DFallback();
        else rebuildScene(false);
      },
      setQuery(rawQ) {
        if (state.destroyed) return [];
        state.q = String(rawQ || '').trim().toLowerCase().replace(/[’']/g, '');
        const hits = state.q
          ? model.order.filter(a => state.q.split(/\s+/).every(t => a.hay.includes(t)))
          : model.order;
        state.matchedSet = new Set(hits.map(a => a.slug));
        if (state.fallbackActive) render2DFallback();
        else refreshHighlights();
        notifyStateChange();
        return hits;
      },
      setSelected(slug) {
        if (state.destroyed) return;
        state.selectedSlug = slug || null;
        if (state.fallbackActive) render2DFallback();
        else refreshHighlights();
      },
      setFlyProgress,
      setTimeCutoff,
      toggleFlyPlay,
      toggleTimePlay,
      toggleXrefs,
      stepArticle,
      resetCamera: () => resetCamera(true),
      getDebugState() {
        return {
          engine: 'space',
          variantId: state.variantId,
          theme: state.theme,
          fallbackActive: state.fallbackActive,
          destroyed: state.destroyed,
          webglReady: !!(renderer && scene && camera),
          pointCount: currentPickPoints.length,
          arcCount: currentPickArcs.length,
          xrefsCount: model.xrefs.length,
          showXrefs: state.showXrefs,
          chYearsLoaded: !!model.chYears,
          flyActive: state.flyActive,
          flyProgress: state.flyProgress,
          flyPlaying: state.flyPlaying,
          timeProgress: state.timeProgress,
          timePlaying: state.timePlaying,
          cameraPos: camera ? camera.position.toArray() : null,
          targetPos: orbit.target ? orbit.target.toArray() : null,
          samplePoint: getSamplePickPoint(),
        };
      },
      destroy() {
        if (state.destroyed) return;
        state.destroyed = true;
        stats.spaceDestroys += 1;
        stopPlayback();
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
        cleanupFns.forEach(fn => { try { fn(); } catch (e) {} });
        cleanupFns.length = 0;
        disposeGroup(frameGroup);
        disposeGroup(dataGroup);
        disposeGroup(highlightGroup);
        disposeGroup(dynamicGroup);
        if (discTex) { discTex.dispose(); discTex = null; }
        if (ringTex) { ringTex.dispose(); ringTex = null; }
        if (renderer) {
          try { renderer.dispose(); } catch (e) {}
          try { renderer.forceContextLoss(); } catch (e) {}
          renderer = null;
        }
        scene = null;
        camera = null;
        frameGroup = null;
        dataGroup = null;
        highlightGroup = null;
        dynamicGroup = null;
        baseLinesMat = null;
        baseXrefsMat = null;
        basePrimaryPtsMat = null;
        baseSupportPtsMat = null;
        currentPickArcs = [];
        currentPickPoints = [];
        currentLandmarks = [];
        pinNodes = [];
        container.innerHTML = '';
      },
    };

    renderStageBar();
    if (state.variantId === 'historical') ensureHistoricalDates();

    controller.ready = (async () => {
      const urlFallback = (() => {
        try { return new URLSearchParams(location.search).get('fallback') === '1'; } catch (e) { return false; }
      })();
      if (opts.forceFallback || urlFallback) {
        activate2DFallback('2D fallback preview mode.');
        return controller;
      }

      let glCheck = null;
      try {
        glCheck = canvas.getContext('webgl2', { antialias: true, powerPreference: 'default' })
          || canvas.getContext('webgl', { antialias: true, powerPreference: 'default' });
      } catch (e) {}
      if (!glCheck) {
        activate2DFallback('WebGL is not supported on this device; showing the 2D dot-and-arc view instead.');
        return controller;
      }

      try {
        THREE = await loadThree(opts.threeUrl || DEFAULT_THREE_URL);
      } catch (err) {
        if (!state.destroyed) {
          activate2DFallback('Three.js could not be loaded (offline or blocked CDN); showing the 2D dot-and-arc view instead.');
        }
        return controller;
      }

      if (state.destroyed) return controller;

      try {
        renderer = new THREE.WebGLRenderer({ canvas, context: glCheck, antialias: true, powerPreference: 'default' });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(42, (canvasWrap.clientWidth || 800) / (canvasWrap.clientHeight || 500), 0.1, 140);

        frameGroup = new THREE.Group();
        dataGroup = new THREE.Group();
        highlightGroup = new THREE.Group();
        dynamicGroup = new THREE.Group();
        scene.add(frameGroup, dataGroup, highlightGroup, dynamicGroup);

        discTex = makeCircleTexture(THREE, false);
        ringTex = makeCircleTexture(THREE, true);

        listen(canvas, 'webglcontextlost', e => {
          e.preventDefault();
          if (!state.destroyed) activate2DFallback('WebGL context was lost; switched to the 2D dot-and-arc view.');
        });

        rebuildScene(true);
      } catch (err) {
        if (!state.destroyed) {
          activate2DFallback('WebGL initialization failed; showing the 2D dot-and-arc view instead.');
        }
      }
      return controller;
    })();

    return controller;
  }

  /* ============================================================================
     Site Adapter & 6-Way Switch Orchestrator: window.CBCMapSpace.mount(el, ctx)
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
      chYears: c.chYears || chYearsCache || null,
      xrefs: c.xrefs || xrefsCache || [],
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

    const initialVariant = ALL_VARIANTS.some(v => v.id === c.variant) ? c.variant : 'cylinder';
    const outer = {
      variantId: initialVariant,
      engineType: null, // 'space' | 'harrison'
      engine: null,
      theme: resolveTheme(),
      q: '',
      matchedSet: new Set(model.order.map(a => a.slug)),
      hoveredPayload: null,
      selectedPayload: null,
      destroyed: false,
      switchToken: 0,
      lastMetrics: null,
    };

    const segButtonsHtml = ALL_VARIANTS.map(v => (
      `<button type="button" data-sp-variant="${v.id}" aria-pressed="${v.id === outer.variantId ? 'true' : 'false'}">${esc(v.name)}</button>`
    )).join('');

    element.innerHTML = `
      <div class="cbc-sp">
        <div class="sp-head">
          <div class="sp-seg" role="group" aria-label="3D spatial layout">${segButtonsHtml}</div>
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
        <p class="sp-credits">Optional background cross-references: <a href="https://www.openbible.info/labs/cross-references/" target="_blank" rel="noopener">OpenBible.info</a> (CC BY 4.0, loaded on demand). Historical chapter dates: <a href="https://github.com/robertrouse/theographic-bible-metadata" target="_blank" rel="noopener">Theographic Bible Metadata</a> (CC BY-SA 4.0, Floyd Nolen Jones’s chronology).</p>
      </div>`;

    const segEl = element.querySelector('.sp-seg');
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
      const v = ALL_VARIANTS.find(x => x.id === outer.variantId) || ALL_VARIANTS[0];
      descEl.textContent = v.summary;
      segEl.querySelectorAll('[data-sp-variant]').forEach(btn => {
        btn.setAttribute('aria-pressed', btn.dataset.spVariant === outer.variantId ? 'true' : 'false');
      });
      const m = outer.lastMetrics;
      if (outer.engineType === 'harrison') {
        const hits = model.order.filter(a => outer.matchedSet.has(a.slug));
        const linked = hits.filter(a => a.arcs.length > 0).length;
        const bgBit = (m && m.linksDrawn > 0)
          ? (outer.variantId === 'chord' ? ` · ${m.linksDrawn.toLocaleString('en')} book pairs` : ` · ${m.linksDrawn.toLocaleString('en')} xref pairs`)
          : '';
        pillEl.textContent = outer.q
          ? `${hits.length} of ${model.order.length} match (${linked} linked)${bgBit}`
          : `${linked} linked · ${hits.length - linked} essays${bgBit}`;
      } else {
        const matchedCount = m && typeof m.matchedCount === 'number' ? m.matchedCount : outer.matchedSet.size;
        const linkedCount = m && typeof m.linkedCount === 'number'
          ? m.linkedCount
          : model.order.filter(a => outer.matchedSet.has(a.slug) && a.arcs.length > 0).length;
        if (outer.q) {
          pillEl.textContent = `${matchedCount} of ${model.order.length} match (${linkedCount} linked)`;
        } else if (outer.variantId === 'cloud' && matchedCount < model.order.length) {
          pillEl.textContent = `${matchedCount} of ${model.order.length} published · ${linkedCount} linked`;
        } else {
          pillEl.textContent = `${linkedCount} linked · ${matchedCount - linkedCount} essays · ${model.totalPoints.toLocaleString('en')} points`;
        }
      }
    }

    function renderHud() {
      const p = outer.hoveredPayload || outer.selectedPayload;
      if (!p) {
        const hint = outer.variantId === 'chord'
          ? 'Hover a book cluster or lifted bundle to isolate its links. Click a single-article bundle to open it, or a book/bundle to list its articles below.'
          : 'Hover or focus any floating point or connecting line to preview Ben Van Noort’s question and side labels. Click to open Ben’s full article.';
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
      const histBit = (outer.variantId === 'historical' && a.anchor != null)
        ? `<span>·</span><span>~${esc(model.formatHistYear(model.yearOf(a.anchor)))}</span>`
        : '';
      const dateBit = a.dd ? `<span>·</span><span>${esc(a.dd)}</span>` : '';
      hudEl.innerHTML = `
        <div>
          <div class="sp-hud-meta">${glyphSvg(a.reach)}<span>${refs}</span><span>·</span><span>${esc(reachTxt)}</span>${histBit}${dateBit}</div>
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
      outer.engineType = null;
      outer.lastMetrics = null;
    }

    async function activateVariant(variantId) {
      const spec = ALL_VARIANTS.find(v => v.id === variantId);
      if (!spec || outer.destroyed) return;

      const token = ++outer.switchToken;
      outer.variantId = spec.id;
      outer.hoveredPayload = null;
      outer.selectedPayload = null;
      updateHeaderMeta();
      renderHud();

      /* Reuse active engine if staying within the same engine family */
      if (outer.engine && outer.engineType === spec.engine) {
        outer.engine.setVariant(spec.id);
        updateHeaderMeta();
        return;
      }

      /* Destroy previous engine cleanly before switching engines */
      destroyActiveEngine();

      if (spec.engine === 'space') {
        outer.engineType = 'space';
        outer.engine = mountSpace(slotEl, adapted, {
          embedded: true,
          preparedModel: model,
          variant: spec.id,
          theme: outer.theme,
          followDocumentTheme: false,
          showXrefs: false,
          forceFallback: c.forceFallback,
          threeUrl: c.threeUrl,
          xrefsUrl: c.xrefsUrl,
          chapterDatesUrl: c.chapterDatesUrl,
          onHover(slug) {
            outer.hoveredPayload = slug ? { kind: 'article', slug } : null;
            renderHud();
            c.onHover?.(slug);
          },
          onSelect(slug, triggerEl) {
            outer.selectedPayload = slug ? { kind: 'article', slug } : null;
            renderHud();
            openArticle(slug, triggerEl);
          },
          onStateChange(info) {
            outer.lastMetrics = info;
            updateHeaderMeta();
            c.onStateChange?.(info);
          },
        });
        if (outer.q) outer.engine.setQuery(outer.q);
        await outer.engine.ready;
        return;
      }

      /* Lazy-load Harrison 3D engine only when Chord in space or Harrison timeline is chosen */
      slotEl.innerHTML = `<div class="sp-loading">Loading ${esc(spec.name)}…</div>`;
      let mountH3D;
      try {
        mountH3D = await loadHarrisonScript(c.harrisonUrl);
      } catch (err) {
        if (outer.destroyed || token !== outer.switchToken) return;
        slotEl.innerHTML = `<div class="sp-loading">Could not load ${esc(spec.name)}. Try Cylinder or reload the page.</div>`;
        return;
      }
      if (outer.destroyed || token !== outer.switchToken) return;

      outer.engineType = 'harrison';
      outer.engine = mountH3D(slotEl, adapted, {
        variant: spec.id,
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

    listenOuter(segEl, 'click', e => {
      const btn = e.target.closest('[data-sp-variant]');
      if (btn && btn.dataset.spVariant !== outer.variantId) {
        activateVariant(btn.dataset.spVariant);
      }
    });

    listenOuter(document, 'keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable)) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= ALL_VARIANTS.length) {
        activateVariant(ALL_VARIANTS[num - 1].id);
      }
    });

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
        if (outer.engineType === 'harrison') outer.engine.setQuery(outer.q, outer.matchedSet);
        else outer.engine.setQuery(outer.q);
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
      setVariant(variantId) {
        return activateVariant(variantId);
      },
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
          if (outer.engineType === 'harrison') outer.engine.selectArticle(slug);
          else outer.engine.setSelected(slug);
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
          ? (outer.engineType === 'harrison' ? outer.engine.getMetrics() : outer.engine.getDebugState())
          : null;
        return {
          variantId: outer.variantId,
          engine: outer.engineType,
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
        outer.switchToken += 1;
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
    handle.ready = activateVariant(initialVariant);
    return handle;
  }

  global.CBCMapSpace = {
    mount,
    mountSpace,
    VARIANTS: ALL_VARIANTS,
    SPACE_VARIANTS,
    SECTIONS,
    HISTORICAL_DATES,
    _stats: stats,
    _current: null,
  };
  global.CBCSpaceMap = {
    mountSpace,
    VARIANTS: SPACE_VARIANTS,
    SECTIONS,
    HISTORICAL_DATES,
  };
})(window);
