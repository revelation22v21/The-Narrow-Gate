// Homepage latest-sermon editorial row: plays inline via youtube-nocookie.com,
// and upgrades from /api/latest when hosted on Cloudflare Workers.
(function () {
  "use strict";
  var btn = document.getElementById("latestPlay");
  var slot = document.getElementById("latestPlayer");
  var titleEl = document.getElementById("latestTitle");
  if (!btn || !slot) return;

  var videoId = btn.getAttribute("data-id") || "zaT-pOHRGtQ";
  var videoTitle = titleEl ? titleEl.textContent.trim() : "Latest sermon";

  btn.addEventListener("click", function () {
    if (!slot.hidden) {
      slot.innerHTML = "";
      slot.hidden = true;
      btn.textContent = "Play";
      btn.setAttribute("aria-expanded", "false");
      return;
    }
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(videoId) + "?autoplay=1&rel=0";
    iframe.title = videoTitle;
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;
    slot.innerHTML = "";
    slot.appendChild(iframe);
    slot.hidden = false;
    btn.textContent = "Close";
    btn.setAttribute("aria-expanded", "true");
    iframe.focus();
  });

  fetch("/api/latest", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.youtube || !data.youtube.id) return;
      videoId = data.youtube.id;
      if (data.youtube.title && titleEl) {
        videoTitle = data.youtube.title;
        titleEl.textContent = data.youtube.title;
      }
      btn.setAttribute("data-id", videoId);
    })
    .catch(function () {});
})();
