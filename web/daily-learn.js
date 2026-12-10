import { loadContent, esc, inline, renderBlocks, renderSourceItem, creditLine, sampleBanner, showError, carryDate } from "./common.js";
import { getRating, rateTopic } from "./ratings.js";
import { loadLibrary, upcomingDailyTopics } from "./sources.js";
import { saveQuizResult } from "./results.js";
import { recordRead } from "./profile.js";
import { progressKey, loadProgress, saveProgress } from "./progress.js";
import { revealOnScroll } from "./reveal.js";
import { useSavedPictures, openedRead, finishedRead } from "./offline.js";
import { shareSection, wireShare } from "./share.js";
import { addCards } from "./review.js";
import { startTelemetry, track } from "./telemetry.js";

startTelemetry("daily-learn");
// Reading time: seconds the read was on screen (telemetry.js, only with permission).
let readSeconds = 0, readSince = document.hidden ? null : Date.now();
document.addEventListener("visibilitychange", () => { if (document.hidden && readSince) { readSeconds += (Date.now() - readSince) / 1000; readSince = null; } else if (!document.hidden) readSince = Date.now(); });
const secondsSoFar = () => Math.round(readSeconds + (readSince ? (Date.now() - readSince) / 1000 : 0));
let finishTracked = false;

carryDate();

const stage = document.getElementById("stage");
const progressEl = document.getElementById("progress");
const backBtn = document.getElementById("back");
const continueBtn = document.getElementById("continue");
const hint = document.getElementById("hint");
const action = document.getElementById("action");
const countEl = document.getElementById("count");

// Space covered by the fixed Continue bar; the "bottom" of a page is above it.
const actionHeight = () => action.getBoundingClientRect().height;

let doc, base, storeKey;
const state = {
  current: 0,     // page on screen
  furthest: 0,    // highest page the user may open
  done: new Set(), // pages whose bottom has been reached
  completed: false,
  answers: {},     // pageId -> picked option for each question (null if not yet answered)
};
const qView = {};  // quiz pageId -> the question on screen (not saved)
let areaNames = {};          // area id -> display name, from the topic catalogue
let published = new Set();   // topic ids that have a published lesson, from the library
let finished = false; // showing the completion screen
let observer;

function save() {
  saveProgress(storeKey, {
    current: state.current,
    furthest: state.furthest,
    done: [...state.done],
    completed: state.completed,
    answers: state.answers,
  });
}

function restore() {
  const s = loadProgress(storeKey);
  if (!s || typeof s !== "object") return;
  try {
    const max = doc.pages.length - 1;
    state.furthest = Math.min(Math.max(0, s.furthest | 0), max);
    state.current = Math.min(Math.max(0, s.current | 0), state.furthest);
    state.done = new Set((Array.isArray(s.done) ? s.done : []).filter((i) => i >= 0 && i <= max));
    state.completed = !!s.completed;
    if (s.answers && typeof s.answers === "object") state.answers = s.answers;
  } catch {}
}

// ---------- Page renderers ----------

const sourceIndex = () => new Map(doc.sources.map((s, i) => [s.id, i + 1]));

function citeFor(id) {
  const n = sourceIndex().get(id);
  const s = doc.sources[n - 1];
  return n ? { n, href: s.url, title: `${s.publisher}: ${s.title}`, external: true } : null;
}

function kicker(page, i) {
  const sectionLabel = { scene: "Setting the scene", story: "The story", twist: "The twist", wider: "The wider picture" }[page.section];
  const label = {
    intro: "Introduction", lesson: sectionLabel ?? `Part ${i}`, check: "Quick question", quiz: "Quiz",
    connections: "Connections", summary: "Recap", sources: "Further reading",
  }[page.type] ?? "";
  if (page.type === "intro") {
    return `<div class="page-kicker">
      <span class="topic-chip">${esc(doc.topic.title)} · ${doc.topic.estimatedMinutes} min</span>
    </div>`;
  }
  return `<div class="page-kicker"><span class="eyebrow">${esc(label)} · ${i + 1} of ${doc.pages.length}</span></div>`;
}

