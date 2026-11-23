(function(){
"use strict";
const D = JSON.parse(document.getElementById("data").textContent);
const RECIPE = JSON.parse(document.getElementById("recipe").textContent);
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmt = n => n.toLocaleString("en-GB");
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : (many || one + "s")}`;

const ABBR = ["Gen","Ex","Lev","Num","Deut","Josh","Judg","Ruth","1 Sam","2 Sam","1 Kgs","2 Kgs","1 Chr","2 Chr","Ezra","Neh","Esth","Job","Ps","Prov","Eccl","Song","Isa","Jer","Lam","Ezek","Dan","Hos","Joel","Amos","Obad","Jonah","Mic","Nah","Hab","Zeph","Hag","Zech","Mal","Matt","Mark","Luke","John","Acts","Rom","1 Cor","2 Cor","Gal","Eph","Phil","Col","1 Th","2 Th","1 Tim","2 Tim","Titus","Phlm","Heb","Jas","1 Pet","2 Pet","1 Jn","2 Jn","3 Jn","Jude","Rev"];
const EXTRA = {mt:"Matthew",mk:"Mark",lk:"Luke",jn:"John",jhn:"John",ex:"Exodus",exod:"Exodus",dt:"Deuteronomy",jdg:"Judges",jg:"Judges",
  psalm:"Psalms",psa:"Psalms",pss:"Psalms",qoh:"Ecclesiastes",sos:"Song of Solomon",songofsongs:"Song of Solomon",canticles:"Song of Solomon",
  rv:"Revelation",re:"Revelation",revelations:"Revelation",phm:"Philemon",philem:"Philemon",php:"Philippians",jas:"James",jm:"James",
  "1jn":"1 John","2jn":"2 John","3jn":"3 John","1jo":"1 John","1pt":"1 Peter","2pt":"2 Peter","1th":"1 Thessalonians","2th":"2 Thessalonians",
  "1ki":"1 Kings","2ki":"2 Kings","1kgs":"1 Kings","2kgs":"2 Kings","1sa":"1 Samuel","2sa":"2 Samuel","1ch":"1 Chronicles","2ch":"2 Chronicles",
  ac:"Acts",ro:"Romans",ga:"Galatians",ep:"Ephesians",col:"Colossians",heb:"Hebrews",ezk:"Ezekiel",eze:"Ezekiel",am:"Amos",ob:"Obadiah",
  jon:"Jonah",mic:"Micah",zep:"Zephaniah",hag:"Haggai",zec:"Zechariah",mal:"Malachi",song:"Song of Solomon"};

/* ——— model ——— */
const books = D.books, arts = D.arts;
const bySlug = {}, byName = {}, artBySlug = {};
books.forEach((b, i) => { b.i = i; b.ab = ABBR[i]; bySlug[b.s] = b; byName[b.n] = b; });
arts.forEach((a, i) => { a.i = i; artBySlug[a.s] = a; });
const quoteAt = {};
arts.forEach(a => a.sides.forEach((s, j) => s.p.forEach(pt => { if (pt.k && pt.q && !quoteAt[pt.k]) quoteAt[pt.k] = {pt, s, a, j}; })));
const level = n => n === 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 11 ? 3 : 4;
books.forEach(b => {
  b.chs = [];
  for (let c = 1; c <= b.ch; c++) {
    const vs = b.h[c] || {};
    const set = new Set(); Object.values(vs).forEach(l => l.forEach(x => set.add(x)));
    b.chs[c] = {n: set.size, verses: Object.keys(vs).length, set};
  }
});
const bookLevel = n => n === 0 ? 0 : n <= 5 ? 1 : n <= 20 ? 2 : n <= 45 ? 3 : 4;
const REF_RE = /^(.+?) (\d+)(?::(\d+)(?:[-–](?:(\d+):)?(\d+))?)?$/;
function splitRef(r) {
  const m = REF_RE.exec(r); if (!m || !byName[m[1]]) return null;
  return {b: byName[m[1]], c: +m[2], v: m[3] ? +m[3] : 0};
}
function shortTitle(a) {
  let m = /^SAB Contradictions (\d+)\s*[-–]\s*(\d+)/i.exec(a.t); if (m) return `SAB ${m[1]}–${m[2]}`;
  m = /^(\d+)\s*[-–]\s*(\d+) of 101 Islamic/i.exec(a.t); if (m) return `Islamic ${m[1]}–${m[2]}`;
  return a.t;
}
function chapterHref(b, c, v) { return `#b/${b.s}/${c}${v ? "/" + v : ""}`; }
function refHref(r) { const p = splitRef(r); return p ? chapterHref(p.b, p.c, p.v) : null; }
function artHref(a, from) { return `#a/${a.s}${from ? "?from=" + encodeURIComponent(from) : ""}`; }
const verseNums = html => html.replace(/(<blockquote><p>|<br\/?>\s*)(<em>)?(\d{1,3})\s(?=\S)/g, '$1$2<sup class="vn">$3</sup>');
const ribbon = '<span class="ribbon" aria-hidden="true"></span>';
const emblem = b => `<svg class="emblem" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${b.e}</svg>`;

/* ——— theme ——— */
const root = document.documentElement, mq = matchMedia("(prefers-color-scheme: dark)");
const THEME_NAMES = {system: "System", light: "Light", dark: "Dark"};
const ICONS = {
  system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/></svg>',
  light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>',
  dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/></svg>'};
const ORDER = ["system", "light", "dark"];
function applyTheme(p, save) {
  root.classList.add("notrans");
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("notrans")));
  root.dataset.pref = p;
  root.dataset.theme = p === "system" ? (mq.matches ? "dark" : "light") : p;
  if (document.body.dataset.view === "bound") syncBoundTheme(true);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg").trim()));
  if (save) { try { localStorage.setItem("cbc-v4-theme", p); } catch (e) {} }
  const next = ORDER[(ORDER.indexOf(p) + 1) % 3];
  const btn = $("#themebtn");
  btn.innerHTML = ICONS[p];
  btn.setAttribute("aria-label", `Theme: ${THEME_NAMES[p]}. Switch to ${THEME_NAMES[next]}`);
  btn.title = `Theme: ${THEME_NAMES[p]}`;
  document.querySelectorAll('#themes input').forEach(i => { i.checked = i.value === p; });
}
mq.addEventListener("change", () => { if (root.dataset.pref === "system") applyTheme("system"); });
$("#themebtn").addEventListener("click", () => applyTheme(ORDER[(ORDER.indexOf(root.dataset.pref) + 1) % 3], true));
$("#themes").addEventListener("change", e => applyTheme(e.target.value, true));
applyTheme(root.dataset.pref || "system");

