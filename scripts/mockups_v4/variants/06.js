const BOOK_NAMES = [
  ...CBC.books.map(b => b.n),
  "Psalm", "Ps", "Gen", "Ex", "Exod", "Lev", "Num", "Deut", "Josh", "Judg",
  "1 Sam", "2 Sam", "1 Kgs", "2 Kgs", "1 Chr", "2 Chr", "Neh", "Esth", "Prov",
  "Eccl", "Isa", "Jer", "Lam", "Ezek", "Dan", "Hos", "Obad", "Mic", "Nah",
  "Hab", "Zeph", "Hag", "Zech", "Mal", "Matt", "Rom", "1 Cor", "2 Cor",
  "Gal", "Eph", "Phil", "Col", "1 Thess", "2 Thess", "1 Tim", "2 Tim",
  "Phlm", "Heb", "Jas", "1 Pet", "2 Pet", "1 Jn", "2 Jn", "3 Jn", "Rev",
];
const ESC_RE = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const BOOK_ALT = [...new Set(BOOK_NAMES)].sort((a, b) => b.length - a.length).map(ESC_RE).join("|");
const PAREN_REF_RE = new RegExp(`(\\([^()]*?\\b(?:${BOOK_ALT})\\.?\\s+\\d+[^()]*?\\))`, "g");
const SINGLE_REF_RE = new RegExp(`\\b((?:${BOOK_ALT})\\.?\\s+\\d+(?::\\d+(?:[-–](?:\\d+:)?\\d+)?)?)`, "g");

const ABBR_TO_FULL = {
  Psalm: "Psalms", Ps: "Psalms", Gen: "Genesis", Ex: "Exodus", Exod: "Exodus",
  Lev: "Leviticus", Num: "Numbers", Deut: "Deuteronomy", Josh: "Joshua", Judg: "Judges",
  "1 Sam": "1 Samuel", "2 Sam": "2 Samuel", "1 Kgs": "1 Kings", "2 Kgs": "2 Kings",
  "1 Chr": "1 Chronicles", "2 Chr": "2 Chronicles", Neh: "Nehemiah", Esth: "Esther",
  Prov: "Proverbs", Eccl: "Ecclesiastes", Isa: "Isaiah", Jer: "Jeremiah", Lam: "Lamentations",
  Ezek: "Ezekiel", Dan: "Daniel", Hos: "Hosea", Obad: "Obadiah", Mic: "Micah", Nah: "Nahum",
  Hab: "Habakkuk", Zeph: "Zephaniah", Hag: "Haggai", Zech: "Zechariah", Mal: "Malachi",
  Matt: "Matthew", Rom: "Romans", "1 Cor": "1 Corinthians", "2 Cor": "2 Corinthians",
  Gal: "Galatians", Eph: "Ephesians", Phil: "Philippians", Col: "Colossians",
  "1 Thess": "1 Thessalonians", "2 Thess": "2 Thessalonians", "1 Tim": "1 Timothy",
  "2 Tim": "2 Timothy", Phlm: "Philemon", Heb: "Hebrews", Jas: "James",
  "1 Pet": "1 Peter", "2 Pet": "2 Peter", "1 Jn": "1 John", "2 Jn": "2 John",
  "3 Jn": "3 John", Rev: "Revelation",
};

function linkifyRefs(text) {
  let out = "", last = 0, m;
  SINGLE_REF_RE.lastIndex = 0;
  while ((m = SINGLE_REF_RE.exec(text)) !== null) {
    out += CBC.esc(text.slice(last, m.index));
    const raw = m[1];
    const normalized = raw.replace(/^((?:[123]\s+)?[A-Za-z]+)\.?\s+/, (_, b) => (ABBR_TO_FULL[b] || b) + " ");
    const parsed = CBC.splitRef(normalized);
    if (parsed) {
      out += `<a href="${CBC.chapterHref(parsed.b, parsed.c, parsed.v)}">${CBC.esc(raw)}</a>`;
    } else {
      out += CBC.esc(raw);
    }
    last = m.index + raw.length;
  }
  return out + CBC.esc(text.slice(last));
}

let activeProse = null;
let rafId = 0;

function layoutNotes(prose) {
  if (!prose) return;
  const notes = [...prose.querySelectorAll(":scope > .sab-line, [data-v06-note]")];
  notes.forEach(n => { n.style.top = ""; });
  prose.style.minHeight = "";
  if (window.innerWidth < 1180 || !notes.length) return;

  const proseTop = prose.getBoundingClientRect().top;
  let minBottom = -Infinity;
  let maxBottom = prose.getBoundingClientRect().bottom;

  for (const note of notes) {
    const rect = note.getBoundingClientRect();
    let shift = 0;
    if (rect.top < minBottom + 12) {
      shift = Math.ceil(minBottom + 12 - rect.top);
      note.style.top = `${shift}px`;
    }
    const bottom = rect.bottom + shift;
    minBottom = bottom;
    if (bottom > maxBottom) maxBottom = bottom;
  }

  const needed = Math.ceil(maxBottom - proseTop);
  if (needed > prose.offsetHeight) {
    prose.style.minHeight = `${needed}px`;
  }
}

