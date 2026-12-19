(() => {
  "use strict";

  const genesis = window.NarrowGateGenesisIntro;
  if (!genesis?.ctx) return;

  const { canvas, ctx, intro, artwork, reducedMotion, tokens } = genesis;
  const { black, night, mist, amber, ivory, clear } = tokens;
  const scripture = intro.querySelector(".home-intro-narrow-scripture");
  const homepageVerse = document.querySelector(".hero > .hero-verse");
  const words = [];
  const clamp = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (from, to, time) => {
    const t = clamp((time - from) / (to - from));
    return t * t * (3 - 2 * t);
  };

  const writeStart = 0.45;
  const zoomStart = 6.35;
  const zoomEnd = 8.55;
  const pathsStart = 8.15;
  const pathsEnd = 10.7;
  const walkStart = 10.9;
  const revealStart = 12.55;
  const writeEnd = 13.55;
  const arriveAt = 13.7;
  const settleStart = 13.55;
  const fadeAt = 15.15;
  const finishAt = 16.05;
  const reducedHold = 3.6;
  const reducedSettle = 0.35;
  const reducedFade = 4.7;
  const reducedFinish = 5.55;

  // Cloaked figure measured in the landscape hero. The portrait hero has no
  // painted figure, so the particle man lands on the stair approach to the gate.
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

  function fillBox(x0, y0, x1, y1, count, extra) {
    const grains = [];
    for (let i = 0; i < count; i++) {
      grains.push(grain(mix(x0, x1, random()), mix(y0, y1, random()), extra));
    }
    return grains;
  }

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

  const miniFigure = [
    ...fillEllipse(0.00, 0.12, 0.20, 0.14, 34),
    ...fillEllipse(0.00, 0.30, 0.28, 0.10, 22),
    ...fillBox(-0.18, 0.28, 0.18, 0.64, 40),
    ...fillBox(-0.22, 0.34, -0.12, 0.62, 10),
    ...fillBox(0.12, 0.34, 0.22, 0.62, 10),
    ...fillBox(-0.16, 0.62, -0.02, 1.00, 14),
    ...fillBox(0.02, 0.62, 0.16, 1.00, 14),
  ];

  const ambient = Array.from({ length: 180 }, () => grain(random(), random()));
  const pathDust = Array.from({ length: 1500 }, (_, index) => ({
    lane: index < 520 ? "narrow" : "broad",
    depth: random(),
    spread: random() * 2 - 1,
    size: random(),
    drift: random(),
    delay: random() * 0.85,
    originX: random(),
    originY: random(),
  }));
  const broadWalkers = Array.from({ length: 22 }, (_, index) => ({
    lane: "broad",
    offset: index / 22,
    speed: 0.028 + random() * 0.018,
    spread: (random() - 0.5) * 0.72,
    size: 0.72 + random() * 0.28,
    phase: random() * Math.PI * 2,
  }));
  const narrowWalkers = Array.from({ length: 3 }, (_, index) => ({
    lane: "narrow",
    offset: 0.18 + index * 0.22,
    speed: 0.034 + random() * 0.012,
    spread: (random() - 0.5) * 0.28,
    size: 0.78 + random() * 0.18,
    phase: random() * Math.PI * 2,
  }));

  let width = 0;
  let height = 0;
  let landing = null;
  let pilgrim = null;
  let start = 0;
  let frame = 0;
  let timeout = 0;
  let written = 0;
  let playing = false;
  let scriptureFlight = null;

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

  function camera(time, gentle) {
    const zoomOut = gentle ? 1 : ease(zoomStart, zoomEnd, time);
    const walk = gentle ? 1 : ease(walkStart, arriveAt, time);
    const closeHeight = width < 560
      ? Math.max(height * 0.92, width * 1.78)
      : Math.min(height * 1.18, width * 1.08);
    const farHeight = Math.min(height * 0.36, width * 0.54);
    const standingHeight = mix(closeHeight, farHeight, zoomOut);
    const figureHeight = mix(standingHeight, pilgrim?.height ?? standingHeight, walk);
    const figureX = mix(
      mix(width * 0.38, width * (width < 560 ? 0.34 : 0.40), zoomOut),
      pilgrim?.x ?? width * 0.5,
      walk,
    );
    const closeTop = width < 560 ? height * 0.50 : height * 0.34;
    const standingTop = mix(closeTop, height * (width < 560 ? 0.66 : 0.58), zoomOut);
    const figureTop = mix(standingTop, pilgrim?.headY ?? standingTop, walk);
    const rise = gentle ? 1 : ease(settleStart, fadeAt, time);
    return { zoomOut, walk, rise, figureHeight, figureX, figureTop };
  }

  function projectFigure(cam, item) {
    const bob = cam.walk > 0 && cam.walk < 1 ? Math.sin(cam.walk * Math.PI * 10) * cam.figureHeight * 0.012 : 0;
    return [
      cam.figureX + item.x * cam.figureHeight * 0.52,
      cam.figureTop + item.y * cam.figureHeight + bob,
    ];
  }

  function pathPoint(kind, depth, spread, cam) {
    const feetY = Math.min(height * 0.94, cam.figureTop + cam.figureHeight * 1.02);
    const doorX = landing ? landing.threshold[0] : width * 0.68;
    const doorY = landing ? landing.threshold[1] : height * 0.36;
    const align = cam.rise;
    if (kind === "narrow") {
      const startX = mix(cam.figureX, landing ? landing.path[landing.path.length - 1][0] : cam.figureX, align * 0.35);
      const startY = mix(feetY, landing ? landing.path[landing.path.length - 1][1] : feetY, align);
      const endX = mix(doorX, doorX, align);
      const introHorizon = height * (width < 560 ? 0.62 : 0.60);
      const endY = mix(introHorizon, doorY, align);
      const x = mix(startX, endX, depth);
      const y = mix(startY, endY, depth ** 0.92);
      const half = mix(Math.max(9, width * 0.018), Math.max(3, width * 0.005), depth);
      return [x + spread * half, y, half];
    }
    const startX = cam.figureX - cam.figureHeight * 0.22;
    const endX = width * 0.12;
    const horizonY = mix(height * (width < 560 ? 0.64 : 0.62), height * 0.40, align);
    const x = mix(startX, endX, depth);
    const y = mix(feetY, horizonY, depth ** 0.9);
    const half = mix(width * 0.23, width * 0.09, depth);
    return [x + spread * half, y, half];
  }

  function drawAtmosphere(time, cam) {
    glow(width * 0.5, height * 0.16, width * 0.72, height * 0.26, night, 0.46);
    glow(cam.figureX, cam.figureTop + cam.figureHeight * 0.38, cam.figureHeight * 0.42, cam.figureHeight * 0.55, amber, 0.16);
    for (const item of ambient) {
      const drift = reducedMotion.matches ? 0 : time;
      const x = ((item.x + drift * 0.008 * item.drift) % 1) * width;
      const y = item.y * height * 0.92;
      paintGrain(item, time, x, y, 0.8 + item.size * 1.5, 0.14 + item.size * 0.16);
    }
  }

  function drawPathLight(time, cam, opacity) {
    if (opacity <= 0) return;
    for (const kind of ["broad", "narrow"]) {
      const samples = kind === "broad" ? 28 : 22;
      for (let i = 0; i <= samples; i++) {
        const depth = i / samples;
        const [x, y, half] = pathPoint(kind, depth, 0, cam);
        const strength = kind === "narrow" ? 0.34 : 0.22;
        glow(x, y, half * (kind === "broad" ? 2.4 : 2.8), half * 1.35, amber, opacity * strength);
        glow(x, y, half * 1.1, half * 0.7, ivory, opacity * (kind === "narrow" ? 0.16 : 0.08));
      }
    }
  }

  function drawFigure(time, cam) {
    const appear = ease(0.16, 0.8, time);
    if (!appear) return;
    const fade = 1 - ease(arriveAt + 0.25, fadeAt, time);
    const closeBoost = mix(1.15, 0.78, cam.zoomOut) * mix(1, 0.72, cam.walk);
    for (const item of figure) {
      const [x, y] = projectFigure(cam, item);
      if (y < (width < 560 ? height * 0.46 : height * 0.30) && cam.zoomOut < 0.35) continue;
      const hover = reducedMotion.matches ? 0.22 : 1;
      const sway = Math.sin(item.phase + time * (0.7 + item.drift)) * hover * mix(1.5, 0.6, cam.walk);
      const lift = Math.cos(item.phase * 1.3 + time * 0.9) * hover * 0.6;
      const pixel = (1.7 + item.size * 2.4) * closeBoost;
      paintGrain(item, time, x + sway, y + lift, pixel, appear * fade * (0.62 + item.size * 0.38));
    }
    ctx.globalAlpha = 1;
  }

  function drawPaths(time, cam) {
    if (!reducedMotion.matches && time < pathsStart) return;
    const formed = reducedMotion.matches ? 1 : ease(pathsStart, pathsEnd, time);
    const fade = 1 - ease(arriveAt, fadeAt, time);
    drawPathLight(time, cam, formed * fade);
    for (const item of pathDust) {
      const released = reducedMotion.matches ? 1 : ease(pathsStart + item.delay * 0.4, pathsStart + 0.65 + item.delay * 0.35, time);
      if (!released) continue;
      const gather = reducedMotion.matches ? 1 : ease(pathsStart + 0.28 + item.delay * 0.25, pathsEnd + item.delay * 0.12, time);
      const travel = cam.walk * (item.lane === "narrow" ? 0.55 : 0.08);
      const depth = clamp(item.depth * 0.94 + travel);
      const [pathX, pathY] = pathPoint(item.lane, depth, item.spread, cam);
      const originX = item.originX * width;
      const originY = mix(height * 0.48, Math.min(height * 0.94, cam.figureTop + cam.figureHeight), item.originY);
      const x = mix(originX, pathX, gather);
      const y = mix(originY, pathY, gather);
      const pixel = mix(2.2 + item.size * 2.0, (item.lane === "narrow" ? 1.6 : 1.2) + item.size * 1.9, gather);
      const laneOpacity = item.lane === "narrow" ? 0.96 : 0.78;
      paintGrain(item, time, x, y, pixel, released * fade * laneOpacity * mix(0.28, 1, gather));
    }
    ctx.globalAlpha = 1;
  }

  function drawWalkers(time, cam) {
    if (!reducedMotion.matches && time < pathsEnd - 0.4) return;
    const appear = reducedMotion.matches ? 1 : ease(pathsEnd - 0.4, pathsEnd + 0.5, time);
    const fade = 1 - ease(arriveAt, fadeAt, time);
    const walkers = [...broadWalkers, ...narrowWalkers];
    for (const walker of walkers) {
      const travel = reducedMotion.matches ? 0 : time * walker.speed;
      const depth = (walker.offset + travel) % 1;
      const [x, y] = pathPoint(walker.lane, depth, walker.spread, cam);
      const scale = mix(width < 560 ? 26 : 34, width < 560 ? 13 : 17, depth) * walker.size;
      const bob = reducedMotion.matches ? 0 : Math.sin(time * 7 + walker.phase) * 1.4;
      glow(x, y - scale * 0.45, scale * 0.55, scale * 0.85, amber, appear * fade * 0.22);
      for (const item of miniFigure) {
        paintGrain(
          item,
          time,
          x + item.x * scale * 0.62,
          y - (1 - item.y) * scale + bob,
          1.25 + item.size * 1.5,
          appear * fade * (walker.lane === "narrow" ? 0.98 : 0.88),
        );
      }
    }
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
    glow(x, middle, doorWidth * mix(1.1, 3.6, revealed), doorHeight * mix(0.7, 1.7, revealed), black, revealed * 0.97, 0.42);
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
      glow(px, py, doorWidth * 0.9 + depth * pathWidth * 0.95, doorHeight * 0.52, black, revealed * 0.78);
    }
    glow(width * 0.5, height * 0.55, width * mix(0.2, 0.85, revealed), height * mix(0.2, 0.8, revealed), black, revealed * 0.55);
    ctx.restore();
  }

  function settleScripture(time, gentle) {
    if (!scripture || !homepageVerse) return;
    const startAt = gentle ? reducedSettle : settleStart;
    if (time < startAt) return;
    if (!scriptureFlight) {
      scripture.classList.add("is-settling");
      const from = scripture.getBoundingClientRect();
      const landingVerse = scripture.querySelectorAll(".home-intro-narrow-verse")[1] || scripture;
      const fromVerse = landingVerse.getBoundingClientRect();
      const target = (homepageVerse.querySelector("p") || homepageVerse).getBoundingClientRect();
      const introSize = parseFloat(getComputedStyle(landingVerse).fontSize) || 1;
      const homeSize = parseFloat(getComputedStyle(homepageVerse.querySelector("p") || homepageVerse).fontSize) || introSize;
      const scale = Math.min(1, Math.max(0.58, homeSize / introSize));
      const originX = from.left + from.width / 2;
      const originY = from.top + from.height / 2;
      const scaledX = originX + ((fromVerse.left + fromVerse.width / 2) - originX) * scale;
      const scaledY = originY + ((fromVerse.top + fromVerse.height / 2) - originY) * scale;
      const dx = (target.left + target.width / 2) - scaledX;
      const dy = (target.top + target.height / 2) - scaledY;
      scriptureFlight = scripture.animate([
        { transform: "translate(0px, 0px) scale(1)" },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
      ], { duration: (gentle ? reducedFade - reducedSettle : fadeAt - settleStart) * 1000, fill: "both", easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      scriptureFlight.pause();
    }
    const duration = (gentle ? reducedFade - reducedSettle : fadeAt - settleStart) * 1000;
    scriptureFlight.currentTime = Math.max(0, Math.min(duration, (time - startAt) * 1000));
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
    if (gentle || time >= pathsStart) drawPaths(time, cam);
    if (gentle || time >= pathsEnd - 0.4) drawWalkers(time, cam);
    revealArtwork(time, gentle);
    drawFigure(time, cam);
    settleScripture(time, gentle);
    frame = requestAnimationFrame(draw);
  }

  function stop() {
    playing = false;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    frame = 0;
    timeout = 0;
    scriptureFlight?.cancel();
    scriptureFlight = null;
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
    scriptureFlight?.cancel();
    scriptureFlight = null;
  }

  wrapScripture();
  window.NarrowGateNarrowPathIntro = { play, stop, resize };
})();
