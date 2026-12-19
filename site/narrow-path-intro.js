(() => {
  "use strict";

  const genesis = window.NarrowGateGenesisIntro;
  if (!genesis?.ctx) return;

  const { canvas, ctx, intro, artwork, reducedMotion, tokens } = genesis;
  const { black, night, mist, amber, ivory, clear } = tokens;
  const scripture = intro.querySelector(".home-intro-narrow-scripture");
  const words = [];
  const clamp = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (from, to, time) => {
    const t = clamp((time - from) / (to - from));
    return t * t * (3 - 2 * t);
  };

  const writeStart = 0.38;
  const writeEnd = 10.95;
  const pathsStart = 0.18;
  const pathsFormed = 1.85;
  const walkersStart = 1.35;
  const alignStart = 8.45;
  const alignEnd = 10.95;
  const revealStart = 9.55;
  const fadeAt = 11.18;
  const finishAt = 12;
  const reducedHold = 3.4;
  const reducedFade = 4.55;
  const reducedFinish = 5.4;
  const forkDepth = 0.42;

  const pilgrims = {
    landscape: { x: 0.698, head: 0.652, feet: 0.812 },
    portrait: { x: 0.528, head: 0.575, feet: 0.692 },
  };

  let seed = 71314;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function grain(x, y, extra = {}) {
    return {
      x,
      y,
      size: random(),
      drift: random(),
      phase: random() * Math.PI * 2,
      ...extra,
    };
  }

  function fillEllipse(cx, cy, rx, ry, count, extra) {
    const grains = [];
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random());
      grains.push(grain(cx + Math.cos(angle) * rx * radius, cy + Math.sin(angle) * ry * radius, extra));
    }
    return grains;
  }

  function fillCapsule(x0, y0, x1, y1, radius, count, extra) {
    const grains = [];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    for (let i = 0; i < count; i++) {
      const along = random();
      const across = (random() * 2 - 1) * radius * (0.42 + 0.58 * random());
      grains.push(grain(x0 + dx * along + nx * across, y0 + dy * along + ny * across, extra));
    }
    return grains;
  }

  function buildSilhouette(detail) {
    const lead = detail === "lead";
    const n = lead ? 1 : 0.58;
    const robe = lead ? 1.16 : 1.04;
    return [
      ...fillEllipse(0.000, 0.070, 0.044 * robe, 0.054, Math.round(130 * n), { part: "head" }),
      ...fillCapsule(0.000, 0.118, 0.000, 0.170, 0.022, Math.round(42 * n), { part: "neck" }),
      ...fillEllipse(0.000, 0.196, 0.132 * robe, 0.032, Math.round(100 * n), { part: "shoulders" }),
      ...fillEllipse(0.000, 0.286, 0.112 * robe, 0.088, Math.round(140 * n), { part: "chest" }),
      ...fillCapsule(-0.012, 0.246, 0.008, 0.508, 0.096 * robe, Math.round(180 * n), { part: "torso" }),
      ...fillEllipse(0.000, 0.512, 0.124 * robe, 0.050, Math.round(86 * n), { part: "hem" }),
      ...fillCapsule(-0.122, 0.210, -0.170, 0.458, 0.024, Math.round(78 * n), { part: "armL", side: -1 }),
      ...fillCapsule(0.122, 0.210, 0.174, 0.452, 0.024, Math.round(78 * n), { part: "armR", side: 1 }),
      ...fillEllipse(-0.178, 0.470, 0.020, 0.026, Math.round(22 * n), { part: "handL", side: -1 }),
      ...fillEllipse(0.182, 0.464, 0.020, 0.026, Math.round(22 * n), { part: "handR", side: 1 }),
      ...fillCapsule(-0.044, 0.518, -0.056, 0.952, 0.028, Math.round(92 * n), { part: "legL", side: -1 }),
      ...fillCapsule(0.044, 0.518, 0.058, 0.952, 0.028, Math.round(92 * n), { part: "legR", side: 1 }),
      ...fillEllipse(-0.060, 0.978, 0.036, 0.016, Math.round(26 * n), { part: "footL", side: -1 }),
      ...fillEllipse(0.064, 0.978, 0.036, 0.016, Math.round(26 * n), { part: "footR", side: 1 }),
    ];
  }

  const leadCloud = buildSilhouette("lead");
  const crowdCloud = buildSilhouette("crowd");
  const ambient = Array.from({ length: 170 }, () => grain(random(), random()));
  const pathDust = Array.from({ length: 2400 }, (_, index) => {
    const lane = index < 520 ? "stem" : index < 1120 ? "narrow" : "broad";
    return {
      lane,
      depth: random(),
      spread: (random() ** 0.78) * (random() < 0.5 ? -1 : 1),
      size: random(),
      drift: random(),
      delay: random() * 0.9,
      originX: random(),
      originY: random(),
    };
  });

  function makeWalkers(lane, count, extras = {}) {
    return Array.from({ length: count }, (_, index) => ({
      lane,
      offset: (index + 0.18 + random() * 0.5) / count,
      speed: (extras.speed ?? 0.046) + random() * 0.016,
      spread: (random() - 0.5) * (extras.spread ?? 0.62),
      size: (extras.size ?? 0.86) + random() * 0.22,
      phase: random() * Math.PI * 2,
      cadence: 6.4 + random() * 1.8,
    }));
  }

  const stemWalkers = makeWalkers("stem", 10, { spread: 0.62, size: 0.96, speed: 0.040 });
  const broadWalkers = makeWalkers("broad", 36, { spread: 0.76, size: 0.82, speed: 0.050 });
  const narrowWalkers = makeWalkers("narrow", 3, { spread: 0.18, size: 0.92, speed: 0.042 });
  const leadWalker = {
    lane: "narrow",
    offset: 0.62,
    speed: 0.038,
    spread: 0.02,
    size: 1.16,
    phase: 0.4,
    cadence: 6.1,
    lead: true,
  };

  let width = 0;
  let height = 0;
  let landing = null;
  let pilgrim = null;
  let start = 0;
  let frame = 0;
  let timeout = 0;
  let written = 0;
  let playing = false;

  function wrapScripture() {
    if (!scripture || words.length) return;
    for (const verse of scripture.querySelectorAll(".home-intro-narrow-verse")) {
      const tokens = verse.textContent.trim().split(/\s+/);
      verse.textContent = "";
      tokens.forEach((token, index) => {
        const span = document.createElement("span");
        span.className = "home-intro-word";
        span.textContent = token;
        verse.append(span);
        if (index < tokens.length - 1) verse.append(" ");
        words.push(span);
      });
    }
  }

  function revealWords(time, instant, finishAtTime) {
    if (!words.length) return;
    const next = instant
      ? words.length
      : Math.round(clamp((time - writeStart) / (finishAtTime - writeStart)) * words.length);
    if (next === written && !instant) return;
    for (let i = 0; i < words.length; i++) {
      words[i].classList.toggle("is-written", i < next);
    }
    written = next;
  }

  function measurePilgrim(box) {
    const art = artwork.getBoundingClientRect();
    const variant = getComputedStyle(artwork).getPropertyValue("--hero-artwork").trim();
    const guide = pilgrims[variant] ?? pilgrims.landscape;
    const map = (x, y) => [art.left - box.left + x * art.width, art.top - box.top + y * art.height];
    const head = map(guide.x, guide.head);
    const feet = map(guide.x, guide.feet);
    return {
      x: feet[0],
      headY: head[1],
      feetY: feet[1],
      height: Math.max(28, feet[1] - head[1]),
    };
  }

  function sizeCanvas() {
    const box = canvas.getBoundingClientRect();
    width = box.width;
    height = box.height;
    if (!width || !height) return;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    ctx.setTransform(canvas.width / box.width, 0, 0, canvas.height / box.height, 0, 0);
    landing = genesis.measureLanding(box);
    pilgrim = measurePilgrim(box);
  }

  function glow(x, y, radiusX, radiusY, tint, opacity, core = 0) {
    if (opacity <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.max(1, radiusX), Math.max(1, radiusY));
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(core, tint);
    gradient.addColorStop(1, clear);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function paintGrain(item, time, x, y, pixel, opacity) {
    if (opacity <= 0) return;
    const shimmer = 0.82 + 0.18 * Math.sin(time * 3.1 + item.drift * 45);
    ctx.globalAlpha = clamp(opacity * shimmer * (0.38 + 0.62 * item.size));
    ctx.fillStyle = item.size > 0.55 ? ivory : item.size > 0.22 ? amber : mist;
    ctx.fillRect(x, y, pixel, pixel);
  }

  function bezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  }

  function camera(time, gentle) {
    const align = gentle ? 1 : ease(alignStart, alignEnd, time);
    const formed = gentle ? 1 : ease(pathsStart, pathsFormed, time);
    return { align, formed };
  }

  function point(pair) {
    return Array.isArray(pair) ? { x: pair[0], y: pair[1] } : pair;
  }

  function layout(cam) {
    const mobile = width < 720;
    const path = landing?.path ?? [];
    const door = landing ? point(landing.threshold) : { x: width * 0.78, y: height * 0.24 };
    const stair = path[1] ? point(path[1]) : { x: door.x, y: door.y + height * 0.08 };
    const midStair = path[2] ? point(path[2]) : { x: mix(door.x, width * 0.5, 0.45), y: mix(door.y, height * 0.86, 0.55) };
    const stairFoot = path[path.length - 1]
      ? { x: point(path[path.length - 1]).x, y: Math.min(height * 0.985, point(path[path.length - 1]).y) }
      : { x: width * 0.50, y: height * 0.98 };

    const introOrigin = { x: width * 0.50, y: height * (mobile ? 0.985 : 0.975) };
    const introFork = { x: width * (mobile ? 0.50 : 0.48), y: height * (mobile ? 0.62 : 0.56) };
    const introBroad = { x: width * (mobile ? 0.12 : 0.09), y: height * (mobile ? 0.34 : 0.30) };
    const introNarrow = { x: width * (mobile ? 0.76 : 0.80), y: height * (mobile ? 0.30 : 0.26) };

    const origin = {
      x: mix(introOrigin.x, stairFoot.x, cam.align),
      y: mix(introOrigin.y, stairFoot.y, cam.align),
    };
    const fork = {
      x: mix(introFork.x, midStair.x, cam.align),
      y: mix(introFork.y, midStair.y, cam.align),
    };
    const broadEnd = {
      x: mix(introBroad.x, width * 0.08, cam.align * 0.4),
      y: mix(introBroad.y, height * 0.36, cam.align * 0.3),
    };
    const narrowEnd = {
      x: mix(introNarrow.x, door.x, cam.align),
      y: mix(introNarrow.y, door.y, cam.align),
    };
    const narrowCtrlA = {
      x: mix(fork.x + width * 0.11, mix(fork.x, stair.x, 0.55), cam.align),
      y: mix(fork.y - height * 0.07, mix(fork.y, stair.y, 0.55), cam.align),
    };
    const narrowCtrlB = {
      x: mix(introNarrow.x - width * 0.05, mix(stair.x, door.x, 0.7), cam.align),
      y: mix(introNarrow.y + height * 0.09, mix(stair.y, door.y, 0.55), cam.align),
    };
    return {
      origin,
      fork,
      broadEnd,
      narrowEnd,
      door,
      stair,
      midStair,
      stairFoot,
      stem: [
        origin,
        { x: mix(origin.x, fork.x, 0.34), y: mix(origin.y, fork.y, 0.40) },
        { x: mix(origin.x, fork.x, 0.74), y: mix(origin.y, fork.y, 0.78) },
        fork,
      ],
      broad: [
        fork,
        { x: mix(fork.x, broadEnd.x, 0.30) - width * 0.035, y: mix(fork.y, broadEnd.y, 0.24) },
        { x: mix(fork.x, broadEnd.x, 0.70) - width * 0.015, y: mix(fork.y, broadEnd.y, 0.72) },
        broadEnd,
      ],
      narrow: [fork, narrowCtrlA, narrowCtrlB, narrowEnd],
    };
  }

  function curvePoint(curve, t) {
    return {
      x: bezier(curve[0].x, curve[1].x, curve[2].x, curve[3].x, t),
      y: bezier(curve[0].y, curve[1].y, curve[2].y, curve[3].y, t),
    };
  }

  function pathPoint(kind, depth, spread, cam) {
    const geo = layout(cam);
    const mobile = width < 720;
    let pointOnPath;
    let half;
    if (kind === "stem" || depth <= forkDepth) {
      const t = kind === "stem" ? clamp(depth / forkDepth) : depth / forkDepth;
      pointOnPath = curvePoint(geo.stem, t);
      half = mix(width * (mobile ? 0.18 : 0.155), width * (mobile ? 0.10 : 0.088), t);
    } else if (kind === "broad") {
      const t = (depth - forkDepth) / (1 - forkDepth);
      pointOnPath = curvePoint(geo.broad, t);
      half = mix(width * (mobile ? 0.125 : 0.112), width * (mobile ? 0.068 : 0.060), t);
    } else {
      const t = (depth - forkDepth) / (1 - forkDepth);
      pointOnPath = curvePoint(geo.narrow, t);
      half = mix(width * (mobile ? 0.032 : 0.026), width * (mobile ? 0.013 : 0.010), t);
    }
    return [pointOnPath.x + spread * half, pointOnPath.y, half];
  }

  function posePoint(item, phase, walking) {
    let x = item.x;
    let y = item.y;
    const swing = walking ? Math.sin(phase) : 0.18;
    if (item.part === "legL" || item.part === "footL") {
      const hipY = 0.518;
      const angle = swing * 0.46;
      const dx = x + 0.044;
      const dy = y - hipY;
      x = -0.044 + dx * Math.cos(angle) - dy * Math.sin(angle);
      y = hipY + dx * Math.sin(angle) + dy * Math.cos(angle);
      if (item.part === "footL") y -= Math.max(0, swing) * 0.018;
    } else if (item.part === "legR" || item.part === "footR") {
      const hipY = 0.518;
      const angle = -swing * 0.46;
      const dx = x - 0.044;
      const dy = y - hipY;
      x = 0.044 + dx * Math.cos(angle) - dy * Math.sin(angle);
      y = hipY + dx * Math.sin(angle) + dy * Math.cos(angle);
      if (item.part === "footR") y -= Math.max(0, -swing) * 0.018;
    } else if (item.part === "armL" || item.part === "handL") {
      const shoulderY = 0.210;
      const angle = -swing * 0.38;
      const dx = x + 0.122;
      const dy = y - shoulderY;
      x = -0.122 + dx * Math.cos(angle) - dy * Math.sin(angle);
      y = shoulderY + dx * Math.sin(angle) + dy * Math.cos(angle);
    } else if (item.part === "armR" || item.part === "handR") {
      const shoulderY = 0.210;
      const angle = swing * 0.38;
      const dx = x - 0.122;
      const dy = y - shoulderY;
      x = 0.122 + dx * Math.cos(angle) - dy * Math.sin(angle);
      y = shoulderY + dx * Math.sin(angle) + dy * Math.cos(angle);
    } else if (item.part === "torso" || item.part === "chest" || item.part === "hem" || item.part === "shoulders") {
      x += swing * 0.012;
    }
    const bob = walking ? Math.abs(Math.sin(phase)) * 0.014 : 0;
    return [x, y - bob];
  }

  function drawAtmosphere(time, cam) {
    glow(width * 0.5, height * 0.14, width * 0.78, height * 0.28, night, 0.50);
    const geo = layout(cam);
    glow(geo.narrowEnd.x, geo.narrowEnd.y, width * 0.16, height * 0.12, amber, 0.10 + cam.align * 0.16);
    for (const item of ambient) {
      const drift = reducedMotion.matches ? 0 : time;
      const x = ((item.x + drift * 0.008 * item.drift) % 1) * width;
      const y = item.y * height * 0.94;
      paintGrain(item, time, x, y, 0.8 + item.size * 1.5, 0.12 + item.size * 0.14);
    }
  }

  function drawPathLight(time, cam, opacity) {
    if (opacity <= 0) return;
    for (const kind of ["stem", "broad", "narrow"]) {
      const samples = kind === "broad" ? 26 : kind === "stem" ? 18 : 24;
      const startDepth = kind === "stem" ? 0 : forkDepth;
      const endDepth = kind === "stem" ? forkDepth : 1;
      for (let i = 0; i <= samples; i++) {
        const depth = mix(startDepth, endDepth, i / samples);
        const [x, y, half] = pathPoint(kind === "stem" ? "stem" : kind, depth, 0, cam);
        const strength = kind === "narrow" ? 0.32 : kind === "broad" ? 0.20 : 0.22;
        glow(x, y, half * (kind === "narrow" ? 3.1 : 2.5), half * 1.45, amber, opacity * strength);
        glow(x, y, half * 1.15, half * 0.72, ivory, opacity * (kind === "narrow" ? 0.14 : 0.08));
      }
    }
  }

  function drawPaths(time, cam) {
    const formed = cam.formed;
    const fade = 1 - ease(fadeAt - 0.15, finishAt, time);
    drawPathLight(time, cam, formed * fade);
    for (const item of pathDust) {
      const released = reducedMotion.matches ? 1 : ease(pathsStart + item.delay * 0.35, pathsStart + 0.55 + item.delay * 0.3, time);
      if (!released) continue;
      const gather = reducedMotion.matches ? 1 : ease(pathsStart + 0.2 + item.delay * 0.22, pathsFormed + item.delay * 0.1, time);
      const travel = reducedMotion.matches ? 0 : cam.align * (item.lane === "narrow" ? 0.16 : 0.03);
      const depth = item.lane === "stem"
        ? clamp(item.depth * forkDepth)
        : clamp(forkDepth + item.depth * (1 - forkDepth) * 0.98 + travel);
      const [pathX, pathY] = pathPoint(item.lane, depth, item.spread, cam);
      const originX = item.originX * width;
      const originY = mix(height * 0.42, height * 0.96, item.originY);
      const x = mix(originX, pathX, gather);
      const y = mix(originY, pathY, gather);
      const pixel = mix(2.0 + item.size * 1.8, (item.lane === "narrow" ? 1.45 : 1.2) + item.size * 1.7, gather);
      const laneOpacity = item.lane === "narrow" ? 0.96 : item.lane === "broad" ? 0.76 : 0.82;
      paintGrain(item, time, x, y, pixel, released * fade * laneOpacity * mix(0.22, 1, gather));
    }
    ctx.globalAlpha = 1;
  }

  function drawWalkerFigure(walker, time, cam, appear, fade, cloud) {
    const travel = reducedMotion.matches ? 0 : time * walker.speed;
    let depth = (walker.offset + travel) % 1;
    if (walker.lane === "stem") depth *= forkDepth;
    else depth = forkDepth + depth * (1 - forkDepth);
    if (walker.lead) {
      const arrive = reducedMotion.matches ? 0.94 : mix(0.62, 0.985, ease(alignStart, fadeAt, time));
      depth = mix(depth, arrive, ease(alignStart - 0.4, fadeAt, time));
    }
    let [x, y] = pathPoint(walker.lane, depth, walker.spread, cam);
    const mobile = width < 720;
    const near = walker.lead ? (mobile ? 72 : 102) : (mobile ? 32 : 44);
    const far = walker.lead ? (mobile ? 26 : 34) : (mobile ? 12 : 15);
    let scale = mix(near, far, depth ** 0.92) * walker.size;
    if (walker.lead && pilgrim) {
      const land = reducedMotion.matches ? 1 : ease(alignStart, fadeAt, time);
      x = mix(x, pilgrim.x, land);
      y = mix(y, pilgrim.feetY, land);
      scale = mix(scale, pilgrim.height, land);
    }
    const phase = walker.phase + time * walker.cadence;
    const walking = !reducedMotion.matches;
    glow(x, y + scale * 0.02, scale * 0.42, scale * 0.10, amber, appear * fade * 0.30);
    glow(x, y - scale * 0.48, scale * 0.38, scale * 0.62, amber, appear * fade * (walker.lead ? 0.20 : 0.12));
    const pixelBase = walker.lead ? 1.2 : 1.02;
    for (const item of cloud) {
      const [lx, ly] = posePoint(item, phase, walking);
      const hover = reducedMotion.matches ? 0.12 : 0.55;
      const sway = Math.sin(item.phase + time * (0.8 + item.drift)) * hover * (walker.lead ? 0.7 : 0.35);
      paintGrain(
        item,
        time,
        x + lx * scale * 0.58 + sway,
        y - (1 - ly) * scale,
        pixelBase + item.size * (walker.lead ? 1.6 : 1.2),
        appear * fade * (walker.lane === "narrow" || walker.lead ? 0.98 : 0.88),
      );
    }
  }

  function drawWalkers(time, cam) {
    if (!reducedMotion.matches && time < walkersStart) return;
    const appear = reducedMotion.matches ? 1 : ease(walkersStart, walkersStart + 0.7, time);
    const fade = 1 - ease(fadeAt, finishAt, time);
    const crowdFade = fade * (1 - cam.align * 0.12);
    for (const walker of stemWalkers) drawWalkerFigure(walker, time, cam, appear, crowdFade, crowdCloud);
    for (const walker of broadWalkers) drawWalkerFigure(walker, time, cam, appear, crowdFade, crowdCloud);
    for (const walker of narrowWalkers) drawWalkerFigure(walker, time, cam, appear, fade, crowdCloud);
    const leadFade = 1 - ease(fadeAt + 0.12, finishAt, time);
    drawWalkerFigure(leadWalker, time, cam, appear, leadFade, leadCloud);
    ctx.globalAlpha = 1;
  }

  function revealArtwork(time, gentle) {
    if (!landing) return;
    const startAt = gentle ? reducedHold : revealStart;
    const revealed = ease(startAt, fadeAt, time);
    if (!revealed) return;
    const { threshold: [x, base], lintel: [, top], doorWidth, doorHeight, pathWidth } = landing;
    const middle = (base + top) / 2;
    glow(x, middle, doorWidth * 2.8, doorHeight * 1.1, amber, revealed * 0.30);
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    glow(x, middle, doorWidth * mix(1.1, 3.2, revealed), doorHeight * mix(0.7, 1.55, revealed), black, revealed * 0.97, 0.42);
    if (pilgrim) {
      glow(pilgrim.x, (pilgrim.headY + pilgrim.feetY) / 2, pilgrim.height * 0.55, pilgrim.height * 0.72, black, revealed * 0.94, 0.38);
    }
    for (let step = 0; step <= 8; step++) {
      const depth = step / 8;
      const path = landing.path;
      const a = path[0];
      const b = path[Math.min(1, path.length - 1)];
      const c = path[Math.min(2, path.length - 1)];
      const px = mix(mix(a[0], b[0], depth), c[0], depth * 0.45);
      const py = mix(mix(a[1], b[1], depth), c[1], depth * 0.45);
      glow(px, py, doorWidth * 0.9 + depth * pathWidth * 0.72, doorHeight * 0.42, black, revealed * 0.82);
    }
    glow(width * 0.5, height * 0.58, width * mix(0.08, 0.28, revealed), height * mix(0.08, 0.22, revealed), black, revealed * 0.18);
    ctx.restore();
  }

  function draw(now) {
    if (!playing) return;
    const time = (now - start) / 1000;
    const gentle = reducedMotion.matches;
    const endAt = gentle ? reducedFinish : finishAt;
    const fadeStart = gentle ? reducedFade : fadeAt;
    if (time >= endAt) {
      genesis.finish();
      return;
    }
    if (time >= fadeStart && !intro.hasAttribute("data-ending")) {
      genesis.drawHomepageTrail();
      intro.setAttribute("data-ending", "");
    }

    revealWords(time, gentle, gentle ? 0.2 : writeEnd);
    const cam = camera(time, gentle);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    drawAtmosphere(time, cam);
    revealArtwork(time, gentle);
    drawPaths(time, cam);
    drawWalkers(time, cam);
    frame = requestAnimationFrame(draw);
  }

  function stop() {
    playing = false;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    frame = 0;
    timeout = 0;
    if (scripture) {
      scripture.hidden = true;
      scripture.classList.remove("is-settling");
      scripture.getAnimations().forEach(animation => animation.cancel());
    }
    written = 0;
    for (const word of words) word.classList.remove("is-written");
  }

  function play() {
    if (intro.open) return;
    wrapScripture();
    intro.dataset.intro = "narrow-path";
    intro.setAttribute("aria-label", "Matthew 7:13–14 opening animation");
    for (const caption of intro.querySelectorAll(".home-intro-caption")) caption.hidden = true;
    if (scripture) scripture.hidden = false;
    intro.showModal();
    genesis.hideTrail();
    genesis.resize();
    sizeCanvas();
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    start = performance.now();
    playing = true;
    written = 0;
    revealWords(0, reducedMotion.matches, writeEnd);
    const duration = reducedMotion.matches ? reducedFinish : finishAt;
    timeout = setTimeout(() => genesis.finish(), (duration + 0.3) * 1000);
    frame = requestAnimationFrame(draw);
  }

  function resize() {
    if (!playing) return;
    genesis.resize();
    sizeCanvas();
  }

  wrapScripture();
  window.NarrowGateNarrowPathIntro = { play, stop, resize };
})();
