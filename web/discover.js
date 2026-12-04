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

import { esc, inline } from "./common.js";
import { loadLibrary } from "./sources.js";
import { completedTopicIds } from "./progress.js";
import { loadRatings, currentProfile, rateTopic, loadCatalogue } from "./ratings.js";

const MIN_CARDS = 10; // teasers fill the row up to this many when there are fewer reads
const MAX_CARDS = 15;
const SURPRISE_SHARE = 0.2;
const SIGNAL_WEIGHT = 5; // how strongly liked tags pull a bite towards the front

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
  const link = !b.preview
    ? `<a class="bite-go" href="${href}" tabindex="-1" aria-hidden="true">Read it <span aria-hidden="true">→</span></a>`
    : `<span class="bite-soon">Coming soon</span>`;
  // For a read, the title is the link and it stretches over the whole card (see .bite-link in styles.css).
  const title = !b.preview ? `<a class="bite-link" href="${href}">${esc(b.title)}</a>` : esc(b.title);
  return `
    <article class="bite${b.preview ? " bite-preview" : ""}" data-topic="${esc(b.topicId)}">
      <span class="bite-area">${esc(area)}</span>
      <h3 class="bite-title">${title}</h3>
      <p class="bite-text">${inline(b.text)}</p>
      <div class="bite-foot">
        ${link}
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

  const [lib, ratings, { profile }] = await Promise.all([loadLibrary(), loadRatings(), currentProfile()]);
  let bites = lib.entries;
  const areaNames = Object.fromEntries(Object.entries(lib.areas).map(([id, a]) => [id, a.name]));
  let touched = false; // has the reader rated a card yet in this view?
  const read = completedTopicIds();
  let shortRow = false; // fewer reads than MIN_CARDS, so teasers will help once the catalogue is loaded

  const draw = () => {
    const excluded = new Set([...read, ...ratings.ratings.map((r) => r.topicId)]);
    const picks = buildCarousel({ bites, profile, excluded });
    shortRow = picks.length < MIN_CARDS;
    root.dataset.state = picks.length ? "cards" : "caught-up";
    refresh.hidden = !picks.length;
    body.innerHTML = picks.length ? `<div class="carousel" tabindex="0" aria-label="Topics for you">${picks.map((b) => renderCard(b, areaNames)).join("")}</div>` : renderEmpty();
    body.querySelector(".carousel")?.scrollTo({ left: 0 });
    updateArrows();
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

  function updateArrows() {
    shadeCards();
    const c = carousel();
    const show = !!c && c.scrollWidth > c.clientWidth + 4;
    prev.hidden = next.hidden = !show;
    if (show) {
      prev.disabled = c.scrollLeft < 8;
      next.disabled = c.scrollLeft + c.clientWidth >= c.scrollWidth - 8;
    }
  }
  const step = (dir) => {
    const c = carousel();
    const card = c?.querySelector(".bite");
    if (c && card) c.scrollBy({ left: dir * (card.getBoundingClientRect().width + 14), behavior: "smooth" });
  };
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  body.addEventListener("scroll", updateArrows, { capture: true, passive: true });
  window.addEventListener("resize", updateArrows);

  refresh.addEventListener("click", () => {
    body.classList.remove("refreshing");
    void body.offsetWidth;
    body.classList.add("refreshing");
    draw();
  });

  // Thumbs on a card feed the same interests profile as the end of a lesson.
  body.addEventListener("click", async (e) => {
    const btn = e.target.closest(".bite .thumb");
    if (!btn) return;
    touched = true;
    const card = btn.closest(".bite");
    const pressed = btn.getAttribute("aria-pressed") === "true";
    const rating = pressed ? null : btn.dataset.rating;
    card.querySelectorAll(".thumb").forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.rating === rating)));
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
