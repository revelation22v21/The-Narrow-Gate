/* Cool stuff shell: mini tabs, tab header, article side panel and the ctx each tab module gets (contract in README.md).
   cool.html mounts it on its own page; the reading site (site.html, 01–07) mounts it into <main> at #cool/<tab>.

   host = {tabHash(id), siteHref(hash), version(), setTitle(tabLabel)} */
export const TABS = [
  ["ben-map", "Ben’s map"], ["xrefs", "Cross references"], ["space", "Space"], ["books", "Books × books"], ["timeline", "Timeline"],
  ["people", "People"], ["places", "Places"], ["gospels", "Gospel parallels"], ["chord", "Book chord"], ["more", "More to explore"],
].map(([id, label]) => ({id, label}));

const BASE = new URL("../", import.meta.url);
const root = document.documentElement;
const fmt = n => n.toLocaleString("en-US");
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);

/* Series roundups (SAB, Islamic, Shabir) cite dozens of passages each; lists put Ben's own articles before them */
export const ROUNDUP = /SAB Contradictions|of 101 Islamic|101 Shabir/i;

const TOKEN_NAMES = ["bg", "leaf", "paper-hi", "ink", "ink-strong", "muted", "rubric", "second", "rule", "rule-strong", "rule-soft", "wash", "sel",
  "arc-rest", "arc-near", "arc-across", "arc-span", "band-1", "band-2", "heat-1", "heat-2", "heat-3", "heat-4", "heat-5", "mark", "read", "ui", "mono"];

/* ——— data, shared by every mount on the page ——— */
const cache = new Map();
function load(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(new URL(`data/${name}.json`, BASE)).then(r => {
      if (!r.ok) throw new Error(`data/${name}.json: HTTP ${r.status}`);
      return r.json();
    }).catch(err => { cache.delete(name); throw err; }));
  }
  return cache.get(name);
}
async function articleIndex() {
  const d = await load("articles");
  if (!d.bySlug) d.bySlug = new Map(d.rows.map(r => [r[0], {slug: r[0], title: r[1], date: r[2], sides: r[3], verdict: r[4], refs: r[5]}]));
  return d.bySlug;
}

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.flat().filter(k => k != null));
  return n;
}

