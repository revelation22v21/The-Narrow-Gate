(() => {
  "use strict";

  const argumentFlow = document.querySelector(".argument-flow");
  const status = document.querySelector(".case-status");
  const sources = document.querySelector(".case-sources");
  const caseUrl = new URL("./case-001.json", document.currentScript.src);
  const kindLabels = {
    challenge: "Challenge",
    text: "Scriptural premise",
    decision: "Decision point",
    evidence: "Evidence",
    objection: "Objection",
    response: "Response",
    inference: "Inference",
    supported: "Supported",
    unsupported: "Unsupported",
    contested: "Contested"
  };

  function create(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content) element.textContent = content;
    return element;
  }

  function nodeId(id) {
    return "case-" + id.toLowerCase();
  }

  function sourceLink(label, url) {
    const link = create("a", "", label);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }

  function passageLinks(references) {
    const list = create("ul", "scripture-links");
    list.setAttribute("role", "list");
    list.setAttribute("aria-label", "Scripture references in the New King James Version");
    for (const reference of references) {
      const passage = reference.replace(/\s*\(LXX[^)]*\)/g, "").replace(/–/g, "-");
      const url = new URL("https://www.biblegateway.com/passage/");
      url.searchParams.set("search", passage);
      url.searchParams.set("version", "NKJV");
      const entry = create("li");
      entry.append(sourceLink(reference, url));
      list.append(entry);
    }
    return list;
  }

  function wordMap() {
    const figure = create("figure", "word-map");
    const url = new URL("./peirazo-word-chart.png", caseUrl);
    const link = sourceLink("", url);
    link.setAttribute("aria-label", "Open the full-size Greek word chart");
    const image = create("img");
    image.src = url;
    image.width = 2479;
    image.height = 2399;
    image.decoding = "async";
    image.alt = "Seven grammatical forms of peirazō, Strong’s G3985, across ten passages. The forms and passages are listed above.";
    link.append(image);
    figure.append(link, create("figcaption", "", "Each equal section represents one grammatical form."));
    return figure;
  }

  function drawNode(node, stage) {
    const item = create("li");
    const branch = create("details", stage ? "argument-node argument-stage" : "argument-node");
    branch.id = nodeId(node.id);
    const toggle = create("summary");
    const label = create("span", "argument-label");
    const title = node.kind === "challenge" ? "Central claim" : node.title;
    const kind = kindLabels[node.kind] || "";
    const prefix = stage ? String(stage.number).padStart(2, "0") + (kind ? " · " + kind : "") : kind;
    if (prefix) label.append(create("span", stage ? "argument-step" : "argument-kind", prefix));
    label.append(create("span", "argument-title", title));
    const symbol = create("span", "argument-toggle");
    symbol.setAttribute("aria-hidden", "true");
    toggle.append(label, symbol);

    const content = create("div", "argument-content");
    if (node.summary) content.append(create("p", "argument-summary", node.summary));
    if (node.scripture.length) content.append(passageLinks(node.scripture));
    for (const paragraph of (node.context || "").split(/\n+/).filter(Boolean)) {
      content.append(create("p", "", paragraph));
    }
    if (node.id === "B4") {
      const chartPosition = document.createComment("Greek word chart");
      content.append(chartPosition);
      branch.addEventListener("toggle", function showChart() {
        if (!branch.open) return;
        chartPosition.replaceWith(wordMap());
        branch.removeEventListener("toggle", showChart);
      });
    }
    if (node.question) content.append(create("p", "argument-question", node.question));
    if (node.children.length) {
      const children = create("ul", "argument-children");
      children.setAttribute("role", "list");
      children.setAttribute("aria-label", "Argument branches");
      for (const child of node.children) children.append(drawNode(child));
      content.append(children);
    }
    if (stage?.next) {
      const next = create("a", "argument-next", "Next · " + stage.next.title);
      next.href = "#" + nodeId(stage.next.id);
      content.append(next);
    }

    branch.append(toggle, content);
    item.append(branch);
    return item;
  }

  function revealNode(fragment, focus) {
    if (!fragment.startsWith("#case-")) return;
    const node = document.getElementById(fragment.slice(1));
    if (!node || !argumentFlow.contains(node)) return;
    for (let branch = node; branch; branch = branch.parentElement.closest("details")) {
      branch.open = true;
    }
    if (focus) node.querySelector("summary").focus({ preventScroll: true });
    node.scrollIntoView({ block: "start" });
  }

  function drawCase(data) {
    const stages = [{ ...data.root, children: [] }, ...data.root.children];
    argumentFlow.replaceChildren(...stages.map((node, index) => drawNode(node, {
      number: index + 1,
      next: stages[index + 1]
    })));
    sources.querySelector(".case-text-basis").textContent = data.text_basis;
    const sourceList = sources.querySelector(".case-source-links");
    for (const source of data.sources) {
      const item = create("li");
      item.append(sourceLink(source.label, source.url));
      sourceList.append(item);
    }
    sources.hidden = false;
    status.textContent = "";
    revealNode(location.hash, false);
  }

  argumentFlow.addEventListener("click", (event) => {
    const next = event.target.closest(".argument-next");
    if (!next || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== next.hash) history.pushState(null, "", next.hash);
    revealNode(next.hash, true);
  });

  window.addEventListener("hashchange", () => revealNode(location.hash, false));
  status.textContent = "Loading Case 001…";
  fetch(caseUrl)
    .then((response) => {
      if (!response.ok) throw new Error("Could not load the case");
      return response.json();
    })
    .then(drawCase)
    .catch(() => {
      const link = create("a", "", "Read the Case 001 source data.");
      link.href = caseUrl;
      status.replaceChildren("The flowchart could not load. ", link);
    });
})();
