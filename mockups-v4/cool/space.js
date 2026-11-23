/* Space: interim tab that embeds the existing page(s). Replace with a native module (see README.md). */
import {embedPages} from "./embed.js";

export const meta = {
  title: "Space",
  shows: "The chapters as points in 3D space along a timeline, with cross references and Ben’s articles as lines between them. Drag to orbit.",
  leavesOut: "exact dates: chapter dates are approximate, after Theographic’s chronology.",
  credit: "Cross references: <a href=\"https://www.openbible.info/labs/cross-references/\">OpenBible.info</a>, CC BY 4.0. Articles: B.J.E. (Ben) Van Noort. People, places, events and verse links: <a href=\"https://github.com/robertrouse/theographic-bible-metadata\">Theographic Bible Metadata</a> by Robert Rouse, CC BY-SA 4.0. Dates follow Floyd Nolen Jones’s chronology and are approximate and interpretive.",
};

const PAGES = [
  {
    "label": "Timeline",
    "src": "../map-harrison-3d.html",
    "v": "1",
    "themeKey": "cbc-harrison3d-theme",
    "title": "3D timeline of chapters and cross references",
    "note": "Timeline axis (map-harrison-3d.html, version 1)."
  },
  {
    "label": "Historical",
    "src": "../map-space.html",
    "v": "4",
    "themeKey": "cbc-map-space-theme",
    "title": "3D historical timeline of Ben’s passages",
    "note": "Historical timeline (map-space.html, version 4)."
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