function renderPage(page, i) {
  let body;
  switch (page.type) {
    case "summary":
      body = `
        <div class="summary-card"><ol>${page.keyPoints.map((k) => `<li><span>${inline(k)}</span></li>`).join("")}</ol></div>
        ${page.keyTerms?.length ? `
          <h3 class="terms-title">Key terms</h3>
          <div class="terms">${page.keyTerms.map((t) => `<dl class="b-keyterm"><dt>${esc(t.term)}</dt><dd>${inline(t.definition)}</dd></dl>`).join("")}</div>` : ""}`;
      break;
    case "sources": {
      const images = [...new Map(doc.pages.flatMap((p) => p.blocks ?? []).filter((b) => b.type === "image" && b.credit).map((b) => [b.url, b])).values()];
      body = `
        ${page.intro ? `<p class="b-paragraph" style="margin-bottom:22px">${inline(page.intro)}</p>` : ""}
        <ol class="sources-list">${doc.sources.map((s) => renderSourceItem(s)).join("")}</ol>
        ${images.length ? `<h3 class="terms-title">Image credits</h3><ul class="credits">${images.map((b) => `<li>${creditLine(b.credit)}</li>`).join("")}</ul>` : ""}`;
      break;
    }
    case "check":
    case "quiz":
      body = `<div class="interactive" data-page="${esc(page.id)}">${renderInteractive(page)}</div>`;
      break;
    case "connections":
      body = `
        ${page.intro ? `<p class="b-paragraph" style="margin-bottom:22px">${inline(page.intro)}</p>` : ""}
        <ul class="connections">${page.items.map(renderConnection).join("")}</ul>`;
      break;
    default: // intro, lesson, and any future block-based page type
      body = `<div class="blocks">${renderBlocks(page.blocks ?? [], { citeFor, base })}</div>
        ${page.type === "intro" ? sampleBanner(doc, "A sample showing the Daily Read format.") : ""}`;
  }
  return `
    <article class="wrap">
      ${kicker(page, i)}
      <h1 class="page-title">${esc(page.title)}</h1>
      ${body}
      <div class="end-marker" aria-hidden="true"></div>
    </article>`;
}

// ---------- Questions: "Check yourself" and the end quiz ----------

const isInteractive = (page) => page?.type === "check" || page?.type === "quiz";
const questionsOf = (page) => (page.type === "check" ? [page.question] : page.questions);

function answersFor(page) {
  const a = state.answers[page.id];
  const n = questionsOf(page).length;
  return Array.isArray(a) && a.length === n ? a : Array(n).fill(null);
}

function renderQuestion(q, picked) {
  const answered = picked != null;
  const right = picked === q.answerIndex;
  const cites = (q.sourceIds ?? []).map((id) => {
    const n = sourceIndex().get(id);
    return n ? `<sup class="cite"><a href="${esc(doc.sources[n - 1].url)}" target="_blank" rel="noopener" title="${esc(doc.sources[n - 1].title)}">${n}</a></sup>` : "";
  }).join("");
  return `
    <div class="qz">
      <p class="qz-prompt">${inline(q.prompt)}</p>
      <div class="qz-options" role="group" aria-label="Answers">
        ${q.options.map((o, i) => {
          const cls = answered ? (i === q.answerIndex ? "correct" : i === picked ? "wrong" : "dim") : "";
          return `<button type="button" class="qz-opt ${cls}" data-opt="${i}"${answered ? " disabled" : ""}><span class="qz-key">${"ABCD"[i]}</span><span class="qz-text">${esc(o)}</span>${answered && i === q.answerIndex ? `<span class="qz-mark" aria-label="Correct answer">✓</span>` : answered && i === picked ? `<span class="qz-mark" aria-label="Your answer">✗</span>` : ""}</button>`;
        }).join("")}
      </div>
      ${answered ? `<div class="qz-explain ${right ? "right" : "wrong"}" role="status"><strong>${right ? "Correct!" : "Not quite."}</strong> ${inline(q.explanation)}${cites}</div>` : ""}
    </div>`;
}

function quizScore(page) {
  const answers = answersFor(page);
  const qs = questionsOf(page);
  return { score: qs.filter((q, i) => answers[i] === q.answerIndex).length, total: qs.length, complete: answers.every((a) => a != null) };
}

