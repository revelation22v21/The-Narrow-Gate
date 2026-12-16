(() => {
  function followBookmark() {
    const { hash, pathname, search } = window.location;
    if (!hash.startsWith("#case-")) return;

    // The fragment IDs stay with their original flowcharts when a case moves.
    const isGenesis = hash === "#case-ctb-009" || hash.startsWith("#case-009-");
    const destination = `/apologetics/challenge/${isGenesis ? "case-001" : "case-009"}/`;
    if (pathname !== destination) window.location.replace(destination + search + hash);
  }

  window.addEventListener("hashchange", followBookmark);
  followBookmark();
})();
