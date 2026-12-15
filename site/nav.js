// Site-wide mobile menu drawer, top-right Light/Dark switcher, and Aa reading-settings popover.
// Shares localStorage key "cbc-reader" across the entire site including /bible/.
(function () {
  "use strict";
  var root = document.documentElement;
  var KEY = "cbc-reader";
  var THEMES = ["dark", "parchment"];
  var FONTS = ["serif", "sans", "hyperlegible"];
  var WIDTHS = ["comfortable", "generous"];
  var SIZE_LABELS = ["84%", "92%", "100%", "111%", "121%"];
  var DEFAULT_SIZE = 2;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function save(p) {
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* storage blocked */ }
  }

  var prefs = load();

  function applyPrefs(p, freezeTransition) {
    var raw = p.theme === "candlelight" ? "dark" : p.theme;
    var th = THEMES.indexOf(raw) > -1 ? raw : "parchment";
    var f = FONTS.indexOf(p.font) > -1 ? p.font : "serif";
    var s = (p.size >= 0 && p.size <= 4) ? p.size : DEFAULT_SIZE;
    var w = WIDTHS.indexOf(p.width) > -1 ? p.width : "comfortable";
    var themeChanged = root.getAttribute("data-theme") !== th;
    if (freezeTransition && themeChanged) {
      root.setAttribute("data-theme-switching", "");
    }
    root.setAttribute("data-theme", th);
    root.setAttribute("data-font", f);
    root.setAttribute("data-size", String(s));
    root.setAttribute("data-width", w);
    if (freezeTransition && themeChanged) {
      void root.offsetWidth;
      requestAnimationFrame(function () {
        root.removeAttribute("data-theme-switching");
      });
    }
  }

  function current() {
    var s = parseInt(root.getAttribute("data-size"), 10);
    return {
      theme: root.getAttribute("data-theme") === "parchment" ? "parchment" : "dark",
      font: FONTS.indexOf(root.getAttribute("data-font")) > -1 ? root.getAttribute("data-font") : "serif",
      size: (s >= 0 && s <= 4) ? s : DEFAULT_SIZE,
      width: root.getAttribute("data-width") === "generous" ? "generous" : "comfortable"
    };
  }

  applyPrefs(prefs);

  // --- Inject shared reading-settings popover next to #aaBtn ---
  var aa = document.getElementById("aaBtn");
  var panel = document.getElementById("comfort");
  if (aa && !panel) {
    var wrap = aa.parentElement;
    panel = document.createElement("div");
    panel.className = "comfort";
    panel.id = "comfort";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Reading settings");
    panel.innerHTML =
      '<div class="c-sec">' +
        '<div class="c-lbl">Reading mode</div>' +
        '<div class="seg seg-2" role="group" aria-label="Theme">' +
          '<button type="button" data-set-theme="dark" aria-pressed="false">Dark</button>' +
          '<button type="button" data-set-theme="parchment" aria-pressed="false">Parchment</button>' +
        '</div>' +
      '</div>' +
      '<div class="c-sec">' +
        '<div class="c-lbl"><span id="sizeLbl">Text size</span><output class="c-val" id="sizeVal" aria-live="polite">100%</output></div>' +
        '<div class="stepper" role="group" aria-labelledby="sizeLbl">' +
          '<button type="button" class="st-btn" data-size-step="-1" aria-label="Smaller text"><span class="sm">A</span></button>' +
          '<div class="ticks" aria-hidden="true"><i data-tick="0"></i><i data-tick="1"></i><i data-tick="2"></i><i data-tick="3"></i><i data-tick="4"></i></div>' +
          '<button type="button" class="st-btn" data-size-step="1" aria-label="Larger text"><span class="lg">A</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="c-sec">' +
        '<div class="c-lbl">Typeface</div>' +
        '<div class="seg seg-3" role="group" aria-label="Typeface">' +
          '<button type="button" data-set-font="serif" aria-pressed="false"><span class="f-serif">Serif</span></button>' +
          '<button type="button" data-set-font="sans" aria-pressed="false"><span class="f-sans">Sans</span></button>' +
          '<button type="button" data-set-font="hyperlegible" aria-pressed="false"><span class="f-hyper">Hyperlegible</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="c-sec">' +
        '<div class="c-lbl">Line width &amp; spacing</div>' +
        '<div class="seg seg-2" role="group" aria-label="Line width and spacing">' +
          '<button type="button" data-set-width="comfortable" aria-pressed="false">Comfortable <span class="n">68ch</span></button>' +
          '<button type="button" data-set-width="generous" aria-pressed="false">Generous <span class="n">78ch</span></button>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="c-reset" id="readerReset">Reset to defaults</button>';
    if (wrap) wrap.appendChild(panel);
  }

  var themeBtn = document.getElementById("siteThemeToggle");

  function sync() {
    var c = current();
    var isLight = c.theme === "parchment";
    if (themeBtn) {
      themeBtn.setAttribute("aria-pressed", String(isLight));
      themeBtn.setAttribute("aria-label", isLight ? "Switch to dark mode" : "Switch to light mode");
    }
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      var ground = getComputedStyle(root).getPropertyValue("--bg-ground").trim();
      if (ground) themeMeta.setAttribute("content", ground);
    }
    if (!panel) return;
    panel.querySelectorAll("[data-set-theme]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-theme") === c.theme));
    });
    panel.querySelectorAll("[data-set-font]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-font") === c.font));
    });
    panel.querySelectorAll("[data-set-width]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-width") === c.width));
    });
    var val = document.getElementById("sizeVal");
    if (val) val.textContent = SIZE_LABELS[c.size];
    panel.querySelectorAll(".ticks i").forEach(function (t, i) {
      t.classList.toggle("on", i <= c.size);
      t.classList.toggle("cur", i === c.size);
    });
    panel.querySelectorAll("[data-size-step]").forEach(function (b) {
      var step = parseInt(b.getAttribute("data-size-step"), 10);
      b.disabled = step < 0 ? c.size <= 0 : c.size >= SIZE_LABELS.length - 1;
    });
  }

  function setPref(key, value) {
    var freeze = key === "theme" && root.getAttribute("data-theme") !== String(value);
    if (freeze) root.setAttribute("data-theme-switching", "");
    root.setAttribute("data-" + key, String(value));
    prefs[key] = value;
    save(prefs);
    sync();
    if (freeze) {
      void root.offsetWidth;
      requestAnimationFrame(function () {
        root.removeAttribute("data-theme-switching");
      });
    }
  }

  function resetPrefs() {
    prefs = {};
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    applyPrefs(prefs, true);
    sync();
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      setPref("theme", current().theme === "parchment" ? "dark" : "parchment");
    });
  }

  function setPanelOpen(open, restoreFocus) {
    if (!panel || !aa) return;
    panel.classList.toggle("open", open);
    panel.inert = !open;
    aa.setAttribute("aria-expanded", String(open));
    if (open) {
      var first = panel.querySelector('[aria-pressed="true"]') || panel.querySelector("button");
      if (first) first.focus({ preventScroll: true });
    } else if (restoreFocus) {
      aa.focus({ preventScroll: true });
    }
  }

  if (aa && panel) {
    panel.inert = true;
    aa.addEventListener("click", function () {
      setPanelOpen(!panel.classList.contains("open"), false);
    });
    panel.addEventListener("click", function (ev) {
      var t = ev.target.closest("[data-set-theme],[data-set-font],[data-set-width],[data-size-step],#readerReset");
      if (!t) return;
      if (t.id === "readerReset") {
        resetPrefs();
      } else if (t.hasAttribute("data-set-theme")) {
        var th = t.getAttribute("data-set-theme");
        if (THEMES.indexOf(th) > -1) setPref("theme", th);
      } else if (t.hasAttribute("data-set-font")) {
        var f = t.getAttribute("data-set-font");
        if (FONTS.indexOf(f) > -1) setPref("font", f);
      } else if (t.hasAttribute("data-set-width")) {
        var w = t.getAttribute("data-set-width");
        if (WIDTHS.indexOf(w) > -1) setPref("width", w);
      } else {
        var next = current().size + parseInt(t.getAttribute("data-size-step"), 10);
        if (next >= 0 && next < SIZE_LABELS.length) setPref("size", next);
      }
    });
    document.addEventListener("pointerdown", function (ev) {
      if (panel.classList.contains("open") && !panel.contains(ev.target) && !aa.contains(ev.target)) {
        setPanelOpen(false, false);
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && panel.classList.contains("open")) {
        setPanelOpen(false, true);
        ev.stopPropagation();
      }
    });
    panel.addEventListener("focusout", function (ev) {
      if (ev.relatedTarget && !panel.contains(ev.relatedTarget) && ev.relatedTarget !== aa) {
        setPanelOpen(false, false);
      }
    });
  }

  window.addEventListener("storage", function (ev) {
    if (ev.key !== KEY) return;
    prefs = load();
    applyPrefs(prefs);
    sync();
  });

  sync();

  // --- Mobile menu drawer ---
  var btn = document.getElementById("navToggle");
  var nav = document.getElementById("siteNav");
  var header = document.querySelector(".site-header");
  if (!btn || !nav) return;

  function drawerFocusables() {
    var scope = header || nav;
    return Array.prototype.slice.call(
      scope.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) {
      return el.getClientRects().length > 0 && !el.hidden;
    });
  }

  function setOpen(open, restore) {
    if (open && panel && panel.classList.contains("open")) setPanelOpen(false, false);
    root.classList.toggle("nav-open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "Close" : "Menu";
    if (open) {
      var firstLink = nav.querySelector("a[href]");
      if (firstLink) firstLink.focus();
    } else if (restore) {
      btn.focus();
    }
  }

  btn.addEventListener("click", function () {
    var opening = !root.classList.contains("nav-open");
    setOpen(opening, !opening);
  });

  document.addEventListener("keydown", function (ev) {
    if (!root.classList.contains("nav-open")) return;
    if (ev.key === "Escape") {
      setOpen(false, true);
      return;
    }
    if (ev.key === "Tab") {
      var items = drawerFocusables();
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      if (ev.shiftKey && (document.activeElement === first || !items.includes(document.activeElement))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && (document.activeElement === last || !items.includes(document.activeElement))) {
        ev.preventDefault();
        first.focus();
      }
    }
  });

  nav.addEventListener("click", function (ev) {
    if (ev.target.closest("a")) setOpen(false, false);
  });
})();

if (document.querySelector('a[href*="biblegateway.com/passage/"], .cited-list')) {
  import("/scripture.js").then(({ enhanceScripture }) => enhanceScripture()).catch(() => {});
}
