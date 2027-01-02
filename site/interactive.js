(function () {
  "use strict";

  const studies = window.INTERACTIVE_STUDIES || [];
  const menuEl = document.getElementById("studyMenu");
  const citationEl = document.getElementById("studyCitation");
  const versesEl = document.getElementById("studyVerses");
  const kjvLink = document.getElementById("studyKjvLink");
  const pieceListEl = document.getElementById("pieceList");
  const panelEl = document.getElementById("piecePanel");
  const canvas = document.getElementById("armorCanvas");
  const fallbackEl = document.getElementById("studyFallback");
  const fallbackImg = document.getElementById("reliefFallback");
  const resetBtn = document.getElementById("resetView");
  const viewport = document.getElementById("studyViewport");
  const stage = document.getElementById("reliefStage");

  if (!studies.length || !menuEl) return;

  let currentStudy = studies[0];
  let selectedId = null;
  let sceneApi = null;

  function kjvUrl(reference) {
    return "https://www.biblegateway.com/passage/?search=" + encodeURIComponent(reference) + "&version=KJV";
  }

  function pieceCitation(study, piece) {
    if (piece.citation) return piece.citation;
    const chapterRef = String(study.bookChapter || study.reference || "").replace(/:\d+(?:[-–]\d+)?\s*$/, "");
    const verses = String(piece.verses || "").trim();
    if (!chapterRef || !verses) return (study.citation || "KJV");
    return chapterRef + ":" + verses + " (KJV)";
  }

  function renderMenu() {
    menuEl.replaceChildren();
    studies.forEach(function (study) {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "study-menu-btn";
      btn.textContent = study.menuLabel;
      btn.setAttribute("aria-current", study.id === currentStudy.id ? "true" : "false");
      btn.addEventListener("click", function () {
        currentStudy = study;
        selectedId = null;
        renderStudy();
      });
      li.appendChild(btn);
      menuEl.appendChild(li);
    });
  }

  function renderPassage(study) {
    citationEl.textContent = study.citation;
    versesEl.replaceChildren();
    study.passage.forEach(function (verse) {
      const li = document.createElement("li");
      li.className = "verse-item";
      const num = document.createElement("span");
      num.className = "verse-num";
      num.setAttribute("aria-hidden", "true");
      num.textContent = String(verse.n);
      const p = document.createElement("p");
      p.className = "verse-text";
      const hidden = document.createElement("span");
      hidden.className = "visually-hidden";
      hidden.textContent = "Verse " + verse.n + ". ";
      p.appendChild(hidden);
      p.appendChild(document.createTextNode(verse.text));
      li.appendChild(num);
      li.appendChild(p);
      versesEl.appendChild(li);
    });
    kjvLink.href = kjvUrl(study.reference);
  }

  function renderPieceList(study) {
    pieceListEl.replaceChildren();
    study.pieces.forEach(function (piece) {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "piece-btn";
      btn.dataset.piece = piece.id;
      btn.setAttribute("aria-pressed", piece.id === selectedId ? "true" : "false");
      btn.textContent = piece.shortName;
      btn.addEventListener("click", function () {
        selectPiece(piece.id, true);
      });
      li.appendChild(btn);
      pieceListEl.appendChild(li);
    });
  }

  function renderPanel(piece) {
    panelEl.replaceChildren();
    if (!piece) {
      const empty = document.createElement("p");
      empty.className = "piece-panel-empty";
      empty.textContent = "Select a piece of the armour, or praying always in the Spirit, to read the verse and its context.";
      panelEl.appendChild(empty);
      return;
    }

    const kicker = document.createElement("p");
    kicker.className = "piece-kicker";
    kicker.textContent = pieceCitation(currentStudy, piece);
    const title = document.createElement("h2");
    title.className = "piece-title";
    title.textContent = piece.calloutTitle || piece.name;
    const verse = document.createElement("blockquote");
    verse.className = "piece-verse";
    verse.textContent = piece.kjv;
    const greek = document.createElement("p");
    greek.className = "piece-greek";
    greek.lang = "grc";
    greek.textContent = piece.greek;
    const translit = document.createElement("p");
    translit.className = "piece-translit";
    translit.textContent = piece.transliteration;
    const gloss = document.createElement("p");
    gloss.className = "piece-gloss";
    gloss.textContent = piece.gloss;
    const context = document.createElement("div");
    context.className = "piece-context";
    piece.context.forEach(function (para) {
      const p = document.createElement("p");
      p.textContent = para;
      context.appendChild(p);
    });
    const xrefs = document.createElement("ul");
    xrefs.className = "piece-xrefs";
    piece.xrefs.forEach(function (xref) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.className = "piece-xref-ref";
      a.href = kjvUrl(xref.ref);
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = xref.ref + " (KJV)";
      const text = document.createElement("p");
      text.className = "piece-verse";
      text.textContent = xref.text;
      li.appendChild(a);
      li.appendChild(text);
      xrefs.appendChild(li);
    });
    const close = document.createElement("button");
    close.type = "button";
    close.className = "study-tool piece-close";
    close.textContent = "Close";
    close.addEventListener("click", function () {
      clearSelection();
    });

    panelEl.appendChild(kicker);
    panelEl.appendChild(title);
    panelEl.appendChild(verse);
    panelEl.appendChild(greek);
    panelEl.appendChild(translit);
    panelEl.appendChild(gloss);
    panelEl.appendChild(context);
    panelEl.appendChild(xrefs);
    panelEl.appendChild(close);
  }

  function selectPiece(id, focusView) {
    selectedId = id;
    const piece = currentStudy.pieces.find(function (item) { return item.id === id; }) || null;
    renderPieceList(currentStudy);
    renderPanel(piece);
    if (sceneApi) sceneApi.select(id, focusView);
    if (piece && window.matchMedia("(max-width: 56rem)").matches) {
      panelEl.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "nearest"
      });
    }
  }

  function clearSelection() {
    selectedId = null;
    renderPieceList(currentStudy);
    renderPanel(null);
    if (sceneApi) sceneApi.select(null, false);
  }

  function renderStudy() {
    renderMenu();
    renderPassage(currentStudy);
    renderPieceList(currentStudy);
    renderPanel(null);
    if (sceneApi) sceneApi.select(null, false);
  }

  function token(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function webglAvailable() {
    try {
      const probe = document.createElement("canvas");
      return !!(probe.getContext("webgl") || probe.getContext("experimental-webgl"));
    } catch (err) {
      return false;
    }
  }

  function showFallback() {
    canvas.hidden = true;
    if (fallbackImg) fallbackImg.hidden = false;
    fallbackEl.hidden = false;
    const loadingEl = document.getElementById("studyLoading");
    if (loadingEl) loadingEl.hidden = true;
  }

  const CALLOUT_ICONS = {
    helmet: '<svg class="armor-callout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 13c0-5 3-8 7-8s7 3 7 8"/><path d="M4 13h16v2H4z"/><path d="M8 15v3M16 15v3"/><path d="M12 5V3"/></svg>',
    breastplate: '<svg class="armor-callout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M7 4h10l2 4v8c0 3-3 5-7 5s-7-2-7-5V8z"/><path d="M9 9h6M9 12h6"/></svg>',
    girdle: '<svg class="armor-callout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="9" width="18" height="6" rx="1"/><rect x="10" y="8" width="4" height="8"/></svg>',
    shield: '<svg class="armor-callout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v8M9 11h6"/></svg>',
    sword: '<svg class="armor-callout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M14 4l6 6-9 9-3-1-1-3z"/><path d="M5 19l3-3"/></svg>',
    feet: '<svg class="armor-callout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 4v8c0 2-1 3-1 5v3h8v-4c0-2 1-3 1-6V4"/><path d="M7 20h10"/></svg>',
    prayer: '<svg class="armor-callout-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 11c0-3 1-6 2-7 1 2 1 5 1 7"/><path d="M16 11c0-3-1-6-2-7-1 2-1 5-1 7"/><path d="M7 12c0 4 2 7 5 8 3-1 5-4 5-8"/></svg>'
  };

  function rgbFromToken(name) {
    const raw = token(name);
    if (raw.charAt(0) === "#" && raw.length === 7) {
      const n = parseInt(raw.slice(1), 16);
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
    const m = raw.match(/(\d+(?:\.\d+)?)/g);
    if (m && m.length >= 3) return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
    return [0.89, 0.77, 0.54];
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.decoding = "async";
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  function sceneSrc() {
    const wide = Math.max(stage.clientWidth, 1) * Math.min(window.devicePixelRatio || 1, 2);
    if (wide > 1700) return "/assets/interactive/armor-scene-2560.webp";
    if (wide > 1000) return "/assets/interactive/armor-scene-1600.webp";
    return "/assets/interactive/armor-scene-960.webp";
  }

  const VERT = [
    "attribute vec2 aPos;",
    "varying vec2 vUv;",
    "void main() {",
    "  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);",
    "  gl_Position = vec4(aPos, 0.0, 1.0);",
    "}"
  ].join("\n");

  const FRAG = [
    "precision highp float;",
    "varying vec2 vUv;",
    "uniform sampler2D uColor;",
    "uniform sampler2D uDepth;",
    "uniform sampler2D uParallaxDepth;",
    "uniform vec2 uPointer;",
    "uniform vec2 uFocus;",
    "uniform float uFocusAmt;",
    "uniform float uTime;",
    "uniform float uMotion;",
    "uniform vec3 uGold;",
    "uniform vec3 uLight;",
    "vec2 mirrorUv(vec2 uv) {",
    "  vec2 m = abs(uv);",
    "  m = mod(m, 2.0);",
    "  return mix(m, 2.0 - m, step(vec2(1.0), m));",
    "}",
    "float reliefDepth(vec2 uv) {",
    "  float d = texture2D(uDepth, mirrorUv(uv)).r;",
    "  float raised = smoothstep(0.10, 0.42, d);",
    "  return d * raised;",
    "}",
    "float parallaxDepth(vec2 uv) {",
    "  return texture2D(uParallaxDepth, mirrorUv(uv)).r;",
    "}",
    "void main() {",
    "  vec2 uv = vUv;",
    "  float zoom = mix(1.0, 1.16, uFocusAmt);",
    "  uv = uFocus + (uv - uFocus) / zoom;",
    "  float depth = reliefDepth(uv);",
    "  float pdepth = parallaxDepth(uv);",
    "  float parallaxScale = 0.022 / (zoom * mix(1.0, 1.8, uFocusAmt));",
    "  vec2 shift = uPointer * pdepth * parallaxScale;",
    "  shift = clamp(shift, vec2(-0.010), vec2(0.010));",
    "  vec2 sampleUv = mirrorUv(uv - shift);",
    "  vec3 color = texture2D(uColor, sampleUv).rgb;",
    "  float px = 1.5 / 1280.0;",
    "  float dx = parallaxDepth(uv + vec2(px, 0.0)) - parallaxDepth(uv - vec2(px, 0.0));",
    "  float dy = parallaxDepth(uv + vec2(0.0, px)) - parallaxDepth(uv - vec2(0.0, px));",
    "  vec3 n = normalize(vec3(-dx * 16.0, -dy * 16.0, 1.0));",
    "  float sweep = uTime * 0.22 * uMotion;",
    "  vec3 lightDir = normalize(vec3(sin(sweep) * 0.55 + uPointer.x * 0.35, 0.42 + uPointer.y * 0.2, 0.82));",
    "  vec3 viewDir = vec3(0.0, 0.0, 1.0);",
    "  vec3 halfDir = normalize(lightDir + viewDir);",
    "  float spec = pow(max(dot(n, halfDir), 0.0), 36.0);",
    "  float metal = smoothstep(0.28, 0.72, depth);",
    "  float shade = 0.86 + 0.22 * max(dot(n, lightDir), 0.0);",
    "  color *= shade;",
    "  float specAmt = mix(1.0, 0.22, uFocusAmt);",
    "  color += uGold * spec * metal * 0.58 * specAmt;",
    "  color += uLight * spec * metal * 0.16 * specAmt;",
    "  float dist = distance(vUv, uFocus);",
    "  float glow = exp(-dist * dist / 0.018) * uFocusAmt;",
    "  color = mix(color, color * 0.70, uFocusAmt * (1.0 - glow));",
    "  color += uGold * glow * 0.34;",
    "  gl_FragColor = vec4(color, 1.0);",
    "}"
  ].join("\n");

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || "shader");
    }
    return shader;
  }

  function smoothstep(edge0, edge1, value) {
    const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function blurDepth(src, w, h, radius) {
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const span = radius * 2 + 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = Math.max(0, Math.min(w - 1, x + dx));
          sum += src[y * w + xx];
        }
        tmp[y * w + x] = sum / span;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          const yy = Math.max(0, Math.min(h - 1, y + dy));
          sum += tmp[yy * w + x];
        }
        out[y * w + x] = sum / span;
      }
    }
    return out;
  }

  function buildParallaxDepth(pixels, w, h) {
    const raw = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) raw[i] = pixels[i * 4] / 255;
    const dilated = new Float32Array(w * h);
    const radius = 6;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let peak = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          const yy = Math.max(0, Math.min(h - 1, y + dy));
          for (let dx = -radius; dx <= radius; dx++) {
            const xx = Math.max(0, Math.min(w - 1, x + dx));
            peak = Math.max(peak, raw[yy * w + xx]);
          }
        }
        dilated[y * w + x] = peak;
      }
    }
    const blurred = blurDepth(blurDepth(dilated, w, h, 10), w, h, 10);
    const values = new Float32Array(w * h);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const raised = smoothstep(0.10, 0.42, blurred[i]);
      const depth = blurred[i] * raised;
      values[i] = depth;
      const byte = Math.round(depth * 255);
      image.data[i * 4] = byte;
      image.data[i * 4 + 1] = byte;
      image.data[i * 4 + 2] = byte;
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return { values: values, canvas: canvas };
  }

  function makeTexture(gl, image) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return tex;
  }

  async function startScene() {
    const calloutRoot = document.getElementById("armorCallouts");
    const leaderSvg = document.getElementById("armorLeaders");
    const hotspotRoot = document.getElementById("armorHotspots");
    const callouts = {};
    const leaders = {};
    const hotspots = {};

    currentStudy.pieces.forEach(function (piece) {
      const side = (piece.callout && piece.callout.side) || "left";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "armor-callout";
      btn.dataset.piece = piece.id;
      btn.dataset.side = side;
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-label", (piece.calloutTitle || piece.shortName) + ", " + (piece.refPill || ""));
      btn.innerHTML = (CALLOUT_ICONS[piece.id] || "") +
        '<span class="armor-callout-name"></span>' +
        '<span class="armor-callout-ref"></span>';
      btn.querySelector(".armor-callout-name").textContent = piece.calloutTitle || piece.shortName;
      btn.querySelector(".armor-callout-ref").textContent = piece.refPill || "";
      btn.style.setProperty("--callout-y", ((piece.callout && piece.callout.y) || 50) + "%");
      btn.addEventListener("click", function (event) {
        event.stopPropagation();
        selectPiece(piece.id, true);
      });
      calloutRoot.appendChild(btn);
      callouts[piece.id] = btn;

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("class", "armor-leader");
      leaderSvg.appendChild(line);
      leaders[piece.id] = line;

      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "armor-hotspot";
      dot.dataset.piece = piece.id;
      dot.setAttribute("aria-label", piece.calloutTitle || piece.shortName);
      dot.style.setProperty("--hotspot-x", ((piece.hotspot && piece.hotspot.x) || 50) + "%");
      dot.style.setProperty("--hotspot-y", ((piece.hotspot && piece.hotspot.y) || 50) + "%");
      dot.addEventListener("click", function (event) {
        event.stopPropagation();
        selectPiece(piece.id, true);
      });
      hotspotRoot.appendChild(dot);
      hotspots[piece.id] = dot;
    });

    const pointer = { x: 0, y: 0, tx: 0, ty: 0, active: false, idleAt: 0 };
    const focus = { x: 0.5, y: 0.5, amt: 0, goal: 0 };
    let depthPixels = null;
    let parallaxDepth = null;
    let depthSize = { w: 1, h: 1 };
    let gl = null;
    let program = null;
    let uniforms = {};
    let colorTex = null;
    let depthTex = null;
    let parallaxTex = null;
    const PARALLAX = 0.022;
    const PARALLAX_CLAMP = 0.010;
    const ZOOM_AMOUNT = 0.16;
    const ZOOM_PARALLAX_DAMP = 1.8;
    let startTime = performance.now();
    let raf = 0;

    function pieceById(id) {
      return currentStudy.pieces.find(function (item) { return item.id === id; }) || null;
    }

    function sampleParallaxDepth(u, v) {
      if (!parallaxDepth) return 0.6;
      const x = Math.max(0, Math.min(depthSize.w - 1, u * (depthSize.w - 1)));
      const y = Math.max(0, Math.min(depthSize.h - 1, v * (depthSize.h - 1)));
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const x1 = Math.min(depthSize.w - 1, x0 + 1);
      const y1 = Math.min(depthSize.h - 1, y0 + 1);
      const tx = x - x0;
      const ty = y - y0;
      const d00 = parallaxDepth[y0 * depthSize.w + x0];
      const d10 = parallaxDepth[y0 * depthSize.w + x1];
      const d01 = parallaxDepth[y1 * depthSize.w + x0];
      const d11 = parallaxDepth[y1 * depthSize.w + x1];
      const top = d00 + (d10 - d00) * tx;
      const bot = d01 + (d11 - d01) * tx;
      return top + (bot - top) * ty;
    }

    function layoutLeaders() {
      const rect = stage.getBoundingClientRect();
      leaderSvg.setAttribute("viewBox", "0 0 " + rect.width + " " + rect.height);
      currentStudy.pieces.forEach(function (piece) {
        const btn = callouts[piece.id];
        const dot = hotspots[piece.id];
        const line = leaders[piece.id];
        const b = btn.getBoundingClientRect();
        const d = dot.getBoundingClientRect();
        const side = btn.dataset.side;
        const x1 = (side === "left" ? b.right : b.left) - rect.left;
        const y1 = b.top + b.height / 2 - rect.top;
        const x2 = d.left + d.width / 2 - rect.left;
        const y2 = d.top + d.height / 2 - rect.top;
        line.setAttribute("x1", String(x1));
        line.setAttribute("y1", String(y1));
        line.setAttribute("x2", String(x2));
        line.setAttribute("y2", String(y2));
        const selected = selectedId === piece.id;
        line.style.setProperty("--leader-opacity", !selectedId || selected ? "0.9" : "0.28");
        btn.setAttribute("aria-pressed", selected ? "true" : "false");
        dot.setAttribute("aria-pressed", selected ? "true" : "false");
      });
    }

    function clampShift(value) {
      return Math.max(-PARALLAX_CLAMP, Math.min(PARALLAX_CLAMP, value));
    }

    function placeHotspots() {
      const zoom = 1 + ZOOM_AMOUNT * focus.amt;
      currentStudy.pieces.forEach(function (piece) {
        const spot = piece.hotspot || { x: 50, y: 50 };
        const px = spot.x / 100;
        const py = spot.y / 100;
        let ux = px;
        let uy = py;
        const parallaxScale = PARALLAX / (zoom * (1 + ZOOM_PARALLAX_DAMP * focus.amt));
        for (let i = 0; i < 3; i++) {
          const depth = sampleParallaxDepth(ux, uy);
          const shiftX = clampShift(pointer.x * depth * parallaxScale);
          const shiftY = clampShift(pointer.y * depth * parallaxScale);
          ux = px + shiftX;
          uy = py + shiftY;
        }
        const x = focus.x + (ux - focus.x) * zoom;
        const y = focus.y + (uy - focus.y) * zoom;
        hotspots[piece.id].style.setProperty("--hotspot-x", (x * 100) + "%");
        hotspots[piece.id].style.setProperty("--hotspot-y", (y * 100) + "%");
      });
    }

    function resize() {
      if (!gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(stage.clientWidth * dpr));
      const h = Math.max(1, Math.round(stage.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      layoutLeaders();
    }

    function draw(now) {
      if (!gl) return;
      const motion = prefersReducedMotion() ? 0 : 1;
      const t = (now - startTime) / 1000;
      if (!pointer.active && motion && now - pointer.idleAt > 1400) {
        pointer.tx = Math.sin(t * 0.35) * 0.28;
        pointer.ty = Math.cos(t * 0.27) * 0.16;
      }
      const ease = motion ? 0.08 : 1;
      pointer.x += (pointer.tx - pointer.x) * ease;
      pointer.y += (pointer.ty - pointer.y) * ease;
      focus.amt += (focus.goal - focus.amt) * (motion ? 0.08 : 1);
      placeHotspots();
      layoutLeaders();
      if (motion) {
        stage.style.setProperty("--relief-tilt-x", (pointer.y * -1.6).toFixed(3) + "deg");
        stage.style.setProperty("--relief-tilt-y", (pointer.x * 1.8).toFixed(3) + "deg");
      } else {
        stage.style.setProperty("--relief-tilt-x", "0deg");
        stage.style.setProperty("--relief-tilt-y", "0deg");
      }

      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, colorTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, parallaxTex);
      gl.uniform2f(uniforms.pointer, pointer.x, pointer.y);
      gl.uniform2f(uniforms.focus, focus.x, focus.y);
      gl.uniform1f(uniforms.focusAmt, focus.amt);
      gl.uniform1f(uniforms.time, t);
      gl.uniform1f(uniforms.motion, motion);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (motion || focus.amt > 0.01 || Math.abs(pointer.tx - pointer.x) > 0.002) {
        raf = requestAnimationFrame(draw);
      } else {
        raf = 0;
      }
    }

    function requestDraw() {
      if (!raf) raf = requestAnimationFrame(draw);
    }

    function setPointerFromEvent(event) {
      const rect = stage.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      pointer.tx = Math.max(-1, Math.min(1, x));
      pointer.ty = Math.max(-1, Math.min(1, y));
      pointer.active = true;
      pointer.idleAt = performance.now();
      requestDraw();
    }

    sceneApi = {
      select: function (id, focusView) {
        const piece = pieceById(id);
        if (piece && piece.hotspot && focusView) {
          focus.x = piece.hotspot.x / 100;
          focus.y = piece.hotspot.y / 100;
          focus.goal = 1;
        } else {
          focus.goal = 0;
          focus.x = 0.5;
          focus.y = 0.5;
        }
        layoutLeaders();
        requestDraw();
      }
    };

    if (!webglAvailable()) {
      showFallback();
      layoutLeaders();
      window.addEventListener("resize", layoutLeaders);
      return;
    }

    try {
      gl = canvas.getContext("webgl", { antialias: true, alpha: false });
      if (!gl) throw new Error("webgl");
      const vs = compile(gl, gl.VERTEX_SHADER, VERT);
      const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("link");
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uniforms = {
        pointer: gl.getUniformLocation(program, "uPointer"),
        focus: gl.getUniformLocation(program, "uFocus"),
        focusAmt: gl.getUniformLocation(program, "uFocusAmt"),
        time: gl.getUniformLocation(program, "uTime"),
        motion: gl.getUniformLocation(program, "uMotion"),
        gold: gl.getUniformLocation(program, "uGold"),
        light: gl.getUniformLocation(program, "uLight")
      };
      gl.useProgram(program);
      gl.uniform1i(gl.getUniformLocation(program, "uColor"), 0);
      gl.uniform1i(gl.getUniformLocation(program, "uDepth"), 1);
      gl.uniform1i(gl.getUniformLocation(program, "uParallaxDepth"), 2);
      const gold = rgbFromToken("--relief-spec");
      const light = rgbFromToken("--scene-key");
      gl.uniform3f(uniforms.gold, gold[0], gold[1], gold[2]);
      gl.uniform3f(uniforms.light, light[0], light[1], light[2]);

      const colorImg = await loadImage(sceneSrc());
      const depthImg = await loadImage("/assets/interactive/armor-scene-depth.webp");
      colorTex = makeTexture(gl, colorImg);
      depthTex = makeTexture(gl, depthImg);
      const depthCanvas = document.createElement("canvas");
      depthCanvas.width = depthImg.naturalWidth;
      depthCanvas.height = depthImg.naturalHeight;
      const depthCtx = depthCanvas.getContext("2d");
      depthCtx.drawImage(depthImg, 0, 0);
      depthPixels = depthCtx.getImageData(0, 0, depthCanvas.width, depthCanvas.height).data;
      depthSize = { w: depthCanvas.width, h: depthCanvas.height };
      const prepared = buildParallaxDepth(depthPixels, depthSize.w, depthSize.h);
      parallaxDepth = prepared.values;
      parallaxTex = makeTexture(gl, prepared.canvas);
      canvas.hidden = false;
      canvas.setAttribute("data-ready", "true");
      if (fallbackImg) fallbackImg.hidden = true;
      const loadingEl = document.getElementById("studyLoading");
      if (loadingEl) loadingEl.hidden = true;
    } catch (err) {
      showFallback();
      layoutLeaders();
      window.addEventListener("resize", layoutLeaders);
      return;
    }

    pointer.idleAt = performance.now();
    resize();
    requestDraw();

    stage.addEventListener("pointermove", setPointerFromEvent);
    stage.addEventListener("pointerleave", function () {
      pointer.active = false;
      pointer.idleAt = performance.now();
      pointer.tx = 0;
      pointer.ty = 0;
      requestDraw();
    });
    window.addEventListener("resize", function () {
      resize();
      requestDraw();
    });
    window.addEventListener("deviceorientation", function (event) {
      if (prefersReducedMotion() || event.gamma == null || event.beta == null) return;
      pointer.tx = Math.max(-1, Math.min(1, event.gamma / 18));
      pointer.ty = Math.max(-1, Math.min(1, (event.beta - 45) / 18));
      pointer.active = true;
      pointer.idleAt = performance.now();
      requestDraw();
    });

    const themeObserver = new MutationObserver(function () {
      if (!gl) return;
      const gold = rgbFromToken("--relief-spec");
      const light = rgbFromToken("--scene-key");
      gl.useProgram(program);
      gl.uniform3f(uniforms.gold, gold[0], gold[1], gold[2]);
      gl.uniform3f(uniforms.light, light[0], light[1], light[2]);
      requestDraw();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  renderStudy();
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      clearSelection();
    });
  }
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && selectedId) {
      event.preventDefault();
      clearSelection();
    }
  });
  startScene();
})();
