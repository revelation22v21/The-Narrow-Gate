// Sermon Archive: renders a featured lead sermon + hairline-ruled editorial index
// from /data/sermons.json. Missing values render as an em dash.
(function () {
  "use strict";
  var mount = document.getElementById("sermon-archive");
  if (!mount) return;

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
    if (!m) return "\u2014";
    return MONTHS[+m[2] - 1] + " " + (+m[3]) + ", " + m[1];
  }

  function splitTitle(raw) {
    var t = (raw || "").trim() || "Untitled sermon";
    var idx = t.indexOf(" - ");
    if (idx > 0) {
      return { main: t.slice(0, idx), sub: t.slice(idx + 3) };
    }
    return { main: t, sub: "" };
  }

  function makeIframe(id, title) {
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0";
    iframe.title = title;
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allowFullscreen = true;
    return iframe;
  }

  function renderLead(s) {
    var parts = splitTitle(s.title);
    var date = fmtDate(s.date);
    var dur = s.duration || "\u2014";
    var watch = "https://www.youtube.com/watch?v=" + encodeURIComponent(s.id);
    var thumb = thumbFor(s);
    var fallback = ytFallback(s);
    return (
      '<article class="sermon-lead">' +
        '<div class="sermon-still">' +
          '<button type="button" data-lead-play="' + esc(s.id) + '" data-title="' + esc(s.title || "Untitled sermon") + '" aria-label="Play sermon video: ' + esc(parts.main) + '">' +
            '<img src="' + esc(thumb) + '" data-fallback="' + esc(fallback) + '" alt="" width="1280" height="720" decoding="async">' +
            '<span class="sermon-play-disc" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.14v13.72L19 12 8 5.14z"/></svg></span>' +
            '<span class="sermon-play-tag">' + esc(dur) + "</span>" +
          "</button>" +
        "</div>" +
        '<div>' +
          '<h2 class="sermon-lead-title">' + esc(parts.main) + "</h2>" +
          '<p class="sermon-lead-meta">' +
            '<time datetime="' + esc(s.date || "") + '">' + esc(date) + "</time> &middot; " + esc(dur) +
            (parts.sub ? '<span class="sermon-lead-church">' + esc(parts.sub) + "</span>" : "") +
          "</p>" +
          '<a class="quiet-link" href="' + esc(watch) + '" target="_blank" rel="noopener">YouTube &rarr;</a>' +
        "</div>" +
      "</article>"
    );
  }

  function thumbFor(s) {
    return s.thumb || ("/assets/sermons/" + encodeURIComponent(s.id) + ".jpg");
  }

  function ytFallback(s) {
    return "https://i.ytimg.com/vi/" + encodeURIComponent(s.id) + "/hqdefault.jpg";
  }

  function renderRow(s) {
    var parts = splitTitle(s.title);
    var date = fmtDate(s.date);
    var dur = s.duration || "\u2014";
    var watch = "https://www.youtube.com/watch?v=" + encodeURIComponent(s.id);
    return (
      '<li class="sermon-row-item">' +
        '<div class="sermon-row">' +
          '<img class="sermon-row-thumb" src="' + esc(thumbFor(s)) + '" data-fallback="' + esc(ytFallback(s)) + '" alt="" width="1280" height="720" decoding="async">' +
          '<time class="sermon-row-date" datetime="' + esc(s.date || "") + '">' + esc(date) + "</time>" +
          '<div class="sermon-row-title-wrap">' +
            '<h2 class="sermon-row-title">' + esc(parts.main) + "</h2>" +
            (parts.sub ? '<span class="sermon-row-sub">' + esc(parts.sub) + "</span>" : "") +
          "</div>" +
          '<span class="sermon-row-dur">' + esc(dur) + "</span>" +
          '<div class="sermon-row-actions">' +
            '<button type="button" class="sermon-row-btn" data-row-play="' + esc(s.id) + '" data-title="' + esc(s.title || "Untitled sermon") + '" aria-expanded="false">Play</button>' +
            '<a class="sermon-row-yt" href="' + esc(watch) + '" target="_blank" rel="noopener">YouTube<span class="visually-hidden">: ' + esc(parts.main) + " (opens in a new tab)</span></a>" +
          "</div>" +
        "</div>" +
        '<div class="sermon-row-player" hidden></div>' +
      "</li>"
    );
  }

  function bindFallbacks() {
    mount.querySelectorAll("img[data-fallback]").forEach(function (img) {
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

  function clearRowPlayers(exceptSlot) {
    mount.querySelectorAll(".sermon-row-player").forEach(function (slot) {
      if (slot !== exceptSlot && !slot.hidden) {
        slot.innerHTML = "";
        slot.hidden = true;
        var item = slot.closest(".sermon-row-item");
        var b = item && item.querySelector("[data-row-play]");
        if (b) { b.textContent = "Play"; b.setAttribute("aria-expanded", "false"); }
      }
    });
  }

  mount.addEventListener("click", function (ev) {
    var leadBtn = ev.target.closest("[data-lead-play]");
    if (leadBtn) {
      clearRowPlayers(null);
      var still = leadBtn.closest(".sermon-still");
      if (!still) return;
      var id = leadBtn.getAttribute("data-lead-play");
      var title = leadBtn.getAttribute("data-title") || "Sermon";
      still.innerHTML = "";
      var iframe = makeIframe(id, title);
      still.appendChild(iframe);
      iframe.focus();
      return;
    }

    var rowBtn = ev.target.closest("[data-row-play]");
    if (rowBtn) {
      var item = rowBtn.closest(".sermon-row-item");
      var slot = item && item.querySelector(".sermon-row-player");
      if (!slot) return;
      if (!slot.hidden) {
        slot.innerHTML = "";
        slot.hidden = true;
        rowBtn.textContent = "Play";
        rowBtn.setAttribute("aria-expanded", "false");
        return;
      }
      clearRowPlayers(slot);
      var wrap = document.createElement("div");
      wrap.className = "inline-player";
      var frame = makeIframe(rowBtn.getAttribute("data-row-play"), rowBtn.getAttribute("data-title") || "Sermon");
      wrap.appendChild(frame);
      slot.innerHTML = "";
      slot.appendChild(wrap);
      slot.hidden = false;
      rowBtn.textContent = "Close";
      rowBtn.setAttribute("aria-expanded", "true");
      frame.focus();
    }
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
        mount.innerHTML = '<p class="sermon-empty">No sermons archived yet.</p>';
        return;
      }
      var lead = renderLead(list[0]);
      var rest = list.slice(1);
      var rows = rest.length
        ? '<ul class="sermon-list">' + rest.map(renderRow).join("") + "</ul>"
        : "";
      mount.innerHTML = lead + rows;
      bindFallbacks();
    })
    .catch(function () { bindFallbacks(); });
})();
