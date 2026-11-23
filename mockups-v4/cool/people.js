/* People: stub. Replace this file with the real module; keep meta, mount and unmount (see README.md). */
export const meta = {
  title: "People",
  shows: "Who lived when, as lifespan bars for the people Theographic dates, and a family tree around a selected person, with Ben’s articles that mention them.",
  leavesOut: "most of the 3,068 people, whose birth and death years the text does not give.",
  credit: "People, places, events and verse links: <a href=\"https://github.com/robertrouse/theographic-bible-metadata\">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0. Dates follow Floyd Nolen Jones’s chronology and are approximate and interpretive. Articles: B.J.E. (Ben) Van Noort.",
};

export function mount(container, ctx) {
  const {el} = ctx.ui;
  container.append(el("div", {class: "cool-next"},
    el("strong", {text: "Coming next"}),
    el("p", {text: meta.shows}),
    el("ul", {},
      el("li", {text: "Lifespan bars for the dated people, ordered by birth year."}),
      el("li", {text: "Family-tree explorer: parents, spouses and children around a selected person, two generations each way."}),
      el("li", {text: "Search by name; list view of the tree as nested lists."}),
      el("li", {text: "Data: people, ben-links."}),
    )));
}
export function unmount() {}
