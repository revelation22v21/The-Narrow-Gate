// Site-wide mobile menu drawer + top-right Light/Dark theme switcher.
// Shares localStorage key "cbc-reader" with /bible/ reading settings.
(function () {
  "use strict";
  var root = document.documentElement;
  var KEY = "cbc-reader";

  // --- Theme toggle ---
  var themeBtn = document.getElementById("siteThemeToggle");
  function readPrefs() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function saveTheme(th) {
    var p = readPrefs();
    p.theme = th;
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* storage blocked */ }
  }
  function syncThemeBtn() {
    if (!themeBtn) return;
    var isLight = root.getAttribute("data-theme") === "parchment";
    var label = themeBtn.querySelector(".theme-switch-label");
    if (label) label.textContent = isLight ? "Dark" : "Light";
    else themeBtn.textContent = isLight ? "Dark" : "Light";
    themeBtn.setAttribute("aria-pressed", String(isLight));
    themeBtn.setAttribute("aria-label", isLight ? "Switch to dark mode" : "Switch to light mode");
  }
  function setTheme(th) {
    if (th === "parchment") root.setAttribute("data-theme", "parchment");
    else root.setAttribute("data-theme", "dark");
    saveTheme(th);
    syncThemeBtn();
    window.dispatchEvent(new CustomEvent("tng:theme", { detail: { theme: th } }));
  }

  if (themeBtn) {
    syncThemeBtn();
    themeBtn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "parchment" ? "dark" : "parchment";
      setTheme(next);
    });
  }
  window.addEventListener("tng:theme", syncThemeBtn);
  window.addEventListener("storage", function (ev) {
    if (ev.key !== KEY) return;
    var p = readPrefs();
    root.setAttribute("data-theme", p.theme === "parchment" ? "parchment" : "dark");
    syncThemeBtn();
  });

  // --- Mobile menu drawer ---
  var btn = document.getElementById("navToggle");
  var nav = document.getElementById("siteNav");
  if (!btn || !nav) return;

  function setOpen(open, restore) {
    root.classList.toggle("nav-open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "Close" : "Menu";
    if (!open && restore) btn.focus();
  }

  btn.addEventListener("click", function () {
    setOpen(!root.classList.contains("nav-open"), false);
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && root.classList.contains("nav-open")) {
      setOpen(false, true);
    }
  });

  nav.addEventListener("click", function (ev) {
    if (ev.target.closest("a")) setOpen(false, false);
  });
})();