/* ——— footer facts ——— */
{
  const cited = books.filter(b => b.c > 0).length;
  let chs = 0; books.forEach(b => b.chs.forEach(c => { if (c && c.n) chs++; }));
  $("#n-arts").textContent = arts.length;
  $("#stats").textContent = `${fmt(D.total_refs)} citations · ${cited} of 66 books · ${fmt(chs)} chapters`;
}
/* ——— drawer: site nav and all 66 books. The base layout hides it; a variant shows .site-menu to open it, or pins it as a rail ——— */
const drawer = $("#drawer"), drawerBtn = $("[data-drawer-toggle]");
{
  let list = "", g = null;
  books.forEach(b => {
    if (b.g !== g) { if (g) list += "</ul>"; g = b.g; list += `<h3>${esc(g)}</h3><ul>`; }
    list += `<li><a href="#b/${b.s}" data-drawer-book="${b.s}" data-count="${b.c}">${esc(b.n)}<span aria-hidden="true">${b.c}</span></a></li>`;
  });
  drawer.innerHTML = `<div class="drawer-head"><h2>Contents</h2><button class="icon-btn" type="button" data-drawer-close aria-label="Close menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <nav class="drawer-nav" aria-label="Pages">${$(".site-nav").innerHTML}</nav><div class="drawer-books">${list}</ul></div>`;
}
function openDrawer() { drawer.dataset.open = ""; drawerBtn.setAttribute("aria-expanded", "true"); drawer.querySelector("a,button").focus(); }
function closeDrawer(refocus) {
  if (!("open" in drawer.dataset)) return;
  delete drawer.dataset.open; drawerBtn.setAttribute("aria-expanded", "false");
  if (refocus) drawerBtn.focus();
}
drawerBtn.addEventListener("click", () => ("open" in drawer.dataset ? closeDrawer(true) : openDrawer()));
document.addEventListener("click", e => {
  if (e.target.closest("[data-drawer-close]")) closeDrawer(true);
  else if (e.target.closest("#drawer a")) closeDrawer(false);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && "open" in drawer.dataset) { e.stopPropagation(); closeDrawer(true); } }, true);

