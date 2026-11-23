/* Interim helper: show an existing standalone v4 page in a lazy iframe until a native module replaces the tab.
   Pages that read ?theme= get it in the URL. Pages that only read their own localStorage key get the key set
   for the moment the frame boots, then restored, so their standalone preference is left alone. */
export function embedPages(container, ctx, pages, note) {
  const {el} = ctx.ui;
  let active = 0, frame = null;
  const seg = pages.length > 1 ? el("div", {class: "cool-seg", role: "group", "aria-label": "Version"}) : null;
  const holder = el("div", {class: "cool-embed"});
  const noteEl = el("p", {class: "cool-note"});

  function show(i) {
    active = i;
    const p = pages[i];
    seg?.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    noteEl.textContent = `${p.note} ${note}`;
    const url = new URL(p.src, location.href);
    if (p.v) url.searchParams.set("v", p.v);
    url.searchParams.set("theme", ctx.theme);
    let restore = null;
    if (p.themeKey) {
      let prev = null;
      try { prev = localStorage.getItem(p.themeKey); localStorage.setItem(p.themeKey, ctx.theme); } catch (e) {}
      restore = () => { try { prev === null ? localStorage.removeItem(p.themeKey) : localStorage.setItem(p.themeKey, prev); } catch (e) {} };
    }
    const next = el("iframe", {src: url.pathname + url.search, title: p.title, loading: "eager"});
    if (restore) next.addEventListener("load", restore, {once: true});
    frame?.remove();
    frame = next;
    holder.append(frame);
  }

  if (seg) {
    pages.forEach((p, i) => seg.append(el("button", {type: "button", "aria-pressed": "false", text: p.label, onclick: () => show(i)})));
    container.append(el("div", {class: "cool-controls"}, seg));
  }
  container.append(holder, noteEl);
  show(0);
  ctx.onThemeChange(() => show(active));
  return () => { frame?.remove(); frame = null; };
}
