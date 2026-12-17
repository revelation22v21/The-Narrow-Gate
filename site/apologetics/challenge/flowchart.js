import { readingLinks } from "/scripture.js";

(() => {
  "use strict";

  const argumentFlow = document.querySelector(".argument-flow");
  const status = document.querySelector(".case-status");
  const sources = document.querySelector(".case-sources");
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
    list.setAttribute("aria-label", "Scripture references in KJV and the original languages");
    for (const reference of references) {
      const entry = create("li");
      entry.append(readingLinks(reference));
      list.append(entry);
    }
    return list;
  }

  function wordMap(forms, caption) {
    const figure = create("figure", "word-map");
    figure.append(create("figcaption", "", caption));
    const entries = create("dl");
    for (const form of forms) {
      const row = create("div");
      const word = create("span", "", form.hebrew ?? form.greek);
      word.lang = form.hebrew ? "he" : "grc";
      if (form.hebrew) word.dir = "rtl";
      const term = create("dt");
      term.append(word, " · " + form.gloss);
      const examples = create("dd");
      examples.append(passageLinks(form.scripture));
      row.append(term, examples);
      entries.append(row);
    }
    figure.append(entries);
    return figure;
  }

  function witnessReadings(witnesses) {
    const figure = create("figure", "word-map");
    figure.append(create("figcaption", "", "Readings by witness"));
    const entries = create("dl");
    for (const witness of witnesses) {
      const row = create("div");
      const text = create("span", "", witness.text);
      text.lang = witness.lang;
      if (witness.lang === "he") text.dir = "rtl";
      const reading = create("dd");
      reading.append(text);
      row.append(create("dt", "", witness.label), reading);
      entries.append(row);
    }
    figure.append(entries);
    return figure;
  }

  function drawNode(node, guide, stage) {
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
    if (node.witnesses?.length) content.append(witnessReadings(node.witnesses));
    if (node.forms?.length) content.append(wordMap(node.forms, node.forms_caption ?? node.title));
    if (node.question) content.append(create("p", "argument-question", node.question));
    if (node.reading?.length) {
      const reading = create("ul", "case-source-links");
      reading.setAttribute("aria-label", "Sources for this argument");
      for (const id of node.reading) {
        const source = guide.sources.get(id);
        if (!source) continue;
        const entry = create("li");
        entry.append(sourceLink(source.label, source.url));
        reading.append(entry);
      }
      if (reading.childElementCount) content.append(reading);
    }
    if (node.children.length) {
      const children = create("ul", "argument-children");
      children.setAttribute("role", "list");
      children.setAttribute("aria-label", "Argument branches");
      for (const child of node.children) children.append(drawNode(child, guide));
      content.append(children);
    }
    if (stage?.next) {
      const next = create("a", "argument-next", "Next · " + stage.next.title);
      next.href = "#" + nodeId(stage.next.id);
      content.append(next);
      if (guide.conclusion && stage.next.id !== guide.conclusion.id) {
        const shortcut = create("div");
        const compare = create("a", "argument-next", "Jump to the final comparison");
        compare.href = "#" + nodeId(guide.conclusion.id);
        shortcut.append(compare);
        content.append(shortcut);
      }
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
    const guide = {
      sources: new Map(data.sources.filter(source => source.id).map(source => [source.id, source])),
      conclusion: stages.find(node => node.id === data.conclusion_id)
    };
    argumentFlow.replaceChildren(...stages.map((node, index) => drawNode(node, guide, {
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
  status.textContent = "Loading flowchart…";
  fetch(argumentFlow.dataset.caseSource)
    .then((response) => {
      if (!response.ok) throw new Error("Could not load the case");
      return response.json();
    })
    .then(drawCase)
    .catch(() => {
      status.textContent = "The flowchart could not load. Reload the page to try again.";
    });
})();
