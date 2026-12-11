// Minimal accessible mobile menu toggle for the single-row site header.
(function () {
  "use strict";
  var btn = document.getElementById("navToggle");
  var nav = document.getElementById("siteNav");
  if (!btn || !nav) return;

  function setOpen(open, restore) {
    document.documentElement.classList.toggle("nav-open", open);
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "Close" : "Menu";
    if (!open && restore) btn.focus();
  }

  btn.addEventListener("click", function () {
    setOpen(!document.documentElement.classList.contains("nav-open"), false);
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && document.documentElement.classList.contains("nav-open")) {
      setOpen(false, true);
    }
  });

  nav.addEventListener("click", function (ev) {
    if (ev.target.closest("a")) setOpen(false, false);
  });
})();
