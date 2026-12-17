import { readingLinks } from "/scripture.js";

const register = document.querySelector("#variant-register");
const controls = register.querySelector(".variant-register-controls");
const book = register.querySelector("#variant-book");
const chapter = register.querySelector("#variant-chapter");
const filter = register.querySelector("#variant-filter");
const status = register.querySelector("#variant-status");
const scope = register.querySelector("#variant-scope");
const results = register.querySelector("#variant-results");
const editions = ["Robinson–Pierpont", "Westcott–Hort", "SBLGNT"];
const changes = {
  "=": "Matches TR",
  W: "Different wording",
  "-": "Absent from numbered text",
  A: "Wording with no TR verse at this number",
  B: "Bracketed, same wording",
  C: "Bracketed, different wording",
};
const alphabet = "αβγδεζηθικλμνξοπρστυφχψωϛ";
const greek = Object.fromEntries(Array.from("abgdezhyiklmnxoprstufcqw6",
  (letter, index) => [letter, alphabet[index]]));
const files = new Map();
let index;
let loadingIndex = false;
let renderVersion = 0;

async function getData(file) {
  const response = await fetch(new URL(file, import.meta.url));
  if (!response.ok) throw new Error("Register data unavailable");
  return response.json();
}

function fillChapters(selected = 1) {
  const count = index.books[book.selectedIndex].chapters;
  chapter.replaceChildren(...Array.from({ length: count }, (_, i) => new Option(i + 1)));
  chapter.value = String(Math.min(selected, count));
}

function greekText(encoded) {
  if (!encoded) return document.createTextNode("—");
  const word = document.createElement("span");
  word.lang = "grc";
  word.textContent = Array.from(encoded, character => greek[character] ?? character).join("")
    .replace(/σ(?=\s|$)/g, "ς");
  return word;
}

function verseRow(bookName, chapterNumber, [verse, codes, deltas]) {
  const item = document.createElement("li");
  const heading = document.createElement("div");
  heading.append(readingLinks(`${bookName} ${chapterNumber}:${verse}`));
  const list = document.createElement("dl");
  for (const [i, edition] of editions.entries()) {
    const title = document.createElement("dt");
    title.textContent = edition;
    const treatment = document.createElement("dd");
    treatment.textContent = changes[codes[i]];
    if (deltas[i]) {
      const words = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Greek wording changes";
      words.append(summary);
      for (const delta of deltas[i].split("~")) {
        const [received, alternative] = delta.split("|");
        const line = document.createElement("p");
        line.append("TR ", greekText(received), " → ", greekText(alternative));
        words.append(line);
      }
      treatment.append(words);
    }
    list.append(title, treatment);
  }
  item.append(heading, list);
  return item;
}

async function renderChapter() {
  const version = ++renderVersion;
  const selected = index.books[book.selectedIndex];
  const chapterNumber = Number(chapter.value);
  const bookName = selected.name;
  const show = filter.value;
  status.textContent = "Loading chapter…";
  results.replaceChildren();
  try {
    if (!files.has(selected.file)) files.set(selected.file, getData(selected.file));
    const data = await files.get(selected.file);
    if (version !== renderVersion) return;
    const rows = data[bookName][chapterNumber - 1].filter(([, codes]) =>
      show === "all" || (show === "omissions" ? codes.includes("-") : /[BC]/.test(codes))
    );
    status.textContent = rows.length
      ? `${rows.length} ${rows.length === 1 ? "result" : "results"} in ${bookName} ${chapterNumber}`
      : `No results for this selection in ${bookName} ${chapterNumber}.`;
    results.replaceChildren(...rows.map(row => verseRow(bookName, chapterNumber, row)));
  } catch {
    files.delete(selected.file);
    if (version === renderVersion) status.textContent = "This chapter could not load. Change the selection to try again.";
  }
}

async function loadRegister() {
  if (index || loadingIndex) return;
  loadingIndex = true;
  status.textContent = "Loading the New Testament register…";
  try {
    index = await getData("variant-index.json");
    const { verses, differences } = index.totals;
    scope.textContent = `${verses.toLocaleString("en-US")} TR verses checked. ${differences.toLocaleString("en-US")} verse locations have a difference or bracketed reading in at least one compared edition.`;
    book.replaceChildren(...index.books.map(({ name }) => new Option(name)));
    book.value = "Mark";
    fillChapters(16);
    controls.hidden = false;
    renderChapter();
  } catch {
    status.textContent = "The register could not load. Reopen it to try again.";
  } finally {
    loadingIndex = false;
  }
}

register.addEventListener("toggle", () => {
  if (register.open) loadRegister();
});
book.addEventListener("change", () => {
  fillChapters();
  renderChapter();
});
chapter.addEventListener("change", renderChapter);
filter.addEventListener("change", renderChapter);
document.querySelector('a[href="#variant-register"]').addEventListener("click", () => {
  register.open = true;
});
if (location.hash === "#variant-register") register.open = true;
if (register.open) loadRegister();
