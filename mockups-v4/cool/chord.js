/* Book chord: interim tab that embeds the existing page(s). Replace with a native module (see README.md). */
import {embedPages} from "./embed.js";

export const meta = {
  title: "Book chord",
  shows: "The 66 canon books on a ring coloured by section, with a ribbon between two books for each pairing Ben’s articles compare, and OpenBible’s book-to-book flow as an optional background.",
  leavesOut: "the Apocrypha, and chapter positions inside a book until you open one.",
  credit: "Articles: B.J.E. (Ben) Van Noort. Cross references: <a href=\"https://www.openbible.info/labs/cross-references/\">OpenBible.info</a>, CC BY 4.0.",
};

const PAGES = [
  {
    "label": "Flat",
    "src": "../map-harrison.html",
    "v": "4",
    "title": "Book chord of Ben’s articles",
    "note": "Book chord (map-harrison.html, version 4)."
  },
  {
    "label": "In space",
    "src": "../map-harrison-3d.html",
    "v": "4",
    "themeKey": "cbc-harrison3d-theme",
    "title": "Book chord in 3D space",
    "note": "Chord in Space (map-harrison-3d.html, version 4)."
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
