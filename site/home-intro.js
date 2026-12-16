(() => {
  "use strict";

  const root = document.documentElement;
  const intro = document.getElementById("homeIntro");
  const launch = document.getElementById("playHomeIntro");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  if (typeof intro?.showModal !== "function" || !launch) {
    root.removeAttribute("data-intro-pending");
    return;
  }

  const canvas = intro.querySelector("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    root.removeAttribute("data-intro-pending");
    return;
  }

  const styles = getComputedStyle(root);
  const token = name => styles.getPropertyValue(name).trim();
  const black = token("--bg-hero");
  const night = token("--intro-night");
  const water = token("--intro-water");
  const mist = token("--intro-mist");
  const amber = token("--intro-amber");
  const ivory = token("--intro-light");
  const clear = token("--intro-clear");
  const captionCues = [
    { from: 0.35, until: 2.25 },
    { from: 2.25, until: 4.35 },
    { from: 4.35, until: 6.75 },
  ];
  const captions = [...intro.querySelectorAll(".home-intro-caption")];
  const fadeAt = 9.55;
  const finishAt = 10.4;
  const clamp = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (from, to, time) => {
    const t = clamp((time - from) / (to - from));
    return t * t * (3 - 2 * t);
  };

  let seed = 141;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const sky = Array.from({ length: 270 }, () => ({
    x: random(), y: random(), size: random(), phase: random() * Math.PI * 2,
  }));
  const dust = Array.from({ length: 840 }, () => ({
    origin: random() - 0.5,
    spread: random() - 0.5,
    depth: random(),
    drift: random(),
    size: random(),
    delay: random() * 0.85,
  }));

  let width, height, span, center, horizon, ground;
  let start, frame, timeout, returnFocus;
  let currentCaption = -1;

  function resize() {
    if (!intro.open) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    span = Math.min(width, height * 1.3);
    center = width / 2;
    horizon = height * 0.49;
    ground = ctx.createLinearGradient(0, horizon, 0, height);
    ground.addColorStop(0, water);
    ground.addColorStop(0.45, night);
    ground.addColorStop(1, black);
  }

  function glow(x, y, radiusX, radiusY, tint, opacity) {
    if (opacity <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radiusX, radiusY);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, tint);
    gradient.addColorStop(1, clear);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function creation(time) {
    const deep = ease(0.45, 2.35, time);
    const firstLight = ease(4.15, 5.25, time);
    const dissolve = 1 - ease(5.65, 7.2, time);
    const rim = ease(0.3, 1.25, time) * (1 - ease(1.65, 2.65, time));
    const sourceY = height * 0.38;

    glow(center, horizon, width * 0.64, height * 0.48, water, (0.22 + 0.35 * deep) * dissolve * ease(0.3, 1.4, time));
    glow(center, horizon * 0.9, span * 0.4, height * 0.38, night, 0.72 * rim);
    if (rim > 0) {
      ctx.globalAlpha = rim;
      ctx.fillStyle = black;
      ctx.beginPath();
      ctx.arc(center, horizon + span * 0.19, span * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = mist;
      ctx.globalAlpha = rim * 0.42;
      ctx.beginPath();
      ctx.arc(center, horizon + span * 0.19, span * 0.28, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
    }

    const surface = (deep * 0.72 + rim * 0.16) * dissolve;
    ctx.globalAlpha = surface;
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, width, height - horizon);
    ctx.lineWidth = 1;
    for (let row = 1; row <= 38; row++) {
      const depth = (row / 38) ** 1.8;
      const y = horizon + depth * height * 0.55;
      const swell = 1 + depth * height * 0.036;
      ctx.globalAlpha = surface * (0.12 + (Math.sin(row * 7.3) + 1) * 0.13);
      ctx.strokeStyle = row % 4 === 0 ? mist : water;
      ctx.beginPath();
      for (let step = 0; step <= 32; step++) {
        const x = width * step / 32;
        const wave = Math.sin(step * 0.52 + row * 0.75 + time * 1.7) +
          0.38 * Math.sin(step * 1.24 - row * 0.38 - time * 1.1);
        ctx.lineTo(x, y + wave * swell);
      }
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    const breath = deep * (1 - firstLight) * dissolve;
    glow(center + Math.sin(time * 1.3) * width * 0.18, horizon - height * 0.024,
      width * 0.55, height * 0.054, mist, breath * 0.27);

    if (!firstLight) return;
    const light = firstLight * dissolve;
    glow(center, sourceY, span * 0.79, height * 0.48, amber, light * 0.57);
    glow(center, sourceY, span * 0.49, height * 0.075, ivory, light * 0.78);
    glow(center, sourceY, span * 0.083, span * 0.073, ivory, light * 0.95);
    glow(center, horizon + height * 0.12, span * 0.15, height * 0.26, amber, light * 0.52);
    ctx.fillStyle = ivory;
    for (let row = 0; row < 24; row++) {
      const depth = (row / 24) ** 1.45;
      const ripple = Math.sin(row * 7.1 + time * 5);
      const reflectionWidth = span * (0.018 + depth * 0.14) * (0.55 + 0.44 * Math.abs(ripple));
      ctx.globalAlpha = light * (1 - depth) * (0.1 + Math.abs(ripple) * 0.45);
      ctx.fillRect(center - reflectionWidth / 2 + ripple * depth * span * 0.032,
        horizon + height * depth * 0.45, reflectionWidth, 1 + depth);
    }
    ctx.globalAlpha = 1;
  }

  function pathX(depth) {
    return center + Math.sin(depth * 5.7) * span * 0.31 * depth;
  }

  function pathY(depth) {
    return horizon + height * 0.63 * depth ** 1.65;
  }

  function stars(time) {
    const skyIn = ease(5.85, 8.55, time);
    if (!skyIn) return;
    glow(center, horizon, width * 0.7, height * 0.63, night, skyIn * 0.72);
    for (const star of sky) {
      const flicker = 0.77 + 0.23 * Math.sin(star.phase + time * 2.1);
      const size = 0.7 + star.size * star.size * 1.8;
      ctx.globalAlpha = skyIn * flicker * (0.18 + star.size * 0.66);
      ctx.fillStyle = star.size > 0.88 ? ivory : mist;
      ctx.fillRect(star.x * width, star.y * height * 0.92, size, size);
    }

    const trail = ease(7.05, 8.55, time);
    ctx.strokeStyle = amber;
    for (let thread = 0; thread < 5; thread++) {
      ctx.globalAlpha = trail * (0.085 - thread * 0.012);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let row = 0; row <= 48; row++) {
        const depth = row / 48;
        ctx.lineTo(pathX(depth) + (thread - 2) * span * 0.071 * depth, pathY(depth));
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function particles(time) {
    for (const grain of dust) {
      const released = ease(5.25 + grain.delay, 6.16 + grain.delay, time);
      if (!released) continue;

      const gather = ease(6.15 + grain.delay, 7.85 + grain.delay * 0.55, time);
      const drift = released * (0.32 + grain.drift);
      const dustX = center + grain.origin * span * (0.42 + 1.12 * drift);
      const dustY = height * (0.39 + grain.depth * 0.27 + grain.spread * drift * 0.72);
      const travel = Math.max(0, time - 7.85) * (0.035 + grain.drift * 0.067);
      const depth = (grain.depth + travel) % 1;
      const starX = pathX(depth) + grain.spread * span * (0.026 + 0.52 * depth ** 1.4);
      const starY = pathY(depth) + grain.origin * height * 0.064 * depth;
      const pixel = mix(2.6 + grain.size * grain.size * 4.1, 0.9 + grain.size * 2.8 * depth, gather);
      const shimmer = 0.82 + 0.18 * Math.sin(time * 3.1 + grain.drift * 45);
      const x = mix(dustX, starX, gather);
      const y = mix(dustY, starY, gather);
      ctx.globalAlpha = released * shimmer * (0.32 + 0.68 * grain.size);
      ctx.fillStyle = grain.size > 0.55 ? ivory : grain.size > 0.22 ? amber : mist;
      const snap = 2 - gather;
      ctx.fillRect(Math.round(x / snap) * snap, Math.round(y / snap) * snap, pixel, pixel);
    }
    ctx.globalAlpha = 1;
  }

  function arch(y, halfWidth, tall) {
    ctx.beginPath();
    ctx.moveTo(center - halfWidth, y);
    ctx.lineTo(center - halfWidth, y - tall * 0.58);
    ctx.quadraticCurveTo(center - halfWidth, y - tall * 0.85, center, y - tall);
    ctx.quadraticCurveTo(center + halfWidth, y - tall * 0.85, center + halfWidth, y - tall * 0.58);
    ctx.lineTo(center + halfWidth, y);
  }

  function gate(time) {
    const revealed = ease(7.15, 8.8, time);
    if (!revealed) return;
    const approach = ease(8.45, finishAt, time);
    const tall = Math.min(height * 0.32, span * 0.34) * mix(0.53, 1.2, approach);
    const base = horizon + tall * 0.12;
    const opening = tall * 0.117;
    glow(center, base - tall * 0.45, tall * 1.9, tall * 1.35, amber, revealed * (0.24 + 0.39 * approach));
    glow(center, base + tall * 0.04, tall * 1.34, tall * 0.22, ivory, revealed * 0.46);

    ctx.strokeStyle = ivory;
    for (let echo = 3; echo >= 0; echo--) {
      ctx.globalAlpha = revealed * (0.48 - echo * 0.12);
      ctx.lineWidth = 1;
      arch(base, opening * (1.8 + echo * 0.5), tall * (1.07 + echo * 0.04));
      ctx.stroke();
    }

    const threshold = ctx.createLinearGradient(0, base - tall, 0, base);
    threshold.addColorStop(0, ivory);
    threshold.addColorStop(0.77, amber);
    threshold.addColorStop(1, ivory);
    ctx.globalAlpha = revealed;
    ctx.fillStyle = threshold;
    ctx.lineWidth = 1.4;
    arch(base, opening, tall);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
    glow(center, base - tall * 0.12, opening * 3.1, tall * 0.83, ivory, revealed * (0.39 + approach * 0.16));
  }

  function finish(focusContent = false) {
    if (!intro.open) return;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    intro.close();
    intro.removeAttribute("data-ending");
    updateCaptions(0);
    if (returnFocus) {
      returnFocus.focus({ preventScroll: true });
      returnFocus = null;
    } else if (focusContent) {
      document.getElementById("main").focus({ preventScroll: true });
    }
  }

  function updateCaptions(time) {
    const next = captionCues.findIndex(cue => time >= cue.from && time < cue.until);
    if (next === currentCaption) return;
    if (currentCaption !== -1) captions[currentCaption].hidden = true;
    if (next !== -1) captions[next].hidden = false;
    currentCaption = next;
  }

  function draw(now) {
    const time = (now - start) / 1000;
    if (time >= finishAt) {
      finish();
      return;
    }
    if (time >= fadeAt && !reducedMotion.matches) intro.setAttribute("data-ending", "");

    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    if (time >= 0.3 && time < 7.2) creation(time);
    if (time >= 5.85) stars(time);
    if (time >= 5.25) particles(time);
    if (time >= 7.15) gate(time);
    updateCaptions(time);
    frame = requestAnimationFrame(draw);
  }

  function play(initiator = null) {
    if (intro.open) return;
    returnFocus = initiator;
    intro.showModal();
    resize();
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    start = performance.now();
    timeout = setTimeout(() => finish(), (finishAt + 0.3) * 1000);
    frame = requestAnimationFrame(draw);
  }

  launch.addEventListener("click", () => play(launch));
  launch.hidden = false;
  if (root.hasAttribute("data-intro-pending") && !reducedMotion.matches) play();
  root.removeAttribute("data-intro-pending");
  intro.querySelector("button").addEventListener("click", () => finish(true));
  intro.addEventListener("cancel", event => {
    event.preventDefault();
    finish(true);
  });
  window.addEventListener("resize", resize);
  window.addEventListener("pagehide", () => finish());
  reducedMotion.addEventListener("change", event => {
    if (event.matches) finish();
  });
})();
