function nudgeMap() {
  if (CBC.view() === "map") requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
}

return {
  onEnter() { nudgeMap(); },
  onLeave() { nudgeMap(); },
};
