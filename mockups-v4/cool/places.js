/* Places: stub. Replace this file with the real module; keep meta, mount and unmount (see README.md). */
export const meta = {
  title: "Places",
  shows: "Bible places as dots on a plain map drawn from Theographic coordinates, sized by how many chapters mention them, with Ben’s articles attached to each place.",
  leavesOut: "coastlines and terrain beyond a simple outline, places with no known location, and any tile or map service.",
  credit: "People, places, events and verse links: <a href=\"https://github.com/robertrouse/theographic-bible-metadata\">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0. Dates follow Floyd Nolen Jones’s chronology and are approximate and interpretive. Articles: B.J.E. (Ben) Van Noort.",
};

export function mount(container, ctx) {
  const {el} = ctx.ui;
  container.append(el("div", {class: "cool-next"},
    el("strong", {text: "Coming next"}),
    el("p", {text: meta.shows}),
    el("ul", {},
      el("li", {text: "Plain SVG with a simple equirectangular projection centred on the Levant; zoom to the region or the whole Mediterranean."}),
      el("li", {text: "Select a place to see its chapters and Ben’s articles that cite verses naming it."}),
      el("li", {text: "List view: places by name with their counts."}),
      el("li", {text: "Data: places, ben-links."}),
    )));
}
export function unmount() {}