function scheduleLayout() {
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => layoutNotes(activeProse));
}

function enhanceArticle(main) {
  if (!main || CBC.view() !== "article") {
    activeProse = null;
    return;
  }
  const prose = main.querySelector(".prose");
  if (!prose) return;
  activeProse = prose;
  if (prose.dataset.v06 === "1") {
    scheduleLayout();
    return;
  }
  prose.dataset.v06 = "1";

  let count = 0;
  const blocks = [...prose.children].filter(el => /^(P|BLOCKQUOTE|UL|OL)$/.test(el.tagName) && !el.classList.contains("sab-line"));

  for (const block of blocks) {
    const notes = [];
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.includes("(")) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || p.closest("a, script, style, .lead, [data-v06-wrap], [data-v06-note]")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const textNodes = [];
    for (let n; (n = walker.nextNode());) textNodes.push(n);

    for (const tn of textNodes) {
      const val = tn.nodeValue;
      PAREN_REF_RE.lastIndex = 0;
      if (!PAREN_REF_RE.test(val)) continue;
      PAREN_REF_RE.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = PAREN_REF_RE.exec(val)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(val.slice(last, m.index)));
        count += 1;
        const full = m[1];
        const inner = full.slice(1, -1).trim();
        notes.push({n: count, inner});

        const wrap = document.createElement("span");
        wrap.className = "mn-wrap";
        wrap.dataset.v06Wrap = "1";

        const mark = document.createElement("sup");
        mark.className = "mn-mark";
        mark.dataset.v06Mark = "1";
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = String(count);

        const inl = document.createElement("span");
        inl.className = "mn-inline";
        inl.textContent = full;

        wrap.appendChild(mark);
        wrap.appendChild(inl);
        frag.appendChild(wrap);
        last = m.index + full.length;
      }
      if (last < val.length) frag.appendChild(document.createTextNode(val.slice(last)));
      tn.parentNode.replaceChild(frag, tn);
    }

    if (notes.length) {
      const aside = document.createElement("span");
      aside.className = "mn-margin";
      aside.dataset.v06Note = "1";
      aside.setAttribute("role", "note");
      aside.setAttribute("aria-label", "Scripture references");
      aside.innerHTML = notes.map(item =>
        `<span class="mn-item"><span class="mn-num">${item.n}</span><span class="mn-ref">${linkifyRefs(item.inner)}</span></span>`
      ).join("");
      block.appendChild(aside);
    }
  }

  // Fallback SAB margin note if the article has an SAB number in .ameta but no .sab-line in .prose
  if (!prose.querySelector(":scope > .sab-line")) {
    const sabSpan = [...main.querySelectorAll(".ahead .ameta span")].find(s => /^SAB contradiction/i.test(s.textContent.trim()));
    if (sabSpan) {
      const sabNote = document.createElement("span");
      sabNote.className = "mn-margin mn-sab";
      sabNote.dataset.v06Note = "1";
      sabNote.setAttribute("role", "note");
      sabNote.innerHTML = `<span class="mn-label">SAB Reference</span><span class="mn-ref">${sabSpan.innerHTML}</span>`;
      prose.insertBefore(sabNote, prose.firstChild);
    }
  }

  scheduleLayout();
}

function cleanup() {
  cancelAnimationFrame(rafId);
  window.removeEventListener("resize", scheduleLayout);
  document.querySelectorAll('[data-v06="1"]').forEach(prose => {
    prose.querySelectorAll("[data-v06-note]").forEach(el => el.remove());
    prose.querySelectorAll("[data-v06-wrap]").forEach(wrap => {
      const inl = wrap.querySelector(".mn-inline");
      const text = inl ? inl.textContent : wrap.textContent;
      wrap.parentNode.replaceChild(document.createTextNode(text), wrap);
    });
    prose.querySelectorAll(":scope > .sab-line").forEach(el => { el.style.top = ""; });
    prose.style.minHeight = "";
    prose.normalize();
    delete prose.dataset.v06;
  });
  activeProse = null;
}

return {
  onEnter() {
    window.addEventListener("resize", scheduleLayout);
    enhanceArticle(document.getElementById("main"));
  },
  onRender({view, main}) {
    if (view === "article") enhanceArticle(main);
    else activeProse = null;
  },
  onLeave() {
    cleanup();
  },
};
