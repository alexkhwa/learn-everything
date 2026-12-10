import { startTelemetry, consent, setConsent } from "./telemetry.js";
// The home page: today's two cards, the clock and the "for you" carousel.
//
// To feel instant, the last headlines seen are saved as a snapshot and drawn
// straight away; the real content (saved copy first, then any update) replaces
// them as soon as it is read.

import { loadContent, formatShortDate, localISODate, selectedDate, mountNav, showAppVersion, ICONS } from "./common.js";
import { contentStatus, loadLessonByTopic } from "./sources.js";
import { mountReview, addCards, reviewedTopics } from "./review.js";
import { getNews, savedNews, keepNewsFresh } from "./news.js";
import { readDate, nextReadAt, formatWait } from "./daily-clock.js";
import { startClock } from "./clock.js";
import { mountDiscover } from "./discover.js";
import "./tilt.js"; // cards tilt slightly towards the mouse
import { loadProfile, liveStreak } from "./profile.js";
import { jsonGet, jsonSet } from "./store.js";
import { progressKey, loadProgress } from "./progress.js";

mountNav("home");
startTelemetry("home"); // anonymous usage, only with permission (telemetry.js)

// Asked once: may the app send anonymous usage information? (Settings › Privacy changes it.)
{
  const box = document.getElementById("consent");
  if (consent() === null) box.hidden = false;
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-consent]");
    if (!b) return;
    setConsent(b.dataset.consent === "yes");
    box.hidden = true;
    if (b.dataset.consent === "yes") startTelemetry("home");
  });
}
showAppVersion();
document.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = ICONS[el.dataset.icon]));
const date = selectedDate();
const $ = (id) => document.getElementById(id);

// Live date and clock from this computer's clock (see clock.js).
startClock({ dateEl: $("today-date"), clockEl: $("clock") });

// ---------- Snapshot ----------
const SNAP = "le:home-snapshot";
const snap = jsonGet(SNAP, {});
const saveSnap = (patch) => jsonSet(SNAP, Object.assign(snap, patch));
const text = (id, v) => { if (v != null) $(id).textContent = v; };
if (snap.wt) { text("wt-headline", snap.wt.headline); text("wt-desc", snap.wt.desc); }
if (snap.dl) { text("dl-title", snap.dl.title); text("dl-desc", snap.dl.desc); }

// When a card shows an earlier day's content, say which day.
const markDay = (id, iso, today = localISODate()) => {
  $(id).textContent = iso && iso !== today ? ` · ${formatShortDate(iso)}` : "";
};

// The World Today card shows the live top story when there is one (refreshing it in
// the background when it's old), or the built-in example briefing otherwise.
async function drawWorldToday() {
  const news = await savedNews();
  const top = news?.sections?.world?.[0];
  if (top) {
    markDay("wt-day", null);
    const count = Object.values(news.sections).reduce((n, list) => n + list.length, 0);
    const desc = `Live · ${count} stories from BBC News, The New York Times, The Economist, Al Jazeera and more`;
    text("wt-headline", top.headline);
    text("wt-desc", desc);
    saveSnap({ wt: { headline: top.headline, desc } });
    return;
  }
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
  return loadContent("daily-learn", date).then(({ doc, date: day }) => {
    markDay("dl-day", day, readDate()); // the daily read changes at 00:05 Paris time, not local midnight
    const title = doc.topic.title;
    const desc = `${doc.topic.subtitle ? doc.topic.subtitle + " \u00b7 " : ""}${doc.pages.length} pages \u00b7 ${doc.topic.estimatedMinutes} min`;
    text("dl-title", title);
    text("dl-desc", desc);
    saveSnap({ dl: { title, desc } });
    const go = $("dl-go");
    const badge = $("dl-badge");
    const saved = loadProgress(progressKey(doc.date, doc.topic.id));
    go.innerHTML = `Start reading <span aria-hidden="true">\u2192</span>`;
    badge.textContent = "New today";
    if (saved?.completed) {
      go.innerHTML = `Read it again <span aria-hidden="true">\u2192</span>`;
      badge.textContent = "Completed \u2713";
    } else if (saved?.furthest > 0) {
      go.innerHTML = `Continue reading <span aria-hidden="true">\u2192</span>`;
      badge.textContent = "In progress";
    }
  }).catch(() => {});
}

// Streak and reads finished (from the profile on this device).
function drawStreak() {
  const p = loadProfile();
  const n = liveStreak(p);
  const chip = $("streak-chip");
  chip.dataset.live = String(n > 0);
  chip.innerHTML = `<span class="flame" aria-hidden="true">\u{1F525}</span><span>${n} day${n === 1 ? "" : "s"}</span><span class="sep" aria-hidden="true">\u00b7</span><span class="muted">${p.read.length} ${p.read.length === 1 ? "read" : "reads"}</span>`;
}
drawStreak();
window.addEventListener("le:profilechange", drawStreak);

drawWorldToday();
drawDailyLearn();

// Daily review: two questions from finished reads (review.js). Reads finished
// before the review existed get their questions added once, a moment after start.
const redrawReview = mountReview($("review"));
setTimeout(async () => {
  const have = reviewedTopics();
  const missing = loadProfile().read.filter((id) => !have.has(id)).slice(0, 8);
  let added = 0;
  for (const id of missing) {
    try { added += addCards((await loadLessonByTopic(id)).doc, { dueNow: true }); } catch {}
  }
  if (added) redrawReview();
}, 1200);
// Gather the news when the app opens (if the saved copy is old); the card redraws when it arrives.
getNews().catch((err) => console.warn("Couldn't gather the news:", err.message));
keepNewsFresh(() => getNews()); // and again every 4 hours while the app stays open

// Countdown to the next daily read (00:05 Paris time); the card redraws when it arrives.
let shownFor = readDate();
function drawCountdown() {
  const el = $("dl-next");
  const now = new Date();
  if (readDate(now) !== shownFor) { shownFor = readDate(now); drawDailyLearn(); }
  const at = nextReadAt(now);
  el.textContent = `New read in ${formatWait(at - now)}`;
  el.title = `The next read arrives at ${at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} your time (00:05 in Paris)`;
}
drawCountdown();
setInterval(drawCountdown, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) drawCountdown(); });
// Keep reads ready for offline (offline.js): a moment after the page is up, so it never slows it.
setTimeout(() => import("./offline.js").then((m) => m.tidy()).catch((err) => console.warn("Couldn't tidy saved reads:", err.message)), 1500);
mountDiscover($("discover")).catch((err) => console.error(err));

const showStatus = () => contentStatus().then((s) => {
  const el = $("content-status");
  el.textContent = s.text;
  el.dataset.origin = s.origin;
}).catch(() => {});
showStatus();

// A background refresh found newer content: redraw the two cards and the status line.
window.addEventListener("le:contentupdated", () => { drawWorldToday(); drawDailyLearn(); showStatus(); });
window.addEventListener("le:newsupdated", () => drawWorldToday());
window.addEventListener("le:contentstatus", showStatus);
