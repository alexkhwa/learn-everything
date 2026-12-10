// Behind the headline: a World Today story gets a link to a lesson that explains
// the background (an earthquake → Plate Tectonics; OPEC → the 1973 oil crisis).
//
// Only strong matches get a link; a wrong link is worse than none:
//   - a lesson's own `newsHooks` (a few words chosen when it was written, in
//     the library index): one of them in the headline or summary is enough;
//   - otherwise the topic catalogue's keywords for it, minus very common news
//     words: at least two different ones must appear.
// Each lesson is linked from one story at most (the first, strongest match).

import { loadLibrary, loadTopicsText } from "./sources.js";

// Words too common in the news to say anything on their own.
const GENERIC = new Set(["change", "legacy", "intelligence", "service", "equality", "translation", "intuition", "puzzles", "trials", "britain", "london", "paris",
  "united states", "teamwork", "wind", "ridicule", "recession", "social change", "scientific revolutions", "archaeology", "inequality", "community", "traditions",
  "turning points", "controversy", "disasters", "failure", "technology", "storytelling", "discovery", "pioneers", "firsts", "records", "adventure"]);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (phrase) => new RegExp(`(^|[^a-z0-9])${escapeRe(phrase.toLowerCase())}(s|es)?(?![a-z0-9])`, "i");
const tidy = (s) => String(s || "").toLowerCase().replace(/_/g, " ").trim();

let matchersPromise;
/** One matcher per published lesson: { topicId, title, hooks: [RegExp], keys: [RegExp] }. */
export function lessonMatchers() {
  matchersPromise ??= (async () => {
    const { entries } = await loadLibrary();
    let topics = new Map();
    try { topics = new Map(JSON.parse(await loadTopicsText()).topics.map((t) => [t.id, t])); } catch {}
    return entries.filter((e) => e.lessonPath).map((e) => ({
      topicId: e.topicId,
      title: e.title,
      hooks: (e.newsHooks || []).map(tidy).filter((p) => p.length >= 3).map(wordRe),
      keys: [...new Set((topics.get(e.topicId)?.keywords || []).map(tidy))].filter((k) => k.length >= 3 && !GENERIC.has(k)).map(wordRe),
    }));
  })();
  return matchersPromise;
}

/** How strongly a story matches a lesson (0 = not at all). */
export function score(story, m) {
  const text = `${story.headline || ""} ${story.summary || ""} ${(story.texts || []).slice(0, 2).join(" ")}`;
  const hooks = m.hooks.filter((re) => re.test(text)).length;
  if (hooks) return 10 + hooks;
  const keys = m.keys.filter((re) => re.test(text)).length;
  return keys >= 2 ? keys : 0;
}

/**
 * For a briefing's sections ({ id: [story, …] }) in display order, a Map from
 * story to the lesson it should link to ({ topicId, title }).
 */
export function linkStories(sections, order, matchers) {
  const links = new Map();
  const used = new Set();
  for (const id of order) {
    for (const story of sections[id] || []) {
      if (links.has(story)) continue;
      let best = null, bestScore = 0;
      for (const m of matchers) {
        if (used.has(m.topicId)) continue;
        const s = score(story, m);
        if (s > bestScore) { best = m; bestScore = s; }
      }
      if (best) { links.set(story, { topicId: best.topicId, title: best.title }); used.add(best.topicId); }
    }
  }
  return links;
}
