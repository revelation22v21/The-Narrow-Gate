(() => {
  "use strict";

  const totalLayers = 24;
  const flow = document.querySelector(".challenge-flow");
  const steps = flow.querySelector(".challenge-steps");
  const status = flow.querySelector(".challenge-status");
  const back = document.getElementById("challengeBack");
  const reset = document.getElementById("challengeReset");
  let path = [1];

  function render() {
    const rows = document.createDocumentFragment();
    const visibleLayers = Math.min(path.length + 1, totalLayers);

    for (let layer = 0; layer < visibleLayers; layer += 1) {
      const row = document.createElement("li");
      row.className = "challenge-step";
      const parent = path[layer - 1];
      const choices = layer === 0 ? [1] : [parent * 2, parent * 2 + 1];

      if (layer === 1) {
        row.dataset.parent = "center";
      } else if (layer > 1) {
        row.dataset.parent = parent % 2 === 0 ? "left" : "right";
      }

      for (const number of choices) {
        const node = document.createElement("div");
        node.className = "challenge-node";

        const button = document.createElement("button");
        button.type = "button";
        button.textContent = number;
        button.dataset.number = number;
        button.dataset.layer = layer;
        button.setAttribute("aria-label", `Box ${number}, layer ${layer + 1}`);
        button.setAttribute("aria-pressed", String(path[layer] === number));
        node.append(button);
        row.append(node);
      }
      rows.append(row);
    }

    steps.replaceChildren(rows);
    status.textContent = `Layer ${path.length} of ${totalLayers}`;
    back.disabled = path.length === 1;
    reset.disabled = path.length === 1;
  }

  function focusBox(layer, number) {
    const row = steps.children[layer];
    const button = number === undefined
      ? row.querySelector("button")
      : row.querySelector(`[data-number="${number}"]`);

    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: "nearest" });
  }

  steps.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-number]");
    if (!button) return;

    const layer = Number(button.dataset.layer);
    const number = Number(button.dataset.number);
    path = [...path.slice(0, layer), number];
    render();

    if (layer + 1 < totalLayers) {
      focusBox(layer + 1);
    } else {
      focusBox(layer, number);
    }
  });

  back.addEventListener("click", () => {
    path.pop();
    render();
    focusBox(path.length - 1, path.at(-1));
  });

  reset.addEventListener("click", () => {
    path = [1];
    render();
    focusBox(0, 1);
  });

  render();
  flow.hidden = false;
})();
