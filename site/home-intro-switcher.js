(() => {
  "use strict";

  const root = document.documentElement;
  const genesis = window.NarrowGateGenesisIntro;
  const narrow = window.NarrowGateNarrowPathIntro;
  const intro = document.getElementById("homeIntro");
  const launch = document.getElementById("playHomeIntro");
  if (!genesis || !launch || !intro) {
    root.removeAttribute("data-intro-pending");
    if (genesis) {
      launch && (launch.hidden = false);
      genesis.drawHomepageTrail();
    }
    return;
  }

  const reducedMotion = genesis.reducedMotion;
  const forcedVersion = () => {
    const value = new URLSearchParams(location.search).get("intro");
    if (value === "genesis") return "genesis";
    if (value === "narrow-path" || value === "matthew") return "narrow-path";
    return null;
  };

  const pickVersion = () => forcedVersion() || (Math.random() < 0.5 ? "genesis" : "narrow-path");

  function play(initiator = null) {
    if (intro.open) return;
    const version = pickVersion();
    if (version === "narrow-path" && narrow) narrow.play(initiator);
    else genesis.play(initiator);
  }

  function finish(focusContent = false) {
    narrow?.stop();
    genesis.finish(focusContent);
  }

  let pointerInOpening = true;
  const hitsOpening = ({ clientX, clientY }) => launch.contains(document.elementFromPoint(clientX, clientY));
  launch.addEventListener("pointerdown", event => {
    pointerInOpening = hitsOpening(event);
  });
  launch.addEventListener("pointerup", event => {
    pointerInOpening &&= hitsOpening(event);
  });
  launch.addEventListener("click", event => {
    if (event.detail === 0 || pointerInOpening) play(launch);
  });
  launch.hidden = false;

  if (root.hasAttribute("data-intro-pending") && !reducedMotion.matches) play();
  else genesis.drawHomepageTrail();
  root.removeAttribute("data-intro-pending");

  intro.querySelector("button").addEventListener("click", () => finish(true));
  intro.addEventListener("cancel", event => {
    event.preventDefault();
    finish(true);
  });
  window.addEventListener("pagehide", () => finish());
  window.addEventListener("resize", () => {
    if (intro.open && intro.dataset.intro === "narrow-path") narrow?.resize();
  });
})();
