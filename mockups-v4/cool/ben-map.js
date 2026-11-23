/* Ben’s map: interim tab that embeds the existing page(s). Replace with a native module (see README.md). */
import {embedPages} from "./embed.js";

export const meta = {
  title: "Ben’s map",
  shows: "Ben’s articles drawn as arcs between the two passages each one sets side by side, with the Old Testament on one axis and the New on the other. The OpenBible cross-reference network can sit behind them.",
  leavesOut: "verse-level positions inside a chapter, and articles with no located passages.",
  credit: "Articles: B.J.E. (Ben) Van Noort. Cross references: <a href=\"https://www.openbible.info/labs/cross-references/\">OpenBible.info</a>, CC BY 4.0. After <a href=\"https://www.chrisharrison.net/index.php/Visualizations/BibleViz\">Chris Harrison and Christoph Römhild (2007)</a>.",
};

const PAGES = [
  {
    "label": "With cross references",
    "src": "../map-harrison.html",
    "v": "2",
    "title": "Ben’s articles on parallel testament axes over the cross-reference network",
    "note": "Harrison on parallel axes (map-harrison.html, version 2). Set the background slider to Off for Ben’s arcs alone."
  },
  {
    "label": "Ben’s arcs only",
    "src": "../map-alternatives.html",
    "v": "4",
    "title": "Ben’s articles on parallel testament axes",
    "note": "Parallel testament axes (map-alternatives.html, version 4)."
  }
];

let destroy = null;
export function mount(container, ctx) {
  destroy = embedPages(container, ctx, PAGES, "Interim: this tab shows the standalone page in a frame, and a theme change reloads it. A native module replaces it.");
}
export function unmount() {
  destroy?.();
  destroy = null;
}
