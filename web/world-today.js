import { startTelemetry } from "./telemetry.js";
// World Today: live headlines gathered on this device from the news feeds
// (news.js), with the outlets' own summaries and "Read more" links. If the news
// can't be reached and nothing is saved yet, the built-in example briefing is shown.

import { loadContent, formatDate, esc, renderBlocks, renderSourceItem, sampleBanner, showError, carryDate, mountNav } from "./common.js";
import { formatTime } from "./prefs.js";
import { savedNews, refreshNews, sizedImage, SECTIONS, isStale, keepNewsFresh } from "./news.js";
import { revealOnScroll } from "./reveal.js";
import { pageReady } from "./splash.js";
import { lessonMatchers, linkStories } from "./headlines.js";

// Behind the headline (headlines.js): stories that a lesson explains link to it.
let matchers = [];
let links = new Map();

mountNav("world-today");
startTelemetry("world-today"); // anonymous usage, only with permission (telemetry.js)
const app = document.getElementById("app");

const ago = (t) => {
  if (!t) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return m <= 1 ? "just now" : `${m} minutes ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hour${h === 1 ? "" : "s"} ago` : `${Math.round(h / 24)} day${h < 48 ? "" : "s"} ago`;
};

// Highlight the section being read in the desktop index.
function spyOnSections(ids) {
  const indexLinks = new Map([...app.querySelectorAll(".wt-index a")].map((a) => [a.hash.slice(1), a]));
  const visible = new Set();
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id);
    const current = ids.find((id) => visible.has(id));
    if (current) indexLinks.forEach((a, id) => a.classList.toggle("active", id === current));
  }, { rootMargin: "-10% 0px -60% 0px" });
  app.querySelectorAll(".wt-section").forEach((el) => spy.observe(el));
}

// ---------- Live news ----------

const SHOWN = 3; // stories per section before "Show more"
let liveReveal = null;

// The outlet's own picture, loaded from its site when shown (never stored). A
// picture that fails to load is simply removed.
function picture(s, big) {
  if (!s.image) return "";
  return `<figure class="wt-photo${big ? " big" : ""}"><img src="${esc(sizedImage(s.image, big ? 800 : 480))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('figure').remove()"><figcaption>Photo: ${esc(s.imageFrom || "")}</figcaption></figure>`;
}

function renderStory(s, big = false) {
  const more = s.readMore.length
    ? `<p class="wt-more"><span>Read more:</span> ${s.readMore.map((r) => `<a href="${esc(r.link)}" target="_blank" rel="noopener" title="${esc(r.title)}">${esc(r.name)}</a>`).join(" · ")}</p>`
    : "";
  return `
    <article class="wt-story${s.image ? (big ? " has-photo big" : " has-photo") : ""}">
      ${picture(s, big)}
      <h3 class="wt-story-title">${esc(s.headline)}</h3>
      ${s.summary ? `<p class="wt-story-text">${esc(s.summary)}</p>` : ""}
      <p class="wt-story-meta">From ${esc(s.from.join(", "))}${s.time ? ` · ${esc(ago(s.time))}` : ""}</p>
      ${more}
      ${links.has(s) ? `<a class="wt-behind" href="daily-learn.html?topic=${esc(links.get(s).topicId)}" data-behind="${esc(links.get(s).topicId)}"><span class="wt-behind-label">Behind the headline</span><span class="wt-behind-title">${esc(links.get(s).title)}</span><span aria-hidden="true">→</span></a>` : ""}
    </article>`;
}

