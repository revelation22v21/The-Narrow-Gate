/* Shows a framed map page (map-*.html beside index.html; PAGES src is relative to cool/) in a tab, with a toggle when a tab offers more than one.
   The frame gets the site's theme as ?theme= and reloads when it changes. */
export function embedPages(container, ctx, pages) {
  const {el} = ctx.ui;
  let active = 0, frame = null;
  const seg = pages.length > 1 ? el("div", {class: "cool-seg", role: "group", "aria-label": "Version"}) : null;
  const holder = el("div", {class: "cool-embed"});

  function show(i) {
    active = i;
    const p = pages[i];
    seg?.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
    const url = new URL(p.src, import.meta.url);
    url.searchParams.set("v", p.v);
    url.searchParams.set("theme", ctx.theme);
    const next = el("iframe", {src: url.pathname + url.search, title: p.title, loading: "eager"});
    frame?.remove();
    frame = next;
    holder.append(frame);
  }

  if (seg) {
    pages.forEach((p, i) => seg.append(el("button", {type: "button", "aria-pressed": "false", text: p.label, onclick: () => show(i)})));
    container.append(el("div", {class: "cool-controls"}, seg));
  }
  container.append(holder);
  show(0);
  ctx.onThemeChange(() => show(active));
  return () => { frame?.remove(); frame = null; };
}
