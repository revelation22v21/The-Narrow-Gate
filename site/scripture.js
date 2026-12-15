import { hebrewVersification } from "./hebrew-versification.js";

const newTestament = new Set([
  "Matthew", "Mark", "Luke", "John", "Acts", "Romans",
  "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians",
  "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy",
  "Titus", "Philemon", "Hebrews", "James", "1 Peter", "2 Peter",
  "1 John", "2 John", "3 John", "Jude", "Revelation"
]);

const oldTestament = new Set([
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges",
  "Ruth", "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles",
  "2 Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalm", "Psalms",
  "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah",
  "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah",
  "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi"
]);

// These KJV verses cross a Hebrew verse boundary in the OSHB verse map.
const hebrewSplitVerses = {
  "1 Kings": {
    "18:33": "18:33-18:34",
    "20:2": "20:2-20:3",
    "22:22": "22:21-22:22",
    "22:43": "22:43-22:44"
  }
};

function cleanReference(reference) {
  return reference.replace(/\s*\(LXX[^)]*\)/g, "").replace(/[–—]/g, "-").trim();
}

function edition(reference) {
  const book = cleanReference(reference).match(/^((?:[1-3] )?[A-Za-z]+(?: [A-Za-z]+)*)\s+\d/)?.[1];
  if (newTestament.has(book)) return { name: "Greek", code: "TR1894", detail: "Scrivener’s Textus Receptus, 1894" };
  if (oldTestament.has(book)) return { name: "Hebrew", code: "WLC", detail: "Westminster Leningrad Codex" };
  return null;
}

function passageUrl(reference, version) {
  const url = new URL("https://www.biblegateway.com/passage/");
  url.searchParams.set("search", reference);
  url.searchParams.set("version", version);
  return url.href;
}

function link(href, label, accessibleLabel) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.textContent = label;
  anchor.setAttribute("aria-label", accessibleLabel);
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  return anchor;
}

function hebrewReference(passage) {
  const match = passage.match(/^(.+) (\d+):(.+)$/);
  if (!match) return passage;
  const [, book, chapter, verseList] = match;
  const differences = hebrewVersification[book === "Psalms" ? "Psalm" : book];
  if (!differences) return passage;
  const references = verseList.split(",").map((part) => {
    const span = part.trim().match(/^(?:(\d+):)?(\d+)(?:-(?:(\d+):)?(\d+))?$/);
    if (!span) return null;
    const [, firstChapter, firstVerse, lastChapter, lastVerse] = span;
    const first = (firstChapter || chapter) + ":" + firstVerse;
    const start = hebrewSplitVerses[book]?.[first] || differences[first] || first;
    if (!lastVerse) return book + " " + start;
    const last = (lastChapter || firstChapter || chapter) + ":" + lastVerse;
    const end = hebrewSplitVerses[book]?.[last] || differences[last] || last;
    const rangeStart = start.split("-")[0];
    const rangeEnd = end.split("-").at(-1);
    const [startChapter] = rangeStart.split(":");
    const [endChapter, endVerse] = rangeEnd.split(":");
    if (rangeStart === rangeEnd) return book + " " + rangeStart;
    return book + " " + rangeStart + "-" + (startChapter === endChapter ? endVerse : rangeEnd);
  });
  return references.every(Boolean) ? references.join("; ") : passage;
}

function originalLink(reference) {
  const source = edition(reference);
  if (!source) return null;
  const passage = cleanReference(reference);
  const original = source.code === "WLC" ? hebrewReference(passage) : passage;
  return link(passageUrl(original, source.code), source.name,
    original + " in " + source.name + " (" + source.detail + ")");
}

export function readingLinks(reference) {
  const pair = document.createElement("span");
  pair.className = "scripture-pair";
  const passage = cleanReference(reference);
  pair.append(link(passageUrl(passage, "KJV"), passage + " (KJV)", passage + ", King James Version"));
  const original = originalLink(passage);
  if (original) pair.append(" · ", original);
  return pair;
}

let originalReadings;

function addOriginalText(anchor, reference) {
  const placement = anchor.closest("[data-parallel-verse], #verses .verse");
  if (!placement) return;
  const source = edition(reference);
  if (!source) return;
  originalReadings ||= fetch("/data/original-readings.json").then(response => {
    if (!response.ok) throw new Error("Original-language readings unavailable");
    return response.json();
  });
  originalReadings.then(readings => {
    if (reference !== new URL(anchor.href).searchParams.get("search")) return;
    const reading = readings[cleanReference(reference)];
    if (!reading) return;
    const details = placement.querySelector(".original-reading") || document.createElement("details");
    details.className = "original-reading";
    const label = document.createElement("summary");
    const verse = document.createElement("p");
    label.textContent = "Read the " + source.name + " text";
    verse.lang = reading.lang;
    verse.dir = reading.lang === "he" ? "rtl" : "ltr";
    verse.textContent = reading.text;
    details.replaceChildren(label, verse);
    if (!details.parentNode) placement.append(details);
  }).catch(() => { /* The parallel source link remains available. */ });
}

function addOriginalLink(anchor) {
  const reference = new URL(anchor.href).searchParams.get("search");
  if (!reference) return;
  const original = originalLink(reference);
  if (!original) return;
  let wrapper = anchor.nextElementSibling;
  if (!wrapper?.classList.contains("scripture-original")) {
    wrapper = document.createElement("span");
    wrapper.className = "scripture-original";
    anchor.after(wrapper);
  }
  wrapper.replaceChildren(" · ", original);
  addOriginalText(anchor, reference);
}

export function enhanceScripture() {
  for (const anchor of document.querySelectorAll('a[href*="biblegateway.com/passage/"]')) {
    const url = new URL(anchor.href);
    if (anchor.closest("[data-verbatim], .scripture-pair") || url.searchParams.get("version") !== "KJV") continue;
    addOriginalLink(anchor);
    if (anchor.id === "dailyRef") {
      new MutationObserver(() => addOriginalLink(anchor)).observe(anchor, { attributes: true, attributeFilter: ["href"] });
    }
  }
  for (const anchor of document.querySelectorAll(".cited-list a")) {
    const reference = anchor.textContent.trim();
    if (edition(reference)) anchor.replaceWith(readingLinks(reference));
  }
}