function renderLive(doc, { refreshing = false, note = "" } = {}) {
  const y = window.scrollY;
  const sections = SECTIONS.filter((s) => doc.sections[s.id]?.length);
  links = linkStories(doc.sections, SECTIONS.map((s) => s.id), matchers);
  const updated = new Date(doc.fetchedAt);
  const count = sections.reduce((n, s) => n + doc.sections[s.id].length, 0);
  document.getElementById("meta").textContent = `${count} stories`;
  app.innerHTML = `
    <div class="wt-layout">
      <nav class="wt-index" aria-label="Sections">
        <div class="eyebrow">In this briefing</div>
        <ol>${sections.map((s) => `<li><a href="#${esc(s.id)}">${esc(s.title)}</a></li>`).join("")}</ol>
      </nav>
      <div>
        <header class="wt-header">
          <div class="eyebrow blue">Live · ${esc(formatDate(updated.toISOString().slice(0, 10)))}</div>
          <h1 class="display">The world today</h1>
          <p class="lede">Headlines from BBC News, The New York Times, The Economist, Al Jazeera and other news organisations, gathered on this device. Summaries use the outlets' own descriptions.</p>
          <div class="wt-live">
            <span class="wt-live-status" id="live-status">${refreshing ? "Checking for new headlines…" : `Updated ${esc(formatTime(updated))}`}${note ? ` · ${esc(note)}` : ""}</span>
            <button type="button" class="btn-secondary wt-refresh" id="news-refresh"${refreshing ? " disabled" : ""}>Refresh</button>
          </div>
          <nav class="wt-jump" aria-label="Sections">
            ${sections.map((s) => `<a href="#${esc(s.id)}">${esc(s.title)}</a>`).join("")}
          </nav>
        </header>
        ${sections.map((s, i) => `
          <section class="wt-section${i === 0 ? " lead" : ""}" id="${esc(s.id)}" aria-labelledby="h-${esc(s.id)}">
            <h2 class="eyebrow wt-section-title" id="h-${esc(s.id)}">${esc(s.title)}</h2>
            ${doc.sections[s.id].slice(0, SHOWN).map((st, k) => renderStory(st, k === 0)).join("")}
            ${doc.sections[s.id].length > SHOWN ? `
              <div class="wt-extra" id="more-${esc(s.id)}" hidden>${doc.sections[s.id].slice(SHOWN).map((st) => renderStory(st)).join("")}</div>
              <button type="button" class="wt-show-more" aria-expanded="false" aria-controls="more-${esc(s.id)}">Show ${doc.sections[s.id].length - SHOWN} more</button>` : ""}
          </section>`).join("")}
        <div class="wt-end">
          <p>That's the news for now.</p>
          <a class="btn-primary" href="daily-learn.html" data-keep-date>Start today's read →</a>
        </div>
      </div>
    </div>`;
  carryDate();
  window.scrollTo({ top: y, behavior: "instant" });
  app.querySelector("#news-refresh").addEventListener("click", () => update({ force: true }));
  app.querySelectorAll(".wt-show-more").forEach((btn) => btn.addEventListener("click", () => {
    const extra = document.getElementById(btn.getAttribute("aria-controls"));
    const open = extra.hidden;
    extra.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "Show fewer" : `Show ${extra.children.length} more`;
    if (open) revealOnScroll([...extra.querySelectorAll(".wt-story")], "soft");
    else btn.closest(".wt-section").scrollIntoView({ block: "start", behavior: "smooth" });
  }));
  spyOnSections(sections.map((s) => s.id));
  liveReveal?.disconnect();
  liveReveal = revealOnScroll([...app.querySelectorAll(".wt-section > .wt-story")], "soft");
  aiSummaries().catch(() => {});
}

function renderGathering() {
  app.innerHTML = `<div class="wrap wt-gathering" role="status"><div class="splash-spinner" aria-hidden="true"></div><p>Gathering today's headlines…</p></div>`;
}

let current = null;
async function update({ force = false } = {}) {
  if (current) renderLive(current, { refreshing: true });
  try {
    current = await refreshNews();
    renderLive(current);
  } catch (err) {
    console.warn("Couldn't refresh the news:", err.message);
    if (current) renderLive(current, { note: "couldn't reach the news just now" });
    else await showCurated("We couldn't reach the news just now, so this is the example briefing. Check your connection and try again.");
  }
}

// While gathering for the first time, show what has arrived so far.
window.addEventListener("le:newsprogress", (e) => { if (!current) renderLive(e.detail, { refreshing: true }); });

// ---------- Experimental: summaries written on this device (ai.js) ----------
// When switched on in Settings, each story's summary is rewritten by the
// on-device model as it comes into view, and labelled. Runs one at a time.
let aiQueue = Promise.resolve();
async function aiSummaries() {
  const ai = await import("./ai.js");
  if (!ai.aiEnabled() || !current) return;
  const stories = SECTIONS.flatMap((s) => (current.sections[s.id] || []).map((st, i) => ({ st, el: app.querySelectorAll(`#${CSS.escape(s.id)} .wt-story`)[i] })));
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      watch.unobserve(e.target);
      const { st } = stories.find((x) => x.el === e.target) || {};
      if (!st?.texts?.length) continue;
      aiQueue = aiQueue.then(async () => {
        const text = `${st.headline}. ${st.texts.join(" ")}`;
        const summary = await ai.writeSummary(text).catch((err) => (console.warn("On-device summary failed:", err.message), ""));
        const p = e.target.querySelector(".wt-story-text");
        if (summary && p && e.target.isConnected) {
          p.textContent = summary;
          if (!e.target.querySelector(".wt-ai")) p.insertAdjacentHTML("afterend", `<p class="wt-ai" title="Written by a small AI model on this device from the outlets' descriptions. It can make mistakes: check the sources.">Summary written on this device</p>`);
        }
      });
    }
  }, { rootMargin: "200px 0px" });
  stories.forEach((x) => x.el && watch.observe(x.el));
}
window.addEventListener("le:aichange", () => current && renderLive(current));

