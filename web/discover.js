// The "Explore more for you" carousel on the home page.
//
// It shows "bites" (short trailer cards for topics), and the ones that have a
// read come first, so every card you can open is up front:
//   - the unread, unrated reads are all shown (up to MAX_CARDS), ordered by the
//     interests profile built from ratings (see ratings.js), with some randomness
//     and about one in five a surprise, so the profile keeps learning,
//   - if there are fewer than MIN_CARDS of those, "coming soon" teasers for topics
//     that have no read yet fill the end of the row (they can be rated, not opened).
// A card opens its read when you click it. "Refresh" draws a new order.
// Today's and upcoming daily reads always appear, even when already read or rated;
// once read they say "Already read" (in grey, at the end of the row).
// Each card has a picture for its area at the top (area-art.js).
// The row loops: past the last card comes the first again, and before the first
// comes the last, so it never stops at either end. It is the same cards going
// round (no new ones are loaded). To do that the row holds copies of the cards on
// both sides; whenever scrolling settles on a copy, the row jumps, unseen, to the
// same place among the real cards.

import { esc, inline } from "./common.js";
import { loadLibrary, upcomingDailyTopics } from "./sources.js";
import { completedTopicIds } from "./progress.js";
import { areaArt } from "./area-art.js";
import { loadRatings, currentProfile, rateTopic, loadCatalogue } from "./ratings.js";

const MIN_CARDS = 10; // teasers fill the row up to this many when there are fewer reads
const MAX_CARDS = 15;
const SURPRISE_SHARE = 0.2;
const SIGNAL_WEIGHT = 5; // how strongly liked tags pull a bite towards the front

const SAVE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="i-down" d="M12 4v11m-5-5 5 5 5-5"/><path class="i-done" d="M5 12.5l4.5 4.5L19 7.5"/><path d="M5 20h14"/></svg>';
const THUMB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3z"/><path d="M7 10l4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 18.2 21H7"/></svg>';

/** How much the profile likes a bite: -1 (tags disliked) to +1 (tags liked). */
export function biteScore(bite, profile) {
  const tagScores = bite.tags.map((t) => profile?.tags?.[t]?.score ?? 0);
  const tags = tagScores.reduce((a, b) => a + b, 0) / (tagScores.length || 1);
  const area = profile?.areas?.[bite.area]?.score ?? 0;
  return 0.8 * tags + 0.2 * area;
}

/**
 * Choose up to `count` bites: mostly the best matches for the profile (picked
 * with some randomness, so a refresh gives a different mix), plus surprises
 * from the rest. `rng` returns a number in [0, 1).
 */
export function pickBites({ bites, profile, excluded = new Set(), count = MIN_CARDS, surpriseShare = SURPRISE_SHARE, rng = Math.random }) {
  const pool = bites.filter((b) => !excluded.has(b.topicId));
  if (!pool.length) return [];
  const surprises = Math.min(Math.max(1, Math.round(count * surpriseShare)), Math.max(0, pool.length - 1));
  const matches = Math.min(count - surprises, pool.length);

  // Weighted random choice without replacement: better matches are likelier.
  const remaining = pool.map((b) => ({ b, w: Math.exp(SIGNAL_WEIGHT * biteScore(b, profile)) }));
  const chosen = [];
  while (chosen.length < matches && remaining.length) {
    let r = rng() * remaining.reduce((n, x) => n + x.w, 0);
    let k = remaining.findIndex((x) => (r -= x.w) < 0);
    if (k < 0) k = remaining.length - 1;
    chosen.push(remaining.splice(k, 1)[0].b);
  }
  chosen.sort((a, b) => biteScore(b, profile) - biteScore(a, profile));

  // Surprises: uniformly random from what's left, slotted evenly among the matches.
  const extras = [];
  for (let n = 0; n < surprises && remaining.length; n++) extras.push(remaining.splice(Math.floor(rng() * remaining.length), 1)[0].b);
  const out = [...chosen];
  extras.forEach((b, k) => out.splice(Math.min(out.length, Math.floor(((k + 1) * (out.length + extras.length)) / (extras.length + 1))), 0, b));
  return out.slice(0, count);
}

