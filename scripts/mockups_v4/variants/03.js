let origTitle = null;

function nudgeMap() {
  if (CBC.view() === "map") requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
}

function clearActive() {
  document.querySelectorAll("#drawer a[data-v03-active]").forEach(a => a.removeAttribute("data-v03-active"));
}

function syncActiveBook(main) {
  clearActive();
  const drawer = document.getElementById("drawer");
  if (!drawer) return;
  let active = drawer.querySelector('a[data-drawer-book][aria-current="page"]');
  if (!active && main && CBC.view() === "article") {
    const link = main.querySelector('#pin .vref a[href^="#b/"], .ahead .refs a[href^="#b/"]');
    if (link) {
      const m = /^#b\/([^/?#]+)/.exec(link.getAttribute("href") || "");
      if (m) {
        active = drawer.querySelector(`a[data-drawer-book="${m[1]}"]`);
        if (active) active.dataset.v03Active = "true";
      }
    }
  }
  if (active && window.innerWidth >= 1200) {
    const dr = drawer.getBoundingClientRect();
    const ar = active.getBoundingClientRect();
    if (ar.top < dr.top + 48 || ar.bottom > dr.bottom - 24) {
      drawer.scrollTop += ar.top - dr.top - dr.height / 3;
    }
  }
}

return {
  onEnter() {
    const h2 = document.querySelector("#drawer .drawer-head h2");
    if (h2) {
      if (origTitle === null) origTitle = h2.textContent;
      h2.textContent = "66 Books";
    }
    syncActiveBook(document.getElementById("main"));
    nudgeMap();
  },
  onRender({main}) {
    syncActiveBook(main);
  },
  onLeave() {
    clearActive();
    const h2 = document.querySelector("#drawer .drawer-head h2");
    if (h2 && origTitle !== null) h2.textContent = origTitle;
    CBC.closeDrawer(false);
    nudgeMap();
  },
};
