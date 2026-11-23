/* Timeline: stub. Replace this file with the real module; keep meta, mount and unmount (see README.md). */
export const meta = {
  title: "Timeline",
  shows: "Theographic’s 501 dated events as a stream by era, from Creation to the letters, with each event’s chapters and Ben’s articles that cite them.",
  leavesOut: "undated events, and any claim that the dates are certain: they follow one chronology.",
  credit: "People, places, events and verse links: <a href=\"https://github.com/robertrouse/theographic-bible-metadata\">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0. Dates follow Floyd Nolen Jones’s chronology and are approximate and interpretive. Articles: B.J.E. (Ben) Van Noort.",
};

export function mount(container, ctx) {
  const {el} = ctx.ui;
  container.append(el("div", {class: "cool-next"},
    el("strong", {text: "Coming next"}),
    el("p", {text: meta.shows}),
    el("ul", {},
      el("li", {text: "Events laid out by start year on a scale that widens the crowded eras, grouped into era bands."}),
      el("li", {text: "Select an event to see its chapters, people and places, and Ben’s articles that cite its verses."}),
      el("li", {text: "List view: events in date order."}),
      el("li", {text: "Data: events, chapter-dates, ben-links, people, places."}),
    )));
}
export function unmount() {}