/** The cards to show: readable reads first, then teasers only if the row is short. */
export function buildCarousel({ bites, profile, excluded = new Set(), rng = Math.random }) {
  const reads = bites.filter((b) => !b.preview && !excluded.has(b.topicId));
  const picked = pickBites({ bites: reads, profile, excluded, count: MAX_CARDS, rng });
  if (picked.length >= MIN_CARDS) return picked;
  const teasers = pickBites({ bites: bites.filter((b) => b.preview), profile, excluded, count: MIN_CARDS - picked.length, rng });
  return [...picked, ...teasers];
}

// ---------- Rendering ----------

function renderCard(b, areaNames) {
  const area = areaNames[b.area] ?? b.area;
  const href = `daily-learn.html?topic=${encodeURIComponent(b.topicId)}`;
  const link = b.preview ? `<span class="bite-soon">Coming soon</span>`
    : b.done ? `<span class="bite-read">Already read</span>`
    : `<a class="bite-go" href="${href}" tabindex="-1" aria-hidden="true">Read it <span aria-hidden="true">→</span></a>`;
  const art = areaArt(b.area);
  // For a read, the title is the link and it stretches over the whole card (see .bite-link in styles.css).
  const title = !b.preview ? `<a class="bite-link" href="${href}">${esc(b.title)}</a>` : esc(b.title);
  return `
    <article class="bite${b.preview ? " bite-preview" : ""}${b.done ? " bite-done" : ""}" data-topic="${esc(b.topicId)}" style="--h:${art.hue}">
      <div class="bite-art">${art.art}</div>
      <span class="bite-area">${esc(area)}</span>
      <h3 class="bite-title">${title}</h3>
      <p class="bite-text">${inline(b.text)}</p>
      <div class="bite-foot">
        ${link}
        ${!b.preview ? `<button type="button" class="bite-save" data-save aria-pressed="false" aria-label="Save ${esc(b.title)} for offline reading" title="Save for offline reading">${SAVE_ICON}</button>` : ""}
        <span class="bite-rate" role="group" aria-label="Rate ${esc(b.title)}">
          <button type="button" class="thumb thumb-up" data-rating="up" aria-pressed="false" aria-label="Thumbs up: more like this">${THUMB}</button>
          <button type="button" class="thumb thumb-down" data-rating="down" aria-pressed="false" aria-label="Thumbs down: less like this">${THUMB}</button>
        </span>
      </div>
    </article>`;
}

const EMPTY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7z"/><path d="M19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/></svg>';

function renderEmpty() {
  return `<div class="discover-empty">
    <span class="empty-icon">${EMPTY_ICON}</span>
    <h3>You're all caught up</h3>
    <p>You've seen everything we have for now. New topics arrive every day.</p>
  </div>`;
}

