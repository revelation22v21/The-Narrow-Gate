/* Cross references: framed map pages (see embed.js). */
import {embedPages} from "./embed.js";

export const meta = {
  title: "Cross references",
  shows: "All 1,189 chapters as a band, with OpenBible’s 141,010 chapter-to-chapter links arching above and Ben’s articles on top. A votes slider thins the network; the chapter lens isolates one chapter.",
  leavesOut: "links inside a single chapter, and which verse a link starts from.",
  credit: "Cross references: <a href=\"https://www.openbible.info/labs/cross-references/\">OpenBible.info</a>, CC BY 4.0. Articles: B.J.E. (Ben) Van Noort. After <a href=\"https://www.chrisharrison.net/index.php/Visualizations/BibleViz\">Chris Harrison and Christoph Römhild (2007)</a>.",
};

const PAGES = [
  {
    "label": "Band",
    "src": "../map-harrison.html",
    "v": "1",
    "title": "Harrison band of 1,189 chapters and cross references"
  },
  {
    "label": "Chapter lens",
    "src": "../map-harrison.html",
    "v": "3",
    "title": "Chapter lens"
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
