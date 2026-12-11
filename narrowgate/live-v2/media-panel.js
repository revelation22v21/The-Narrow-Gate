// Rotating media panel: builds slides from /api/latest (YouTube latest upload, Twitch only when live).
(function () {
  "use strict";
  var INTERVAL = 7000;
  var panel = document.querySelector(".media-panel");
  if (!panel) return;
  var slidesEl = document.getElementById("slides");
  var controls = panel.querySelector(".panel-controls");
  var dotsEl = panel.querySelector(".panel-dots");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var YT_ICON_PLAY = '<span class="slide-play" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8 5.5v13l11-6.5z"/></svg></span>';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function slideHTML(item) {
    var thumb = item.thumb
      ? '<span class="slide-thumb"><img src="' + esc(item.thumb) + '" alt="" loading="lazy" decoding="async" width="480" height="360">' + (item.play ? YT_ICON_PLAY : "") + "</span>"
      : '<span class="slide-thumb slide-thumb--mark"><img src="/assets/mark-flat-transparent.svg" width="512" height="512" alt=""></span>';
    return (
      '<a class="slide-link" href="' + esc(item.url) + '" target="_blank" rel="noopener" aria-label="' + esc(item.label) + '">' +
      thumb +
      '<span class="slide-body"><span class="slide-source' + (item.live ? " slide-source--live" : "") + '">' + esc(item.source) + "</span>" +
      '<span class="slide-title">' + esc(item.title) + "</span></span></a>"
    );
  }

  var index = 0, timer = null, paused = false;

  function slides() { return Array.prototype.slice.call(slidesEl.querySelectorAll(".slide")); }

  function show(i) {
    var list = slides();
    if (!list.length) return;
    index = (i + list.length) % list.length;
    list.forEach(function (s, n) {
      var active = n === index;
      s.classList.toggle("is-active", active);
      s.setAttribute("aria-hidden", active ? "false" : "true");
      s.setAttribute("aria-label", n + 1 + " of " + list.length);
      var a = s.querySelector("a");
      if (a) a.tabIndex = active ? 0 : -1;
    });
    Array.prototype.forEach.call(dotsEl.children, function (d, n) {
      d.setAttribute("aria-selected", n === index ? "true" : "false");
    });
  }

  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function start() {
    stop();
    if (paused || reduceMotion.matches || slides().length < 2) return;
    timer = setInterval(function () { show(index + 1); }, INTERVAL);
  }

  function buildDots() {
    var list = slides();
    dotsEl.innerHTML = "";
    controls.hidden = list.length < 2;
    if (list.length < 2) return;
    list.forEach(function (s, n) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "panel-dot";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-label", "Show item " + (n + 1));
      b.addEventListener("click", function () { show(n); start(); });
      dotsEl.appendChild(b);
    });
  }

  Array.prototype.forEach.call(controls.querySelectorAll(".panel-btn"), function (btn) {
    btn.addEventListener("click", function () {
      show(index + parseInt(btn.getAttribute("data-dir"), 10));
      start();
    });
  });

  panel.addEventListener("mouseenter", function () { paused = true; stop(); });
  panel.addEventListener("mouseleave", function () { paused = false; start(); });
  panel.addEventListener("focusin", function () { paused = true; stop(); });
  panel.addEventListener("focusout", function (e) {
    if (!panel.contains(e.relatedTarget)) { paused = false; start(); }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop(); else start();
  });
  if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", start);

  function render(items) {
    if (!items.length) return; // keep fallback slide
    slidesEl.innerHTML = items.map(function (item) {
      return '<article class="slide" data-source="' + esc(item.key) + '" aria-roledescription="slide">' + slideHTML(item) + "</article>";
    }).join("");
    buildDots();
    show(0);
    start();
  }

  fetch("/api/latest", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data) return;
      var items = [];
      if (data.twitch && data.twitch.live) {
        items.push({
          key: "twitch",
          source: "Live now on Twitch",
          live: true,
          title: data.twitch.title || "revelation22v21 is live",
          url: data.twitch.url || "https://www.twitch.tv/revelation22v21",
          label: "Live now on Twitch: " + (data.twitch.title || "revelation22v21") + " (opens in a new tab)",
        });
      }
      if (data.youtube && data.youtube.id) {
        items.push({
          key: "youtube",
          source: "Latest on YouTube",
          title: data.youtube.title,
          thumb: data.youtube.thumb,
          play: true,
          url: data.youtube.url,
          label: "Latest YouTube video: " + data.youtube.title + " (opens in a new tab)",
        });
      }
      render(items);
    })
    .catch(function () { /* keep fallback */ });
})();
