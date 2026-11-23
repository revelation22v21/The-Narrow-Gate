/* Gospel parallels: stub. Replace this file with the real module; keep meta, mount and unmount (see README.md). */
export const meta = {
  title: "Gospel parallels",
  shows: "Where Matthew, Mark, Luke and John tell the same events, derived from the cross references among the four Gospels, with Ben’s Gospel articles marked.",
  leavesOut: "a scholarly harmony: parallels here come from shared cross references, not from a published synopsis.",
  credit: "Cross references: <a href=\"https://www.openbible.info/labs/cross-references/\">OpenBible.info</a>, CC BY 4.0. Articles: B.J.E. (Ben) Van Noort.",
};

export function mount(container, ctx) {
  const {el} = ctx.ui;
  container.append(el("div", {class: "cool-next"},
    el("strong", {text: "Coming next"}),
    el("p", {text: meta.shows}),
    el("ul", {},
      el("li", {text: "Four columns of Gospel chapters, with bands between chapters that cross-reference each other."}),
      el("li", {text: "Select a band to see the chapter pair and Ben’s articles comparing those passages."}),
      el("li", {text: "List view: parallel chapter pairs by strength."}),
      el("li", {text: "Data: xref-chapters, books, ben-links."}),
    )));
}
export function unmount() {}
