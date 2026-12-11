// Sermon Archive: renders cards from /data/sermons.json (HTML holds the no-JS fallback).
// Click-to-play facade: clicking a thumbnail swaps in a youtube-nocookie.com player.
// Only one sermon plays at a time.
(function () {
  "use strict";
  var grid = document.getElementById("sermon-grid");
  if (!grid) return;

  var PLAY = '<span class="sermon-play-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8 5.5v13l11-6.5z"/></svg></span>';
  var MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return "";
    return MONTHS[+m[2] - 1] + " " + (+m[3]) + ", " + m[1];
  }

  function card(s) {
    var title = s.title || "Untitled sermon";
    var watch = "https://www.youtube.com/watch?v=" + encodeURIComponent(s.id);
    var thumb = s.thumb || ("/assets/sermons/" + encodeURIComponent(s.id) + ".jpg");
    var fallbackThumb = "https://i.ytimg.com/vi/" + encodeURIComponent(s.id) + "/hqdefault.jpg";
    var meta = [];
    var d = fmtDate(s.date);
    if (d) meta.push('<time datetime="' + esc(s.date) + '">' + esc(d) + "</time>");
    if (s.duration) meta.push("<span>" + esc(s.duration) + "</span>");
    return (
      '<li class="sermon-card">' +
        '<div class="sermon-media">' +
          '<button type="button" class="sermon-facade" data-id="' + esc(s.id) + '" aria-label="Play sermon: ' + esc(title) + '">' +
            '<img src="' + esc(thumb) + '" data-fallback="' + esc(fallbackThumb) + '" alt="" width="1280" height="720" loading="lazy" decoding="async">' +
            PLAY +
          "</button>" +
        "</div>" +
        '<div class="sermon-body">' +
          '<h2 class="sermon-title">' + esc(title) + "</h2>" +
          (meta.length ? '<p class="sermon-meta">' + meta.join('<span class="sermon-dot" aria-hidden="true">&middot;</span>') + "</p>" : "") +
          '<a class="sermon-yt" href="' + esc(watch) + '" target="_blank" rel="noopener">Watch on YouTube<span class="visually-hidden">: ' + esc(title) + " (opens in a new tab)</span></a>" +
        "</div>" +
      "</li>"
    );
  }

  function bindFallbacks() {
    grid.querySelectorAll(".sermon-facade img[data-fallback]").forEach(function (img) {
      img.addEventListener("error", function onErr() {
        var fb = img.getAttribute("data-fallback");
        if (fb && img.src !== fb) {
          img.removeAttribute("data-fallback");
          img.src = fb;
        } else {
          img.removeEventListener("error", onErr);
          img.src = "/assets/video-cover-800.jpg";
        }
      });
    });
  }

  function play(btn) {
    var media = btn.closest(".sermon-media");
    grid.querySelectorAll(".sermon-media iframe").forEach(function (f) {
      var m = f.closest(".sermon-media");
      if (m !== media && m.dataset.facade) m.innerHTML = m.dataset.facade;
    });
    if (!media.dataset.facade) media.dataset.facade = media.innerHTML;
    var id = btn.getAttribute("data-id");
    var title = (btn.getAttribute("aria-label") || "Sermon").replace(/^Play sermon: /, "");
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0";
    iframe.title = title;
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;
    media.innerHTML = "";
    media.appendChild(iframe);
    iframe.focus();
  }

  grid.addEventListener("click", function (e) {
    var btn = e.target.closest(".sermon-facade");
    if (btn) play(btn);
  });

  fetch("/data/sermons.json", { cache: "no-cache" })
    .then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    })
    .then(function (data) {
      var list = data && Array.isArray(data.sermons) ? data.sermons : null;
      if (!list) return;
      if (!list.length) {
        grid.innerHTML = '<li class="sermon-empty">No sermons archived yet.</li>';
        return;
      }
      grid.innerHTML = list.map(card).join("");
      bindFallbacks();
    })
    .catch(function () { /* keep the HTML fallback */ });
})();
