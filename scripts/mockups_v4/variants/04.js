const bookBySlug = Object.fromEntries(CBC.books.map(b => [b.s, b]));

function enhanceHome(root) {
  if (!root || CBC.view() !== "home") return;
  root.querySelectorAll("a.spine[data-book]").forEach(a => {
    if (a.querySelector("[data-v04]")) return;
    const b = bookBySlug[a.dataset.book];
    if (!b) return;
    const wrap = document.createElement("span");
    wrap.className = "tile-emblem";
    wrap.dataset.v04 = "1";
    wrap.setAttribute("aria-hidden", "true");
    wrap.innerHTML = CBC.emblem(b);
    const name = document.createElement("span");
    name.className = "tile-name";
    name.dataset.v04 = "1";
    name.setAttribute("aria-hidden", "true");
    name.textContent = b.n;
    a.insertBefore(wrap, a.firstChild);
    a.appendChild(name);
  });
  const note = root.querySelector(".shelf-note");
  if (note && !note.dataset.v04Orig) {
    note.dataset.v04Orig = note.textContent;
    note.textContent = "Left bar and number show how many articles cite each book.";
  }
}

function cleanup() {
  document.querySelectorAll("[data-v04]").forEach(el => el.remove());
  document.querySelectorAll(".shelf-note[data-v04-orig]").forEach(note => {
    note.textContent = note.dataset.v04Orig;
    delete note.dataset.v04Orig;
  });
}

return {
  onEnter() {
    enhanceHome(document.getElementById("main"));
  },
  onRender({view, main}) {
    if (view === "home") enhanceHome(main);
  },
  onLeave() {
    cleanup();
  },
};
