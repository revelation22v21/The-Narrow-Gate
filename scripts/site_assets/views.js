(() => {
  "use strict";

  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => Array.from(scope.querySelectorAll(sel));
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DESK_START = "how-did-king-josiah-die";

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "html") node.innerHTML = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[‘’`]/g, "'");
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;
  const year = (a) => a.date.slice(0, 4);
  const dayMonth = (a) => `${a.date.slice(8, 10)} ${MONTHS[Number(a.date.slice(5, 7)) - 1]}`;
  const studyHref = (a) => `/bible/articles/${a.slug}/index.html`;


  /* ——— Data ——— */

  let D;            // data.json
  let bySlug;       // slug -> article
  let bookIndex;    // name -> canonical position
  let bookBySlug;   // name -> book
  let bookNames;    // longest first, for reference parsing

  function prepareData(data) {
    D = data;
    D.articles.sort((a, b) => (a.date + a.slug < b.date + b.slug ? -1 : 1));
    bySlug = new Map(D.articles.map((a) => [a.slug, a]));
    bookIndex = new Map(D.books.map((b, i) => [b.name, i]));
    bookBySlug = new Map(D.books.map((b) => [b.name, b]));
    bookNames = D.books.map((b) => b.name).sort((x, y) => y.length - x.length);
    for (const a of D.articles) {
      a.books.sort((x, y) => bookIndex.get(x) - bookIndex.get(y));
      a.hay = norm([a.title, a.books.join(" "), a.refs.join(" "), a.sab ? `sab ${a.sab}` : "", a.date.slice(0, 4)].join(" "));
    }
  }

  function refBook(ref) {
    return bookNames.find((b) => ref === b || ref.startsWith(b + " ")) || null;
  }

  function matches(a, q) {
    if (!q) return true;
    return norm(q).split(/\s+/).filter(Boolean).every((t) => a.hay.includes(t));
  }

  /* ——— Shared study block ——— */

  // Card citations read "NASB 2 Samuel 8:3-4", "(2 Kings 22:20)", "KJV Psalm 145:9".
  function citedBooks(text) {
    const found = new Set();
    for (const name of bookNames) {
      const stem = name === "Psalms" ? "Psalms?" : name.replace(/ /g, "\\s+");
      if (new RegExp(`(?<![\\w])(?<!\\d\\s)${stem}\\s+\\d`).test(text)) found.add(name);
    }
    return found;
  }

  function markMatches(card, books) {
    if (!books || !books.size) return;
    let any = false;
    for (const side of $$(".side-q", card)) {
      const cited = $$(".ref", side).flatMap((r) => [...citedBooks(r.textContent)]);
      if (cited.some((b) => books.has(b))) { side.classList.add("is-match"); any = true; }
    }
    if (any) card.classList.add("has-match");
  }

  function studyBlock(a, opts = {}) {
    const wrap = el("div", { class: "cx-study" });
    if (a.card) {
      const holder = el("div", { html: a.card });
      const card = holder.firstElementChild;
      markMatches(card, opts.books);
      wrap.append(card);
    } else {
      wrap.append(
        el("p", { class: "cx-excerpt-label", text: "The study opens" }),
        el("p", { class: "cx-excerpt", text: a.excerpt })
      );
    }
    if (opts.foot !== false) {
      const refs = a.refs.length > 4 ? `${a.refs.slice(0, 4).join("; ")} and ${a.refs.length - 4} more` : a.refs.join("; ");
      wrap.append(el("p", { class: "cx-foot" },
        el("a", { class: "cx-read", href: studyHref(a) }, "Read the full study →"),
        a.sab && a.sab_url ? el("a", { href: a.sab_url, target: "_blank", rel: "noopener noreferrer" }, `SAB ${a.sab} ↗`) : null,
        refs ? el("span", { class: "cx-refs" }, refs) : null,
        el("span", null, `${a.words.toLocaleString("en-US")} words`)
      ));
    }
    return wrap;
  }

  function booksLine(books, max, skip) {
    const list = skip ? books.filter((b) => b !== skip) : books;
    const shown = list.slice(0, max).join(" · ");
    const rest = list.length - max;
    return rest > 0 ? [shown, el("span", { class: "lg-more" }, ` +${rest}`)] : [shown];
  }

  /* ——— 1 · Concordance Ledger ——— */

  const L = { q: "", group: "year", sbs: false, built: false };

  function ledgerGroups(list) {
    if (L.group === "year") {
      const out = new Map();
      for (const a of list) {
        const y = year(a);
        if (!out.has(y)) out.set(y, { name: y, items: [] });
        out.get(y).items.push({ a, col: dayMonth(a) });
      }
      return [...out.values()];
    }
    return D.books.map((b) => {
      const items = [];
      for (const a of list) {
        if (!a.books.includes(b.name)) continue;
        const inBook = a.refs.filter((r) => refBook(r) === b.name).map((r) => r.slice(b.name.length).trim() || "whole book");
        const col = inBook.length ? inBook.slice(0, 2).join(", ") + (inBook.length > 2 ? ` +${inBook.length - 2}` : "") : year(a);
        items.push({ a, col });
      }
      return { name: b.name, book: b.name, items };
    }).filter((g) => g.items.length);
  }

  function renderLedger() {
    const list = D.articles.filter((a) => matches(a, L.q) && (!L.sbs || a.card));
    const groups = ledgerGroups(list);
    const host = $("#lg-list");
    host.replaceChildren();
    $("#lg-col-1").textContent = L.group === "year" ? "Date" : "Reference";
    $("#lg-count").textContent = list.length === D.articles.length ? `${plural(list.length, "study", "studies")}` : `${list.length} of ${D.articles.length} studies`;
    if (!groups.length) {
      host.append(el("p", { class: "cx-empty" }, `Nothing in the index matches “${L.q}”.`));
      return;
    }
    groups.forEach((g, gi) => {
      const rows = el("ol", { class: "lg-rows" });
      for (const { a, col } of g.items) {
        const id = `lg-d-${gi}-${a.slug}`;
        rows.append(el("li", null,
          el("button", {
            type: "button", class: "lg-hit", "aria-expanded": "false", "aria-controls": id,
            "data-slug": a.slug, "data-book": g.book || null,
          },
            el("span", { class: "lg-date" }, col),
            el("span", { class: "lg-q" }, a.title, a.card ? el("span", { class: "cx-mark", "aria-label": "passages side by side" }, "‖") : null),
            el("span", { class: "lg-books" }, booksLine(a.books, 4, g.book)),
            el("span", { class: "lg-sab" }, a.sab || "")
          )
        ));
      }
      host.append(el("section", { class: "lg-group", "aria-label": g.name },
        el("h2", { class: "lg-group-head" },
          el("span", { class: "lg-group-name" }, g.name),
          el("span", { class: "lg-group-meta" }, plural(g.items.length, "study", "studies"))
        ),
        rows
      ));
    });
  }

  function toggleLedgerRow(btn) {
    const li = btn.parentElement;
    const open = btn.getAttribute("aria-expanded") === "true";
    for (const other of $$('.lg-hit[aria-expanded="true"]')) {
      other.setAttribute("aria-expanded", "false");
      other.parentElement.querySelector(".lg-drawer")?.remove();
    }
    if (open) return;
    const a = bySlug.get(btn.dataset.slug);
    const books = btn.dataset.book ? new Set([btn.dataset.book]) : null;
    btn.setAttribute("aria-expanded", "true");
    li.append(el("div", { class: "lg-drawer", id: btn.getAttribute("aria-controls") }, studyBlock(a, { books })));
  }

  function initLedger() {
    if (L.built) return;
    L.built = true;
    const q = $("#lg-q");
    q.addEventListener("input", () => { L.q = q.value.trim(); renderLedger(); });
    q.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { q.value = ""; L.q = ""; renderLedger(); }
      if (e.key === "ArrowDown") { e.preventDefault(); $(".lg-hit")?.focus(); }
    });
    for (const b of $$("[data-lg-group]")) {
      b.addEventListener("click", () => {
        L.group = b.dataset.lgGroup;
        for (const x of $$("[data-lg-group]")) x.setAttribute("aria-pressed", String(x === b));
        renderLedger();
      });
    }
    const sbs = $("#lg-sbs");
    sbs.addEventListener("click", () => {
      L.sbs = !L.sbs;
      sbs.setAttribute("aria-pressed", String(L.sbs));
      renderLedger();
    });
    const list = $("#lg-list");
    list.addEventListener("click", (e) => {
      const btn = e.target.closest(".lg-hit");
      if (btn) toggleLedgerRow(btn);
    });
    list.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const hits = $$(".lg-hit", list);
      const i = hits.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const next = hits[i + (e.key === "ArrowDown" ? 1 : -1)];
      if (next) next.focus(); else if (e.key === "ArrowUp") q.focus();
    });
    renderLedger();
  }

  /* ——— 2 · Canon Atlas ——— */

  const A = { sel: { kind: "book", key: "Genesis" }, sbs: false, built: false };
  const NARROW = new Set(["Acts", "Prophecy"]);
  const GROUP_LABEL = { Prophecy: "Revelation", "Pauline Epistles": "Pauline Epistles", "General Epistles": "General Epistles" };

  function atlasGroups() {
    const out = [];
    for (const b of D.books) {
      const last = out[out.length - 1];
      if (!last || last.name !== b.group) out.push({ name: b.group, testament: b.testament, books: [b] });
      else last.books.push(b);
    }
    return out;
  }

  function selectedBooks() {
    if (A.sel.kind === "book") return [A.sel.key];
    return D.books.filter((b) => b.group === A.sel.key).map((b) => b.name);
  }

  function readout(b) {
    const node = $("#at-readout");
    if (!b) {
      const names = selectedBooks();
      const n = new Set(names.flatMap((name) => bookBySlug.get(name).article_slugs)).size;
      const label = A.sel.kind === "book" ? A.sel.key : GROUP_LABEL[A.sel.key] || A.sel.key;
      node.replaceChildren(
        el("span", { class: "at-readout-name" }, label),
        el("span", { class: "at-readout-meta" }, `${plural(n, "study", "studies")} · selected`)
      );
      return;
    }
    node.replaceChildren(
      el("span", { class: "at-readout-name" }, b.name),
      el("span", { class: "at-readout-meta" }, `${plural(b.article_count, "study", "studies")} · ${GROUP_LABEL[b.group] || b.group} · ${b.testament}`)
    );
  }

  function buildAtlasChrome() {
    const max = Math.max(...D.books.map((b) => b.article_count));
    const bars = $("#at-bars");
    const axis = $("#at-axis");
    const cols = D.books.length + 1;
    bars.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    axis.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    let col = 1;
    for (const g of atlasGroups()) {
      if (g.testament === "New Testament" && g.books[0].name === "Matthew") {
        bars.append(el("span", { class: "at-gap", "aria-hidden": "true" }));
        col += 1;
      }
      const label = el("span", { class: `at-axis-label${NARROW.has(g.name) ? " is-narrow" : ""}${g.name === "Prophecy" ? " is-end" : ""}` }, GROUP_LABEL[g.name] || g.name);
      label.style.gridColumn = `${col} / span ${g.books.length}`;
      axis.append(label);
      for (const b of g.books) {
        const bar = el("button", {
          type: "button", class: `at-bar${b.article_count ? "" : " is-zero"}`, "data-book": b.name,
          "aria-label": `${b.name}, ${plural(b.article_count, "study", "studies")}`,
          disabled: b.article_count === 0,
        });
        bar.style.setProperty("--v", (b.article_count / max).toFixed(4));
        bar.addEventListener("pointerenter", () => readout(b));
        bar.addEventListener("focus", () => readout(b));
        bar.addEventListener("pointerleave", () => readout(null));
        bar.addEventListener("blur", () => readout(null));
        bar.addEventListener("click", () => selectAtlas({ kind: "book", key: b.name }));
        bars.append(bar);
        col += 1;
      }
    }
    const ot = el("span", { class: "at-axis-testament" }, "Old Testament · 39 books");
    ot.style.gridColumn = "1 / span 39";
    const nt = el("span", { class: "at-axis-testament" }, "New Testament · 27 books");
    nt.style.gridColumn = `41 / span 27`;
    axis.append(ot, nt);

    const ledger = $("#at-ledger");
    for (const testament of ["Old Testament", "New Testament"]) {
      const groups = atlasGroups().filter((g) => g.testament === testament);
      const count = groups.reduce((n, g) => n + g.books.length, 0);
      const sec = el("section", { class: "at-testament" },
        el("h2", { class: "at-testament-head" }, testament, el("span", null, plural(count, "book")))
      );
      for (const g of groups) {
        sec.append(el("div", { class: "at-grp" },
          el("button", { type: "button", class: "at-grp-name", "data-group": g.name, "aria-pressed": "false" }, GROUP_LABEL[g.name] || g.name),
          el("div", { class: "at-books" }, g.books.map((b) =>
            el("button", {
              type: "button", class: "at-book", "data-book": b.name, "aria-pressed": "false",
              disabled: b.article_count === 0, "aria-label": `${b.name}, ${plural(b.article_count, "study", "studies")}`,
            }, b.name, el("sup", { "aria-hidden": "true" }, b.article_count))
          ))
        ));
      }
      ledger.append(sec);
    }
    ledger.addEventListener("click", (e) => {
      const book = e.target.closest(".at-book");
      const grp = e.target.closest(".at-grp-name");
      if (book) selectAtlas({ kind: "book", key: book.dataset.book });
      else if (grp) selectAtlas({ kind: "group", key: grp.dataset.group });
    });
  }

  function selectAtlas(sel) {
    A.sel = sel;
    const names = new Set(selectedBooks());
    for (const b of $$(".at-bar")) b.classList.toggle("is-in", names.has(b.dataset.book));
    for (const b of $$(".at-book")) b.setAttribute("aria-pressed", String(sel.kind === "book" && b.dataset.book === sel.key));
    for (const g of $$(".at-grp-name")) g.setAttribute("aria-pressed", String(sel.kind === "group" && g.dataset.group === sel.key));
    readout(null);
    renderAtlasResults();
  }

  function renderAtlasResults() {
    const names = new Set(selectedBooks());
    const all = D.articles.filter((a) => a.books.some((b) => names.has(b)));
    const list = A.sbs ? all.filter((a) => a.card) : all;
    const sbsCount = all.filter((a) => a.card).length;
    const first = bookBySlug.get([...names][0]);
    const title = A.sel.kind === "book" ? A.sel.key : GROUP_LABEL[A.sel.key] || A.sel.key;
    const kicker = A.sel.kind === "book"
      ? `${GROUP_LABEL[first.group] || first.group} · ${first.testament}`
      : `${plural(names.size, "book")} · ${first.testament}`;
    const toggle = el("button", { type: "button", class: "cx-seg", "aria-pressed": String(A.sbs) }, "Side by side only");
    toggle.addEventListener("click", () => { A.sbs = !A.sbs; renderAtlasResults(); });

    const ol = el("ol", { class: "at-list" });
    for (const a of list) {
      const inSel = a.refs.filter((r) => names.has(refBook(r)));
      const others = a.refs.length - inSel.length;
      const refs = [];
      inSel.slice(0, 6).forEach((r, i) => { if (i) refs.push("; "); refs.push(el("b", null, r)); });
      if (inSel.length > 6) refs.push(` +${inSel.length - 6}`);
      if (others > 0) refs.push(`${inSel.length ? " · " : ""}${plural(others, "other reference")}`);
      const id = `at-d-${a.slug}`;
      ol.append(el("li", { class: "at-item" },
        el("button", { type: "button", class: "at-hit", "aria-expanded": "false", "aria-controls": id, "data-slug": a.slug },
          el("span", { class: "at-year" }, year(a)),
          el("span", null,
            el("span", { class: "at-title" }, a.title, a.card ? el("span", { class: "cx-mark", "aria-label": "passages side by side" }, "‖") : null),
            refs.length ? el("span", { class: "at-refs" }, refs) : null
          )
        )
      ));
    }
    ol.addEventListener("click", (e) => {
      const btn = e.target.closest(".at-hit");
      if (!btn) return;
      const open = btn.getAttribute("aria-expanded") === "true";
      for (const o of $$('.at-hit[aria-expanded="true"]', ol)) { o.setAttribute("aria-expanded", "false"); o.parentElement.querySelector(".at-drawer")?.remove(); }
      if (open) return;
      btn.setAttribute("aria-expanded", "true");
      btn.parentElement.append(el("div", { class: "at-drawer", id: btn.getAttribute("aria-controls") }, studyBlock(bySlug.get(btn.dataset.slug), { books: names })));
    });

    $("#at-results").replaceChildren(
      el("header", { class: "at-results-head" },
        el("p", { class: "cx-kicker" }, kicker),
        el("h2", { class: "at-results-title" }, title),
        el("div", { class: "at-results-meta" },
          el("p", null, `${plural(all.length, "study", "studies")} cite ${A.sel.kind === "book" ? "this book" : "these books"} · ${sbsCount} set passages side by side`),
          toggle
        )
      ),
      list.length ? ol : el("p", { class: "cx-empty" }, "No study here sets its passages side by side.")
    );
  }

  function initAtlas() {
    if (A.built) return;
    A.built = true;
    buildAtlasChrome();
    selectAtlas(A.sel);
  }

  /* ——— 3 · Study Desk ——— */

  const K = { q: "", filter: "all", slug: DESK_START, built: false };
  const narrow = window.matchMedia("(max-width: 900px)");

  function deskList() {
    return D.articles.filter((a) => matches(a, K.q) && (K.filter === "all" || a.filters.includes(K.filter)));
  }

  function renderDeskList() {
    const list = deskList();
    if (!list.length) {
      K.slug = null;
    } else if (!list.some((x) => x.slug === K.slug)) {
      K.slug = list[0].slug;
    }
    const ol = $("#dk-list");
    ol.replaceChildren(...list.map((a) =>
      el("li", null,
        el("button", { type: "button", class: "dk-row", "data-slug": a.slug, "aria-current": String(a.slug === K.slug) },
          el("span", { class: "dk-row-title" }, a.title),
          el("span", { class: "dk-row-meta" }, `${a.date_display} · ${a.books.length ? booksPlain(a.books, 3) : "No books cited"}`)
        )
      )
    ));
    if (!list.length) ol.append(el("li", { class: "cx-empty dk-row" }, "No questions match."));
    $("#dk-count").textContent = `${list.length} of ${D.articles.length} questions`;
    renderDeskPreview(false, list);
    return list;
  }

  function booksPlain(books, max) {
    return books.length > max ? `${books.slice(0, max).join(", ")} +${books.length - max}` : books.join(", ");
  }

  function linkList(items) {
    const out = [];
    items.forEach((node, i) => { if (i) out.push(" · "); out.push(node); });
    return out;
  }

  function renderDeskPreview(focusPane, currentList) {
    const list = currentList || deskList();
    const a = K.slug ? bySlug.get(K.slug) : null;
    if (!a || !list.length) {
      $("#dk-preview").replaceChildren(el("div", { class: "dk-paper" },
        el("p", { class: "cx-empty" }, K.q ? `No studies match “${K.q}”.` : "No studies match the current filter.")
      ));
      $("#dk-preview").scrollTop = 0;
      return;
    }
    const i = list.findIndex((x) => x.slug === a.slug);
    const prev = i > 0 ? list[i - 1] : null;
    const next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
    const pos = D.articles.indexOf(a) + 1;
    const cats = a.categories.map((name) => D.categories.find((c) => c.name === name)).filter(Boolean);

    const back = el("button", { type: "button", class: "dk-back" }, "← All questions");
    back.addEventListener("click", () => {
      $("#desk").classList.remove("is-reading");
      const targetRow = $(`.dk-row[data-slug="${CSS.escape(a.slug)}"]`);
      if (targetRow) {
        targetRow.scrollIntoView({ block: "center" });
        targetRow.focus({ preventScroll: true });
      } else {
        $("#dk-q")?.focus();
      }
    });
    const navBtn = (target, label) => {
      const b = el("button", { type: "button", disabled: !target }, el("small", null, label), el("span", null, target ? target.title : ""));
      if (target) b.addEventListener("click", () => selectDesk(target.slug, true));
      return b;
    };
    const shown = a.books.slice(0, 12);
    const bookLinks = shown.map((name) => el("a", { href: `/bible/books/${bookBySlug.get(name).slug}/index.html` }, name));
    if (a.books.length > shown.length) bookLinks.push(el("span", null, `+${a.books.length - shown.length} more`));

    $("#dk-preview").replaceChildren(el("div", { class: "dk-paper" },
      back,
      el("p", { class: "cx-kicker" }, `Study ${pos} of ${D.articles.length} · ${a.date_display}`),
      el("h2", { class: "cx-title" }, a.title),
      el("dl", { class: "dk-meta" },
        a.books.length ? el("div", null, el("dt", null, "Books"), el("dd", null, linkList(bookLinks))) : null,
        cats.length ? el("div", null, el("dt", null, "Filed under"), el("dd", null, linkList(cats.map((c) => el("a", { href: `/bible/categories/${c.slug}/index.html` }, c.name))))) : null,
        a.sab ? el("div", null, el("dt", null, "SAB"), el("dd", null, a.sab_url ? el("a", { href: a.sab_url, target: "_blank", rel: "noopener noreferrer" }, `Contradiction ${a.sab} ↗`) : `Contradiction ${a.sab}`)) : null,
        el("div", null, el("dt", null, "Length"), el("dd", null, `${a.words.toLocaleString("en-US")} words · ${Math.max(1, Math.round(a.words / 230))} min`))
      ),
      studyBlock(a),
      el("nav", { class: "dk-nav", "aria-label": "Neighbouring studies" }, navBtn(prev, "← Previous"), navBtn(next, "Next →"))
    ));
    $("#dk-preview").scrollTop = 0;
    if (focusPane) $("#dk-preview").focus({ preventScroll: true });
  }

  function scrollDeskRow(slug, center) {
    const ol = $("#dk-list");
    const row = ol && $(`.dk-row[data-slug="${CSS.escape(slug)}"]`, ol);
    if (!ol || !row || narrow.matches) return;
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (center) {
      ol.scrollTop = Math.max(0, top - (ol.clientHeight - row.offsetHeight) / 2);
    } else if (top < ol.scrollTop) {
      ol.scrollTop = top;
    } else if (bottom > ol.scrollTop + ol.clientHeight) {
      ol.scrollTop = bottom - ol.clientHeight;
    }
  }

  function selectDesk(slug, fromUser) {
    K.slug = slug;
    for (const r of $$(".dk-row")) r.setAttribute("aria-current", String(r.dataset.slug === slug));
    const enteringMobileReader = Boolean(fromUser && narrow.matches);
    if (enteringMobileReader) {
      $("#desk").classList.add("is-reading");
      window.scrollTo(0, 0);
    }
    renderDeskPreview(enteringMobileReader);
    if (!enteringMobileReader) {
      scrollDeskRow(slug, false);
    }
  }

  function initDesk() {
    if (K.built) return;
    K.built = true;
    const counts = Object.fromEntries(D.filters.map((f) => [f.key, f.key === "all" ? D.articles.length : D.articles.filter((a) => a.filters.includes(f.key)).length]));
    const filters = $("#dk-filters");
    for (const f of D.filters) {
      filters.append(el("button", { type: "button", class: "cx-seg", "data-filter": f.key, "aria-pressed": String(f.key === K.filter) }, f.label, el("sup", null, counts[f.key])));
    }
    filters.addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b) return;
      K.filter = b.dataset.filter;
      for (const x of $$("[data-filter]", filters)) x.setAttribute("aria-pressed", String(x === b));
      renderDeskList();
    });
    const q = $("#dk-q");
    q.addEventListener("input", () => { K.q = q.value.trim(); renderDeskList(); });
    q.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { q.value = ""; K.q = ""; renderDeskList(); }
      if (e.key === "ArrowDown") { e.preventDefault(); $(".dk-row[data-slug]")?.focus(); }
    });
    const ol = $("#dk-list");
    ol.addEventListener("click", (e) => {
      const r = e.target.closest(".dk-row[data-slug]");
      if (r) selectDesk(r.dataset.slug, true);
    });
    ol.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const rows = $$(".dk-row[data-slug]", ol);
      const i = rows.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const next = rows[i + (e.key === "ArrowDown" ? 1 : -1)];
      if (!next) { if (e.key === "ArrowUp") q.focus(); return; }
      next.focus();
      if (!narrow.matches) selectDesk(next.dataset.slug, false);
    });
    renderDeskList();
    if (K.slug) scrollDeskRow(K.slug, true);
  }

  /* ——— Archive Sub-Menu View Switcher (Overview | Ledger | Atlas | Desk) ——— */

  const INIT = { ledger: initLedger, atlas: initAtlas, desk: initDesk };
  const VALID = new Set(["overview", "ledger", "atlas", "desk"]);
  let dataPromise = null;

  function ensureData() {
    if (D) return Promise.resolve(D);
    if (!dataPromise) {
      dataPromise = fetch("./assets/archive-data.json")
        .then((r) => { if (!r.ok) throw new Error("archive-data.json " + r.status); return r.json(); })
        .then((data) => { prepareData(data); return data; });
    }
    return dataPromise;
  }

  function currentHashView() {
    const raw = (location.hash.slice(1).split("?")[0] || "").toLowerCase();
    if (raw === "articles" || raw === "") return "overview";
    return VALID.has(raw) ? raw : "overview";
  }

  function setActiveNav(view) {
    for (const a of $$(".cbc-nav a[data-archive-view]")) {
      if (a.dataset.archiveView === view) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
  }

  function showView(requested, scrollTop) {
    const view = VALID.has(requested) ? requested : currentHashView();
    const overviewEl = $("#view-overview");
    if (!overviewEl) return;

    overviewEl.hidden = view !== "overview";
    for (const v of Object.keys(INIT)) {
      const pane = $(`#${v}`);
      if (pane) pane.hidden = v !== view;
    }
    setActiveNav(view);
    if (scrollTop) window.scrollTo(0, 0);

    if (view === "overview") return;

    ensureData()
      .then(() => {
        if (currentHashView() !== view && view !== requested) return;
        INIT[view]();
      })
      .catch(() => {
        const err = $("#cx-error");
        if (err) err.hidden = false;
      });
  }

  // Click handler on .cbc-nav view tabs: instant switch, keep scroll if clicking already-active tab
  for (const a of $$(".cbc-nav a[data-archive-view]")) {
    a.addEventListener("click", (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
      const target = a.dataset.archiveView;
      if (!VALID.has(target) || !$("#view-overview")) return;
      ev.preventDefault();
      if (a.getAttribute("aria-current") === "page") return;
      const nextHash = target === "overview" ? "" : `#${target}`;
      if (nextHash) {
        history.pushState(null, "", nextHash);
      } else {
        history.pushState(null, "", location.pathname + location.search);
      }
      showView(target, true);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable) return;
    const activeCx = $(".cx-view:not([hidden]) input[type=search]");
    if (!activeCx) return;
    e.preventDefault();
    const desk = $("#desk");
    if (desk && desk.classList.contains("is-reading")) desk.classList.remove("is-reading");
    activeCx.focus();
    activeCx.select();
  });

  window.addEventListener("hashchange", () => showView(currentHashView(), true));
  window.addEventListener("popstate", () => showView(currentHashView(), false));

  const initialView = currentHashView();
  showView(initialView, false);
  if (initialView !== "overview") {
    window.scrollTo(0, 0);
    requestAnimationFrame(() => window.scrollTo(0, 0));
  }
})();