function renderInteractive(page) {
  const qs = questionsOf(page);
  const answers = answersFor(page);
  if (page.type === "check") return renderQuestion(qs[0], answers[0]);
  let v = qView[page.id];
  if (v == null) {
    v = answers.findIndex((a) => a == null);
    qView[page.id] = v = v < 0 ? qs.length : v;
  }
  if (v >= qs.length) {
    const { score, total } = quizScore(page);
    const ratio = score / total;
    const message = ratio === 1 ? "Perfect score!" : ratio >= 0.75 ? "Well done." : ratio >= 0.5 ? "A good start." : "Worth another look.";
    return `
      <div class="qz-result">
        <div class="qz-score"><b>${score}</b><span> out of ${total}</span></div>
        <p class="qz-message">${message}</p>
        <ol class="qz-review">${qs.map((q, i) => `<li class="${answers[i] === q.answerIndex ? "right" : "wrong"}"><span class="qz-mark">${answers[i] === q.answerIndex ? "✓" : "✗"}</span><span>${inline(q.prompt)}</span></li>`).join("")}</ol>
        <button type="button" class="btn-secondary" data-retry>Try again</button>
      </div>`;
  }
  return `
    <div class="qz-progress">Question ${v + 1} of ${qs.length}</div>
    ${renderQuestion(qs[v], answers[v])}
    ${answers[v] != null ? `<button type="button" class="btn-primary qz-next" data-next>${v === qs.length - 1 ? "See my score" : "Next question"}</button>` : ""}`;
}

