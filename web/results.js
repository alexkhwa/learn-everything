// Quiz results, kept on this device only.
//
// Just the latest score for each lesson (a few bytes each, at most 500
// lessons), so later features can show progress. Nothing is sent anywhere.
// Stored with the app's other saved files (see storeRead in sources.js).

import { storeRead, storeWrite } from "./sources.js";

const KEY = "quiz-results.json";
const MAX_RESULTS = 500;

/** { [topicId]: { score, total, at } } */
export async function loadQuizResults() {
  try {
    const doc = JSON.parse((await storeRead(KEY)) || "null");
    if (doc?.kind === "quiz-results" && doc.results && typeof doc.results === "object") return doc.results;
  } catch {}
  return {};
}

export async function getQuizResult(topicId) {
  return (await loadQuizResults())[topicId] ?? null;
}

/** Remember the latest score for a lesson. */
export async function saveQuizResult(topicId, score, total) {
  const results = await loadQuizResults();
  results[topicId] = { score, total, at: new Date().toISOString() };
  // Keep it small: drop the oldest results beyond the limit.
  const keep = Object.entries(results).sort((a, b) => b[1].at.localeCompare(a[1].at)).slice(0, MAX_RESULTS);
  await storeWrite(KEY, JSON.stringify({ schemaVersion: 1, kind: "quiz-results", results: Object.fromEntries(keep) }));
}
