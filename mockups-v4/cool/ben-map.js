/* Ben’s map: framed map pages (see embed.js). */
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
    "title": "Ben’s articles on parallel testament axes over the cross-reference network"
  },
  {
    "label": "Ben’s arcs only",
    "src": "../map-alternatives.html",
    "v": "4",
    "title": "Ben’s articles on parallel testament axes"
  }
];

let destroy = null;
export function mount(container, ctx) {
  destroy = embedPages(container, ctx, PAGES);
}
export function unmount() {
  destroy?.();
  destroy = null;
}