function refreshInteractive(page) {
  const box = stage.querySelector(".interactive");
  if (!box) return;
  box.innerHTML = renderInteractive(page);
  box.querySelector(".qz-explain, .qz-next")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function onStageClick(e) {
  const page = doc.pages[state.current];
  if (finished || !isInteractive(page)) return;
  const opt = e.target.closest(".qz-opt[data-opt]");
  if (opt) {
    const qi = page.type === "check" ? 0 : qView[page.id];
    const answers = answersFor(page);
    if (qi == null || answers[qi] != null) return;
    answers[qi] = Number(opt.dataset.opt);
    state.answers[page.id] = answers;
    save();
    refreshInteractive(page);
    // The page is complete once every question is answered.
    if (answers.every((a) => a != null)) {
      if (page.type === "quiz") {
        const { score, total } = quizScore(page);
        saveQuizResult(doc.topic.id, score, total).catch(() => {});
      }
      markBottomReached();
    }
    return;
  }
  if (e.target.closest("[data-next]")) {
    qView[page.id] += 1;
    refreshInteractive(page);
    stage.querySelector(".qz-progress, .qz-result")?.scrollIntoView({ block: "nearest" });
  } else if (e.target.closest("[data-retry]")) {
    state.answers[page.id] = null;
    qView[page.id] = 0;
    save();
    refreshInteractive(page);
  }
}
stage.addEventListener("click", onStageClick);

// ---------- Connections ----------

function renderConnection(c) {
  const open = !!c.topicId && published.has(c.topicId);
  const inner = `
    <span class="conn-area">${esc(areaNames[c.area] ?? c.area.replace(/-/g, " "))}</span>
    <h3 class="conn-title">${esc(c.title)}</h3>
    <p class="conn-why">${inline(c.why)}</p>
    ${open ? `<span class="conn-go">Read it →</span>` : c.topicId ? `<span class="conn-soon">Coming soon</span>` : ""}`;
  return open
    ? `<li><a class="conn conn-link" href="daily-learn.html?topic=${esc(c.topicId)}">${inner}</a></li>`
    : `<li class="conn">${inner}</li>`;
}

let readResult; // what finishing this read did to the streak (counted once per visit)

function streakBlock(r) {
  if (!r.isNew) return `<div class="done-streak"><p>You've read this one before, so it doesn't count again. Your streak is <b>${r.streak}</b> day${r.streak === 1 ? "" : "s"}.</p></div>`;
  const n = r.streak;
  const line = r.increased
    ? (n === 1 ? "Streak started! Come back tomorrow to keep it going." : `Your streak is now ${n} days. Come back tomorrow to keep it going.`)
    : `Already counted today. Your streak is safe.`;
  return `<div class="done-streak${r.increased ? " bump" : ""}" role="status"><span aria-hidden="true">\u{1F525}</span> <b>${n}</b> day streak${r.increased ? " \u00b7 +1" : ""}<p>${line} ${r.total} read${r.total === 1 ? "" : "s"} finished in all.</p></div>`;
}

function renderDone() {
  readResult ??= recordRead(doc.topic.id);
  const lessonPages = doc.pages.filter((p) => p.type === "lesson").length;
  const quiz = doc.pages.find((p) => p.type === "quiz");
  const q = quiz ? quizScore(quiz) : null;
  const thirdStat = q?.complete ? `<div class="stat"><b>${q.score}/${q.total}</b><span>quiz score</span></div>` : `<div class="stat"><b>${doc.sources.length}</b><span>sources</span></div>`;
  return `
    <div class="wrap done">
      <div class="done-badge">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
      </div>
      <h1>Finished</h1>
      <p>You've read about <strong>${esc(doc.topic.title.toLowerCase())}</strong>. Come back tomorrow for a new topic.</p>
      <div class="done-stats">
        <div class="stat"><b>${lessonPages}</b><span>pages</span></div>
        <div class="stat"><b>${doc.topic.estimatedMinutes} min</b><span>reading</span></div>
        ${thirdStat}
      </div>
      ${streakBlock(readResult)}
      <div class="rate" role="group" aria-labelledby="rate-q">
        <p class="rate-q" id="rate-q">Did you enjoy this topic?</p>
        <div class="rate-buttons">
          <button type="button" class="thumb thumb-up" data-rating="up" aria-pressed="false" aria-label="Thumbs up: I enjoyed it"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3z"/><path d="M7 10l4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 18.2 21H7"/></svg></button>
          <button type="button" class="thumb thumb-down" data-rating="down" aria-pressed="false" aria-label="Thumbs down: not for me"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3z"/><path d="M7 10l4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 18.2 21H7"/></svg></button>
        </div>
        <p class="rate-note" id="rate-note">Your answer helps build your interests profile.</p>
      </div>
      ${shareSection()}
      <button class="btn-secondary" id="review">Read it again</button>
    </div>`;
}

// ---------- Rating ----------

async function wireRating() {
  const box = stage.querySelector(".rate");
  if (!box) return;
  const note = box.querySelector("#rate-note");
  const show = (rating) => {
    box.querySelectorAll(".thumb").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rating === rating)));
    note.textContent = rating === "up" ? "Thanks! More like this." : rating === "down" ? "Noted. We'll learn what you like." : "Your answer helps build your interests profile.";
  };
  try { show(await getRating(doc.topic.id)); } catch {}
  box.addEventListener("click", async (e) => {
    const b = e.target.closest(".thumb");
    if (!b) return;
    // Tapping the selected thumb again removes the rating.
    const next = b.getAttribute("aria-pressed") === "true" ? null : b.dataset.rating;
    show(next);
    try {
      await rateTopic(doc.topic.id, next);
    } catch (err) {
      note.textContent = "Couldn't save your rating.";
      console.error(err);
    }
  });
}

// ---------- Result card to share (share.js) ----------

async function wireResultCard() {
  const quiz = doc.pages.find((p) => p.type === "quiz");
  const answers = quiz ? answersFor(quiz) : [];
  const qs = quiz ? questionsOf(quiz) : [];
  const today = (await upcomingDailyTopics(1).catch(() => []))[0];
  const isDaily = today?.topicId === doc.topic.id;
  wireShare(stage.querySelector("#share"), {
    title: doc.topic.title, area: doc.topic.area,
    date: isDaily ? today.date : null, isDaily,
    quiz: answers.every((a) => a != null) && qs.length ? qs.map((q, i) => answers[i] === q.answerIndex) : null,
    streak: readResult?.streak ?? 0,
  }, (method) => window.dispatchEvent(new CustomEvent("le:shared", { detail: { topicId: doc.topic.id, method } })));
  const q = stage.querySelector(".share-q");
  if (q && !isDaily) q.textContent = "Share this read";
}

// ---------- Progress bar ----------

