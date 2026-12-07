// Shared helpers for the app pages: loading content, rendering blocks.

import { SETTINGS_ICONS } from "./icons.js";
import "./prefs.js"; // applies saved settings and wires the Settings button
import { pageReady } from "./splash.js"; // the loading screen

import { loadDay, loadLessonByTopic } from "./sources.js";

/** The ?date=YYYY-MM-DD in the URL, or null for the newest day. */
export function selectedDate() {
  const d = new URLSearchParams(location.search).get("date");
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}

/** The ?topic=<id> in the URL (open that lesson), or null. */
export function selectedTopic() {
  const t = new URLSearchParams(location.search).get("topic");
  return t && /^[a-z0-9][a-z0-9-]*$/.test(t) ? t : null;
}

/**
 * Load one of the day's files ("world-today" or "daily-learn") from the
 * content source (see sources.js). Returns { doc, base, date, origin };
 * base is the folder that image paths in the file are relative to.
 */
export async function loadContent(kind, date = selectedDate(), topic = selectedTopic()) {
  try {
    const result = kind === "daily-learn" && topic ? await loadLessonByTopic(topic) : await loadDay(kind, date);
    if (result.doc?.kind !== kind) throw new Error(`The ${kind} file for ${result.date} isn't valid`);
    return result;
  } finally {
    pageReady(); // the first screen's content is in (or has failed): the loading screen can go
  }
}

export function formatDate(iso, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
}

/** Today's date on this computer's clock, as YYYY-MM-DD (not UTC). */
export function localISODate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatShortDate(iso) {
  return formatDate(iso, { day: "numeric", month: "short", year: "numeric" });
}

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** Colours a bold phrase can take: **phrase**{red}. Without a tag it is "blue". */
export const EMPHASIS_COLOURS = ["blue", "red", "green"];

/**
 * The schema allows only **bold** (optionally coloured: **bold**{red}) and
 * *italic*. Everything else is escaped. Bold phrases get a colour class; the
 * Daily Read pages show it (see "Coloured emphasis" in styles.css).
 */
export function inline(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*(?:\{(blue|red|green)\})?/g, (_, words, colour) => `<strong class="em em-${colour || "blue"}">${words}</strong>`)
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
}

