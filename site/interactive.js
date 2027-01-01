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
  const resetBtn = document.getElementById("resetView");
  const viewport = document.getElementById("studyViewport");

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
    title.textContent = piece.name;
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

    panelEl.appendChild(kicker);
    panelEl.appendChild(title);
    panelEl.appendChild(verse);
    panelEl.appendChild(greek);
    panelEl.appendChild(translit);
    panelEl.appendChild(gloss);
    panelEl.appendChild(context);
    panelEl.appendChild(xrefs);
  }

  function selectPiece(id, focusCamera) {
    selectedId = id;
    const piece = currentStudy.pieces.find(function (item) { return item.id === id; }) || null;
    renderPieceList(currentStudy);
    renderPanel(piece);
    if (sceneApi) sceneApi.select(id, focusCamera);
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

  function tokenHex(name) {
    return parseInt(token(name).replace("#", ""), 16);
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
    fallbackEl.hidden = false;
    const loadingEl = document.getElementById("studyLoading");
    if (loadingEl) loadingEl.hidden = true;
  }

  function mesh(THREE, geometry, material, position, rotation, scale) {
    const item = new THREE.Mesh(geometry, material);
    if (position) item.position.set(position[0], position[1], position[2]);
    if (rotation) item.rotation.set(rotation[0], rotation[1], rotation[2]);
    if (scale) item.scale.set(scale[0], scale[1], scale[2]);
    return item;
  }

  function lathe(THREE, points, segments) {
    return new THREE.LatheGeometry(points.map(function (pt) {
      return new THREE.Vector2(pt[0], pt[1]);
    }), segments || 32);
  }

  function taperedLimb(THREE, rTop, rBot, length, material) {
    return lathe(THREE, [
      [0.001, 0],
      [rBot * 0.92, 0.012],
      [rBot, length * 0.18],
      [(rTop + rBot) * 0.52, length * 0.5],
      [rTop, length * 0.82],
      [rTop * 0.94, length - 0.012],
      [0.001, length]
    ], 22);
  }

  function buildWarrior(THREE, colors) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const pieces = {};

    const skin = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.56, metalness: 0.03 });
    const tunic = new THREE.MeshStandardMaterial({ color: colors.tunic, roughness: 0.76, metalness: 0.04 });
    const cloak = new THREE.MeshStandardMaterial({ color: colors.cloak, roughness: 0.8, metalness: 0.03, side: THREE.DoubleSide });
    const stone = new THREE.MeshStandardMaterial({
      color: colors.stone,
      roughness: 0.78,
      metalness: 0.06,
      emissive: colors.metal,
      emissiveIntensity: 0
    });
    const metal = function () {
      return new THREE.MeshStandardMaterial({
        color: colors.metal,
        roughness: 0.28,
        metalness: 0.78,
        emissive: colors.metal,
        emissiveIntensity: 0
      });
    };
    const leather = function () {
      return new THREE.MeshStandardMaterial({
        color: colors.leather,
        roughness: 0.7,
        metalness: 0.08,
        emissive: colors.metal,
        emissiveIntensity: 0
      });
    };
    const bladeMat = new THREE.MeshStandardMaterial({
      color: colors.blade,
      roughness: 0.24,
      metalness: 0.84,
      emissive: colors.metal,
      emissiveIntensity: 0
    });
    const hiltMat = new THREE.MeshStandardMaterial({
      color: colors.hilt,
      roughness: 0.58,
      metalness: 0.16,
      emissive: colors.metal,
      emissiveIntensity: 0
    });
    const crestMat = new THREE.MeshStandardMaterial({
      color: colors.crest,
      roughness: 0.5,
      metalness: 0.1,
      emissive: colors.metal,
      emissiveIntensity: 0
    });
    const scrollMat = new THREE.MeshStandardMaterial({
      color: colors.blade,
      roughness: 0.74,
      metalness: 0.04,
      emissive: colors.metal,
      emissiveIntensity: 0
    });

    body.add(mesh(THREE, lathe(THREE, [
      [0.05, 0.9], [0.145, 0.92], [0.162, 1.04], [0.17, 1.18], [0.182, 1.32], [0.168, 1.42], [0.11, 1.48], [0.055, 1.52]
    ], 40), tunic));
    body.add(mesh(THREE, lathe(THREE, [
      [0.168, 0.7], [0.182, 0.8], [0.176, 0.9], [0.15, 0.96]
    ], 36), tunic));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.108, 32, 24), skin, [0, 1.665, 0.01], [0, 0, 0], [0.9, 1.06, 0.94]));
    body.add(mesh(THREE, new THREE.CylinderGeometry(0.046, 0.056, 0.09, 20), skin, [0, 1.54, 0]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.02, 14, 10), skin, [-0.102, 1.66, 0.008]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.02, 14, 10), skin, [0.102, 1.66, 0.008]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.016, 12, 10), skin, [0, 1.642, 0.1], [0, 0, 0], [0.7, 0.5, 0.75]));

    const cape = mesh(
      THREE,
      new THREE.CylinderGeometry(0.22, 0.36, 0.9, 28, 1, true, Math.PI * 0.62, Math.PI * 0.76),
      cloak,
      [0, 1.06, -0.02]
    );
    body.add(cape);
    body.add(mesh(THREE, new THREE.SphereGeometry(0.028, 14, 10), metal(), [-0.12, 1.44, 0.08]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.028, 14, 10), metal(), [0.12, 1.44, 0.08]));

    function addArm(sign, pose) {
      const shoulder = new THREE.Group();
      shoulder.position.set(sign * 0.205, 1.405, 0.01);
      shoulder.rotation.set(pose.shoulderX, pose.shoulderY, pose.shoulderZ);
      shoulder.add(mesh(THREE, new THREE.SphereGeometry(0.052, 16, 12), tunic, [0, 0, 0]));
      const upper = mesh(THREE, taperedLimb(THREE, 0.046, 0.04, 0.26, tunic), tunic, [0, -0.26, 0]);
      shoulder.add(upper);
      shoulder.add(mesh(THREE, lathe(THREE, [
        [0.05, 0], [0.054, 0.04], [0.05, 0.16], [0.044, 0.2]
      ], 18), tunic, [0, -0.2, 0]));
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.26, 0);
      elbow.rotation.set(pose.elbowX, 0, pose.elbowZ);
      elbow.add(mesh(THREE, new THREE.SphereGeometry(0.038, 14, 12), skin));
      elbow.add(mesh(THREE, taperedLimb(THREE, 0.038, 0.032, 0.24, skin), skin, [0, -0.24, 0]));
      const hand = mesh(THREE, new THREE.SphereGeometry(0.036, 14, 12), skin, [0, -0.27, 0.01], [0, 0, 0], [0.85, 1.15, 0.7]);
      elbow.add(hand);
      shoulder.add(elbow);
      body.add(shoulder);
      return { shoulder: shoulder, elbow: elbow, hand: hand };
    }

    const leftArm = addArm(-1, { shoulderX: -0.72, shoulderY: 0.18, shoulderZ: 0.42, elbowX: -0.85, elbowZ: 0.12 });
    const rightArm = addArm(1, { shoulderX: 0.18, shoulderY: -0.08, shoulderZ: -0.28, elbowX: -0.22, elbowZ: -0.06 });

    function addLeg(x) {
      body.add(mesh(THREE, new THREE.SphereGeometry(0.062, 16, 12), tunic, [x, 0.9, 0]));
      body.add(mesh(THREE, taperedLimb(THREE, 0.058, 0.05, 0.28, tunic), tunic, [x, 0.6, 0.01]));
      body.add(mesh(THREE, new THREE.SphereGeometry(0.046, 14, 12), skin, [x, 0.58, 0.015]));
      body.add(mesh(THREE, taperedLimb(THREE, 0.046, 0.038, 0.28, skin), skin, [x, 0.28, 0.015]));
    }
    addLeg(-0.09);
    addLeg(0.09);

    root.add(body);

    const girdle = new THREE.Group();
    girdle.userData.pieceId = "girdle";
    girdle.add(mesh(THREE, new THREE.TorusGeometry(0.178, 0.024, 14, 40), leather(), [0, 1.035, 0], [Math.PI / 2, 0, 0]));
    girdle.add(mesh(THREE, new THREE.BoxGeometry(0.078, 0.052, 0.022), metal(), [0, 1.035, 0.188]));
    girdle.add(mesh(THREE, new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16), metal(), [0, 1.035, 0.2], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2;
      girdle.add(mesh(
        THREE,
        lathe(THREE, [[0.022, 0], [0.026, 0.02], [0.02, 0.14], [0.012, 0.16]], 10),
        leather(),
        [Math.sin(angle) * 0.168, 0.86, Math.cos(angle) * 0.168],
        [0.12, angle, 0]
      ));
    }
    pieces.girdle = girdle;
    root.add(girdle);

    const breastplate = new THREE.Group();
    breastplate.userData.pieceId = "breastplate";
    breastplate.add(mesh(THREE, lathe(THREE, [
      [0.1, 1.12], [0.188, 1.14], [0.208, 1.22], [0.214, 1.3], [0.2, 1.38], [0.16, 1.45], [0.1, 1.49], [0.065, 1.505]
    ], 40), metal()));
    [1.18, 1.24, 1.3, 1.36, 1.42].forEach(function (y, index) {
      breastplate.add(mesh(THREE, new THREE.TorusGeometry(0.2 - index * 0.004, 0.01, 10, 36), metal(), [0, y, 0], [Math.PI / 2, 0, 0]));
    });
    breastplate.add(mesh(THREE, new THREE.TorusGeometry(0.088, 0.014, 10, 24), metal(), [0, 1.485, 0], [Math.PI / 2, 0, 0]));
    breastplate.add(mesh(THREE, lathe(THREE, [[0.03, 0], [0.055, 0.02], [0.05, 0.08], [0.03, 0.1]], 16), metal(), [-0.2, 1.4, 0.01], [0.2, 0, 0.7]));
    breastplate.add(mesh(THREE, lathe(THREE, [[0.03, 0], [0.055, 0.02], [0.05, 0.08], [0.03, 0.1]], 16), metal(), [0.2, 1.4, 0.01], [0.2, 0, -0.7]));
    pieces.breastplate = breastplate;
    root.add(breastplate);

    const feet = new THREE.Group();
    feet.userData.pieceId = "feet";
    [-0.09, 0.09].forEach(function (x) {
      feet.add(mesh(THREE, lathe(THREE, [
        [0.04, 0.22], [0.05, 0.26], [0.052, 0.4], [0.048, 0.52], [0.042, 0.56]
      ], 20), metal(), [x, 0, 0.015]));
      feet.add(mesh(THREE, new THREE.SphereGeometry(0.058, 16, 12), leather(), [x, 0.05, 0.05], [0, 0, 0], [1.02, 0.46, 1.9]));
      feet.add(mesh(THREE, new THREE.CylinderGeometry(0.046, 0.05, 0.1, 16), leather(), [x, 0.12, 0.015]));
      feet.add(mesh(THREE, new THREE.TorusGeometry(0.048, 0.008, 8, 16), leather(), [x, 0.16, 0.015], [Math.PI / 2, 0, 0]));
      feet.add(mesh(THREE, new THREE.BoxGeometry(0.016, 0.1, 0.01), leather(), [x, 0.13, 0.055]));
    });
    pieces.feet = feet;
    root.add(feet);

    const shield = new THREE.Group();
    shield.userData.pieceId = "shield";
    const scutum = new THREE.Shape();
    scutum.moveTo(-0.2, -0.34);
    scutum.lineTo(0.2, -0.34);
    scutum.quadraticCurveTo(0.24, -0.34, 0.24, -0.28);
    scutum.lineTo(0.24, 0.28);
    scutum.quadraticCurveTo(0.24, 0.34, 0.2, 0.34);
    scutum.lineTo(-0.2, 0.34);
    scutum.quadraticCurveTo(-0.24, 0.34, -0.24, 0.28);
    scutum.lineTo(-0.24, -0.28);
    scutum.quadraticCurveTo(-0.24, -0.34, -0.2, -0.34);
    const shieldGeo = new THREE.ExtrudeGeometry(scutum, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 });
    shield.add(mesh(THREE, shieldGeo, metal(), [0, 0, -0.02]));
    shield.add(mesh(THREE, new THREE.SphereGeometry(0.05, 20, 16), metal(), [0, 0, 0.03], [0, 0, 0], [1, 1, 0.38]));
    shield.position.set(-0.06, -0.08, 0.16);
    shield.rotation.set(0.1, 0.35, 0.04);
    pieces.shield = shield;
    leftArm.hand.add(shield);

    const helmet = new THREE.Group();
    helmet.userData.pieceId = "helmet";
    helmet.add(mesh(THREE, new THREE.SphereGeometry(0.122, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.56), metal(), [0, 1.682, 0.006], [0, 0, 0], [0.98, 0.94, 1.05]));
    helmet.add(mesh(THREE, new THREE.CylinderGeometry(0.126, 0.132, 0.028, 28), metal(), [0, 1.612, 0.008]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.188, 0.022, 0.044), metal(), [0, 1.586, 0.096]));
    helmet.add(mesh(THREE, lathe(THREE, [[0.018, 0], [0.028, 0.02], [0.026, 0.12], [0.016, 0.15]], 12), metal(), [-0.108, 1.46, 0.03], [0.1, 0.2, 0.12]));
    helmet.add(mesh(THREE, lathe(THREE, [[0.018, 0], [0.028, 0.02], [0.026, 0.12], [0.016, 0.15]], 12), metal(), [0.108, 1.46, 0.03], [0.1, -0.2, -0.12]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.14, 0.075, 0.038), metal(), [0, 1.542, -0.096], [0.42, 0, 0]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.026, 0.2, 0.28), crestMat, [0, 1.86, 0.008]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.02, 0.07, 0.08), crestMat, [0, 1.93, 0.13]));
    pieces.helmet = helmet;
    root.add(helmet);

    const sword = new THREE.Group();
    sword.userData.pieceId = "sword";
    sword.add(mesh(THREE, new THREE.BoxGeometry(0.038, 0.7, 0.014), bladeMat, [0, -0.32, 0]));
    sword.add(mesh(THREE, new THREE.ConeGeometry(0.017, 0.085, 12), bladeMat, [0, -0.7, 0], [Math.PI, 0, 0]));
    sword.add(mesh(THREE, new THREE.BoxGeometry(0.145, 0.02, 0.026), metal(), [0, 0.035, 0]));
    sword.add(mesh(THREE, new THREE.CylinderGeometry(0.015, 0.017, 0.12, 12), hiltMat, [0, 0.11, 0]));
    sword.add(mesh(THREE, new THREE.SphereGeometry(0.024, 14, 12), metal(), [0, 0.185, 0]));
    sword.position.set(0.37, 0.86, 0.2);
    sword.rotation.set(0.04, 0.1, -0.1);
    pieces.sword = sword;
    root.add(sword);

    const prayer = new THREE.Group();
    prayer.userData.pieceId = "prayer";
    prayer.add(mesh(THREE, new THREE.CylinderGeometry(0.11, 0.13, 0.08, 20), stone, [0, 0.04, 0]));
    prayer.add(mesh(THREE, new THREE.CylinderGeometry(0.07, 0.09, 0.42, 20), stone, [0, 0.29, 0]));
    prayer.add(mesh(THREE, new THREE.CylinderGeometry(0.12, 0.1, 0.05, 20), stone, [0, 0.525, 0]));
    prayer.add(mesh(THREE, new THREE.CylinderGeometry(0.02, 0.02, 0.16, 16), scrollMat, [-0.09, 0.58, 0], [Math.PI / 2, 0, 0]));
    prayer.add(mesh(THREE, new THREE.CylinderGeometry(0.02, 0.02, 0.16, 16), scrollMat, [0.09, 0.58, 0], [Math.PI / 2, 0, 0]));
    prayer.add(mesh(THREE, new THREE.BoxGeometry(0.16, 0.12, 0.006), scrollMat, [0, 0.58, 0.012]));
    prayer.position.set(0.72, 0, 0.16);
    pieces.prayer = prayer;
    root.add(prayer);

    leftArm.hand.position.z = 0.02;
    root.position.y = 0.02;
    return { root: root, pieces: pieces, body: body };
  }

  function readColors() {
    return {
      metal: token("--armor-metal"),
      metalHot: token("--armor-metal-hot"),
      leather: token("--armor-leather"),
      skin: token("--armor-skin"),
      tunic: token("--armor-tunic"),
      cloak: token("--armor-cloak"),
      stone: token("--armor-stone"),
      crest: token("--armor-crest"),
      blade: token("--armor-blade"),
      hilt: token("--armor-hilt"),
      ground: token("--scene-ground"),
      key: token("--scene-key"),
      fill: token("--scene-fill"),
      rim: token("--scene-rim"),
      hemiSky: token("--scene-hemi-sky"),
      hemiGround: token("--scene-hemi-ground"),
      bg: token("--scene-bg")
    };
  }

  async function startScene() {
    if (!webglAvailable()) {
      showFallback();
      return;
    }

    let THREE;
    try {
      THREE = await import("/vendor/three.module.js");
    } catch (err) {
      showFallback();
      return;
    }

    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.7;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    const colors = readColors();
    renderer.setClearColor(tokenHex("--scene-bg"), 1);
    scene.background = null;

    const hemi = new THREE.HemisphereLight(colors.hemiSky, colors.hemiGround, 0.55);
    const key = new THREE.DirectionalLight(colors.key, 1.15);
    key.position.set(2.2, 3.6, 2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const fill = new THREE.DirectionalLight(colors.fill, 0.4);
    fill.position.set(-2.4, 1.6, 1.4);
    const rim = new THREE.DirectionalLight(colors.rim, 0.7);
    rim.position.set(-0.6, 2.4, -2.4);
    scene.add(hemi, key, fill, rim);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1.7, 64),
      new THREE.MeshStandardMaterial({ color: colors.ground, roughness: 0.92, metalness: 0.02 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    let warrior;
    try {
      const [{ GLTFLoader }, { RGBELoader }] = await Promise.all([
        import("/vendor/three-addons/loaders/GLTFLoader.js"),
        import("/vendor/three-addons/loaders/RGBELoader.js")
      ]);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const hdr = await new RGBELoader().loadAsync("/assets/interactive/studio_small_09_1k.hdr");
      const env = pmrem.fromEquirectangular(hdr).texture;
      scene.environment = env;
      hdr.dispose();
      pmrem.dispose();

      const gltf = await new GLTFLoader().loadAsync("/assets/interactive/roman-legionary.glb");
      const root = gltf.scene;
      const pieces = {};
      const nameMap = {
        piece_girdle: "girdle",
        piece_breastplate: "breastplate",
        piece_feet: "feet",
        piece_shield: "shield",
        piece_helmet: "helmet",
        piece_sword: "sword",
        piece_prayer: "prayer"
      };
      root.traverse(function (node) {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach(function (mat) {
            if (mat.emissive && mat.emissiveIntensity === 0) mat.emissiveIntensity = 0;
            if (mat.emissive) mat.emissive.set(colors.metalHot);
            mat.emissiveIntensity = 0;
          });
        }
      });
      Object.keys(nameMap).forEach(function (nodeName) {
        const node = root.getObjectByName(nodeName);
        if (node) {
          node.userData.pieceId = nameMap[nodeName];
          pieces[nameMap[nodeName]] = node;
        }
      });
      warrior = { root: root, pieces: pieces, body: root.getObjectByName("body") || root };
      scene.add(root);
    } catch (err) {
      showFallback();
      return;
    }
    const loadingEl = document.getElementById("studyLoading");
    if (loadingEl) loadingEl.hidden = true;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const defaultView = { theta: 0.35, phi: 1.18, radius: 3.35, target: new THREE.Vector3(0.02, 0.95, 0) };
    const view = {
      theta: defaultView.theta,
      phi: defaultView.phi,
      radius: defaultView.radius,
      target: defaultView.target.clone()
    };
    const goal = {
      theta: view.theta,
      phi: view.phi,
      radius: view.radius,
      target: view.target.clone()
    };

    let hoverId = null;
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    let pinchStart = 0;
    let pinchRadius = view.radius;
    const pointers = new Map();

    function applyCamera() {
      const sinPhi = Math.sin(view.phi);
      camera.position.set(
        view.target.x + view.radius * sinPhi * Math.sin(view.theta),
        view.target.y + view.radius * Math.cos(view.phi),
        view.target.z + view.radius * sinPhi * Math.cos(view.theta)
      );
      camera.lookAt(view.target);
    }

    function resize() {
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    }

    function setHighlight(id, on, selected) {
      const group = warrior.pieces[id];
      if (!group) return;
      group.traverse(function (node) {
        if (!node.isMesh || !node.material || node.material.emissiveIntensity === undefined) return;
        node.material.emissiveIntensity = on ? (selected ? 0.38 : 0.2) : 0;
        if (node.material.color && selected && on) {
          node.material.emissive.set(colors.metalHot);
        } else if (node.material.emissive) {
          node.material.emissive.set(colors.metal);
        }
      });
    }

    function refreshHighlights() {
      Object.keys(warrior.pieces).forEach(function (id) {
        setHighlight(id, id === selectedId || id === hoverId, id === selectedId);
      });
    }

    function pieceFromObject(object) {
      let node = object;
      while (node) {
        if (node.userData && node.userData.pieceId) return node.userData.pieceId;
        node = node.parent;
      }
      return null;
    }

    function hitTest(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(warrior.root, true);
      for (let i = 0; i < hits.length; i += 1) {
        const id = pieceFromObject(hits[i].object);
        if (id) return id;
      }
      return null;
    }

    function focusPiece(id) {
      const group = warrior.pieces[id];
      if (!group) return;
      const box = new THREE.Box3().setFromObject(group);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3()).length();
      goal.target.copy(center);
      goal.radius = Math.max(2.05, Math.min(2.9, size * 3.1));
      if (id === "shield") goal.theta = -0.45;
      else if (id === "sword") goal.theta = 0.72;
      else if (id === "prayer") {
        goal.theta = 0.95;
        goal.phi = 1.18;
      }
      else if (id === "feet") {
        goal.theta = 0.22;
        goal.phi = 1.32;
      } else {
        goal.theta = 0.3;
        goal.phi = 1.16;
      }
    }

    function resetView() {
      goal.theta = defaultView.theta;
      goal.phi = defaultView.phi;
      goal.radius = defaultView.radius;
      goal.target.copy(defaultView.target);
      if (prefersReducedMotion()) {
        view.theta = goal.theta;
        view.phi = goal.phi;
        view.radius = goal.radius;
        view.target.copy(goal.target);
      }
    }

    function applyTheme() {
      const next = readColors();
      Object.assign(colors, next);
      renderer.setClearColor(tokenHex("--scene-bg"), 1);
      hemi.color.set(colors.hemiSky);
      hemi.groundColor.set(colors.hemiGround);
      key.color.set(colors.key);
      fill.color.set(colors.fill);
      rim.color.set(colors.rim);
      ground.material.color.set(colors.ground);
      warrior.body.traverse(function (node) {
        if (!node.isMesh) return;
        if (node.material === warrior.body) return;
      });
      refreshHighlights();
    }

    canvas.addEventListener("pointerdown", function (event) {
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      dragging = true;
      moved = false;
      lastX = event.clientX;
      lastY = event.clientY;
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchRadius = goal.radius;
      }
    });

    canvas.addEventListener("pointermove", function (event) {
      if (pointers.has(event.pointerId)) {
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchStart > 0) {
          goal.radius = Math.min(5.6, Math.max(1.6, pinchRadius * (pinchStart / dist)));
          view.radius = goal.radius;
        }
        moved = true;
        return;
      }
      if (dragging) {
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        goal.theta -= dx * 0.008;
        goal.phi = Math.min(1.45, Math.max(0.55, goal.phi + dy * 0.006));
        view.theta = goal.theta;
        view.phi = goal.phi;
        lastX = event.clientX;
        lastY = event.clientY;
        return;
      }
      const id = hitTest(event.clientX, event.clientY);
      if (id !== hoverId) {
        hoverId = id;
        canvas.classList.toggle("is-hot", !!id);
        refreshHighlights();
      }
    });

    function endPointer(event) {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinchStart = 0;
      if (!dragging) return;
      dragging = pointers.size > 0;
      if (!moved) {
        const id = hitTest(event.clientX, event.clientY);
        if (id) selectPiece(id, true);
      }
    }

    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", function (event) {
      pointers.delete(event.pointerId);
      dragging = false;
    });
    canvas.addEventListener("wheel", function (event) {
      event.preventDefault();
      goal.radius = Math.min(5.6, Math.max(1.6, goal.radius + event.deltaY * 0.0025));
      if (prefersReducedMotion()) view.radius = goal.radius;
    }, { passive: false });

    canvas.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") goal.theta += 0.12;
      else if (event.key === "ArrowRight") goal.theta -= 0.12;
      else if (event.key === "ArrowUp") goal.phi = Math.max(0.55, goal.phi - 0.08);
      else if (event.key === "ArrowDown") goal.phi = Math.min(1.45, goal.phi + 0.08);
      else if (event.key === "+" || event.key === "=") goal.radius = Math.max(1.6, goal.radius - 0.2);
      else if (event.key === "-" || event.key === "_") goal.radius = Math.min(5.6, goal.radius + 0.2);
      else return;
      event.preventDefault();
      if (prefersReducedMotion()) {
        view.theta = goal.theta;
        view.phi = goal.phi;
        view.radius = goal.radius;
      }
    });

    resetBtn.addEventListener("click", resetView);
    window.addEventListener("resize", resize);
    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    function tick() {
      if (!prefersReducedMotion()) {
        view.theta += (goal.theta - view.theta) * 0.12;
        view.phi += (goal.phi - view.phi) * 0.12;
        view.radius += (goal.radius - view.radius) * 0.12;
        view.target.lerp(goal.target, 0.12);
      } else {
        view.theta = goal.theta;
        view.phi = goal.phi;
        view.radius = goal.radius;
        view.target.copy(goal.target);
      }
      applyCamera();
      renderer.setClearColor(tokenHex("--scene-bg"), 1);
      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    }

    sceneApi = {
      select: function (id, focusCamera) {
        selectedId = id;
        refreshHighlights();
        if (id && focusCamera) focusPiece(id);
        if (!id) resetView();
      }
    };

    resize();
    applyCamera();
    tick();
    canvas.dataset.ready = "true";
  }

  renderStudy();
  startScene();
})();