function buildProgress() {
  progressEl.innerHTML = doc.pages
    .map((p, i) => `<li><button type="button" data-i="${i}" aria-label="Page ${i + 1}: ${esc(p.title)}"><span class="fill"></span></button></li>`)
    .join("");
  progressEl.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (b && !b.disabled) go(Number(b.dataset.i));
  });
}

function updateProgress(scrollFraction = 0) {
  countEl.textContent = finished ? "Done" : `${state.current + 1}/${doc.pages.length}`;
  progressEl.querySelectorAll("button").forEach((b, i) => {
    let p = 0;
    if (finished || state.done.has(i)) p = 1;
    else if (i === state.current) p = scrollFraction;
    b.querySelector(".fill").style.setProperty("--p", p.toFixed(3));
    b.disabled = i > state.furthest;
    if (i === state.current && !finished) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  });
}

function scrollFraction() {
  const marker = stage.querySelector(".end-marker");
  if (!marker) return 1;
  const visibleBottom = window.innerHeight - actionHeight();
  const markerTop = marker.getBoundingClientRect().top + window.scrollY;
  const range = markerTop - visibleBottom;
  if (range <= 0) return 1;
  return Math.min(1, Math.max(0, window.scrollY / range));
}

// ---------- Navigation ----------

function updateAction() {
  const last = state.current === doc.pages.length - 1;
  const unlocked = state.done.has(state.current);
  const keys = `<span class="kbd-hint"><kbd>←</kbd> back · <kbd>→</kbd> continue</span>`;
  if (finished) {
    continueBtn.disabled = false;
    continueBtn.classList.remove("red");
    continueBtn.textContent = "Back to home";
    hint.innerHTML = "";
    return;
  }
  const wasDisabled = continueBtn.disabled;
  continueBtn.disabled = !unlocked;
  continueBtn.classList.toggle("red", last);
  continueBtn.textContent = last ? "Finish" : state.current === 0 ? "Let's begin" : "Continue";
  const page = doc.pages[state.current];
  hint.innerHTML = unlocked ? keys : page.type === "check" ? "Pick an answer to continue" : page.type === "quiz" ? "Finish the quiz to continue" : "Read to the end of the page to continue";
  if (wasDisabled && unlocked) {
    continueBtn.classList.remove("unlocked");
    void continueBtn.offsetWidth;
    continueBtn.classList.add("unlocked");
  }
  backBtn.disabled = state.current === 0;
}

function markBottomReached() {
  if (finished || state.done.has(state.current)) return;
  state.done.add(state.current);
  state.furthest = Math.max(state.furthest, Math.min(state.current + 1, doc.pages.length - 1));
  save();
  updateProgress();
  updateAction();
}

// ---------- Fade-in as you scroll ----------
// Each block fades in as it comes into view, from just below or from one side.
// A page uses one direction throughout, and the direction varies from page to
// page (the same page always gets the same one). Nothing is needed in the lesson file.
const REVEAL_DIRECTIONS = ["up", "left", "up", "right"];
const REVEAL_TARGETS = ".blocks > :not(.end-marker), .summary-card, .terms, .connections > li, .interactive, .sources-list > *, .credits";
let pageReveal = null;
function revealBlocks(pageEl, index) {
  pageReveal?.disconnect();
  pageReveal = revealOnScroll([...pageEl.querySelectorAll(REVEAL_TARGETS)], REVEAL_DIRECTIONS[index % REVEAL_DIRECTIONS.length]);
}

