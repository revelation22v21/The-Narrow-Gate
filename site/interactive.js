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
    kicker.textContent = currentStudy.reference + ":" + piece.verses + " (KJV)";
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

  function buildWarrior(THREE, colors) {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const pieces = {};

    const skin = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.58, metalness: 0.03 });
    const tunic = new THREE.MeshStandardMaterial({ color: colors.tunic, roughness: 0.74, metalness: 0.04 });
    const metal = function () {
      return new THREE.MeshStandardMaterial({
        color: colors.metal,
        roughness: 0.3,
        metalness: 0.74,
        emissive: colors.metal,
        emissiveIntensity: 0
      });
    };
    const leather = function () {
      return new THREE.MeshStandardMaterial({
        color: colors.leather,
        roughness: 0.68,
        metalness: 0.08,
        emissive: colors.metal,
        emissiveIntensity: 0
      });
    };
    const bladeMat = new THREE.MeshStandardMaterial({
      color: colors.blade,
      roughness: 0.26,
      metalness: 0.82,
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
      roughness: 0.52,
      metalness: 0.1,
      emissive: colors.metal,
      emissiveIntensity: 0
    });
    const scrollMat = new THREE.MeshStandardMaterial({
      color: colors.blade,
      roughness: 0.72,
      metalness: 0.04,
      emissive: colors.metal,
      emissiveIntensity: 0
    });

    body.add(mesh(THREE, lathe(THREE, [
      [0.04, 0.9], [0.15, 0.92], [0.17, 1.02], [0.175, 1.16], [0.19, 1.3], [0.175, 1.4], [0.12, 1.46], [0.06, 1.5]
    ], 40), tunic));
    body.add(mesh(THREE, lathe(THREE, [
      [0.16, 0.78], [0.175, 0.86], [0.16, 0.94]
    ], 32), tunic));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.112, 32, 24), skin, [0, 1.66, 0.012], [0, 0, 0], [0.92, 1.08, 0.96]));
    body.add(mesh(THREE, new THREE.CylinderGeometry(0.048, 0.058, 0.09, 20), skin, [0, 1.535, 0]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.022, 14, 10), skin, [-0.108, 1.655, 0.01]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.022, 14, 10), skin, [0.108, 1.655, 0.01]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.018, 12, 10), skin, [0, 1.64, 0.108], [0, 0, 0], [0.7, 0.55, 0.8]));

    function capsule(radius, length, material, pos, rot) {
      const item = mesh(THREE, new THREE.CapsuleGeometry(radius, length, 8, 18), material, pos, rot);
      return item;
    }

    body.add(mesh(THREE, new THREE.SphereGeometry(0.058, 18, 14), skin, [-0.2, 1.4, 0]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.058, 18, 14), skin, [0.2, 1.4, 0]));
    body.add(capsule(0.044, 0.22, skin, [-0.27, 1.24, 0.02], [0.08, 0, 0.28]));
    body.add(capsule(0.038, 0.2, skin, [-0.36, 0.98, 0.08], [0.22, 0.08, 0.12]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.04, 16, 12), skin, [-0.42, 0.82, 0.14], [0, 0, 0], [0.9, 1.15, 0.7]));
    body.add(capsule(0.044, 0.22, skin, [0.27, 1.24, 0.01], [0.06, 0, -0.26]));
    body.add(capsule(0.038, 0.2, skin, [0.36, 0.98, 0.06], [0.1, 0, -0.1]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.04, 16, 12), skin, [0.42, 0.82, 0.1], [0, 0, 0], [0.9, 1.15, 0.7]));

    body.add(mesh(THREE, new THREE.SphereGeometry(0.07, 16, 12), skin, [-0.09, 0.9, 0]));
    body.add(mesh(THREE, new THREE.SphereGeometry(0.07, 16, 12), skin, [0.09, 0.9, 0]));
    body.add(capsule(0.058, 0.28, skin, [-0.095, 0.68, 0.01], [0.04, 0, 0.03]));
    body.add(capsule(0.048, 0.26, skin, [-0.1, 0.36, 0.015], [0.02, 0, 0]));
    body.add(capsule(0.058, 0.28, skin, [0.095, 0.68, 0.01], [0.04, 0, -0.03]));
    body.add(capsule(0.048, 0.26, skin, [0.1, 0.36, 0.015], [0.02, 0, 0]));

    root.add(body);

    const girdle = new THREE.Group();
    girdle.userData.pieceId = "girdle";
    girdle.add(mesh(THREE, new THREE.TorusGeometry(0.185, 0.026, 14, 40), leather(), [0, 1.04, 0], [Math.PI / 2, 0, 0]));
    girdle.add(mesh(THREE, new THREE.CylinderGeometry(0.038, 0.038, 0.028, 18), metal(), [0, 1.04, 0.185], [Math.PI / 2, 0, 0]));
    girdle.add(mesh(THREE, new THREE.BoxGeometry(0.07, 0.05, 0.02), metal(), [0, 1.04, 0.2]));
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      girdle.add(mesh(
        THREE,
        new THREE.BoxGeometry(0.048, 0.15, 0.016),
        leather(),
        [Math.sin(angle) * 0.175, 0.93, Math.cos(angle) * 0.175],
        [0.1, angle, 0]
      ));
    }
    pieces.girdle = girdle;
    root.add(girdle);

    const breastplate = new THREE.Group();
    breastplate.userData.pieceId = "breastplate";
    breastplate.add(mesh(THREE, lathe(THREE, [
      [0.1, 1.12], [0.195, 1.14], [0.215, 1.24], [0.21, 1.34], [0.175, 1.42], [0.11, 1.47], [0.07, 1.49]
    ], 40), metal()));
    breastplate.add(mesh(THREE, new THREE.TorusGeometry(0.195, 0.012, 10, 36), metal(), [0, 1.2, 0], [Math.PI / 2, 0, 0]));
    breastplate.add(mesh(THREE, new THREE.TorusGeometry(0.2, 0.012, 10, 36), metal(), [0, 1.3, 0], [Math.PI / 2, 0, 0]));
    breastplate.add(mesh(THREE, new THREE.TorusGeometry(0.09, 0.016, 10, 24), metal(), [0, 1.48, 0], [Math.PI / 2, 0, 0]));
    breastplate.add(mesh(THREE, new THREE.BoxGeometry(0.07, 0.2, 0.035), metal(), [-0.195, 1.4, 0.01], [0.1, 0, 0.55]));
    breastplate.add(mesh(THREE, new THREE.BoxGeometry(0.07, 0.2, 0.035), metal(), [0.195, 1.4, 0.01], [0.1, 0, -0.55]));
    pieces.breastplate = breastplate;
    root.add(breastplate);

    const feet = new THREE.Group();
    feet.userData.pieceId = "feet";
    [-0.1, 0.1].forEach(function (x) {
      feet.add(mesh(THREE, new THREE.SphereGeometry(0.062, 18, 14), leather(), [x, 0.055, 0.045], [0, 0, 0], [1.05, 0.48, 1.85]));
      feet.add(mesh(THREE, new THREE.CylinderGeometry(0.05, 0.055, 0.15, 18), leather(), [x, 0.16, 0.01]));
      feet.add(mesh(THREE, new THREE.TorusGeometry(0.052, 0.009, 8, 18), leather(), [x, 0.2, 0.01], [Math.PI / 2, 0, 0]));
      feet.add(mesh(THREE, new THREE.TorusGeometry(0.05, 0.009, 8, 18), leather(), [x, 0.13, 0.015], [Math.PI / 2, 0, 0]));
      feet.add(mesh(THREE, new THREE.BoxGeometry(0.018, 0.12, 0.012), leather(), [x, 0.16, 0.055]));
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
    shield.position.set(-0.5, 1.08, 0.22);
    shield.rotation.set(0.06, 0.42, 0.02);
    pieces.shield = shield;
    root.add(shield);

    const helmet = new THREE.Group();
    helmet.userData.pieceId = "helmet";
    helmet.add(mesh(THREE, new THREE.SphereGeometry(0.124, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.55), metal(), [0, 1.678, 0.008], [0, 0, 0], [0.98, 0.92, 1.04]));
    helmet.add(mesh(THREE, new THREE.CylinderGeometry(0.128, 0.134, 0.03, 28), metal(), [0, 1.608, 0.01]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.19, 0.024, 0.046), metal(), [0, 1.582, 0.098]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.038, 0.15, 0.062), metal(), [-0.108, 1.53, 0.03], [0.12, 0.18, 0.1]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.038, 0.15, 0.062), metal(), [0.108, 1.53, 0.03], [0.12, -0.18, -0.1]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.14, 0.08, 0.04), metal(), [0, 1.538, -0.098], [0.4, 0, 0]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.024, 0.16, 0.26), crestMat, [0, 1.83, 0.01]));
    helmet.add(mesh(THREE, new THREE.BoxGeometry(0.02, 0.06, 0.07), crestMat, [0, 1.88, 0.13]));
    pieces.helmet = helmet;
    root.add(helmet);

    const sword = new THREE.Group();
    sword.userData.pieceId = "sword";
    sword.add(mesh(THREE, new THREE.BoxGeometry(0.032, 0.7, 0.01), bladeMat, [0, -0.32, 0]));
    sword.add(mesh(THREE, new THREE.ConeGeometry(0.018, 0.09, 12), bladeMat, [0, -0.71, 0], [Math.PI, 0, 0]));
    sword.add(mesh(THREE, new THREE.BoxGeometry(0.15, 0.022, 0.028), metal(), [0, 0.04, 0]));
    sword.add(mesh(THREE, new THREE.CylinderGeometry(0.016, 0.018, 0.13, 12), hiltMat, [0, 0.12, 0]));
    sword.add(mesh(THREE, new THREE.SphereGeometry(0.026, 14, 12), metal(), [0, 0.2, 0]));
    sword.position.set(0.43, 0.86, 0.12);
    sword.rotation.set(0.04, 0.02, -0.04);
    pieces.sword = sword;
    root.add(sword);

    const prayer = new THREE.Group();
    prayer.userData.pieceId = "prayer";
    prayer.add(mesh(THREE, new THREE.CylinderGeometry(0.022, 0.022, 0.18, 16), scrollMat, [-0.1, 0, 0], [Math.PI / 2, 0, 0]));
    prayer.add(mesh(THREE, new THREE.CylinderGeometry(0.022, 0.022, 0.18, 16), scrollMat, [0.1, 0, 0], [Math.PI / 2, 0, 0]));
    prayer.add(mesh(THREE, new THREE.BoxGeometry(0.18, 0.14, 0.006), scrollMat, [0, 0, 0.01]));
    prayer.position.set(0.64, 1.48, 0.1);
    prayer.rotation.set(0.1, -0.4, 0.05);
    pieces.prayer = prayer;
    root.add(prayer);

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

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
    const colors = readColors();
    scene.background = colors.bg;

    const hemi = new THREE.HemisphereLight(colors.hemiSky, colors.hemiGround, 0.85);
    const key = new THREE.DirectionalLight(colors.key, 1.35);
    key.position.set(2.2, 3.4, 2.6);
    const fill = new THREE.DirectionalLight(colors.fill, 0.45);
    fill.position.set(-2.4, 1.4, 1.2);
    const rim = new THREE.DirectionalLight(colors.rim, 0.55);
    rim.position.set(-0.4, 2.2, -2.6);
    scene.add(hemi, key, fill, rim);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 48),
      new THREE.MeshStandardMaterial({ color: colors.ground, roughness: 0.95, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const warrior = buildWarrior(THREE, colors);
    scene.add(warrior.root);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const defaultView = { theta: 0.38, phi: 1.22, radius: 3.9, target: new THREE.Vector3(0, 0.98, 0) };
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
      else if (id === "sword" || id === "prayer") goal.theta = 0.72;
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
      scene.background = colors.bg;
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