export function safeUrl(url, base) {
  try {
    const u = new URL(url, base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "#";
  } catch {
    return "#";
  }
}

/**
 * Render citation markers. citeFor(id) returns { n, href, title, external }.
 */
function cites(ids, citeFor) {
  if (!ids?.length || !citeFor) return "";
  const links = ids
    .map(citeFor)
    .filter(Boolean)
    .map(
      (c) =>
        `<a href="${esc(c.href)}" title="${esc(c.title)}"${c.external ? ' target="_blank" rel="noopener"' : ""}>${c.n}</a>`,
    );
  return links.length ? `<sup class="cite">${links.join(",")}</sup>` : "";
}

/** "Image: Title · Author · Licence", with links to the page and the licence. */
export function creditLine(c) {
  return `<a href="${esc(safeUrl(c.sourceUrl))}" target="_blank" rel="noopener">${esc(c.title)}</a> · ${esc(c.author)} · <a href="${esc(safeUrl(c.licenseUrl))}" target="_blank" rel="noopener">${esc(c.license)}</a>`;
}

/** Render a list of content blocks to HTML. Unknown block types are skipped. */
export function renderBlocks(blocks, { citeFor, base } = {}) {
  return blocks
    .map((b) => {
      const c = cites(b.sourceIds, citeFor);
      switch (b.type) {
        case "heading":
          return `<h3 class="b-heading">${esc(b.text)}</h3>`;
        case "paragraph":
          return `<p class="b-paragraph">${inline(b.text)}${c}</p>`;
        case "callout":
          return `<aside class="b-callout tone-${esc(b.tone)}">${b.label ? `<span class="label">${esc(b.label)}</span>` : ""}${inline(b.text)}${c}</aside>`;
        case "list": {
          const tag = b.style === "numbered" ? "ol" : "ul";
          return `<${tag} class="b-list">${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${tag}>${c ? `<p class="b-paragraph" style="margin-top:4px">${c}</p>` : ""}`;
        }
        case "keyTerm":
          return `<dl class="b-keyterm"><dt>${esc(b.term)}</dt><dd>${inline(b.definition)}${c}</dd></dl>`;
        case "quote":
          return `<blockquote class="b-quote">${inline(b.text)}<footer>${esc(b.attribution)}${c}</footer></blockquote>`;
        case "image": {
          const dims = b.width && b.height ? ` width="${b.width}" height="${b.height}"` : "";
          const cap = b.caption ? `<span class="img-caption">${inline(b.caption)}</span>` : "";
          const credit = b.credit ? `<span class="img-credit">${creditLine(b.credit)}</span>` : "";
          return `<figure class="b-image"><img src="${esc(/^data:image\/(jpeg|png|webp);base64,/.test(b.url) ? b.url : safeUrl(b.url, base))}" alt="${esc(b.alt)}" loading="lazy" decoding="async"${dims} onerror="this.closest('figure').hidden=true">${cap || credit || c ? `<figcaption>${cap}${credit}${c}</figcaption>` : ""}</figure>`;
        }
        case "bigNumber":
          return `<div class="b-bignum"><div class="num">${esc(b.value)}</div><div class="lab">${inline(b.label)}${c}</div></div>`;
        case "timeline":
          return `<ol class="b-timeline">${b.items.map((i) => `<li><span class="when">${esc(i.when)}</span><span class="what">${inline(i.text)}</span></li>`).join("")}</ol>${c ? `<p class="b-paragraph" style="margin-top:4px">${c}</p>` : ""}`;
        case "mythFact":
          return `<div class="b-mythfact"><div class="mf myth"><span class="mf-label">Myth</span>${inline(b.myth)}</div><div class="mf fact"><span class="mf-label">Fact</span>${inline(b.fact)}${c}</div></div>`;
        case "comparison":
          return `<div class="b-compare" role="table"><div class="cmp-head" role="row"><span></span><span role="columnheader">${esc(b.leftTitle)}</span><span role="columnheader">${esc(b.rightTitle)}</span></div>${b.rows.map((r) => `<div class="cmp-row" role="row"><span class="cmp-label" role="rowheader">${esc(r.label)}</span><span role="cell">${inline(r.left)}</span><span role="cell">${inline(r.right)}</span></div>`).join("")}${c ? `<div class="cmp-cite">${c}</div>` : ""}</div>`;
        default:
          return `<div class="unknown-block" data-type="${esc(b.type)}"></div>`;
      }
    })
    .join("");
}

export function renderSourceItem(s, { anchor } = {}) {
  const meta = [s.publisher, s.author, s.publishedAt ? formatShortDate(s.publishedAt) : ""].filter(Boolean).join(" · ");
  return `<li class="src-item"${anchor ? ` id="${esc(anchor)}"` : ""}>
    <a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">
      <div class="src-title">${esc(s.title)}</div>
      <div class="src-meta">${esc(meta)}</div>
    </a>
  </li>`;
}

export const sampleBanner = (doc, what) =>
  doc.sample
    ? `<p class="sample-banner"><strong>Example content.</strong> ${esc(what)}</p>`
    : "";

export function showError(el, err) {
  el.innerHTML = `<div class="wrap load-error">
    <p><strong>Couldn't load today's content.</strong></p>
    <p>${esc(err.message)}</p>
    <p>If you're previewing in a browser, pages must be served over HTTP, not opened as files: from the repository root run <code>npm run serve</code> and open <code>http://localhost:8000/</code>.</p>
  </div>`;
}

/** Keep the ?date= parameter on links between pages. */
export function carryDate() {
  const q = new URLSearchParams(location.search).get("date");
  if (!q) return;
  document.querySelectorAll("a[data-keep-date]").forEach((a) => {
    const u = new URL(a.getAttribute("href"), location.href);
    u.searchParams.set("date", q);
    a.href = u.pathname + u.search;
  });
}

// ---------- App navigation ----------

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/></svg>',
  world: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  learn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>',
};

const NAV = [
  { id: "home", href: "index.html", label: "Today", icon: "home" },
  { id: "world-today", href: "world-today.html", label: "World Today", icon: "world" },
  { id: "daily-learn", href: "daily-learn.html", label: "Daily Read", icon: "learn" },
  { id: "statistics", href: "statistics.html", label: "Statistics", icon: "stats" },
];

const SIDEBAR_DATE = { weekday: "short", day: "numeric", month: "short", year: "numeric" };