function show(direction) {
  observer?.disconnect();
  if (!finished && isInteractive(doc.pages[state.current])) delete qView[doc.pages[state.current].id];
  stage.innerHTML = finished ? renderDone() : renderPage(doc.pages[state.current], state.current);
  const el = stage.firstElementChild;
  el.classList.add("dl-page");
  if (!finished) revealBlocks(el, state.current);
  if (direction) el.classList.add(direction > 0 ? "enter-fwd" : "enter-back");
  window.scrollTo({ top: 0, behavior: "instant" });
  document.title = finished ? `Finished · ${doc.topic.title}` : `${doc.pages[state.current].title} · ${doc.topic.title}`;

  if (finished) {
    wireRating();
    wireResultCard();
    addCards(doc); // its questions come back in the daily review (review.js)
    if (!finishTracked) {
      finishTracked = true;
      const quiz = doc.pages.find((p) => p.type === "quiz");
      const qs = quiz ? quizScore(quiz) : null;
      track("read_finished", { topic: doc.topic.id, seconds: secondsSoFar(), ...(qs?.complete ? { quizScore: qs.score, quizTotal: qs.total } : {}), new: !!readResult?.isNew });
    }
    stage.querySelector("#review").addEventListener("click", () => {
      finished = false;
      go(0);
    });
  } else if (!isInteractive(doc.pages[state.current])) {
    // The page counts as read once its end marker scrolls above the Continue bar.
    observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && markBottomReached(),
      { rootMargin: `0px 0px -${Math.round(actionHeight())}px 0px` },
    );
    observer.observe(stage.querySelector(".end-marker"));
  }
  updateProgress(finished ? 1 : scrollFraction());
  updateAction();
}

function go(i) {
  if (i < 0 || i > state.furthest || i >= doc.pages.length) return;
  const dir = finished ? -1 : Math.sign(i - state.current) || 0;
  finished = false;
  state.current = i;
  save();
  show(dir);
}

continueBtn.addEventListener("click", () => {
  if (continueBtn.disabled) return;
  if (finished) {
    finishedRead(doc.topic.id); // finished and closed: its saved copy makes way for another read
    location.href = document.querySelector('a[aria-label="Close read"]').href;
    return;
  }
  if (state.current < doc.pages.length - 1) {
    go(state.current + 1);
  } else {
    readResult ??= recordRead(doc.topic.id); // before "completed" is saved, so this read counts as new
    state.completed = true;
    finished = true;
    save();
    show(1);
  }
});

backBtn.addEventListener("click", () => {
  if (finished) return go(doc.pages.length - 1);
  go(state.current - 1);
});

document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return; // keys belong to the Settings window
  if (e.target.closest("a, button") && (e.key === "Enter" || e.key === " ")) return;
  const next = stage.querySelector("[data-next]");
  if ((e.key === "ArrowRight" || e.key === "Enter") && next) { next.click(); return; }
  const optIndex = e.key.length === 1 ? "1234".indexOf(e.key) >= 0 ? "1234".indexOf(e.key) : "abcd".indexOf(e.key.toLowerCase()) : -1;
  if (optIndex >= 0) { stage.querySelector(`.qz-opt[data-opt="${optIndex}"]:not(:disabled)`)?.click(); return; }
  if (e.key === "ArrowRight" || e.key === "Enter") continueBtn.click();
  if (e.key === "ArrowLeft") backBtn.click();
});

document.addEventListener("settingschange", () => {
  if (!finished && doc) requestAnimationFrame(() => updateProgress(scrollFraction()));
});

let ticking = false;
window.addEventListener("scroll", () => {
  if (ticking || finished) return;
  ticking = true;
  requestAnimationFrame(() => {
    updateProgress(scrollFraction());
    ticking = false;
  });
}, { passive: true });

// ---------- Start ----------

try {
  ({ doc, base } = await loadContent("daily-learn"));
  await useSavedPictures(doc, base); // pictures saved for offline, where there are any
  openedRead(doc.topic.id);
  track("read_started", { topic: doc.topic.id, area: doc.topic.area });
  const library = await loadLibrary();
  areaNames = Object.fromEntries(Object.entries(library.areas).map(([id, a]) => [id, a.name]));
  published = new Set(library.entries.filter((e) => e.topicId !== doc.topic.id).map((e) => e.topicId));
  storeKey = progressKey(doc.date, doc.topic.id);
  restore();
  buildProgress();
  show(0);
} catch (err) {
  action.hidden = true;
  showError(stage, err);
}

// Leaving a finished read any other way (the close button, the back key, quitting)
// also counts as closing it.
window.addEventListener("pagehide", () => {
  if (doc && state.completed) finishedRead(doc.topic.id);
  if (doc && !finishTracked) track("read_left", { topic: doc.topic.id, seconds: secondsSoFar(), page: state.current + 1, pages: doc.pages.length });
});
