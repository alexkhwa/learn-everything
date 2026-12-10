// Daily review: two questions a day from reads you've finished, so what you
// read stays with you (spaced repetition, as in flashcard apps).
//
// When a read is finished, its quiz and check-yourself questions become review
// cards. A card answered right comes back later each time (1, 2, 4, 8, 16, 32,
// then 64 days); one answered wrong comes back the next day. Each day's two
// questions are chosen once (due soonest, from different reads) and stay the
// same all day. Kept on this device only (browser storage `le:review`); the
// questions are copied in, so they work even after the read itself is tidied
// away from offline storage. Clear my Data removes them.

import { jsonGet, jsonSet } from "./store.js";
import { localISODate, esc, inline } from "./common.js";

const KEY = "le:review";
const PER_DAY = 2;
const INTERVALS = [1, 2, 4, 8, 16, 32, 64]; // days until a card comes back, by box
const MAX_CARDS = 600;

const dayMs = 86400000;
const addDays = (iso, n) => localISODate(new Date(new Date(`${iso}T12:00:00`).getTime() + n * dayMs));

function load() {
  const s = jsonGet(KEY, null);
  return s && typeof s.cards === "object" ? s : { cards: {}, today: null };
}
const save = (s) => jsonSet(KEY, s);

const questionsOf = (doc) => (doc.pages || []).flatMap((p) => (p.type === "check" && p.question ? [p.question] : p.type === "quiz" ? p.questions || [] : []));
const okQuestion = (q) => q && typeof q.prompt === "string" && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answerIndex) && q.answerIndex < q.options.length;

/** Turn a finished read's questions into review cards (once per read). `dueNow` makes them due today (for reads finished before review existed). */
export function addCards(doc, { dueNow = false, today = localISODate() } = {}) {
  const s = load();
  const id = doc?.topic?.id;
  if (!id) return 0;
  let n = 0;
  questionsOf(doc).filter(okQuestion).forEach((q, i) => {
    const key = `${id}#${i}`;
    if (s.cards[key]) return;
    s.cards[key] = { topicId: id, title: doc.topic.title, prompt: q.prompt, options: q.options, answerIndex: q.answerIndex, explanation: q.explanation || "", box: 0, due: dueNow ? today : addDays(today, 1) };
    n++;
  });
  // Never grow without limit: drop the best-known cards first.
  const keys = Object.keys(s.cards);
  if (keys.length > MAX_CARDS) keys.sort((a, b) => s.cards[b].box - s.cards[a].box).slice(0, keys.length - MAX_CARDS).forEach((k) => delete s.cards[k]);
  save(s);
  return n;
}

/** Topic ids that already have cards. */
export const reviewedTopics = () => new Set(Object.values(load().cards).map((c) => c.topicId));

/** Today's questions: [{ key, card, answer (index or null) }]. Chosen once a day. */
export function todaysReview(today = localISODate()) {
  const s = load();
  // Choose once a day; an empty choice is made again (cards may have been added since).
  if (!s.today || s.today.day !== today || !s.today.keys.length) {
    // Ones you got wrong come first (they were promised for the next day), then the longest due.
    const due = Object.entries(s.cards).filter(([, c]) => c.due <= today).sort(([, a], [, b]) => (b.missed ? 1 : 0) - (a.missed ? 1 : 0) || a.due.localeCompare(b.due) || a.box - b.box);
    const picked = [];
    const topics = new Set();
    for (const [k, c] of due) { if (picked.length >= PER_DAY) break; if (!topics.has(c.topicId)) { picked.push(k); topics.add(c.topicId); } }
    for (const [k] of due) { if (picked.length >= PER_DAY) break; if (!picked.includes(k)) picked.push(k); }
    s.today = { day: today, keys: picked, answers: {} };
    save(s);
  }
  return s.today.keys.filter((k) => s.cards[k]).map((k) => ({ key: k, card: s.cards[k], answer: s.today.answers[k] ?? null }));
}

/** Record an answer to one of today's questions. Returns whether it was right. */
export function answer(key, choice, today = localISODate()) {
  const s = load();
  const c = s.cards[key];
  if (!c || !s.today || s.today.day !== today || s.today.answers[key] != null) return null;
  const right = choice === c.answerIndex;
  s.today.answers[key] = choice;
  c.box = right ? Math.min(c.box + 1, INTERVALS.length - 1) : 0;
  c.missed = !right;
  c.due = addDays(today, right ? INTERVALS[c.box] : 1);
  save(s);
  return right;
}

// ---------- The home page section ----------

const KEYS = "ABCD";

function questionHtml({ key, card, answer: a }) {
  const answered = a != null;
  const right = a === card.answerIndex;
  return `<div class="rv-q" data-key="${esc(key)}">
    <p class="rv-from">From <a href="daily-learn.html?topic=${esc(card.topicId)}">${esc(card.title)}</a></p>
    <p class="qz-prompt rv-prompt">${inline(card.prompt)}</p>
    <div class="qz-options">${card.options.map((o, i) => {
      const cls = answered ? (i === card.answerIndex ? " correct" : i === a ? " wrong" : " dim") : "";
      return `<button type="button" class="qz-opt${cls}" data-opt="${i}"${answered ? " disabled" : ""}><span class="qz-key">${KEYS[i]}</span><span class="qz-text">${esc(o)}</span>${answered && i === card.answerIndex ? `<span class="qz-mark" aria-hidden="true">✓</span>` : answered && i === a ? `<span class="qz-mark" aria-hidden="true">✗</span>` : ""}</button>`;
    }).join("")}</div>
    ${answered ? `<div class="qz-explain ${right ? "right" : "wrong"}" role="status"><strong>${right ? "You remembered." : "Not quite."}</strong> ${inline(card.explanation)}${right ? "" : " It comes back tomorrow."}</div>` : ""}
  </div>`;
}

/** Draw the review section into `el` (hidden when there's nothing to review). */
export function mountReview(el) {
  const draw = () => {
    const qs = todaysReview();
    el.hidden = !qs.length;
    if (!qs.length) { el.innerHTML = ""; return; }
    const done = qs.every((q) => q.answer != null);
    const right = qs.filter((q) => q.answer === q.card.answerIndex).length;
    el.innerHTML = `<div class="rv-head"><div><h2 id="review-title">Remember?</h2><p class="rv-sub">${done ? `Done for today: ${right} of ${qs.length} remembered. More tomorrow.` : `${qs.length === 1 ? "A question" : `${qs.length} questions`} from reads you've finished`}</p></div></div>
      <div class="rv-grid">${qs.map(questionHtml).join("")}</div>`;
  };
  el.addEventListener("click", (e) => {
    const b = e.target.closest(".qz-opt[data-opt]");
    const q = b?.closest(".rv-q");
    if (!b || !q || b.disabled) return;
    const right = answer(q.dataset.key, Number(b.dataset.opt));
    if (right == null) return;
    window.dispatchEvent(new CustomEvent("le:reviewed", { detail: { right } }));
    draw();
  });
  draw();
  return draw;
}
