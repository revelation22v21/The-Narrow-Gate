(() => {
  "use strict";

  const genesis = window.NarrowGateGenesisIntro;
  if (!genesis?.ctx) return;

  const { canvas, ctx, intro, reducedMotion, tokens } = genesis;
  const { black, night, mist, amber, ivory, clear } = tokens;
  const scripture = intro.querySelector(".home-intro-narrow-scripture");
  const words = [];
  const clamp = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (from, to, time) => {
    const t = clamp((time - from) / (to - from));
    return t * t * (3 - 2 * t);
  };

  const writeStart = 0.42;
  const writeEnd = 6.35;
  const zoomStart = 6.55;
  const zoomEnd = 8.85;
  const pathsStart = 8.35;
  const pathsEnd = 11.15;
  const followStart = 11.35;
  const doorAt = 13.15;
  const fadeAt = 14.35;
  const finishAt = 15.25;
  const reducedHold = 3.4;
  const reducedFade = 4.2;
  const reducedFinish = 5.05;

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

  function fillBox(x0, y0, x1, y1, count, extra) {
    const grains = [];
    for (let i = 0; i < count; i++) {
      grains.push(grain(mix(x0, x1, random()), mix(y0, y1, random()), extra));
    }
    return grains;
  }

  // Standing man from behind, slightly over the right shoulder.
  const figure = [
    ...fillEllipse(0.02, 0.11, 0.13, 0.12, 420, { part: "head" }),
    ...fillBox(-0.05, 0.20, 0.08, 0.27, 70, { part: "neck" }),
    ...fillEllipse(0.04, 0.33, 0.34, 0.09, 380, { part: "shoulders" }),
    ...fillEllipse(-0.30, 0.50, 0.08, 0.22, 180, { part: "arm" }),
    ...fillEllipse(0.36, 0.48, 0.09, 0.23, 210, { part: "arm" }),
    ...fillBox(-0.18, 0.36, 0.24, 0.68, 460, { part: "torso" }),
    ...fillBox(-0.16, 0.66, -0.02, 0.97, 200, { part: "leg" }),
    ...fillBox(0.06, 0.66, 0.22, 0.97, 200, { part: "leg" }),
    ...fillBox(-0.18, 0.95, -0.01, 1.00, 50, { part: "foot" }),
    ...fillBox(0.05, 0.95, 0.24, 1.00, 50, { part: "foot" }),
  ];

  const ambient = Array.from({ length: 180 }, () => grain(random(), random()));
  const pathDust = Array.from({ length: 1680 }, (_, index) => ({
    lane: index < 620 ? "narrow" : "broad",
    depth: random(),
    spread: random() * 2 - 1,
    size: random(),
    drift: random(),
    delay: random() * 0.85,
    originX: random(),
    originY: random(),
  }));

  let width = 0;
  let height = 0;
  let landing = null;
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

  function revealWords(time, instant) {
    if (!words.length) return;
    const next = instant
      ? words.length
      : Math.round(ease(writeStart, writeEnd, time) * words.length);
    if (next === written && !instant) return;
    for (let i = 0; i < words.length; i++) {
      words[i].classList.toggle("is-written", i < next);
    }
    written = next;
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
  }

  function glow(x, y, radiusX, radiusY, tint, opacity, core = 0) {
    if (opacity <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radiusX, radiusY);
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

  function camera(time, gentle) {
    const zoomOut = gentle ? 1 : ease(zoomStart, zoomEnd, time);
    const follow = gentle ? 0 : ease(followStart, doorAt, time);
    const closeHeight = width < 560
      ? Math.max(height * 1.02, width * 1.92)
      : Math.min(height * 1.28, width * 1.18);
    const farHeight = Math.min(height * 0.38, width * 0.58);
    const figureHeight = mix(closeHeight, farHeight, zoomOut) * mix(1, 0.78, follow);
    const figureX = mix(width * 0.38, width * (width < 560 ? 0.34 : 0.40), zoomOut);
    const closeTop = width < 560 ? height * 0.38 : height * 0.28;
    const figureTop = mix(closeTop, height * 0.56, zoomOut) - follow * height * 0.05;
    return { zoomOut, follow, figureHeight, figureX, figureTop };
  }

  function projectFigure(cam, item) {
    const overShoulder = 1 + cam.zoomOut * 0.0;
    const x = cam.figureX + item.x * cam.figureHeight * 0.52 * overShoulder;
    const y = cam.figureTop + item.y * cam.figureHeight;
    return [x, y];
  }

  function pathGeometry(cam) {
    const feetY = cam.figureTop + cam.figureHeight * 0.98;
    const horizonY = height * mix(0.36, 0.32, cam.follow);
    const doorX = landing ? landing.threshold[0] : width * 0.68;
    const doorY = landing ? landing.threshold[1] : horizonY;
    return { feetY, horizonY, doorX, doorY };
  }

  function pathPoint(kind, depth, spread, cam) {
    const feetY = Math.min(height * 0.94, cam.figureTop + cam.figureHeight * 1.02);
    const horizonY = height * mix(0.38, 0.33, cam.follow);
    const y = mix(feetY, horizonY, depth ** 0.92);
    const doorX = landing ? landing.threshold[0] : width * 0.68;
    if (kind === "narrow") {
      const startX = cam.figureX + cam.figureHeight * 0.16;
      const x = mix(startX, doorX, depth);
      const half = mix(Math.max(10, width * 0.022), Math.max(3, width * 0.006), depth);
      return [x + spread * half, y, half];
    }
    const startX = cam.figureX - cam.figureHeight * 0.20;
    const endX = width * mix(0.14, 0.10, cam.follow);
    const x = mix(startX, endX, depth);
    const half = mix(width * 0.22, width * 0.08, depth);
    return [x + spread * half, y, half];
  }

  function drawAtmosphere(time, cam) {
    glow(width * 0.5, height * 0.16, width * 0.72, height * 0.26, night, 0.5);
    glow(cam.figureX, cam.figureTop + cam.figureHeight * 0.38, cam.figureHeight * 0.42, cam.figureHeight * 0.55, amber, 0.16);
    glow(width * 0.5, height * 0.94, width * 0.72, height * 0.2, night, 0.38);
    for (const item of ambient) {
      const drift = reducedMotion.matches ? 0 : time;
      const x = ((item.x + drift * 0.008 * item.drift) % 1) * width;
      const y = item.y * height * 0.92;
      paintGrain(item, time, x, y, 0.8 + item.size * 1.5, 0.14 + item.size * 0.16);
    }
  }

  function drawFigure(time, cam) {
    const appear = ease(0.16, 0.8, time);
    if (!appear) return;
    const fade = 1 - ease(doorAt, fadeAt, time);
    const closeBoost = mix(1.15, 0.72, cam.zoomOut);
    for (const item of figure) {
      const [x, y] = projectFigure(cam, item);
      if (y < (width < 560 ? height * 0.36 : height * 0.24) && cam.zoomOut < 0.35) continue;
      const hover = reducedMotion.matches ? 0.28 : 1;
      const sway = Math.sin(item.phase + time * (0.7 + item.drift)) * hover * mix(1.6, 0.9, cam.zoomOut);
      const lift = Math.cos(item.phase * 1.3 + time * 0.9) * hover * 0.7;
      const pixel = (1.7 + item.size * 2.4) * closeBoost;
      paintGrain(item, time, x + sway, y + lift, pixel, appear * fade * (0.62 + item.size * 0.38));
    }
    ctx.globalAlpha = 1;
  }

  function drawPaths(time, cam) {
    if (!reducedMotion.matches && time < pathsStart) return;
    const fade = 1 - ease(doorAt + 0.2, fadeAt, time);
    for (const item of pathDust) {
      const released = reducedMotion.matches ? 1 : ease(pathsStart + item.delay * 0.4, pathsStart + 0.65 + item.delay * 0.35, time);
      if (!released) continue;
      const gather = reducedMotion.matches ? 1 : ease(pathsStart + 0.28 + item.delay * 0.25, pathsEnd + item.delay * 0.12, time);
      const travel = cam.follow * (item.lane === "narrow" ? 0.62 : 0.12);
      const depth = clamp(item.depth * 0.94 + travel);
      const [pathX, pathY] = pathPoint(item.lane, depth, item.spread, cam);
      const originX = item.originX * width;
      const originY = mix(height * 0.46, Math.min(height * 0.94, cam.figureTop + cam.figureHeight), item.originY);
      const x = mix(originX, pathX, gather);
      const y = mix(originY, pathY, gather);
      const nearBoost = item.lane === "narrow" ? 1.15 : 1;
      const pixel = mix(2.4 + item.size * 2.2, ((item.lane === "narrow" ? 1.7 : 1.25) + item.size * 2.1) * mix(nearBoost, 0.7, depth), gather);
      const laneOpacity = item.lane === "narrow" ? 0.98 : 0.74;
      paintGrain(item, time, x, y, pixel, released * fade * laneOpacity * mix(0.28, 1, gather));
    }
    ctx.globalAlpha = 1;
  }

  function drawDoor(time) {
    if (!landing) return;
    const revealed = ease(doorAt - 0.35, doorAt + 0.7, time);
    if (!revealed) return;
    const { threshold: [x, base], lintel: [, top], doorWidth, doorHeight } = landing;
    const middle = (base + top) / 2;
    glow(x, middle, doorWidth * 2.7, doorHeight * 1.03, amber, revealed * 0.28);
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    glow(x, middle, doorWidth * 2.2, doorHeight * 0.98, black, revealed, 0.58);
    ctx.restore();

    const doorReveal = ease(doorAt + 0.35, fadeAt, time);
    const pathReveal = ease(doorAt + 0.55, fadeAt + 0.1, time);
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    glow(x, middle, doorWidth * mix(0.7, 3.4, doorReveal),
      doorHeight * mix(0.55, 1.48, doorReveal), black, doorReveal * 0.96);
    for (let step = 0; step <= 5; step++) {
      const depth = step / 5;
      const path = landing.path;
      const a = path[0];
      const b = path[Math.min(1, path.length - 1)];
      const c = path[Math.min(2, path.length - 1)];
      const px = mix(mix(a[0], b[0], depth), c[0], depth * 0.35);
      const py = mix(mix(a[1], b[1], depth), c[1], depth * 0.35);
      glow(px, py, doorWidth * 0.8 + depth * landing.pathWidth * 0.85,
        doorHeight * 0.47, black, pathReveal * 0.62);
    }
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

    revealWords(time, gentle);
    const cam = camera(time, gentle);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    drawAtmosphere(time, cam);
    if (gentle || time >= pathsStart) drawPaths(time, cam);
    drawFigure(time, cam);
    if (!gentle && time >= doorAt - 0.35) drawDoor(time);
    if (gentle && time >= reducedHold) drawDoor(time);
    if ((!gentle && time >= doorAt - 0.2) || (gentle && time >= reducedHold)) {
      // Keep the narrow path readable as the doorway opens.
      drawPaths(Math.max(time, pathsEnd), cam);
    }
    frame = requestAnimationFrame(draw);
  }

  function stop() {
    playing = false;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    frame = 0;
    timeout = 0;
    if (scripture) scripture.hidden = true;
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
    revealWords(0, reducedMotion.matches);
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