// ---------- Start ----------

const saved = await savedNews();
if (saved) {
  current = saved;
  renderLive(saved, { refreshing: isStale(saved) });
  pageReady();
  if (isStale(saved)) update();
} else {
  renderGathering();
  pageReady();
  await update();
}

// ---------- The built-in example briefing (offline fallback) ----------

async function showCurated(message) {
  try {
    const { doc, base } = await loadContent("world-today");
    // (shown when the live news has never been reached)
    const byId = new Map(doc.sources.map((s) => [s.id, s]));
    document.getElementById("meta").textContent = `${doc.readingTimeMinutes ?? 5} min read`;

    const sections = doc.sections.map((sec, i) => {
      const anchor = (id) => `src-${sec.id}-${id}`;
      // Citations are numbered by their position in the section's own source list.
      const citeFor = (id) => {
        const n = sec.sourceIds.indexOf(id) + 1;
        const s = byId.get(id);
        return n && s ? { n, href: `#${anchor(id)}`, title: `${s.publisher}: ${s.title}` } : null;
      };
      const sources = sec.sourceIds.map((id) => byId.get(id)).filter(Boolean);
      const publishers = new Set(sources.map((s) => s.publisher)).size;
      return `
        <section class="wt-section${i === 0 ? " lead" : ""}" id="${esc(sec.id)}" aria-labelledby="h-${esc(sec.id)}">
          <div class="eyebrow">${i === 0 ? "Top story · " : ""}${esc(sec.title)}</div>
          <h2 class="wt-headline" id="h-${esc(sec.id)}">${esc(sec.headline)}</h2>
          <div class="blocks">${renderBlocks(sec.blocks, { citeFor, base })}</div>
          <details class="wt-sources">
            <summary>
              Read the originals
              <span class="count">· ${sources.length} articles, ${publishers} publishers</span>
              <svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
            </summary>
            <ol>${sources.map((s) => renderSourceItem(s, { anchor: anchor(s.id) })).join("")}</ol>
          </details>
        </section>`;
    });

    app.innerHTML = `
      <div class="wt-layout">
        <nav class="wt-index" aria-label="Sections">
          <div class="eyebrow">In this briefing</div>
          <ol>${doc.sections.map((s) => `<li><a href="#${esc(s.id)}">${esc(s.title)}</a></li>`).join("")}</ol>
        </nav>
        <div>
          <header class="wt-header">
            <div class="eyebrow blue">${esc(formatDate(doc.date))} · ${doc.readingTimeMinutes ?? 5} min read</div>
            <h1 class="display">The world today</h1>
            <p class="lede">${doc.sections.length} short summaries, written in our own words. Every one links to the articles it draws on.</p>
            ${message ? `<p class="sample-banner"><strong>Offline.</strong> ${esc(message)}</p>` : ""}
            ${sampleBanner(doc, "These stories and sources are invented to show the format. They are not real news.")}
            <nav class="wt-jump" aria-label="Sections">
              ${doc.sections.map((s) => `<a href="#${esc(s.id)}">${esc(s.title)}</a>`).join("")}
            </nav>
          </header>
          ${sections.join("")}
          <div class="wt-end">
            <p>That's today's briefing.</p>
            <a class="btn-primary" href="daily-learn.html" data-keep-date>Start today's read →</a>
          </div>
        </div>
      </div>`;
    carryDate();

    // Clicking a citation opens the source list and highlights the article.
    app.addEventListener("click", (e) => {
      const a = e.target.closest(".cite a");
      if (!a) return;
      document.querySelector(a.getAttribute("href"))?.closest("details")?.setAttribute("open", "");
    });

    spyOnSections(doc.sections.map((s) => s.id));
  } catch (err) {
    showError(app, err);
  }
}

// Gather the news again every 4 hours while this page stays open, quietly: the
// new stories go on screen at once only when the reader is at the top of the
// page; further down, the status line says they are in (Refresh shows them).
keepNewsFresh(async () => {
  try {
    const doc = await refreshNews();
    current = doc;
    if (window.scrollY < 200) return renderLive(doc);
    const status = app.querySelector("#live-status");
    if (status) status.textContent = "New headlines are in · press Refresh to see them";
  } catch (err) {
    console.warn("Couldn't refresh the news:", err.message);
  }
});

// Lessons to link to: loaded once; the briefing is drawn again when they arrive.
lessonMatchers().then((m) => { matchers = m; if (current && m.length) renderLive(current); }).catch((err) => console.warn("Couldn't load lessons for Behind the headline:", err.message));
app.addEventListener("click", (e) => {
  const a = e.target.closest("[data-behind]");
  if (a) window.dispatchEvent(new CustomEvent("le:behind", { detail: { topicId: a.dataset.behind } }));
});
