/* Contradicting Bible Contradictions — reader controls, search, filters. No dependencies. */
(function () {
  "use strict";

  var root = document.documentElement;
  var KEY = "cbc-reader";
  var THEMES = ["parchment", "candlelight"];
  var FONTS = ["serif", "sans", "hyperlegible"];
  var WIDTHS = ["comfortable", "generous"];
  var SIZE_LABELS = ["84%", "92%", "100%", "111%", "121%"];
  var DEFAULT_SIZE = 2;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function save(prefs) {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* storage blocked: settings last for this page */ }
  }
  var prefs = load();

  function current() {
    return {
      theme: root.getAttribute("data-theme"),
      font: root.getAttribute("data-font"),
      size: parseInt(root.getAttribute("data-size"), 10),
      width: root.getAttribute("data-width")
    };
  }

  function sync() {
    var c = current();
    document.querySelectorAll("[data-set-theme]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-theme") === c.theme));
    });
    document.querySelectorAll("[data-set-font]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-font") === c.font));
    });
    document.querySelectorAll("[data-set-width]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-set-width") === c.width));
    });
    var val = document.getElementById("sizeVal");
    if (val) val.textContent = SIZE_LABELS[c.size];
    document.querySelectorAll(".ticks i").forEach(function (t, i) {
      t.classList.toggle("on", i <= c.size);
      t.classList.toggle("cur", i === c.size);
    });
    document.querySelectorAll("[data-size-step]").forEach(function (b) {
      var step = parseInt(b.getAttribute("data-size-step"), 10);
      b.disabled = step < 0 ? c.size <= 0 : c.size >= SIZE_LABELS.length - 1;
    });
  }

  function set(key, value) {
    if (key === "theme") {
      root.classList.add("theme-anim");
      window.setTimeout(function () { root.classList.remove("theme-anim"); }, 300);
    }
    root.setAttribute("data-" + key, String(value));
    prefs[key] = value;
    save(prefs);
    sync();
  }

  function reset() {
    prefs = {};
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    var dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", dark ? "candlelight" : "parchment");
    root.setAttribute("data-font", "serif");
    root.setAttribute("data-size", String(DEFAULT_SIZE));
    root.setAttribute("data-width", "comfortable");
    sync();
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-set-theme],[data-set-font],[data-set-width],[data-size-step]");
    if (!t) return;
    if (t.hasAttribute("data-set-theme")) {
      var th = t.getAttribute("data-set-theme");
      if (THEMES.indexOf(th) > -1) set("theme", th);
    } else if (t.hasAttribute("data-set-font")) {
      var f = t.getAttribute("data-set-font");
      if (FONTS.indexOf(f) > -1) set("font", f);
    } else if (t.hasAttribute("data-set-width")) {
      var w = t.getAttribute("data-set-width");
      if (WIDTHS.indexOf(w) > -1) set("width", w);
    } else {
      var next = current().size + parseInt(t.getAttribute("data-size-step"), 10);
      if (next >= 0 && next < SIZE_LABELS.length) set("size", next);
    }
  });

  // Follow the OS theme only while the reader hasn't picked one.
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onScheme = function (e) {
      if (!load().theme) { root.setAttribute("data-theme", e.matches ? "candlelight" : "parchment"); sync(); }
    };
    if (mq.addEventListener) mq.addEventListener("change", onScheme);
  }

  // Keep tabs in step when settings change elsewhere.
  window.addEventListener("storage", function (e) {
    if (e.key !== KEY) return;
    prefs = load();
    var dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", THEMES.indexOf(prefs.theme) > -1 ? prefs.theme : (dark ? "candlelight" : "parchment"));
    root.setAttribute("data-font", FONTS.indexOf(prefs.font) > -1 ? prefs.font : "serif");
    root.setAttribute("data-size", String(prefs.size >= 0 && prefs.size <= 4 ? prefs.size : DEFAULT_SIZE));
    root.setAttribute("data-width", WIDTHS.indexOf(prefs.width) > -1 ? prefs.width : "comfortable");
    sync();
  });

  // ——— Popover ———
  var aa = document.getElementById("aaBtn");
  var panel = document.getElementById("comfort");
  function setOpen(open, restoreFocus) {
    if (!panel) return;
    panel.classList.toggle("open", open);
    aa.setAttribute("aria-expanded", String(open));
    if (open) {
      var first = panel.querySelector('[aria-pressed="true"]') || panel.querySelector("button");
      if (first) first.focus({ preventScroll: true });
    } else if (restoreFocus) {
      aa.focus({ preventScroll: true });
    }
  }
  if (aa && panel) {
    aa.addEventListener("click", function () { setOpen(!panel.classList.contains("open"), false); });
    document.addEventListener("pointerdown", function (ev) {
      if (panel.classList.contains("open") && !panel.contains(ev.target) && !aa.contains(ev.target)) setOpen(false, false);
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && panel.classList.contains("open")) { setOpen(false, true); ev.stopPropagation(); }
    });
    panel.addEventListener("focusout", function (ev) {
      if (ev.relatedTarget && !panel.contains(ev.relatedTarget) && ev.relatedTarget !== aa) setOpen(false, false);
    });
    var resetBtn = document.getElementById("readerReset");
    if (resetBtn) resetBtn.addEventListener("click", reset);
  }
  sync();

  // ——— Reading progress ———
  var bar = document.getElementById("progress");
  var article = document.querySelector("article.article");
  if (bar && article) {
    var ticking = false;
    var update = function () {
      ticking = false;
      var rect = article.getBoundingClientRect();
      var total = rect.height - window.innerHeight;
      var p = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
      bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
    };
    var onScroll = function () { if (!ticking) { ticking = true; window.requestAnimationFrame(update); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }

  function norm(s) {
    return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[‘’ʼ`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-");
  }

  // "/" focuses search (or jumps to it from other pages).
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "/" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (document.activeElement && document.activeElement.isContentEditable)) return;
    var input = document.getElementById("q") || document.getElementById("bookQ");
    ev.preventDefault();
    if (input) { input.focus(); input.select(); }
    else {
      var home = document.querySelector(".wordmark");
      if (home) window.location.href = home.getAttribute("href") + "#search";
    }
  });

  // ——— Home: search, filters, sort ———
  var list = document.getElementById("alist");
  var q = document.getElementById("q");
  if (list && q) {
    var rows = Array.prototype.slice.call(list.children);
    var bySlug = {};
    (window.CBC_INDEX || []).forEach(function (a) { bySlug[a.s] = a; });
    rows.forEach(function (li) {
      var a = bySlug[li.getAttribute("data-slug")] || {};
      var title = li.querySelector(".t");
      li._title = title;
      li._titleText = title.textContent;
      li._hay = norm([a.t || li._titleText, (a.b || []).join(" "), (a.r || []).join(" "),
        a.n ? "sab " + a.n + " sab" + a.n : "", (a.c || []).join(" "), a.e || ""].join("   "));
      li._titleNorm = norm(li._titleText);
    });

    var LIMIT = 30;
    var state = { q: "", filter: "all", sort: "new", expanded: false };
    var wrap = document.getElementById("searchWrap");
    var count = document.getElementById("listCount");
    var empty = document.getElementById("empty");
    var moreWrap = document.getElementById("moreWrap");
    var moreBtn = document.getElementById("moreBtn");
    var sortSel = document.getElementById("sort");
    var pills = document.querySelectorAll("[data-filter]");

    var escapeHtml = function (s) {
      return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
    };
    var highlight = function (li, terms) {
      var text = li._titleText;
      if (!terms.length) { li._title.textContent = text; return; }
      // Mark ranges on the normalised title; normalisation keeps the length for these titles.
      var lower = li._titleNorm;
      if (lower.length !== text.length) { li._title.textContent = text; return; }
      var marks = new Array(text.length).fill(false);
      terms.forEach(function (t) {
        var i = lower.indexOf(t);
        while (t && i > -1) { for (var k = i; k < i + t.length; k++) marks[k] = true; i = lower.indexOf(t, i + t.length); }
      });
      var out = "", open = false;
      for (var i = 0; i < text.length; i++) {
        if (marks[i] && !open) { out += "<mark>"; open = true; }
        if (!marks[i] && open) { out += "</mark>"; open = false; }
        out += escapeHtml(text[i]);
      }
      if (open) out += "</mark>";
      li._title.innerHTML = out;
    };

    var sorted = function () {
      var r = rows.slice();
      if (state.sort === "old") r.reverse();
      else if (state.sort === "az") r.sort(function (a, b) { return a._titleText.localeCompare(b._titleText, "en", { sensitivity: "base" }); });
      return r;
    };

    var render = function () {
      var terms = norm(state.q).split(/\s+/).filter(Boolean);
      var matches = sorted().filter(function (li) {
        if (state.filter !== "all" && (" " + li.getAttribute("data-f") + " ").indexOf(" " + state.filter + " ") < 0) return false;
        return terms.every(function (t) { return li._hay.indexOf(t) > -1; });
      });
      var limited = !state.expanded && !terms.length && matches.length > LIMIT;
      var visible = limited ? matches.slice(0, LIMIT) : matches;
      var show = new Set(visible);
      var frag = document.createDocumentFragment();
      sorted().forEach(function (li) {
        li.hidden = !show.has(li);
        frag.appendChild(li);
        if (show.has(li)) highlight(li, terms);
      });
      list.appendChild(frag);
      var n = matches.length;
      if (terms.length) count.textContent = n + (n === 1 ? " result" : " results") + " for “" + state.q.trim() + "”";
      else if (limited) count.textContent = "Showing " + LIMIT + " of " + n + " articles";
      else count.textContent = n + (n === 1 ? " article" : " articles");
      empty.hidden = n > 0;
      moreWrap.hidden = !limited;
      if (limited) moreBtn.textContent = "Show all " + n + " articles";
      wrap.classList.toggle("has-q", state.q.length > 0);
    };

    var writeUrl = function () {
      try {
        var u = new URL(window.location.href);
        if (state.q) u.searchParams.set("q", state.q); else u.searchParams.delete("q");
        if (state.filter !== "all") u.searchParams.set("f", state.filter); else u.searchParams.delete("f");
        window.history.replaceState(null, "", u.toString());
      } catch (e) { /* file:// in some browsers */ }
    };

    var timer = 0;
    q.addEventListener("input", function () {
      state.q = q.value;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () { render(); writeUrl(); }, 60);
    });
    q.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && q.value) { q.value = ""; state.q = ""; render(); writeUrl(); ev.stopPropagation(); }
      if (ev.key === "Enter") {
        var first = list.querySelector("li:not([hidden]) a");
        if (first && state.q) first.focus();
      }
    });
    var clear = function () { q.value = ""; state.q = ""; render(); writeUrl(); q.focus(); };
    document.getElementById("qClear").addEventListener("click", clear);
    document.getElementById("emptyClear").addEventListener("click", function () {
      state.filter = "all";
      pills.forEach(function (p) { p.setAttribute("aria-pressed", String(p.getAttribute("data-filter") === "all")); });
      clear();
    });
    pills.forEach(function (p) {
      p.addEventListener("click", function () {
        state.filter = p.getAttribute("data-filter");
        state.expanded = false;
        pills.forEach(function (o) { o.setAttribute("aria-pressed", String(o === p)); });
        render(); writeUrl();
      });
    });
    document.querySelectorAll("[data-q]").forEach(function (h) {
      h.addEventListener("click", function () {
        q.value = h.getAttribute("data-q"); state.q = q.value; render(); writeUrl(); q.focus();
      });
    });
    sortSel.addEventListener("change", function () { state.sort = sortSel.value; render(); });
    moreBtn.addEventListener("click", function () { state.expanded = true; render(); });

    try {
      var params = new URL(window.location.href).searchParams;
      if (params.get("q")) { state.q = params.get("q"); q.value = state.q; }
      var f = params.get("f");
      if (f && document.querySelector('[data-filter="' + f.replace(/[^a-z]/g, "") + '"]')) {
        state.filter = f;
        pills.forEach(function (o) { o.setAttribute("aria-pressed", String(o.getAttribute("data-filter") === f)); });
      }
    } catch (e) { /* ignore */ }
    render();
    if (window.location.hash === "#search") { q.focus(); }
  }

  // ——— Books index: testament tabs + quick find ———
  var cols = document.getElementById("booksCols");
  var bookQ = document.getElementById("bookQ");
  if (cols && bookQ) {
    var tm = "all";
    var tabs = document.querySelectorAll("[data-tm]");
    var booksEmpty = document.getElementById("booksEmpty");
    var applyBooks = function () {
      var term = norm(bookQ.value.trim());
      var any = false;
      cols.querySelectorAll(".testament").forEach(function (sec) {
        var secOn = tm === "all" || sec.getAttribute("data-testament") === tm;
        var secAny = false;
        sec.querySelectorAll(".bgroup").forEach(function (g) {
          var gAny = false;
          g.querySelectorAll("li[data-name]").forEach(function (li) {
            var on = secOn && (!term || norm(li.getAttribute("data-name")).indexOf(term) > -1);
            li.hidden = !on;
            if (on) gAny = true;
          });
          g.hidden = !gAny;
          if (gAny) secAny = true;
        });
        sec.hidden = !secAny;
        if (secAny) any = true;
      });
      cols.style.gridTemplateColumns = tm === "all" ? "" : "minmax(0, 1fr)";
      booksEmpty.hidden = any;
    };
    tabs.forEach(function (b) {
      b.addEventListener("click", function () {
        tm = b.getAttribute("data-tm");
        tabs.forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
        applyBooks();
      });
    });
    bookQ.addEventListener("input", applyBooks);
    bookQ.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { bookQ.value = ""; applyBooks(); }
      if (ev.key === "Enter") {
        var first = cols.querySelector("li[data-name]:not([hidden]) a");
        if (first) first.click();
      }
    });
  }
})();