/* ——— versions: recipe fonts and tokens are pinned to <html data-variant>; site.html can switch them at runtime ——— */
const rec = () => RECIPE.all[root.dataset.variant] || Object.values(RECIPE.all)[0];
const VARIANTS = {};
let activeVariant = null;
function enterVariant(nn) {
  if (activeVariant === nn) return;
  const prev = VARIANTS[activeVariant];
  if (prev && prev.onLeave) prev.onLeave();
  activeVariant = nn;
  const next = VARIANTS[nn];
  if (next && next.onEnter) next.onEnter();
}
function defineVariant(nn, factory) {
  VARIANTS[nn] = factory(window.CBC) || {};
  if (nn === root.dataset.variant) { activeVariant = null; enterVariant(nn); }
}
function showSetIn() {
  const r = rec();
  $("[data-setin]").textContent = "Set in " + [...new Set([r.read.family, r.ui.family, r.mono.family])].join(" · ");
  const cur = $("[data-vs-cur]");
  if (cur) cur.innerHTML = `<span class="vs-cur-nn">${r.nn}</span><span class="vs-cur-name"> ${esc(r.name)}</span>`;
  document.querySelectorAll(".vs-menu [data-v]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.v === r.nn)));
}
function loadFonts(nn) {
  if (document.querySelector(`link[data-fonts="${nn}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = RECIPE.all[nn].fonts; l.dataset.fonts = nn;
  document.head.appendChild(l);
}
function keepVersion(nn) {  // ?v=NN survives hash routes because they never touch location.search
  try { localStorage.setItem("cbc-v4-version", nn); } catch (e) {}
  const q = new URLSearchParams(location.search);
  if (q.get("v") === nn) return;
  q.set("v", nn);
  history.replaceState(history.state, "", `${location.pathname}?${q}${location.hash}`);
}
function setVariant(nn) {
  if (!RECIPE.all[nn]) return;
  keepVersion(nn);
  if (nn === root.dataset.variant) return;
  loadFonts(nn);
  root.dataset.variant = nn;
  root.dataset.layout = RECIPE.all[nn].layout;
  enterVariant(nn);
  showSetIn();
  render();
}
if (RECIPE.site) {
  const sw = $(".vswitch"), btn = $(".vs-btn", sw), menu = $(".vs-menu", sw);
  const items = () => [...menu.querySelectorAll("[data-v]")];
  const close = refocus => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); if (refocus) btn.focus(); };
  btn.addEventListener("click", () => {
    if (!menu.hidden) return close(false);
    menu.hidden = false; btn.setAttribute("aria-expanded", "true");
    (items().find(b => b.getAttribute("aria-checked") === "true") || items()[0]).focus();
  });
  menu.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b) { close(true); setVariant(b.dataset.v); } });
  menu.addEventListener("keydown", e => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); list[(i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length].focus(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); list[e.key === "Home" ? 0 : list.length - 1].focus(); }
    else if (e.key === "Escape" || e.key === "Tab") close(e.key === "Escape");
  });
  document.addEventListener("click", e => { if (!menu.hidden && !sw.contains(e.target)) close(false); });
  keepVersion(root.dataset.variant);
}
showSetIn();

/* ——— hooks for variant scripts: window.CBC, CBC.defineVariant and a "cbc:render" event after every view ——— */
window.CBC = {data: D, books, arts, recipe: () => rec(), esc, splitRef, chapterHref, artHref, emblem, openDrawer, closeDrawer, defineVariant, setVariant,
  variant: () => root.dataset.variant, view: () => current && current.view, render: () => render()};
/* ——— views ——— */
function spine(b) {
  const l = bookLevel(b.c), h = Math.round(58 + b.c * 2.6);
  return `<a class="spine" href="#b/${b.s}" data-book="${b.s}" data-testament="${b.t}" data-count="${b.c}" data-l="${l}" style="height:${h}px" aria-label="${esc(b.n)}, ${plural(b.c, "article")}" title="${esc(b.n)}"><span class="ab" aria-hidden="true">${esc(b.ab)}</span><span class="ct" aria-hidden="true">${b.c}</span></a>`;
}
function viewHome() {
  const v = D.verses[Math.floor(Math.random() * D.verses.length)];
  const p = splitRef(v.r.replace("Psalm ", "Psalms ").replace(/[–-]\d+$/, ""));
  const vlink = p ? `<a href="${chapterHref(p.b, p.c, p.v)}">${esc(v.r)}</a>` : esc(v.r);
  const groupsOf = t => {
    const out = []; books.filter(b => b.t === t).forEach(b => { let g = out[out.length - 1]; if (!g || g.name !== b.g) out.push(g = {name: b.g, books: []}); g.books.push(b); });
    return out.map(g => `<div class="group" data-group="${g.name}"><div class="spines">${g.books.map(spine).join("")}</div><span class="group-name">${g.name}</span></div>`).join("");
  };
  const all = [];
  books.forEach(b => b.chs.forEach((c, n) => { if (c && c.n) all.push({b, c: n, n: c.n}); }));
  all.sort((x, y) => y.n - x.n || x.b.i - y.b.i);
  const hot = all.slice(0, 8).map(x => `<li><a href="${chapterHref(x.b, x.c)}"><span class="num">${x.c}</span><span class="bk">${esc(x.b.n)}</span><span class="ct">${plural(x.n, "article")}</span></a></li>`).join("");
  const ot = books.filter(b => b.t === "OT").reduce((s, b) => s + b.c, 0);
  return {view: "home", nav: "home", title: "Contradicting Bible Contradictions", loc: "", html: `
  <h1 class="vh" tabindex="-1">Contradicting Bible Contradictions</h1>
  <section class="open">
    <figure class="verse"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${v.e}</svg>
      <blockquote>${v.t}</blockquote><figcaption>${vlink} · KJV</figcaption></figure>
  </section>
  <section class="shelves" aria-labelledby="shelf-ot">
    <div class="shelf-head"><h2 id="shelf-ot">Old Testament</h2></div>
    <div class="shelf" data-shelf="OT">${groupsOf("OT")}</div>
    <div class="shelf-head"><h2>New Testament</h2></div>
    <div class="shelf" data-shelf="NT">${groupsOf("NT")}</div>
    <p class="shelf-note">Height shows how many articles cite each book.</p>
  </section>
  <section class="hot" aria-labelledby="hot-h">
    <div class="shelf-head"><h2 id="hot-h">Most-cited chapters</h2><a href="#canon" class="mono" style="font-size:.875rem">All chapters</a></div>
    <ol>${hot}</ol>
  </section>`};
}
function strip(b, cur) {
  let s = "";
  for (let c = 1; c <= b.ch; c++) {
    const n = b.chs[c].n;
    s += n ? `<a href="${chapterHref(b, c)}" data-l="${level(n)}"${c === cur ? ' aria-current="page"' : ""} aria-label="${esc(b.n)} ${c}, ${plural(n, "article")}" title="${esc(b.n)} ${c} · ${n}"></a>`
           : `<span aria-hidden="true" title="${esc(b.n)} ${c}"></span>`;
  }
  return `<div class="strip">${s}</div>`;
}
const LEGEND = `<div class="legend" aria-label="Articles per chapter"><i class="l0"></i><span>0</span><i class="l1"></i><span>1–2</span><i class="l2"></i><span>3–5</span><i class="l3"></i><span>6–11</span><i class="l4"></i><span>12+</span></div>`;
function viewCanon() {
  let html = `<div class="bookhead"><div><p class="eyebrow">All 66 books</p><h1 tabindex="-1">Every book, by chapter</h1>
    <p class="lede">Each square is one chapter. Darker squares appear in more articles; empty ones have none.</p></div>${LEGEND}</div>`;
  let g = null;
  books.forEach(b => {
    if (b.g !== g) { if (g) html += `</div>`; g = b.g; html += `<div class="canon-group"><h2>${g}</h2>`; }
    html += `<div class="crow"><a class="bn" href="#b/${b.s}">${esc(b.n)}</a><span class="bc">${b.c ? plural(b.c, "article") : "none"}</span>${strip(b)}</div>`;
  });
  return {view: "canon", title: "Browse by book", loc: "", html: html + "</div>"};
}
function viewBook(b) {
  const citedCh = b.chs.filter(c => c && c.n).length;
  let cells = "";
  for (let c = 1; c <= b.ch; c++) {
    const n = b.chs[c].n;
    cells += n ? `<li><a href="${chapterHref(b, c)}" data-l="${level(n)}" aria-label="Chapter ${c}, ${plural(n, "article")}"><span class="cn">${c}</span><span class="cc" aria-hidden="true">${n}</span></a></li>`
               : `<li><span class="cell" aria-label="Chapter ${c}, no articles"><span class="cn">${c}</span></span></li>`;
  }
  const mine = arts.filter(a => !a.ru && a.refs.some(r => r.startsWith(b.n + " ")));
  const ru = arts.filter(a => a.ru && a.refs.some(r => r.startsWith(b.n + " ")));
  const first = a => { const r = a.refs.find(r => r.startsWith(b.n + " ")); const p = splitRef(r); return {r, k: p ? p.c * 1000 + p.v : 0}; };
  const rows = mine.map(a => ({a, f: first(a)})).sort((x, y) => x.f.k - y.f.k)
    .map(({a, f}) => `<li><a href="${artHref(a, f.r)}"><span class="rf">${esc(f.r.slice(b.n.length + 1))}</span><span class="tt">${esc(a.t)}</span></a></li>`).join("");
  const prev = books[b.i - 1], next = books[b.i + 1];
  const body = b.c === 0 && !rows ? `<div class="empty"><p>No articles cite ${esc(b.n)}.</p>
      <p class="mono" style="font-size:.875rem">${prev ? `<a href="#b/${prev.s}">← ${esc(prev.n)}</a>` : ""}${prev && next ? " · " : ""}${next ? `<a href="#b/${next.s}">${esc(next.n)} →</a>` : ""}</p></div>`
    : `<div class="toc"><section><h2>Articles in chapter order</h2>${rows ? `<ol>${rows}</ol>` : `<p>Only series roundups cite ${esc(b.n)}.</p>`}</section>
      ${ru.length ? `<aside><h2>Roundups</h2><p>Also cited in ${plural(ru.length, "roundup")}.</p><div class="rulist">${ru.map(a => `<a class="chip" href="${artHref(a)}">${esc(shortTitle(a))}</a>`).join("")}</div></aside>` : ""}</div>`;
  return {view: "book", book: b.s, title: b.n, loc: b.n, html: `
  <div class="bookhead"><div><p class="eyebrow">${b.t === "OT" ? "Old" : "New"} Testament · ${b.g}</p><h1 tabindex="-1">${esc(b.n)}</h1>
    <p class="meta">${plural(b.c, "article")} · ${citedCh} of ${plural(b.ch, "chapter")} cited</p>
    <p class="meta see"><a href="#map/b/${b.s}">${esc(b.n)} on the map</a> · <a href="#index?b=${b.s}">${esc(b.n)} in the index</a></p></div>${emblem(b)}${LEGEND}</div>
  <ol class="chgrid" aria-label="Chapters of ${esc(b.n)}">${cells}</ol>${body}`};
}
function viewChapter(b, c, v) {
  const ch = b.chs[c], vs = b.h[c] || {};
  const keys = Object.keys(vs).map(Number).sort((x, y) => x - y);
  const cited = []; for (let i = 1; i <= b.ch; i++) if (b.chs[i].n) cited.push(i);
  const pi = cited.filter(x => x < c).pop(), ni = cited.find(x => x > c);
  let notice = "";
  if (v && !vs[v]) {
    const near = keys.filter(k => k).sort((x, y) => Math.abs(x - v) - Math.abs(y - v)).slice(0, 3).sort((x, y) => x - y);
    notice = `<p class="notice" role="status">No articles cite ${esc(b.n)} ${c}:${v}.${near.length ? ` Nearest cited: ${near.map(k => `<a href="${chapterHref(b, c, k)}">verse ${k}</a>`).join(", ")}.` : ""}</p>`;
  }
  const rows = keys.map(k => {
    const ref = k ? `${b.n} ${c}:${k}` : `${b.n} ${c}`;
    const list = vs[k].map(i => arts[i]);
    const focus = list.filter(a => !a.ru), ru = list.filter(a => a.ru);
    const qa = k ? quoteAt[ref] : null;
    const text = qa ? `<div class="vtext">${qa.s.l ? `<p class="vlabel">${qa.s.l} <span aria-hidden="true">·</span> quoted in “${esc(shortTitle(qa.a))}”</p>` : ""}<div class="scripture">${verseNums(qa.pt.q)}</div><span class="vref">${qa.pt.r}</span></div>`
      : `<div class="vtext"><div class="vbare"><span class="big">${k || "¶"}</span><span class="mono">${k ? esc(ref) : esc(ref) + ", whole chapter"}</span></div></div>`;
    const gl = focus.map(a => `<div><a class="q" href="${artHref(a, ref)}">${esc(a.t)}</a><span class="qm">${a.sab ? `SAB ${esc(a.sab)} · ` : ""}${esc(a.y)}</span></div>`).join("")
      + (ru.length ? `<div class="ru"><span>Also in</span>${ru.map(a => `<a href="${artHref(a, ref)}">${esc(shortTitle(a))}</a>`).join("")}</div>` : "");
    return `<section class="vrow${k === v && v ? " here" : ""}" id="v${k}" aria-label="${esc(ref)}">${k === v && v ? ribbon : ""}${text}<div class="gloss">${gl}</div></section>`;
  }).join("");
  return {view: "chapter", book: b.s, title: `${b.n} ${c}`, loc: v ? `${b.n} ${c}:${v}` : `${b.n} ${c}`, focusV: v && vs[v] ? v : 0, html: `
  <div class="chhead"><span class="initial" aria-hidden="true">${c}</span>
    <div><p class="eyebrow">${b.g}</p><h1 tabindex="-1"><a href="#b/${b.s}">${esc(b.n)}</a> <span class="vh">chapter</span><span class="vh">${c}</span></h1>
    <p class="meta">${ch.n ? `${plural(ch.verses, "verse")} cited · ${plural(ch.n, "article")}` : "No articles cite this chapter"}</p></div>${emblem(b)}</div>
  <div class="chnav">${strip(b, c)}<div class="pn mono" style="font-size:.875rem">${pi ? `<a class="chip" href="${chapterHref(b, pi)}" rel="prev">← ${pi}</a>` : ""}${ni ? `<a class="chip" href="${chapterHref(b, ni)}" rel="next">${ni} →</a>` : ""}</div></div>
  ${notice}<div class="verses">${rows || `<p class="notice">No articles cite ${esc(b.n)} ${c}.${ni ? ` <a href="${chapterHref(b, ni)}">Jump to chapter ${ni}</a>.` : ""}</p>`}</div>`};
}
function nearArticles(a) {
  const mine = new Set(a.refs.map(r => { const p = splitRef(r); return p ? p.b.n + " " + p.c : ""; }));
  const scored = [];
  arts.forEach(o => {
    if (o === a || o.ru) return;
    let s = 0, at = null;
    o.refs.forEach(r => { const p = splitRef(r); if (p && mine.has(p.b.n + " " + p.c)) { s++; at = at || r; } });
    if (s) scored.push({o, s, at});
  });
  return scored.sort((x, y) => y.s - x.s || x.o.i - y.o.i).slice(0, 6);
}
function pinIndex(a, from) {
  if (!a.sides.length) return -1;
  if (!from) return 0;
  const p = splitRef(from); if (!p) return 0;
  let i = a.sides.findIndex(s => s.k === `${p.b.n} ${p.c}:${p.v}`);
  if (i < 0) i = a.sides.findIndex(s => s.k && s.k.startsWith(`${p.b.n} ${p.c}:`));
  return i < 0 ? 0 : i;
}
function sideRefLink(pt) {
  const href = pt.k ? refHref(pt.k) : null;
  return href ? `<a href="${href}">${pt.r}</a>` : pt.r;
}
const partsHTML = s => s.p.map(pt => `${pt.q ? `<div class="scripture">${verseNums(pt.q)}</div>` : ""}<span class="vref">${sideRefLink(pt)}</span>`).join("");
function pinHTML(a, i) {
  const s = a.sides[i];
  const others = a.sides.length > 2 ? `<div class="others"><p>Pin another passage</p><div class="row">${a.sides.map((o, j) => j === i ? "" : `<button class="pinbtn" type="button" data-pin="${j}">${o.l || "Passage " + (j + 1)}</button>`).join("")}</div></div>` : "";
  return `${ribbon}<p class="plabel">Pinned passage</p><h2>${s.l || "Passage"}</h2><div class="parts">${partsHTML(s)}</div>
    <div class="foot-row"><span></span><button class="pintoggle" type="button" aria-expanded="false">Full passage</button></div>${others}`;
}
function againstHTML(a, i) {
  return a.sides.map((s, j) => j === i ? "" : `<article class="side"><div class="top"><div><h3>${s.l || "Passage " + (j + 1)}</h3></div>
    <button class="pinbtn" type="button" data-pin="${j}" aria-label="Pin ${esc((s.l || "this passage").replace(/<[^>]+>/g, ""))}"><svg viewBox="0 0 12 16" aria-hidden="true"><path d="M0 0h12v16l-6-4-6 4z" fill="currentColor"/></svg>Pin</button></div>
    <div class="parts">${partsHTML(s)}</div></article>`).join("");
}
function citesHTML(a, from) {
  const groups = [];
  a.refs.forEach(r => { const p = splitRef(r); const bn = p ? p.b.n : r.split(" ")[0]; let g = groups.find(x => x.b === bn); if (!g) groups.push(g = {b: bn, refs: []}); g.refs.push(r); });
  const list = groups.map(g => `<li><span class="b">${esc(g.b)}</span><span class="chips">${g.refs.map(r => { const h = refHref(r); const t = esc(r.slice(g.b.length + 1) || r);
    return h ? `<a class="chip${r === from ? " from" : ""}" href="${h}"${r === from ? ' aria-current="true"' : ""}>${t}</a>` : `<span class="chip">${t}</span>`; }).join("")}</span></li>`).join("");
  return `${from ? ribbon : ""}<p class="plabel">${from ? `Opened from ${esc(from)}` : "Passages cited"}</p><h2>${plural(a.refs.length, "passage")} cited</h2>
    <button class="pintoggle" type="button" aria-expanded="false">Show list</button><ul class="citelist">${list}</ul>`;
}
function viewArticle(a, from) {
  const pi = pinIndex(a, from);
  const LIMIT = 8;
  const refs = a.refs.map((r, j) => { const h = refHref(r); return `<li${j >= LIMIT ? " hidden" : ""}>${h ? `<a class="chip" href="${h}">${esc(r)}</a>` : `<span class="chip">${esc(r)}</span>`}</li>`; }).join("")
    + (a.refs.length > LIMIT ? `<li><button class="more" type="button" aria-expanded="false">${a.refs.length - LIMIT} more</button></li>` : "");
  const near = nearArticles(a);
  const loc = pi >= 0 && a.sides[pi].k ? a.sides[pi].k : (from || a.refs[0] || "");
  const src = a.src ? `https://web.archive.org/web/2026/${a.src}` : "";
  return {view: "article", title: a.t, loc, art: a, pi, html: `
  <header class="ahead"><ul class="refs" aria-label="Passages cited">${refs}</ul>
    <h1 tabindex="-1">${esc(a.t)}</h1>
    <div class="ameta"><span>${esc(a.d)}</span>${a.sab ? `<span>${a.sabu ? `<a href="${esc(a.sabu)}">SAB contradiction ${esc(a.sab)}</a>` : `SAB contradiction ${esc(a.sab)}`}</span>` : ""}<span>${Math.max(1, Math.round(a.w / 230))} min read</span>${src ? `<a href="${esc(src)}">Archived original</a>` : ""}</div></header>
  <div class="study" data-article-cols>
    <aside class="pin${pi < 0 ? " cites" : ""}" id="pin" data-col="pin" data-open="false" aria-label="${pi < 0 ? "Passages cited" : "Pinned passage"}">${pi < 0 ? citesHTML(a, from) : pinHTML(a, pi)}</aside>
    <div class="reading" data-col="reading">
      ${pi >= 0 && a.sides.length > 1 ? `<div class="against" id="against" aria-label="Other passages">${againstHTML(a, pi)}</div>` : ""}
      <div class="answer-h"><h2>Ben’s answer</h2></div>
      <div class="prose">${a.body}</div>
      ${a.v ? `<div class="verdict"><p class="eyebrow">Verdict</p>${a.v}</div>` : ""}
      <p class="credit">By B.J.E. (Ben) Van Noort, ${esc(a.d)}. From contradictingbiblecontradictions.com. Free copying permitted, announcing source prescribed.</p>
      ${near.length ? `<section class="near"><h2>More in these chapters</h2><ul>${near.map(x => `<li><a href="${artHref(x.o, x.at)}"><span class="rf">${esc(x.at)}</span><span class="tt">${esc(x.o.t)}</span></a></li>`).join("")}</ul></section>` : ""}
    </div>
  </div>`};
}
function viewPage(slug) {
  const p = D.pages[slug]; if (!p) return null;
  if (slug === "about-me") return {view: "about", title: p.t, loc: "", nav: "about", html: `<article class="about">
    <header class="about-head"><p class="eyebrow">From Ben</p><h1 tabindex="-1">${esc(p.t)}</h1>
      <p class="note">In his own words, as he wrote them on the original site.</p></header>
    <div class="prose">${p.body}</div>
    <section class="why" aria-labelledby="why-h"><h2 id="why-h">Why this site exists</h2>
      <p>Contradicting Bible Contradictions was written by B.J.E. (Ben) Van Noort, who answered 199 alleged Bible contradictions between 2010 and 2016 at <a href="https://web.archive.org/web/2026/https://www.contradictingbiblecontradictions.com/">contradictingbiblecontradictions.com</a>.</p>
      <p>In October 2026 the domain lapsed and the site went offline. We don’t know why, or how Ben is doing.</p>
      <p>So the articles wouldn’t be lost, we recovered them from the Internet Archive and keep them here unchanged. Ben’s own notice allows it: “Free copying permitted, announcing source prescribed.” Every page names him and the original site.</p>
      <p>If you are Ben, or you know him, please <a href="#p/contact">get in touch</a>. We would gladly hand the site back or follow his wishes.</p>
    </section>${typeCard()}</article>`};
  return {view: "page", title: p.t, loc: "", html: `<p class="eyebrow">Page</p><h1 tabindex="-1">${esc(p.t)}</h1><div class="prose page-body" style="margin-top:24px">${p.body}</div>`};
}
function viewBound() {
  return {view: "bound", nav: "bound", title: "Bound book", loc: "", module: "bound", html: `<div class="bound">
    <div class="bound-bar"><h1 tabindex="-1">Bound book</h1><p>Ben’s articles set as a printed book you page through.</p><a href="book.html" target="_blank" rel="noopener">Open full screen</a></div>
    <iframe class="bound-frame" src="book.html" title="Bound book reading mode" loading="lazy"></iframe></div>`};
}
/* The bound book (book.html, copied from v3 06) keeps its own theme under "cbc06-theme"; hand it ours. */
function syncBoundTheme(reload) {
  try { localStorage.setItem("cbc06-theme", root.dataset.pref || "system"); } catch (e) {}
  const f = main.querySelector(".bound-frame");
  if (!f || !reload) return;
  try { f.contentWindow.__setTheme(root.dataset.pref); } catch (e) { f.src = f.src; }
}
function typeCard() {
  const row = (role, label, f, sample) => `<div class="tc-row"><dt>${label}</dt><dd data-role="${role}"><span class="tc-face">${esc(f.family)}</span><span class="tc-sample">${sample}</span></dd></div>`;
  return `<section class="typecard" aria-labelledby="type-h"><h2 id="type-h">Type</h2>
    <p class="tc-note">This version of the site is set in ${["", "one face", "two faces", "three faces"][new Set([rec().read.family, rec().ui.family, rec().mono.family]).size]}.</p>
    <dl>${row("read", "Reading", rec().read, "Come now, and let us reason together.")}${row("ui", "Interface", rec().ui, "Home · Map · Index · Book · Cool stuff · About · Go to Mark 15:25")}${row("mono", "References", rec().mono, "Matthew 27:5 · SAB 264 · 1,189 chapters")}</dl></section>`;
}
/* Cool stuff: the shell and its tabs are ES modules in cool/, loaded on the first visit. Browsers refuse modules and
   fetch() from file://, so there the page says how to serve it instead of failing. */
function mountCoolView(main, focus) {
  const say = html => { main.innerHTML = `<div class="cool-intro"><h1 tabindex="-1">Cool stuff</h1></div><div class="cool-fallback">${html}</div>`; };
  if (location.protocol === "file:") {
    say(`<p>Cool stuff loads its views as modules, and browsers only allow that over http. Serve the folder and open this page from there:</p>
      <p><code>python3 -m http.server -d mockups-v4</code>, then <code>http://localhost:8000/site.html${esc(location.search)}#cool</code></p>
      <p>The rest of the site works from this file as it is.</p>`);
    return {route() {}, destroy() {}};
  }
  say(`<p class="cool-loading">Loading…</p>`);
  let app = null, dead = false;
  import(new URL("cool/shell.js", location.href).href).then(m => {
    if (dead) return;
    app = m.mountCool(main, {
      tabHash: id => `#cool/${id}`,
      siteHref: hash => hash,
      version: () => root.dataset.variant,
      setTitle: label => setTitle(`${label} · Cool stuff`),
    });
    app.route();
    if (focus) main.querySelector("h1").focus({preventScroll: true});
  }, err => {
    if (dead) return;
    say(`<p>Cool stuff failed to load: ${esc(err.message)}</p>`);
    throw err;
  });
  return {route() { if (app) app.route(); }, destroy() { dead = true; if (app) app.destroy(); }};
}
function viewMissing() {
  return {view: "missing", title: "Not found", loc: "", html: `<h1 tabindex="-1">Page not found</h1><p class="lede">Try a Bible reference above, or <a href="#">return to the home page</a>.</p>`};
}

/* ——— router ———
   #                    home          #b/<book>[/<ch>[/<v>]]  book, chapter   #a/<slug>[?from=<ref>]  article
   #map[/b/<book>|/books]  map        #index[?q=…&a=…]       index           #about, #p/<slug>       pages   #canon  all chapters */
const main = $("#main");
let current = null, firstRender = true, mod = null;
function parseHash() {
  const raw = decodeURIComponent(location.hash.slice(1));
  const [path, query] = raw.split("?");
  return {parts: path.split("/").filter(Boolean), q: new URLSearchParams(query || "")};
}
function route() {
  const {parts, q} = parseHash();
  if (!parts.length) return viewHome();
  if (parts[0] === "map") return {view: "map", nav: "map", loc: "", sub: parts.slice(1).join("/"), module: "map", ownSlash: true};
  if (parts[0] === "index") return {view: "index", nav: "index", title: "Index", loc: "", module: "index", ownSlash: true, keepFocus: true};
  if (parts[0] === "about") return viewPage("about-me");
  if (parts[0] === "book") return viewBound();
  if (parts[0] === "cool") return {view: "cool", nav: "cool", title: "Cool stuff", loc: "", module: "cool", keepFocus: true};
  if (parts[0] === "canon") return viewCanon();
  if (parts[0] === "b" && bySlug[parts[1]]) {
    const b = bySlug[parts[1]], c = +parts[2], v = +parts[3] || 0;
    if (!parts[2]) return viewBook(b);
    if (c >= 1 && c <= b.ch) return viewChapter(b, c, v);
    return viewBook(b);
  }
  if (parts[0] === "a" && artBySlug[parts[1]]) return viewArticle(artBySlug[parts[1]], q.get("from"));
  if (parts[0] === "p") return viewPage(parts[1]) || viewMissing();
  return viewMissing();
}
function setTitle(t) { document.title = t === "Contradicting Bible Contradictions" ? t : `${t} · Contradicting Bible Contradictions`; }
function render() {
  const v = route();
  // Map and Index keep their own state while their route stays: hand them the new hash instead of rebuilding
  if (mod && current && v.module && v.module !== "bound" && v.module === current.module) {
    current = v;
    if (v.module === "map") setTitle(mod.route(v.sub));
    else if (v.module === "index") mod.fromURL();
    else if (v.module === "cool") mod.route();
    document.dispatchEvent(new CustomEvent("cbc:render", {detail: {view: v.view, main, initial: false}}));
    return;
  }
  if (mod) { mod.destroy(); mod = null; }
  current = v;
  main.className = v.module ? `v-${v.module}` : "v-read";
  main.dataset.view = v.view;
  document.body.dataset.view = v.view;
  if (v.module === "map") { mod = mountMap(main, D, v.sub); v.title = mod.title; }
  else if (v.module === "index") mod = mountIndex(main, D);
  else if (v.module === "cool") mod = mountCoolView(main, !firstRender);
  else { if (v.module === "bound") syncBoundTheme(false); main.innerHTML = v.html; }
  setTitle(v.title);
  document.querySelectorAll("[data-nav]").forEach(a => { if (v.nav && a.dataset.nav === v.nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  document.querySelectorAll("[data-drawer-book]").forEach(a => { if (v.book && a.dataset.drawerBook === v.book) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  setLoc(v.loc);
  if (v.art) wireArticle(v);
  if (v.focusV) {
    const row = document.getElementById("v" + v.focusV);
    if (row) {
      row.scrollIntoView({block: "center"});
      if (!firstRender) row.classList.add("landed");
    }
  } else if (!v.module) window.scrollTo(0, 0);
  if (!firstRender && !v.keepFocus) { const h = main.querySelector("h1"); if (h) { h.tabIndex = -1; h.focus({preventScroll: true}); } }
  const detail = {view: v.view, main, initial: firstRender};
  document.dispatchEvent(new CustomEvent("cbc:render", {detail}));
  const hooks = VARIANTS[activeVariant];
  if (hooks && hooks.onRender) hooks.onRender(detail);
  firstRender = false;
}
function wireArticle(v) {
  const a = v.art, pin = $("#pin");
  let pi = v.pi;
  main.querySelectorAll(".refs .more").forEach(btn => btn.addEventListener("click", () => {
    main.querySelectorAll(".refs li[hidden]").forEach(li => li.hidden = false); btn.parentElement.remove();
  }));
  const toggle = () => {
    const t = pin.querySelector(".pintoggle"); if (!t) return;
    t.addEventListener("click", () => {
      const open = pin.dataset.open !== "true"; pin.dataset.open = String(open); t.setAttribute("aria-expanded", String(open));
      t.textContent = pin.classList.contains("cites") ? (open ? "Hide list" : "Show list") : (open ? "Collapse" : "Full passage");
    });
  };
  toggle(); measure();
  pinTo = j => {
    pi = j;
    pin.innerHTML = pinHTML(a, pi); pin.dataset.open = "false"; toggle(); measure();
    const ag = $("#against"); if (ag) ag.innerHTML = againstHTML(a, pi);
    if (a.sides[pi].k) setLoc(a.sides[pi].k);
    const h = pin.querySelector("h2"); h.tabIndex = -1; h.focus({preventScroll: true});
    if (pin.getBoundingClientRect().top < 0) pin.scrollIntoView({block: "nearest"});
  };
}
let pinTo = null;
function measure() {
  const pin = $("#pin"), parts = pin && pin.querySelector(".parts"); if (!parts) return;
  pin.dataset.clip = "true";
  pin.dataset.clip = String(parts.scrollHeight > parts.clientHeight + 2);
}
addEventListener("resize", () => { if (current && current.art && $("#pin") && $("#pin").dataset.open !== "true") measure(); });
main.addEventListener("click", e => {
  const b = e.target.closest("[data-pin]");
  if (b && current && current.art && pinTo) pinTo(+b.dataset.pin);
});
addEventListener("hashchange", render);
/* The skip link targets #main, which the hash router would read as a route: move focus without touching the hash */
$(".skip").addEventListener("click", e => { e.preventDefault(); main.focus(); });

/* ——— reference bar ——— */
const input = $("#ref"), list = $("#suggest"), form = $("#refform");
let locLabel = "", opts = [], active = -1;
function setLoc(l) { locLabel = l || ""; if (document.activeElement !== input) input.value = locLabel; }
const norm = s => s.toLowerCase().replace(/[.]/g, " ").replace(/^(iii|ii|i)\s+(?=[a-z])/, m => ({"iii ": "3 ", "ii ": "2 ", "i ": "1 "}[m] || m))
  .replace(/^(first|second|third)\s+/, m => ({"first ": "1 ", "second ": "2 ", "third ": "3 "}[m])).replace(/\s+/g, " ").trim();
const compact = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function findBooks(tok) {
  const c = compact(tok); if (!c) return [];
  if (EXTRA[c]) return [byName[EXTRA[c]]];
  const exact = books.filter(b => compact(b.n) === c || compact(b.ab) === c);
  if (exact.length) return exact;
  return books.filter(b => compact(b.n).startsWith(c));
}
function parseQuery(q) {
  const s = norm(q);
  const m = /^((?:[123]\s?)?[a-z][a-z ]*?)\s*(?:(\d+)(?:\s*[:,]\s*(\d+)|\s+(\d+))?)?(?:\s*[-–]\s*[\d:]+)?$/.exec(s);
  if (!m) return null;
  const bs = findBooks(m[1]);
  if (!bs.length) return null;
  return {books: bs, c: m[2] ? +m[2] : 0, v: m[3] ? +m[3] : (m[4] ? +m[4] : 0)};
}
function buildOptions(q) {
  const out = [];
  const p = parseQuery(q);
  if (p) {
    p.books.slice(0, 5).forEach(b => {
      if (p.c) {
        if (p.c > b.ch) { out.push({err: `${b.n} has ${plural(b.ch, "chapter")}`}); return; }
        const ch = b.chs[p.c];
        if (p.v) {
          const n = ((b.h[p.c] || {})[p.v] || []).length;
          out.push({k: "Verse", t: `<span class="mono">${esc(b.n)} ${p.c}:${p.v}</span>`, n: n ? plural(n, "article") : "not cited", href: chapterHref(b, p.c, p.v)});
        } else out.push({k: "Chapter", t: `<span class="mono">${esc(b.n)} ${p.c}</span>`, n: ch.n ? plural(ch.n, "article") : "not cited", href: chapterHref(b, p.c)});
      } else out.push({k: "Book", t: esc(b.n), n: plural(b.c, "article"), href: `#b/${b.s}`});
    });
  }
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1 && !/^\d+([:.]\d+)?$/.test(w));
  if (words.length && (!p || out.length < 3)) {
    arts.filter(a => words.every(w => a.t.toLowerCase().includes(w))).slice(0, p ? 3 : 7)
      .forEach(a => out.push({k: "Question", t: esc(a.t), n: a.refs[0] ? esc(a.refs[0]) : "", href: artHref(a, a.refs[0])}));
  }
  if (!out.length && q.trim()) out.push({err: `No match for “${esc(q.trim())}”. Try a reference like Mark 15:25 or a title word.`});
  return out;
}
function renderOptions() {
  if (!opts.length) { closeList(); return; }
  list.innerHTML = opts.map((o, i) => o.err ? `<li class="err" role="option" aria-disabled="true" id="opt${i}">${o.err}</li>`
    : `<li role="option" id="opt${i}" aria-selected="${i === active}"><span class="k">${o.k}</span><span class="t">${o.t}</span><span class="n">${o.n}</span></li>`).join("");
  list.hidden = false; input.setAttribute("aria-expanded", "true");
  if (active >= 0) { input.setAttribute("aria-activedescendant", "opt" + active); document.getElementById("opt" + active).scrollIntoView({block: "nearest"}); }
  else input.removeAttribute("aria-activedescendant");
}
function closeList() { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; }
function go(o) { if (!o || o.err) return; closeList(); input.blur(); if (location.hash === o.href) render(); else location.hash = o.href; }
input.addEventListener("input", () => { opts = buildOptions(input.value); active = opts.findIndex(o => !o.err); renderOptions(); });
input.addEventListener("focus", () => { input.select(); });
input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) { closeList(); input.value = locLabel; } }, 120));
input.addEventListener("keydown", e => {
  const usable = opts.map((o, i) => o.err ? -1 : i).filter(i => i >= 0);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!usable.length) return; e.preventDefault();
    const at = usable.indexOf(active), d = e.key === "ArrowDown" ? 1 : -1;
    active = usable[(at + d + usable.length) % usable.length]; renderOptions();
  } else if (e.key === "Escape") {
    if (!list.hidden) { closeList(); } else { input.value = locLabel; input.blur(); }
  }
});
form.addEventListener("submit", e => {
  e.preventDefault();
  if (!opts.length) opts = buildOptions(input.value);
  go(opts[active >= 0 ? active : opts.findIndex(o => !o.err)]);
});
list.addEventListener("mousedown", e => e.preventDefault());
list.addEventListener("click", e => { const li = e.target.closest("li[role=option]"); if (li) go(opts[+li.id.slice(3)]); });
addEventListener("keydown", e => {
  if (current && current.ownSlash) return;
  if (e.key === "/" && !e.metaKey && !e.ctrlKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); input.focus(); }
});

render();
})();
