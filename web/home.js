// The home page: today's two cards, the clock and the "for you" carousel.
//
// To feel instant, the last headlines seen are saved as a snapshot and drawn
// straight away; the real content (saved copy first, then any update) replaces
// them as soon as it is read.

import { loadContent, formatShortDate, localISODate, selectedDate, mountNav, showAppVersion, ICONS } from "./common.js";
import { contentStatus } from "./sources.js";
import { startClock } from "./clock.js";
import { mountDiscover } from "./discover.js";

mountNav("home");
showAppVersion();
document.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = ICONS[el.dataset.icon]));
const date = selectedDate();
const $ = (id) => document.getElementById(id);

// Live date and clock from this computer's clock (see clock.js).
startClock({ dateEl: $("today-date"), clockEl: $("clock") });

// ---------- Snapshot ----------
const SNAP = "le:home-snapshot";
const snap = (() => { try { return JSON.parse(localStorage.getItem(SNAP) || "{}") || {}; } catch { return {}; } })();
const saveSnap = (patch) => {
  Object.assign(snap, patch);
  try { localStorage.setItem(SNAP, JSON.stringify(snap)); } catch {}
};
const text = (id, v) => { if (v != null) $(id).textContent = v; };
if (snap.wt) { text("wt-headline", snap.wt.headline); text("wt-desc", snap.wt.desc); }
if (snap.dl) { text("dl-title", snap.dl.title); text("dl-desc", snap.dl.desc); }

// When a card shows an earlier day's content, say which day.
const markDay = (id, iso) => {
  $(id).textContent = iso && iso !== localISODate() ? ` · ${formatShortDate(iso)}` : "";
};

function drawWorldToday() {
  return loadContent("world-today", date).then(({ doc }) => {
    markDay("wt-day", doc.date);
    const headline = doc.sections[0].headline;
    const desc = `${doc.sections.length} sections · about ${doc.readingTimeMinutes ?? 5} minutes${doc.sample ? " · example content" : ""}`;
    text("wt-headline", headline);
    text("wt-desc", desc);
    saveSnap({ wt: { headline, desc } });
  }).catch(() => {});
}

function drawDailyLearn() {
  return loadContent("daily-learn", date).then(({ doc }) => {
    markDay("dl-day", doc.date);
    const title = doc.topic.title;
    const desc = `${doc.topic.subtitle ? doc.topic.subtitle + " \u00b7 " : ""}${doc.pages.length} pages \u00b7 ${doc.topic.estimatedMinutes} min`;
    text("dl-title", title);
    text("dl-desc", desc);
    saveSnap({ dl: { title, desc } });
    const go = $("dl-go");
    const badge = $("dl-badge");
    try {
      const saved = JSON.parse(localStorage.getItem(`le:learn:${doc.date}:${doc.topic.id}`) || "null");
      if (saved?.completed) {
        go.innerHTML = `Review the lesson <span aria-hidden="true">\u2192</span>`;
        badge.textContent = "Completed \u2713";
      } else if (saved?.furthest > 0) {
        go.innerHTML = `Continue lesson <span aria-hidden="true">\u2192</span>`;
        badge.textContent = "In progress";
      }
    } catch {}
  }).catch(() => {});
}

drawWorldToday();
drawDailyLearn();
mountDiscover($("discover")).catch((err) => console.error(err));

const showStatus = () => contentStatus().then((s) => {
  const el = $("content-status");
  el.textContent = s.text;
  el.dataset.origin = s.origin;
}).catch(() => {});
showStatus();

// A background refresh found newer content: redraw the two cards and the status line.
window.addEventListener("le:contentupdated", () => { drawWorldToday(); drawDailyLearn(); showStatus(); });
window.addEventListener("le:contentstatus", showStatus);