export function mountCool(container, host) {
  const life = new AbortController();
  const $ = s => container.querySelector(s);
  container.replaceChildren(
    el("div", {class: "cool-intro"}, el("h1", {tabindex: "-1", text: "Cool stuff"}),
      el("p", {text: "Visual ways into the Bible and Ben’s 199 articles, built from open data. Pick a view. Wherever you select a book, chapter, person, place or event, the articles that cite it are listed."})),
    el("div", {class: "cool-tabs", role: "tablist", "aria-label": "Views", id: "cool-tabs"}),
    el("section", {class: "cool-panel", role: "tabpanel", id: "cool-panel", tabindex: "-1"},
      el("header", {class: "cool-head"}, el("h2", {id: "cool-title"}), el("p", {id: "cool-desc"})),
      el("div", {class: "cool-body", id: "cool-body"}),
      el("p", {class: "cool-credit", id: "cool-credit"})),
    el("aside", {class: "cool-article", id: "cool-article", "aria-labelledby": "ca-title", hidden: true}));

  /* ——— theme and version: tabs hear about both through onThemeChange, once the new faces have loaded ——— */
  const themeFns = new Set();
  let seen = `${root.dataset.theme}|${root.dataset.variant}`;
  const watch = new MutationObserver(() => {
    const now = `${root.dataset.theme}|${root.dataset.variant}`;
    if (now === seen) return;
    seen = now;
    document.fonts.ready.then(() => { if (!life.signal.aborted) themeFns.forEach(fn => fn(root.dataset.theme)); });
  });
  watch.observe(root, {attributes: true, attributeFilter: ["data-theme", "data-variant"]});
  function tokens() {
    const cs = getComputedStyle(root), t = {theme: root.dataset.theme, version: host.version()};
    TOKEN_NAMES.forEach(n => { t[n.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = cs.getPropertyValue("--" + n).trim(); });
    return t;
  }

  /* ——— article side panel ——— */
  const panel = $("#cool-article");
  let panelReturn = null;
  async function openArticle(slug, trigger) {
    const a = (await articleIndex()).get(slug);
    if (!a) throw new Error(`Unknown article: ${slug}`);
    if (life.signal.aborted) return;
    if (panel.hidden) panelReturn = trigger || document.activeElement;
    const sides = a.sides.map(([lbl, ref, q]) =>
      `<div class="side"><span class="lbl">${esc(lbl)}</span><span class="ref">${esc(ref)}</span><blockquote>${q}</blockquote></div>`).join("");
    const refs = !a.sides.length && a.refs.length
      ? `<div class="refs"><h3>Passages cited</h3><ul>${a.refs.slice(0, 12).map(r => `<li>${esc(r)}</li>`).join("")}${a.refs.length > 12 ? `<li>and ${a.refs.length - 12} more</li>` : ""}</ul></div>` : "";
    panel.innerHTML = `<div class="bar"><span>Ben’s article</span><button class="icon-btn" type="button" data-close aria-label="Close article">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <h2 id="ca-title" tabindex="-1">${esc(a.title)}</h2><p class="date">${esc(a.date)}</p>${sides}${refs}
      ${a.verdict ? `<div class="verdict"><h3>Verdict</h3>${a.verdict}</div>` : ""}
      <a class="full" href="${host.siteHref("#a/" + a.slug)}">Read the full article</a>`;
    panel.querySelectorAll("a[href^='#/']").forEach(l => {
      const m = /^#\/a\/([^/?#]+)/.exec(l.getAttribute("href"));
      if (m) l.dataset.article = m[1];
      else l.href = host.siteHref("#" + l.getAttribute("href").slice(2));
    });
    panel.hidden = false;
    panel.scrollTop = 0;
    $("#ca-title").focus();
  }
  function closeArticle() {
    if (panel.hidden) return;
    panel.hidden = true;
    if (panelReturn && panelReturn.isConnected) panelReturn.focus();
    panelReturn = null;
  }
  panel.addEventListener("click", e => {
    if (e.target.closest("[data-close]")) closeArticle();
    const l = e.target.closest("a[data-article]");
    if (l) { e.preventDefault(); openArticle(l.dataset.article); }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { e.stopPropagation(); closeArticle(); } }, {signal: life.signal});

  /* ——— helpers handed to modules as ctx.ui ——— */
  function listView(summary, open = false) {
    const body = el("div");
    return {root: el("details", {class: "cool-list", open}, el("summary", {text: summary}), body), body};
  }
  async function articleList(slugs, limit = 12) {
    const idx = await articleIndex();
    const ul = el("ul", {class: "cool-arts"});
    const roundup = s => ROUNDUP.test(idx.get(s)?.title || "");
    [...slugs.filter(s => !roundup(s)), ...slugs.filter(roundup)].slice(0, limit).forEach(s => {
      const a = idx.get(s);
      if (a) ul.append(el("li", {}, el("button", {type: "button", onclick: e => openArticle(s, e.currentTarget)}, a.title, el("span", {class: "d", text: a.date}))));
    });
    if (slugs.length > limit) ul.append(el("li", {class: "more", text: `and ${slugs.length - limit} more`}));
    return ul;
  }
  function selection(hint = "Select something to see Ben’s articles that cite it.") {
    const box = el("div", {class: "cool-select", "aria-live": "polite"});
    let token = 0;
    const api = {
      root: box,
      clear() { token++; box.replaceChildren(el("p", {class: "meta", text: hint})); },
      async set({title, meta, slugs = [], extra, limit}) {
        const t = ++token;
        const list = slugs.length ? await articleList(slugs, limit) : el("p", {class: "meta", text: "None of Ben’s articles cite these passages."});
        if (t !== token) return;
        box.replaceChildren(el("h3", {text: title}), meta ? el("p", {class: "meta", text: meta}) : null, extra || null,
          el("h4", {text: slugs.length ? `BEN’S ARTICLES · ${slugs.length}` : "BEN’S ARTICLES"}), list);
      },
    };
    api.clear();
    return api;
  }
  const ui = {el, esc, fmt, listView, articleList, selection, siteHref: host.siteHref, tabHref: host.tabHash};

  /* ——— tabs ——— */
  const tablist = $("#cool-tabs"), body = $("#cool-body"), panelEl = $("#cool-panel");
  TABS.forEach(t => tablist.append(el("button", {type: "button", role: "tab", id: "tab-" + t.id, "aria-controls": "cool-panel",
    "aria-selected": "false", tabindex: "-1", "data-tab": t.id, text: t.label})));
  const tabBtns = [...tablist.children];
  tablist.addEventListener("click", e => { const b = e.target.closest("[role=tab]"); if (b) go(b.dataset.tab); });
  tablist.addEventListener("keydown", e => {
    const i = tabBtns.indexOf(document.activeElement);
    if (i < 0) return;
    const j = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabBtns.length - 1}[e.key];
    if (j === undefined) return;
    e.preventDefault();
    const b = tabBtns[(j + tabBtns.length) % tabBtns.length];
    b.focus();
    go(b.dataset.tab);
  });
  function go(id) {
    const hash = host.tabHash(id);
    if (location.hash !== hash) location.hash = hash; else route();
  }

  let current = null, seq = 0;
  function unmountCurrent() {
    if (!current) return;
    const {mod, ctx} = current;
    current = null;
    delete panelEl.dataset.mounted;
    try { mod.unmount?.(); } finally {
      ctx._abort.abort();
      ctx._themeFns.forEach(fn => themeFns.delete(fn));
      body.replaceChildren();
    }
  }
  /* #cool/<tab> or #/cool/<tab>; anything else while a tab is open is an in-page anchor such as the skip link */
  async function route() {
    const m = /^#\/?cool(?:\/([\w-]+))?/.exec(location.hash);
    if (current && !m) return;
    const tab = TABS.find(t => t.id === (m && m[1])) || TABS[0];
    if (location.hash !== host.tabHash(tab.id)) history.replaceState(history.state, "", `${location.pathname}${location.search}${host.tabHash(tab.id)}`);
    if (current && current.id === tab.id) return;
    const my = ++seq;
    tabBtns.forEach(b => {
      const on = b.dataset.tab === tab.id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on) b.scrollIntoView({block: "nearest", inline: "nearest"});
    });
    panelEl.setAttribute("aria-labelledby", "tab-" + tab.id);
    unmountCurrent();
    closeArticle();
    host.setTitle(tab.label);
    $("#cool-title").textContent = tab.label;
    $("#cool-desc").textContent = "";
    $("#cool-credit").textContent = "";
    body.replaceChildren(el("p", {class: "cool-loading", text: "Loading…"}));
    let mod;
    try { mod = await import(new URL(`cool/${tab.id}.js`, BASE).href); } catch (err) {
      if (my === seq) body.replaceChildren(el("p", {class: "cool-loading", text: `This view failed to load: ${err.message}`}));
      throw err;
    }
    if (my !== seq || life.signal.aborted) return;
    const meta = mod.meta || {};
    $("#cool-title").textContent = meta.title || tab.label;
    $("#cool-desc").innerHTML = `${esc(meta.shows || "")}${meta.leavesOut ? ` <span class="lo">Leaves out: ${esc(meta.leavesOut)}</span>` : ""}`;
    $("#cool-credit").innerHTML = meta.credit || "";
    const abort = new AbortController(), fns = new Set();
    const ctx = {
      get theme() { return root.dataset.theme; },
      get tokens() { return tokens(); },
      get version() { return host.version(); },
      signal: abort.signal, load, ui,
      onThemeChange(fn) { fns.add(fn); themeFns.add(fn); return () => { fns.delete(fn); themeFns.delete(fn); }; },
      openArticle: (slug, trigger) => openArticle(slug, trigger),
      _abort: abort, _themeFns: fns,
    };
    current = {id: tab.id, mod, ctx};
    body.replaceChildren();
    await mod.mount(body, ctx);
    if (current && current.ctx === ctx) panelEl.dataset.mounted = tab.id;
  }

  return {
    route,
    destroy() {
      seq++;
      unmountCurrent();
      life.abort();
      watch.disconnect();
      themeFns.clear();
      container.replaceChildren();
    },
  };
}
