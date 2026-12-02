// Quiz results, kept on this device only.
//
// Just the latest score for each lesson (a few bytes each, at most 500
// lessons), so later features can show progress. Nothing is sent anywhere.
// Stored with the app's other saved files (see store.js).

import { readStore, writeStore } from "./store.js";

const KEY = "quiz-results.json";
const MAX_RESULTS = 500;

/** { [topicId]: { score, total, at } } */
async function loadQuizResults() {
  try {
    const doc = JSON.parse((await readStore(KEY)) || "null");
    if (doc?.kind === "quiz-results" && doc.results && typeof doc.results === "object") return doc.results;
  } catch {}
  return {};
}

/** Remember the latest score for a lesson. */
export async function saveQuizResult(topicId, score, total) {
  const results = await loadQuizResults();
  results[topicId] = { score, total, at: new Date().toISOString() };
  // Keep it small: drop the oldest results beyond the limit.
  const keep = Object.entries(results).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, MAX_RESULTS);
  await writeStore(KEY, JSON.stringify({ schemaVersion: 1, kind: "quiz-results", results: Object.fromEntries(keep) }));
}
