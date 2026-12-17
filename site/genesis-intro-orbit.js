(() => {
  "use strict";

  const root = document.documentElement;
  const intro = document.getElementById("homeIntro");
  const launch = document.getElementById("playHomeIntro");
  const artwork = document.querySelector(".hero-art");
  const homepageVerse = document.querySelector(".hero > .hero-verse");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  if (typeof intro?.showModal !== "function" || !launch || !artwork) {
    root.removeAttribute("data-intro-pending");
    return;
  }

  const canvas = intro.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const mistBuffer = document.createElement("canvas");
  const mistCtx = mistBuffer.getContext("2d");
  const trail = document.querySelector(".hero-stair-particles");
  const trailCtx = trail?.getContext("2d");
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
  const darkSea = { src: "/assets/genesis-intro-deep.jpg", image: null, readyAt: null };
  const spiritMist = { src: "/assets/genesis-spirit-mist.png", image: null, readyAt: null };
  const dawnSea = { src: "/assets/genesis-dawn-sunrise.jpg", image: null, readyAt: null };
  const seaHorizon = 0.455;
  const readingHold = 2.7;
  const captionCues = [
    { from: 0.35, until: 2.25 },
    { from: 2.25, until: 4.35 + readingHold },
    { from: 4.35 + readingHold, until: 6.75 + readingHold },
  ];
  const captions = [...intro.querySelectorAll(".home-intro-caption")];
  // Door corners and stair centerlines measured in the uncropped hero images.
  const landmarks = {
    landscape: {
      door: [[0.743, 0.311], [0.827, 0.281], [0.826, 0.696], [0.743, 0.707]],
      steps: [[0.748, 0.758], [0.662, 0.872], [0.512, 1.025]],
      pathWidth: 0.24,
    },
    portrait: {
      door: [[0.475, 0.369], [0.585, 0.366], [0.589, 0.522], [0.476, 0.525]],
      steps: [[0.626, 0.657], [0.495, 0.852], [0.344, 1.03]],
      pathWidth: 0.52,
    },
  };
  const settleAt = 9.55;
  const trailOpacity = 0.62;
  const fadeAt = settleAt + readingHold;
  const finishAt = 10.4 + readingHold;
  const matthewAt = 7.25 + readingHold;
  const matthewFlightDuration = (fadeAt - matthewAt) * 1000;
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

  let width, height, span, center, landing;
  let start, frame, timeout, returnFocus;
  let floatingVerse;
  let matthewFlights = [];
  let currentCaption = -1;
  let spiritOrbit;
  let trailLanding;
  let trailFrame = 0;
  let lastTrailFrame = 0;
  let trailTime = 0;
  let trailInView = true;

  function sizeCanvas(surface, context, box) {
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    surface.width = Math.round(box.width * scale);
    surface.height = Math.round(box.height * scale);
    context.setTransform(surface.width / box.width, 0, 0, surface.height / box.height, 0, 0);
  }

  function measureLanding(box) {
    const art = artwork.getBoundingClientRect();
    const variant = getComputedStyle(artwork).getPropertyValue("--hero-artwork").trim();
    const guide = landmarks[variant] ?? landmarks.landscape;
    const map = ([x, y]) => [art.left - box.left + x * art.width, art.top - box.top + y * art.height];
    const door = guide.door.map(map);
    const threshold = [(door[2][0] + door[3][0]) / 2, (door[2][1] + door[3][1]) / 2];
    const lintel = [(door[0][0] + door[1][0]) / 2, (door[0][1] + door[1][1]) / 2];
    return {
      threshold,
      lintel,
      doorWidth: door[2][0] - door[3][0],
      doorHeight: threshold[1] - lintel[1],
      path: [threshold, ...guide.steps.map(map)],
      pathWidth: art.width * guide.pathWidth,
      pathHeight: Math.min(box.height, document.documentElement.clientHeight),
    };
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    ({ width, height } = box);
    if (!width || !height) return;
    sizeCanvas(canvas, ctx, box);
    span = Math.min(width, height * 1.3);
    center = width / 2;
    landing = measureLanding(box);
    if (currentCaption === 1) spiritOrbit = measureSpiritOrbit();
    if (floatingVerse) positionMatthew(performance.now());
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

  function loadPlate(plate, priority) {
    if (plate.image) return;
    const image = new Image();
    image.fetchPriority = priority;
    plate.image = image;
    image.src = plate.src;
    image.decode().then(() => {
      plate.readyAt = performance.now();
    }, () => {
      plate.image = null;
    });
  }

  function seaBand(image, alpha, sourceY, sourceHeight, x, y, bandWidth, bandHeight) {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, 0, sourceY, image.naturalWidth, sourceHeight,
      x, y, bandWidth, bandHeight);
  }

  function mistRibbon(x, y, length, angle, time, opacity) {
    const image = spiritMist.image;
    const sections = 20;
    const bufferWidth = Math.max(sections, Math.min(840, Math.ceil(span)));
    const thickness = bufferWidth * image.naturalHeight / image.naturalWidth;
    const bufferHeight = Math.ceil(thickness * 2);
    // Warp on an integer grid, then rotate the assembled mist as a single image.
    if (mistBuffer.width !== bufferWidth || mistBuffer.height !== bufferHeight) {
      mistBuffer.width = bufferWidth;
      mistBuffer.height = bufferHeight;
    }
    mistCtx.clearRect(0, 0, bufferWidth, bufferHeight);
    const bend = u => thickness * (
      0.28 * Math.sin(u * 7.6 - time * 2.25) + 0.1 * Math.sin(u * 14 + time * 1.35)
    ) * Math.sin(Math.PI * u);
    const sourceScale = image.naturalWidth / bufferWidth;
    let start = 0;
    let leading = bend(0);
    for (let section = 1; section <= sections; section++) {
      const end = Math.round(section * bufferWidth / sections);
      const band = end - start;
      const trailing = bend(end / bufferWidth);
      mistCtx.setTransform(1, (trailing - leading) / band, 0, 1, start, (bufferHeight - thickness) / 2 + leading);
      mistCtx.drawImage(image, start * sourceScale, 0, band * sourceScale, image.naturalHeight,
        0, 0, band, thickness);
      start = end;
      leading = trailing;
    }
    mistCtx.resetTransform();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = opacity;
    const ribbonHeight = length * bufferHeight / bufferWidth;
    ctx.drawImage(mistBuffer, -length * 0.5, -ribbonHeight * 0.5, length, ribbonHeight);
    ctx.restore();
  }

  function measureSpiritOrbit() {
    const frameBox = canvas.getBoundingClientRect();
    const caption = captions[1].getBoundingClientRect();
    const edge = Math.min(18, width * 0.024);
    const sideGap = Math.min(36, width * 0.055);
    const verticalGap = Math.min(35, height * 0.055);
    const left = Math.max(edge, caption.left - frameBox.left - sideGap);
    const right = Math.min(width - edge, caption.right - frameBox.left + sideGap);
    const top = Math.max(edge, caption.top - frameBox.top - verticalGap);
    const bottom = Math.min(height - edge, caption.bottom - frameBox.top + verticalGap);
    const radius = Math.min(70, (right - left) * 0.145, (bottom - top) * 0.18);
    const first = [(left + right) / 2, bottom];
    const points = [first];
    const corners = [
      [left + radius, bottom - radius], [left + radius, top + radius],
      [right - radius, top + radius], [right - radius, bottom - radius],
    ];
    for (const [index, [x, y]] of corners.entries()) {
      for (let step = 0; step <= 12; step++) {
        const angle = (1 + index + step / 12) * Math.PI / 2;
        points.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]);
      }
    }
    points.push(first);

    // Measure the loop by distance so the mist doesn't speed up along its sides.
    let length = 0;
    const segments = points.slice(1).map(([x, y], index) => {
      const [fromX, fromY] = points[index];
      const start = length;
      length += Math.hypot(x - fromX, y - fromY);
      return { fromX, fromY, x, y, start, end: length };
    });
    return { length, segments };
  }

  function spiritOrbitPoint(distance) {
    const { length, segments } = spiritOrbit;
    const offset = ((distance % length) + length) % length;
    const segment = segments.find(segment => offset < segment.end);
    const progress = (offset - segment.start) / (segment.end - segment.start);
    return [mix(segment.fromX, segment.x, progress), mix(segment.fromY, segment.y, progress)];
  }

  function hoverOverWaters(time, now, exposure) {
    if (!mistCtx || spiritMist.readyAt === null || !spiritOrbit) return;
    const { from, until } = captionCues[1];
    const appearing = ease(from + 0.18, from + 0.85, time);
    const departing = 1 - ease(until - 0.65, until, time);
    const loaded = ease(spiritMist.readyAt, spiritMist.readyAt + 350, now);
    const opacity = appearing * departing * loaded * exposure;
    if (!opacity) return;

    const elapsed = time - from;
    const lapDuration = until - from - 1.3;
    const distance = spiritOrbit.length * (elapsed - 0.62) / lapDuration;
    const length = Math.min(250, span * 0.33, spiritOrbit.length * 0.14);

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let wisp = 2; wisp >= 0; wisp--) {
      const position = distance - length * 0.57 * wisp;
      const [x, y] = spiritOrbitPoint(position);
      const [backX, backY] = spiritOrbitPoint(position - length * 0.08);
      const [aheadX, aheadY] = spiritOrbitPoint(position + length * 0.08);
      const angle = Math.atan2(aheadY - backY, aheadX - backX);
      mistRibbon(x, y, length * (1 - wisp * 0.14), angle, elapsed - wisp * 0.38, opacity * (0.84 - wisp * 0.25));
    }
    ctx.restore();
  }

  function creation(time, sceneTime, now) {
    const exposure = ease(0.3, 1.85, time) * (1 - ease(5.65, 7.2, sceneTime));
    const firstLight = ease(4.15, 5.21, sceneTime);
    const horizon = height * seaHorizon;
    const darkness = darkSea.readyAt === null ? 0 : ease(darkSea.readyAt, darkSea.readyAt + 300, now);
    const dawn = dawnSea.readyAt === null ? 0 : ease(dawnSea.readyAt, dawnSea.readyAt + 300, now);
    const image = darkness > 0 ? darkSea.image : dawn > 0 ? dawnSea.image : null;
    if (!image) {
      glow(center, horizon, width * 0.58, height * 0.25, water, exposure * 0.25);
      glow(center, height * 0.397, span * 0.24, height * 0.13, amber, exposure * firstLight * 0.58);
      hoverOverWaters(time, now, exposure);
      return;
    }

    const scale = 1.06 * Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const imageWidth = image.naturalWidth * scale;
    const sky = image.naturalHeight * seaHorizon;
    const sea = image.naturalHeight - sky;
    const left = (width - imageWidth) / 2 + Math.sin(time * 0.62) * span * 0.004;
    const top = horizon - sky * scale;
    seaBand(darkSea.image, darkness, 0, sky, left, top, imageWidth, horizon - top);
    seaBand(dawnSea.image, dawn * firstLight, 0, sky, left, top, imageWidth, horizon - top);

    // Keep the horizon still while the foreground swells move and catch the dawn light.
    const rows = 48;
    const snap = y => Math.round(y * canvas.height / height) * height / canvas.height;
    const swellY = depth => snap(horizon + sea * scale * depth + height * depth ** 1.6 * (
      Math.sin(depth * 10.5 - time * 1.85) * 0.015 + Math.sin(depth * 19.3 - time * 2.45) * 0.004
    ));
    let y = snap(horizon);
    for (let row = 0; row < rows; row++) {
      const depth = row / rows;
      const nextY = swellY((row + 1) / rows);
      const x = left + Math.sin(depth * 11.6 - time * 1.4) * span * depth * 0.011;
      const sourceY = sky + depth * sea;
      const glint = dawn * ease(4.16 + depth * 0.26, 5.23 + depth * 0.24, sceneTime);
      seaBand(darkSea.image, darkness, sourceY, sea / rows, x, y, imageWidth, nextY - y);
      seaBand(dawnSea.image, glint, sourceY, sea / rows, x, y, imageWidth, nextY - y);
      y = nextY;
    }

    ctx.globalAlpha = 1 - exposure;
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
    hoverOverWaters(time, now, exposure);
  }

  function pathPoint(path, depth) {
    const [a, b, c, d] = path;
    const back = 1 - depth;
    const startWeight = back ** 3;
    const upperWeight = 3 * back ** 2 * depth;
    const lowerWeight = 3 * back * depth ** 2;
    const endWeight = depth ** 3;
    return [
      a[0] * startWeight + b[0] * upperWeight + c[0] * lowerWeight + d[0] * endWeight,
      a[1] * startWeight + b[1] * upperWeight + c[1] * lowerWeight + d[1] * endWeight,
    ];
  }

  function stars(time) {
    const skyIn = ease(5.85, 8.55, time);
    if (!skyIn) return;
    glow(landing.threshold[0], landing.threshold[1], width * 0.7, height * 0.63, night, skyIn * 0.72);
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
        const [x, y] = pathPoint(landing.path, depth);
        ctx.lineTo(x + (thread - 2) * landing.pathWidth * 0.18 * depth, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function stairParticle(guide, grain, time, floatTime = 0) {
    const travel = Math.max(0, time - 7.85) * (0.035 + grain.drift * 0.067)
      + floatTime * (0.027 + 0.027 * grain.drift);
    const depth = (grain.depth + travel) % 1;
    const [x, y] = pathPoint(guide.path, depth);
    const phase = grain.drift * Math.PI * 8;
    const hover = ease(0, 1.8, floatTime);
    const swayX = Math.sin(phase + floatTime * (0.78 + 0.56 * grain.drift)) * (3 + 9 * depth);
    const lift = (1 + Math.cos(phase + floatTime * (0.94 + 0.52 * grain.size))) * (1.5 + 3.5 * depth);
    return [
      x + grain.spread * (guide.doorWidth * 0.48 + guide.pathWidth * depth ** 1.35) + hover * swayX,
      y + grain.origin * guide.pathHeight * 0.048 * depth - hover * lift,
      0.9 + grain.size * 2.8 * depth,
      trailOpacity * ease(0, 0.085, depth) * (1 - ease(0.58, 0.96, depth)),
    ];
  }

  function paintParticle(context, grain, time, x, y, pixel, opacity, snap) {
    const shimmer = 0.82 + 0.18 * Math.sin(time * 3.1 + grain.drift * 45);
    context.globalAlpha = opacity * shimmer * (0.32 + 0.68 * grain.size);
    context.fillStyle = grain.size > 0.55 ? ivory : grain.size > 0.22 ? amber : mist;
    context.fillRect(Math.round(x / snap) * snap, Math.round(y / snap) * snap, pixel, pixel);
  }

  function drawHomepageTrail() {
    if (!trailCtx) return;
    trail.hidden = false;
    const box = trail.getBoundingClientRect();
    if (!box.width || !box.height) return;
    sizeCanvas(trail, trailCtx, box);
    trailLanding = measureLanding(box);
    paintHomepageTrail();
    syncTrailMotion();
  }

  function paintHomepageTrail() {
    trailCtx.clearRect(0, 0, trail.width, trail.height);
    for (const grain of dust) {
      const [x, y, pixel, opacity] = stairParticle(trailLanding, grain, settleAt, trailTime);
      if (!opacity) continue;
      const phase = grain.drift * Math.PI * 8;
      const speed = 0.62 + 0.66 * grain.size;
      const twinkle = grain.size > 0.62
        ? 1 + 0.28 * (Math.sin(phase + trailTime * speed) - Math.sin(phase))
        : 1;
      paintParticle(trailCtx, grain, settleAt, x, y, pixel, opacity * twinkle, 0.25);
    }
    trailCtx.globalAlpha = 1;
  }

  function animateHomepageTrail(now) {
    const elapsed = now - lastTrailFrame;
    if (elapsed >= 1000 / 24) {
      trailTime += Math.min(elapsed, 100) / 1000;
      lastTrailFrame = now;
      paintHomepageTrail();
    }
    trailFrame = requestAnimationFrame(animateHomepageTrail);
  }

  function syncTrailMotion() {
    const canPlay = trailLanding && !trail.hidden && !intro.open && trailInView
      && !document.hidden && !reducedMotion.matches;
    if (canPlay && !trailFrame) {
      lastTrailFrame = performance.now();
      trailFrame = requestAnimationFrame(animateHomepageTrail);
    } else if (!canPlay && trailFrame) {
      cancelAnimationFrame(trailFrame);
      trailFrame = 0;
    }
  }

  function particles(time) {
    const stairTime = Math.min(time, settleAt);
    const settle = ease(8.65, settleAt, time);
    for (const grain of dust) {
      const released = ease(5.25 + grain.delay, 6.16 + grain.delay, time);
      if (!released) continue;

      const gather = ease(6.15 + grain.delay, 7.85 + grain.delay * 0.55, time);
      const drift = released * (0.32 + grain.drift);
      const dustX = center + grain.origin * span * (0.42 + 1.12 * drift);
      const dustY = height * (0.39 + grain.depth * 0.27 + grain.spread * drift * 0.72);
      const [starX, starY, starSize, opacity] = stairParticle(landing, grain, stairTime, trailTime);
      const pixel = mix(2.6 + grain.size * grain.size * 4.1, starSize, gather);
      const x = mix(dustX, starX, gather);
      const y = mix(dustY, starY, gather);
      paintParticle(ctx, grain, stairTime, x, y, pixel, released * mix(1, opacity, settle), mix(2, 0.25, gather));
    }
    ctx.globalAlpha = 1;
  }

  function gate(time) {
    const revealed = ease(7.15, 8.5, time);
    if (!revealed) return;
    const { threshold: [x, base], lintel: [, top], doorWidth, doorHeight } = landing;
    const middle = (base + top) / 2;
    glow(x, middle, doorWidth * 2.7, doorHeight * 1.03, amber, revealed * 0.26);
    // Reveal the same stone doorway that will be visible when the intro closes.
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    glow(x, middle, doorWidth * 2.2, doorHeight * 0.98, black, revealed, 0.58);
    ctx.restore();
  }

  function revealArtwork(time) {
    const doorReveal = ease(8.3, 9.55, time);
    const pathReveal = ease(8.65, 9.65, time);
    const { threshold: [x, base], lintel: [, top], doorWidth, doorHeight, pathWidth } = landing;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    glow(x, (base + top) / 2, doorWidth * mix(0.7, 3.4, doorReveal),
      doorHeight * mix(0.55, 1.48, doorReveal), black, doorReveal * 0.96);
    for (let step = 0; step <= 5; step++) {
      const depth = step / 5;
      const [stepX, stepY] = pathPoint(landing.path, depth);
      glow(stepX, stepY, doorWidth * 0.8 + depth * pathWidth * 0.85,
        doorHeight * 0.47, black, pathReveal * 0.62);
    }
    ctx.restore();
  }

  function verseFlight(element, keyframes) {
    const flight = element.animate(keyframes, { duration: matthewFlightDuration, fill: "both" });
    flight.pause();
    flight.currentTime = 0;
    return flight;
  }

  function advanceMatthew(time) {
    const elapsed = clamp((time - matthewAt) * 1000 / matthewFlightDuration) * matthewFlightDuration;
    for (const flight of matthewFlights) flight.currentTime = elapsed;
  }

  function positionMatthew(now) {
    for (const flight of matthewFlights) flight.cancel();
    const target = homepageVerse.getBoundingClientRect();
    const copy = floatingVerse.getBoundingClientRect();
    const words = floatingVerse.querySelector("p");
    const reference = floatingVerse.querySelector("footer");
    const finalAlign = getComputedStyle(homepageVerse).textAlign;
    const settle = "cubic-bezier(0.4, 0, 0.24, 1)";
    const resizeText = (element, large) => verseFlight(element, [
      { fontSize: large },
      { fontSize: large, offset: 0.38, easing: settle },
      { fontSize: getComputedStyle(element).fontSize },
    ]);
    matthewFlights = [resizeText(words, "var(--intro-verse-size)"), resizeText(reference, "var(--intro-reference-size)")];
    const groupMiddle = (words.getBoundingClientRect().top + reference.getBoundingClientRect().bottom) / 2;
    const from = canvas.getBoundingClientRect().top + height / 2 - groupMiddle;
    const x = target.left - copy.left;
    matthewFlights.push(verseFlight(floatingVerse, [
      { opacity: 0, textAlign: "center", transform: `translate(${x}px, ${from + 10}px)`, easing: "ease-out" },
      { opacity: 1, textAlign: "center", transform: `translate(${x}px, ${from}px)`, offset: 0.38, easing: settle },
      { textAlign: "center", offset: 0.77 },
      { opacity: 1, textAlign: finalAlign, transform: `translate(${x}px, ${target.top - copy.top}px)` },
    ]));
    advanceMatthew((now - start) / 1000);
  }

  function floatMatthew(time, now) {
    if (!homepageVerse || time < matthewAt) return;
    if (!floatingVerse) {
      // Keep the real verse and its links in the page. The animated copy is visual only.
      floatingVerse = document.createElement("blockquote");
      floatingVerse.className = "hero-verse home-intro-matthew";
      floatingVerse.setAttribute("aria-hidden", "true");
      floatingVerse.inert = true;
      for (const line of homepageVerse.querySelectorAll(":scope > p, :scope > footer")) {
        floatingVerse.append(line.cloneNode(true));
      }
      intro.append(floatingVerse);
      positionMatthew(now);
    }
    advanceMatthew(time);
  }

  function finish(focusContent = false) {
    if (!intro.open) return;
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    for (const flight of matthewFlights) flight.cancel();
    floatingVerse?.remove();
    matthewFlights = [];
    floatingVerse = null;
    root.setAttribute("data-intro-complete", "");
    intro.close();
    intro.removeAttribute("data-ending");
    drawHomepageTrail();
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
    spiritOrbit = next === 1 ? measureSpiritOrbit() : null;
  }

  function draw(now) {
    const time = (now - start) / 1000;
    if (time >= finishAt) {
      finish();
      return;
    }
    if (time >= fadeAt) {
      trailTime = reducedMotion.matches ? 0 : time - fadeAt;
      if (intro.hasAttribute("data-ending")) {
        if (trailLanding) paintHomepageTrail();
      } else {
        drawHomepageTrail();
        intro.setAttribute("data-ending", "");
      }
    }

    updateCaptions(time);
    const sceneTime = time - readingHold;
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    if (time >= 0.3 && sceneTime < 7.2) creation(time, sceneTime, now);
    if (sceneTime >= 5.85) stars(sceneTime);
    if (sceneTime >= 5.25) particles(sceneTime);
    if (sceneTime >= 7.15) gate(sceneTime);
    if (sceneTime >= 8.3) revealArtwork(sceneTime);
    floatMatthew(time, now);
    frame = requestAnimationFrame(draw);
  }

  function play(initiator = null) {
    if (intro.open) return;
    loadPlate(darkSea, "high");
    loadPlate(spiritMist, "auto");
    loadPlate(dawnSea, "auto");
    returnFocus = initiator;
    intro.showModal();
    if (trail) trail.hidden = true;
    syncTrailMotion();
    trailTime = 0;
    resize();
    ctx.fillStyle = black;
    ctx.fillRect(0, 0, width, height);
    start = performance.now();
    timeout = setTimeout(() => finish(), (finishAt + 0.3) * 1000);
    frame = requestAnimationFrame(draw);
  }

  // Touch browsers can move a tap on the stone to the nearest button.
  let pointerInOpening = true;
  const hitsOpening = ({ clientX, clientY }) => launch.contains(document.elementFromPoint(clientX, clientY));
  launch.addEventListener("pointerdown", event => {
    pointerInOpening = hitsOpening(event);
  });
  launch.addEventListener("pointerup", event => {
    pointerInOpening &&= hitsOpening(event);
  });
  launch.addEventListener("click", event => {
    if (event.detail === 0 || pointerInOpening) play(launch);
  });
  launch.hidden = false;
  if (root.hasAttribute("data-intro-pending") && !reducedMotion.matches) play();
  else drawHomepageTrail();
  root.removeAttribute("data-intro-pending");
  intro.querySelector("button").addEventListener("click", () => finish(true));
  intro.addEventListener("cancel", event => {
    event.preventDefault();
    finish(true);
  });
  window.addEventListener("resize", () => {
    if (intro.open) resize();
    if (trail && !trail.hidden) drawHomepageTrail();
  });
  window.addEventListener("pagehide", () => finish());
  reducedMotion.addEventListener("change", event => {
    if (event.matches) finish();
    syncTrailMotion();
  });
  document.addEventListener("visibilitychange", syncTrailMotion);
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      if (currentCaption === 1) spiritOrbit = measureSpiritOrbit();
    });
    observer.observe(captions[1]);
  }
  if (trail && typeof IntersectionObserver === "function") {
    const observer = new IntersectionObserver(([entry]) => {
      trailInView = entry.isIntersecting;
      syncTrailMotion();
    });
    observer.observe(trail);
  }
})();
