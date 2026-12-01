// Shared helpers for the app pages: loading content, rendering blocks.

import { SETTINGS_ICONS } from "./settings.js";

export const DEFAULT_DATE = "2026-11-30";

/** Read ?date=YYYY-MM-DD from the URL, falling back to the example day. */
export function selectedDate() {
  const d = new URLSearchParams(location.search).get("date");
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : DEFAULT_DATE;
}

/** Folder holding one day's files. Image paths in the JSON are relative to it. */
export function contentBase(date) {
  return new URL(`content/examples/${date}/`, location.href);
}

export async function loadContent(kind, date = selectedDate()) {
  const url = new URL(`${kind}.json`, contentBase(date));
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Could not load ${url.pathname} (HTTP ${res.status})`);
  const doc = await res.json();
  if (doc.kind !== kind) throw new Error(`${url.pathname} has kind "${doc.kind}", expected "${kind}"`);
  return { doc, base: contentBase(date) };
}

export function formatDate(iso, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
}

export function formatShortDate(iso) {
  return formatDate(iso, { day: "numeric", month: "short", year: "numeric" });
}

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** The schema allows only **bold** and *italic*. Everything else is escaped. */
export function inline(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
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
          const cap = [b.caption ? inline(b.caption) : "", b.credit ? `Credit: ${esc(b.credit)}` : ""].filter(Boolean).join(" ");
          return `<figure class="b-image"><img src="${esc(safeUrl(b.url, base))}" alt="${esc(b.alt)}" loading="lazy"${dims}>${cap || c ? `<figcaption>${cap}${c}</figcaption>` : ""}</figure>`;
        }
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
    <p>Pages must be served over HTTP, not opened as files. From the repository root run <code>npm run serve</code> and open <code>http://localhost:8000/</code>.</p>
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

const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/></svg>',
  world: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>',
  learn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>',
};
export { ICONS };

const NAV = [
  { id: "home", href: "index.html", label: "Today", icon: "home" },
  { id: "world-today", href: "world-today.html", label: "World Today", icon: "world" },
  { id: "daily-learn", href: "daily-learn.html", label: "Daily Learn", icon: "learn" },
];

/** Render the desktop sidebar and phone tab bar. `active` is a NAV id. */
export function mountNav(active) {
  const date = selectedDate();
  const link = (n, cls) =>
    `<a class="${cls}" href="${n.href}" data-keep-date${n.id === active ? ' aria-current="page"' : ""}>${ICONS[n.icon]}<span>${esc(n.label)}</span></a>`;

  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar";
  sidebar.innerHTML = `
    <a class="brand" href="index.html" data-keep-date><span class="brand-mark">L</span>Learn Everything</a>
    <nav aria-label="Main">${NAV.map((n) => link(n, "nav-item")).join("")}</nav>
    <button type="button" class="nav-item" data-open-settings aria-haspopup="dialog">${SETTINGS_ICONS.gear}<span>Settings</span></button>
    <div class="sidebar-foot">${esc(formatDate(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" }))}</div>`;
  document.body.prepend(sidebar);

  const tabbar = document.createElement("footer");
  tabbar.className = "tabbar";
  tabbar.innerHTML = `<nav aria-label="Tabs">${NAV.map((n) => link(n, "")).join("")}<button type="button" data-open-settings aria-haspopup="dialog">${SETTINGS_ICONS.gear}<span>Settings</span></button></nav>`;
  document.body.append(tabbar);

  document.body.classList.add("app", "has-tabbar");
  carryDate();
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

  // Show the app version in the sidebar.
  window.__TAURI__.app?.getVersion?.().then((v) => {
    const foot = document.querySelector(".sidebar-foot");
    if (foot) foot.insertAdjacentHTML("beforeend", `<div class="app-version">Version ${esc(v)}</div>`);
  }).catch(() => {});
}
