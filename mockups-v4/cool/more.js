/* More to explore: credited links to standout works on viz.bible, and Josh Barzon's chord chart on X. */
export const meta = {
  title: "More to explore",
  shows: "Standout Bible visualizations by other people, with their authors and links, and Josh Barzon’s cross-reference chord chart.",
  leavesOut: "their artwork itself: we link to it and never copy it.",
  credit: 'Titles and authors as listed in Robert Rouse’s gallery at <a href="https://viz.bible/">viz.bible</a>. The post is shown with X’s own embed.',
};

const POST = {
  url: "https://twitter.com/JoshuaBarzon/status/2035177831630553230",
  xUrl: "https://x.com/JoshuaBarzon/status/2035177831630553230",
  author: "Josh Barzon", handle: "@JoshuaBarzon", date: "21 March 2026", dateEn: "March 21, 2026",
  text: "Every line in this chart represents a cross-reference between any two books of the Bible. The New Testament does not replace the Old. It is saturated with it. Revelation alone contains over 800 allusions to the Old Testament. Scripture is its own best commentary.",
};

/* [title, author, viz.bible slug, related tab] */
const WORKS = [
  ["Bible Cross References", "Chris Harrison and Christoph Römhild", "bible-cross-references", "xrefs"],
  ["Bible Cross References Between Books", "OpenBible", "bible-cross-references-between-books", "books"],
  ["340,000 Bible Cross References", "OpenBible", "340,000-bible-cross-references", "xrefs"],
  ["Sprawling Cross References", "bibledatavis", "sprawling-cross-references", "space"],
  ["A Visual Harmony of the Gospels", "Robert Rouse", "a-visual-harmony-of-the-gospels", "gospels"],
  ["Gospel Parallels Visualized", "Tamás Schauermann", "gospel-parallels-visualized", "gospels"],
  ["Interactive Bible Genealogies", "Robert Rouse", "interactive-bible-genealogies", "people"],
  ["Who Was Alive in Jesus’ Day?", "Robert Rouse", "who-was-alive-in-jesus-day", "people"],
  ["Begat", "Christian Tiblier", "begat", "people"],
  ["Adams’ Synchronological Chart", "Sebastian Adams", "adams-synchronological-chart", "timeline"],
  ["Timeline of Acts with People and Chapters", "Robert Rouse", "timeline-of-acts-with-people-and-chapters", "timeline"],
  ["Map of Paul’s Journeys and the Roman Empire", "Robert Rouse", "map-of-pauls-journeys-and-the-roman-empire", "places"],
  ["Similar Diversity", "Philipp Steinweber and Andreas Koller", "similar-diversity", null],
  ["Sentiment Analysis of the Bible", "OpenBible", "sentiment-analysis-of-the-bible", null],
];
const TAB_LABEL = {xrefs: "Cross references", books: "Books × books", space: "Space", gospels: "Gospel parallels", people: "People", timeline: "Timeline", places: "Places"};

const STYLE = `
.mx{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:32px 48px;align-items:start}
.mx h3{font:600 1.125rem var(--read);margin:0 0 4px;color:var(--ink-strong)}
.mx .sub{margin:0 0 12px;font:400 .9375rem/1.5 var(--ui);color:var(--muted);max-width:60ch}
.mx-works{list-style:none;margin:0;padding:0}
.mx-works li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 16px;padding:10px 0;border-top:1px solid var(--rule-soft);font-family:var(--ui)}
.mx-works a.t{font:var(--body-w) 1.0625rem/1.35 var(--read);color:var(--ink-strong)}
.mx-works .by{grid-column:1;font:400 .875rem var(--ui);color:var(--muted)}
.mx-works .rel{grid-row:1/3;grid-column:2;align-self:center;font:400 .8125rem var(--ui);color:var(--ink-strong);min-height:44px;display:inline-flex;align-items:center;white-space:nowrap}
.mx-post{min-height:120px}
.mx-post blockquote.twitter-tweet{margin:0;padding:16px 18px;background:var(--leaf);border:1px solid var(--rule);border-radius:10px;font:400 1rem/1.6 var(--ui);color:var(--ink)}
.mx-post blockquote.twitter-tweet p{margin:0 0 10px;font:var(--body-w) 1.0625rem/1.6 var(--read);color:var(--ink-strong)}
.mx-post blockquote.twitter-tweet a{color:var(--ink-strong)}
.mx-post .twitter-tweet-rendered{margin:0!important}
.mx-post iframe{color-scheme:light}  /* match the embed document, or Chrome paints an opaque backdrop in dark */
.mx-ours{margin:14px 0 0;font:400 .9375rem/1.5 var(--ui);color:var(--ink)}
@media (max-width:900px){.mx{grid-template-columns:minmax(0,1fr)}}`;

let holder = null, offTheme = null;

function renderPost(ctx) {
  const {el} = ctx.ui;
  const bq = el("blockquote", {class: "twitter-tweet", "data-dnt": "true", "data-theme": ctx.theme, "data-width": "550"},
    el("p", {lang: "en", dir: "ltr", text: POST.text}),
    `— ${POST.author} (${POST.handle}) `, el("a", {href: POST.url, text: POST.dateEn}));
  holder.replaceChildren(bq);
  loadWidgets().then(tw => { if (holder && holder.contains(bq)) tw.widgets.load(holder); }).catch(() => {});
}

let widgets = null;
function loadWidgets() {  // X's official embed script, added once and only after this tab opens
  if (window.twttr?.widgets) return Promise.resolve(window.twttr);
  widgets ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://platform.twitter.com/widgets.js";
    s.async = true; s.charset = "utf-8";
    s.onload = () => window.twttr?.ready ? window.twttr.ready(resolve) : reject(new Error("widgets.js loaded without twttr"));
    s.onerror = () => { widgets = null; reject(new Error("widgets.js failed to load")); };
    document.head.append(s);
  });
  return widgets;
}

export function mount(container, ctx) {
  const {el} = ctx.ui;
  holder = el("div", {class: "mx-post"});
  const works = el("ul", {class: "mx-works"}, WORKS.map(([title, by, slug, tab]) => el("li", {},
    el("a", {class: "t", href: `https://viz.bible/${slug}-gallery/`, text: title}),
    el("span", {class: "by", text: by}),
    tab ? el("a", {class: "rel", href: ctx.ui.tabHref(tab), text: `Ours: ${TAB_LABEL[tab]}`}) : null)));
  container.append(el("style", {text: STYLE}), el("div", {class: "mx"},
    el("section", {"aria-labelledby": "mx-post-h"},
      el("h3", {id: "mx-post-h", text: "Josh Barzon’s chord chart"}),
      el("p", {class: "sub", text: `${POST.author} (${POST.handle}) on X, ${POST.date}. If the post does not load, its words are below with a link to it.`}),
      holder,
      el("p", {class: "mx-ours"}, "Our own ", el("a", {href: ctx.ui.tabHref("chord"), text: "Book chord"}),
        " is built in the same spirit from open data, with Ben’s articles as the ribbons. ",
        el("a", {href: POST.xUrl, text: "Open the post on X"}), ".")),
    el("section", {"aria-labelledby": "mx-works-h"},
      el("h3", {id: "mx-works-h", text: "From the viz.bible gallery"}),
      el("p", {class: "sub", text: "Robert Rouse collects Bible data visualizations at viz.bible. A few that inspired these tabs:"}),
      works)));
  renderPost(ctx);
  offTheme = ctx.onThemeChange(() => renderPost(ctx));
}

export function unmount() {
  offTheme?.();
  offTheme = null;
  holder = null;
}