/** Keep the sidebar's date current when the day changes (checked each minute, or on resync). */
function keepSidebarDateCurrent() {
  const refresh = () => {
    const el = document.querySelector(".sidebar-date");
    const today = localISODate();
    if (el && el.dateTime !== today) {
      el.dateTime = today;
      el.textContent = formatDate(today, SIDEBAR_DATE);
    }
  };
  setInterval(refresh, 60000);
  document.addEventListener("clockresync", refresh);
}

/** Render the desktop sidebar and phone tab bar. `active` is a NAV id. */
export function mountNav(active) {
  const today = localISODate();
  const link = (n, cls) =>
    `<a class="${cls}" href="${n.href}" data-keep-date${n.id === active ? ' aria-current="page"' : ""}>${ICONS[n.icon]}<span>${esc(n.label)}</span></a>`;

  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar";
  sidebar.innerHTML = `
    <a class="brand" href="index.html" data-keep-date><span class="brand-mark">L</span>Learn Everything</a>
    <nav aria-label="Main">${NAV.map((n) => link(n, "nav-item")).join("")}</nav>
    <button type="button" class="nav-item" data-open-settings aria-haspopup="dialog">${SETTINGS_ICONS.gear}<span>Settings</span></button>
    <div class="sidebar-foot"><time class="sidebar-date" datetime="${today}">${esc(formatDate(today, SIDEBAR_DATE))}</time><div class="app-version" data-app-version="short"></div></div>`;
  document.body.prepend(sidebar);

  const tabbar = document.createElement("footer");
  tabbar.className = "tabbar";
  tabbar.innerHTML = `<nav aria-label="Tabs">${NAV.map((n) => link(n, "")).join("")}<button type="button" data-open-settings aria-haspopup="dialog">${SETTINGS_ICONS.gear}<span>Settings</span></button></nav>`;
  document.body.append(tabbar);

  document.body.classList.add("app", "has-tabbar");
  keepSidebarDateCurrent();
  showAppVersion(sidebar);
  carryDate();
}

// ---------- App version ----------

let appInfoPromise;
/**
 * The app's version: { version, commit, builtAt, local, preview }.
 * Comes from version.json (written by each build), falling back to the
 * desktop app's own version number.
 */
export function getAppInfo() {
  appInfoPromise ??= fetch(new URL("version.json", location.href), { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .catch(async () => ({ version: (await window.__TAURI__?.app?.getVersion?.().catch(() => null)) || null }));
  return appInfoPromise;
}

/** "Version 0.1.58 · built 2 Dec 2026", or a note for previews and local builds. */
export function formatAppVersion(info, { long = false, short = false } = {}) {
  if (!info?.version) return "Version unknown";
  const parts = [`Version ${info.version}`];
  if (short) return parts[0];
  if (info.preview) parts.push("browser preview");
  else if (info.builtAt) parts.push(`built ${formatShortDate(info.builtAt.slice(0, 10))}`);
  if (info.local) parts.push("local build");
  if (long && info.commit) parts.push(`commit ${info.commit}`);
  return parts.join(" · ");
}

/**
 * Fill every element marked data-app-version with the version line, as a
 * link to the What's new page (unless it has data-no-link).
 */
export function showAppVersion(root = document) {
  getAppInfo().then((info) => {
    root.querySelectorAll("[data-app-version]").forEach((el) => {
      const text = formatAppVersion(info, { long: el.dataset.appVersion === "long", short: el.dataset.appVersion === "short" });
      if ("noLink" in el.dataset) { el.textContent = text; return; }
      const hash = info?.version ? `#v${encodeURIComponent(info.version)}` : "";
      el.innerHTML = `<a class="version-link" href="whats-new.html${hash}" title="What's new">${esc(text)}</a>`;
    });
  });
}

// ---------- Desktop app integration ----------

// Inside the Tauri desktop app, open external links in the system browser
// rather than inside the app window. In a normal browser this does nothing.
if (window.__TAURI__?.opener) {
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[target="_blank"]');
    if (!a || !/^https?:/.test(a.href)) return;
    e.preventDefault();
    window.__TAURI__.opener.openUrl(a.href);
  });
}

if (window.__TAURI__) {
  document.documentElement.classList.add("in-app");

  // The web engine's own right-click menu (Back, Refresh, Print...) makes the
  // app feel like a web page. Keep it only when text is selected, for Copy.
  document.addEventListener("contextmenu", (e) => {
    if (!String(window.getSelection())) e.preventDefault();
  });
}
