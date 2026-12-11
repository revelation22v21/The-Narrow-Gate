// Progressive enhancement for the homepage latest-video cover and Twitch live indicator.
// Works cleanly on static hosts: if /api/latest is absent, the cover and playlist remain.
(function () {
  "use strict";
  var video = document.querySelector(".video");
  var cover = video && video.querySelector(".video-cover");
  if (!cover) return;

  var playlist = video.getAttribute("data-playlist");
  var videoId = null;

  function play(event) {
    event.preventDefault();
    var iframe = document.createElement("iframe");
    iframe.src = videoId
      ? "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(videoId) + "?autoplay=1&rel=0"
      : "https://www.youtube-nocookie.com/embed/videoseries?list=" + playlist + "&autoplay=1";
    iframe.title = cover.getAttribute("aria-label").replace(/^Play /, "");
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;
    cover.replaceWith(iframe);
    iframe.focus();
  }

  cover.setAttribute("role", "button");
  cover.removeAttribute("target");
  cover.addEventListener("click", play);
  cover.addEventListener("keydown", function (event) {
    if (event.key === " ") play(event);
  });

  fetch("/api/latest", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (!data) return;
      var yt = data.youtube;
      if (yt && yt.id && yt.title) {
        videoId = yt.id;
        cover.querySelector(".cover-title").textContent = yt.title;
        cover.setAttribute("aria-label", "Play the latest video: " + yt.title);
      }
      var twitch = document.querySelector("[data-twitch-link]");
      if (twitch && data.twitch && data.twitch.live) {
        twitch.classList.add("is-live");
        twitch.setAttribute("aria-label", "Live now on Twitch (riggnaros_gg, opens in a new tab)");
      }
    })
    .catch(function () {});
})();