/** Fill the carousel section. `root` holds #discover-body and #discover-refresh. */
export async function mountDiscover(root) {
  const body = root.querySelector("#discover-body");
  const refresh = root.querySelector("#discover-refresh");
  const prev = root.querySelector("#discover-prev");
  const next = root.querySelector("#discover-next");

  const [lib, ratings, { profile }, upcoming] = await Promise.all([loadLibrary(), loadRatings(), currentProfile(), upcomingDailyTopics(99).catch(() => [])]);
  // Today's and upcoming daily reads stay in Explore even when read or rated (marked "Already read").
  const scheduled = new Set(upcoming.map((d) => d.topicId));
  let bites = lib.entries;
  const areaNames = Object.fromEntries(Object.entries(lib.areas).map(([id, a]) => [id, a.name]));
  let touched = false; // has the reader rated a card yet in this view?
  const read = completedTopicIds();
  let shortRow = false; // fewer reads than MIN_CARDS, so teasers will help once the catalogue is loaded

  const draw = () => {
    const excluded = new Set([...read, ...ratings.ratings.map((r) => r.topicId)].filter((id) => !scheduled.has(id)));
    const picked = buildCarousel({ bites, profile, excluded }).map((b) => ({ ...b, done: read.has(b.topicId) }));
    const picks = [...picked.filter((b) => !b.done), ...picked.filter((b) => b.done)];
    shortRow = picks.length < MIN_CARDS;
    root.dataset.state = picks.length ? "cards" : "caught-up";
    refresh.hidden = !picks.length;
    body.innerHTML = picks.length ? `<div class="carousel" tabindex="0" aria-label="Topics for you">${picks.map((b) => renderCard(b, areaNames)).join("")}</div>` : renderEmpty();
    buildLoop();
    updateArrows();
    showSaved().catch(() => {});
  };

  const carousel = () => body.querySelector(".carousel");

  // Cards at the ends of the carousel shrink and fade out as they leave the
  // edge, instead of being cut off. How much of a card is in view sets how
  // much it shrinks and fades; they stay in the row and come back as you scroll.
  function shadeCards() {
    const c = carousel();
    if (!c) return;
    const mid = c.clientWidth / 2;
    for (const card of c.children) {
      const left = card.offsetLeft - c.scrollLeft;
      const visible = Math.min(left + card.offsetWidth, c.clientWidth) - Math.max(left, 0);
      const f = Math.max(0, Math.min(1, visible / card.offsetWidth));
      const e = f * f * f; // starts early, so a card that is only partly in view is already faint
      card.style.opacity = (0.12 + 0.88 * e).toFixed(3);
      // `scale` is its own CSS property, so it combines with the mouse tilt (tilt.js), which uses `transform`.
      card.style.scale = e < 1 ? (0.86 + 0.14 * e).toFixed(3) : "";
      card.style.transformOrigin = e < 1 ? (left + card.offsetWidth / 2 < mid ? "right center" : "left center") : "";
    }
  }

  // ---- Looping ----
  // The row is [copies][real cards][copies]. `loop` describes it, or is null when
  // the cards all fit on screen (nothing to loop) or there is only one.
  let loop = null;
  const GAP = 14;

  function jump(c, left) {
    c.style.scrollSnapType = "none"; // so the jump is not "corrected" by snapping
    c.scrollLeft = left;
    requestAnimationFrame(() => { c.style.scrollSnapType = ""; });
  }

  function buildLoop() {
    const c = carousel();
    loop = null;
    if (!c) return;
    c.querySelectorAll("[data-clone]").forEach((n) => n.remove());
    const real = [...c.children];
    const first = real[0];
    const set = real.length > 1 ? real.at(-1).offsetLeft + real.at(-1).offsetWidth + GAP - first.offsetLeft : 0; // width of one full set of cards
    if (!set || set <= c.clientWidth + 4) return;
    // Enough copies on each side to cover what can be scrolled before the row settles.
    const reps = Math.ceil(c.clientWidth / set + 0.5);
    const copy = (card) => {
      const n = card.cloneNode(true);
      n.dataset.clone = "";
      n.setAttribute("aria-hidden", "true");
      n.querySelectorAll("a, button").forEach((x) => x.setAttribute("tabindex", "-1")); // the real cards are the ones to tab through
      return n;
    };
    const before = document.createDocumentFragment();
    const after = document.createDocumentFragment();
    for (let r = 0; r < reps; r++) real.forEach((card) => { before.append(copy(card)); after.append(copy(card)); });
    c.prepend(before);
    c.append(after);
    loop = { set, start: first.offsetLeft };
    jump(c, loop.start);
  }

  // Keep the position within half a set of the first real card, by moving a whole
  // set at a time (a window as wide as one set, so a jump never needs undoing).
  function wrap() {
    const c = carousel();
    if (!loop || !c) return;
    const { set, start } = loop;
    const low = start - set / 2;
    const to = c.scrollLeft - set * Math.floor((c.scrollLeft - low) / set);
    if (Math.abs(to - c.scrollLeft) > 0.5) jump(c, to);
  }
  let settleTimer;
  const settleSoon = () => { clearTimeout(settleTimer); settleTimer = setTimeout(wrap, 120); };

  function updateArrows() {
    shadeCards();
    const c = carousel();
    const show = !!c && c.scrollWidth > c.clientWidth + 4;
    prev.hidden = next.hidden = !show;
    if (show) {
      // A looping row never reaches an end, so the arrows are always on.
      prev.disabled = !loop && c.scrollLeft < 8;
      next.disabled = !loop && c.scrollLeft + c.clientWidth >= c.scrollWidth - 8;
    }
  }
  const step = (dir) => {
    const c = carousel();
    const card = c?.querySelector(".bite");
    if (!c || !card) return;
    wrap(); // start from the real cards, so the step can't run into the end of the copies
    c.scrollBy({ left: dir * (card.offsetWidth + GAP), behavior: "smooth" });
  };
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  body.addEventListener("scroll", () => { updateArrows(); settleSoon(); }, { capture: true, passive: true });
  window.addEventListener("resize", () => { buildLoop(); updateArrows(); });

  refresh.addEventListener("click", () => {
    body.classList.remove("refreshing");
    void body.offsetWidth;
    body.classList.add("refreshing");
    draw();
  });

  // Thumbs on a card feed the same interests profile as the end of a lesson.
  // The download button: save a read for offline (offline.js), or remove a read saved by hand.
  // Every copy of the card in the looping row shows the same state.
  const showSaved = async () => {
    const { offlineIndex } = await import("./offline.js");
    const reads = offlineIndex().reads;
    body.querySelectorAll(".bite-save").forEach((b) => {
      const r = reads[b.closest(".bite").dataset.topic];
      b.setAttribute("aria-pressed", String(!!r?.pinned));
      b.dataset.state = r ? (r.pinned ? "saved" : "ready") : "";
      b.title = r?.pinned ? "Saved for offline reading (tap to remove)" : r ? "Ready offline (tap to keep it saved)" : "Save for offline reading";
    });
  };
  window.addEventListener("le:offlinechange", () => showSaved().catch(() => {}));
  body.addEventListener("click", async (e) => {
    const save = e.target.closest(".bite-save");
    if (!save) return;
    e.preventDefault();
    const id = save.closest(".bite").dataset.topic;
    const copies = [...body.querySelectorAll(".bite")].filter((c) => c.dataset.topic === id).map((c) => c.querySelector(".bite-save"));
    copies.forEach((b) => { b.dataset.state = "saving"; b.disabled = true; });
    try { const { togglePinned } = await import("./offline.js"); await togglePinned(id); }
    catch (err) { console.error(err); copies.forEach((b) => { b.title = "Couldn't save it: check your connection"; }); }
    copies.forEach((b) => { b.disabled = false; });
    await showSaved().catch(() => {});
  });

  body.addEventListener("click", async (e) => {
    const btn = e.target.closest(".bite .thumb");
    if (!btn) return;
    touched = true;
    const card = btn.closest(".bite");
    const pressed = btn.getAttribute("aria-pressed") === "true";
    const rating = pressed ? null : btn.dataset.rating;
    // The same card can appear more than once in a looping row: show the rating on every copy.
    body.querySelectorAll(".bite").forEach((c) => {
      if (c.dataset.topic === card.dataset.topic) c.querySelectorAll(".thumb").forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.rating === rating)));
    });
    try { await rateTopic(card.dataset.topic, rating, "bite"); } catch (err) { console.error(err); }
  });

  draw();

  // Topics without a lesson yet appear as previews built from the catalogue
  // (title + hook). The catalogue is big, so it is read after the first draw.
  loadCatalogue().then((cat) => {
    const have = new Set(bites.map((b) => b.topicId));
    const previews = [...cat.topics.values()]
      .filter((t) => !have.has(t.id) && t.hook)
      .map((t) => ({ topicId: t.id, title: t.title, area: t.area, tags: t.tags || [], text: t.hook, preview: true }));
    for (const [id, a] of Object.entries(cat.areas)) areaNames[id] ??= a.name;
    bites = [...bites, ...previews];
    if (!touched && shortRow) draw();
  }).catch(() => {});
}
