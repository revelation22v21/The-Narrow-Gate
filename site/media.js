// Homepage latest-sermon video stage: swaps thumbnail into youtube-nocookie.com embed on click,
// and optionally upgrades from /api/latest when hosted on Cloudflare Workers.
(function () {
  "use strict";
  var still = document.getElementById("latestStill");
  var thumbBtn = document.getElementById("latestThumbBtn");
  var playBtn = document.getElementById("latestPlay");
  var titleEl = document.getElementById("latestTitle");
  var ytLink = document.getElementById("latestWatchLink");
  if (!still || !thumbBtn) return;

  var videoId = thumbBtn.getAttribute("data-id") || "zaT-pOHRGtQ";
  var videoTitle = titleEl ? titleEl.textContent.trim() : "Latest sermon";

  function playVideo() {
    if (still.querySelector("iframe")) return;
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(videoId) + "?autoplay=1&rel=0";
    iframe.title = videoTitle;
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;
    still.innerHTML = "";
    still.appendChild(iframe);
    if (playBtn) playBtn.hidden = true;
    iframe.focus();
  }

  thumbBtn.addEventListener("click", playVideo);
  if (playBtn) playBtn.addEventListener("click", playVideo);

  fetch("/api/latest", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data || !data.youtube || !data.youtube.id) return;
      videoId = data.youtube.id;
      if (data.youtube.title && titleEl) {
        videoTitle = data.youtube.title;
        titleEl.textContent = data.youtube.title;
      }
      thumbBtn.setAttribute("data-id", videoId);
      if (ytLink) ytLink.href = "https://www.youtube.com/watch?v=" + encodeURIComponent(videoId);
    })
    .catch(function () {});
})();
