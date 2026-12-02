// Lesson ratings (thumbs up / down) and the interests profile built from them.
//
// Storage: in the desktop app, ratings.json in the app's data folder (via the
// read_ratings / write_ratings commands in src-tauri/src/lib.rs). In the
// browser preview, browser storage. The format is in schemas/ratings.schema.json.
//
// The list of ratings is the source of truth. The profile (likes and dislikes
// per tag, area, era, region and level) is recalculated from it on every save,
// using each topic's current tags from the topic catalogue, so it stays right
// if tags change. Each rating also keeps a snapshot of the topic's labels, used
// if the topic is ever removed from the catalogue.

import { loadTopicsText } from "./sources.js";

const STORAGE_KEY = "le:ratings";
const invoke = () => window.__TAURI__?.core?.invoke;

// ---------- Storage ----------

async function readRaw() {
  const inv = invoke();
  if (inv) return inv("read_ratings");
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

async function writeRaw(text) {
  const inv = invoke();
  if (inv) return inv("write_ratings", { contents: text });
  try { localStorage.setItem(STORAGE_KEY, text); } catch {}
}

/** Where ratings are saved, for showing in Settings. */
export async function ratingsLocation() {
  const inv = invoke();
  if (!inv) return "this browser's storage";
  try { return await inv("ratings_file_path"); } catch { return "the app's data folder"; }
}

function emptyFile() {
  return { schemaVersion: 1, kind: "ratings", updatedAt: null, ratings: [], profile: null };
}

export async function loadRatings() {
  let doc;
  try { doc = JSON.parse((await readRaw()) || "null"); } catch { doc = null; }
  if (!doc || doc.kind !== "ratings" || !Array.isArray(doc.ratings)) return emptyFile();
  doc.ratings = doc.ratings.filter((r) => r && typeof r.topicId === "string" && (r.rating === "up" || r.rating === "down"));
  return doc;
}

// ---------- Topic catalogue ----------

let cataloguePromise;
/** Map of topic id -> topic, from the content source's catalogue (loaded once). */
export function loadCatalogue() {
  cataloguePromise ??= loadTopicsText()
    .then((text) => JSON.parse(text))
    .then((d) => ({ topics: new Map(d.topics.map((t) => [t.id, t])), areas: d.areas || {} }))
    .catch(() => ({ topics: new Map(), areas: {} }));
  return cataloguePromise;
}

// ---------- Profile ----------

// Score from -1 (disliked) to +1 (liked). The +2 keeps a single rating from
// counting as a strong opinion: one like scores 0.33, five likes 0.71.
const score = (up, down) => Math.round(((up - down) / (up + down + 2)) * 100) / 100;

export function buildProfile(ratings, topics) {
  const groups = { tags: {}, areas: {}, eras: {}, regions: {}, levels: {} };
  const bump = (group, key, rating) => {
    if (!key) return;
    const e = (groups[group][key] ??= { up: 0, down: 0, score: 0 });
    e[rating] += 1;
    e.score = score(e.up, e.down);
  };
  for (const r of ratings) {
    const t = topics.get(r.topicId) || r; // fall back to the saved snapshot
    for (const tag of t.tags || []) bump("tags", tag, r.rating);
    bump("areas", t.area, r.rating);
    bump("eras", t.era, r.rating);
    bump("regions", t.region, r.rating);
    bump("levels", t.level, r.rating);
  }
  const up = ratings.filter((r) => r.rating === "up").length;
  return { ratingCount: ratings.length, up, down: ratings.length - up, ...groups };
}

// ---------- Public API ----------

export async function getRating(topicId) {
  const doc = await loadRatings();
  return doc.ratings.find((r) => r.topicId === topicId)?.rating ?? null;
}

/** Rate a topic "up" or "down", or pass null to remove the rating. */
export async function rateTopic(topicId, rating, via = "lesson") {
  const [doc, cat] = await Promise.all([loadRatings(), loadCatalogue()]);
  doc.ratings = doc.ratings.filter((r) => r.topicId !== topicId);
  if (rating === "up" || rating === "down") {
    const t = cat.topics.get(topicId) || {};
    doc.ratings.push({
      topicId,
      rating,
      via,
      ratedAt: new Date().toISOString(),
      area: t.area ?? null,
      level: t.level ?? null,
      era: t.era ?? null,
      region: t.region ?? null,
      tags: t.tags ?? [],
    });
  }
  return save(doc, cat);
}

export async function clearRatings() {
  return save(emptyFile(), await loadCatalogue());
}

async function save(doc, cat) {
  doc.updatedAt = new Date().toISOString();
  doc.profile = buildProfile(doc.ratings, cat.topics);
  await writeRaw(JSON.stringify(doc, null, 2));
  document.dispatchEvent(new CustomEvent("ratingschange", { detail: doc }));
  return doc;
}

/**
 * The current interests profile. It is saved with the ratings, so this is
 * quick and doesn't touch the topic catalogue; it is only rebuilt (from the
 * catalogue) if the saved one is missing.
 */
export async function currentProfile() {
  const doc = await loadRatings();
  if (doc.profile) return { profile: doc.profile, areas: null };
  if (!doc.ratings.length) return { profile: buildProfile([], new Map()), areas: null };
  const cat = await loadCatalogue();
  return { profile: buildProfile(doc.ratings, cat.topics), areas: cat.areas };
}

/** Top liked and disliked entries of one profile group, for display. */
export function topEntries(group, n = 6) {
  const entries = Object.entries(group || {});
  const liked = entries.filter(([, e]) => e.score > 0).sort((a, b) => b[1].score - a[1].score || b[1].up - a[1].up).slice(0, n);
  const disliked = entries.filter(([, e]) => e.score < 0).sort((a, b) => a[1].score - b[1].score || b[1].down - a[1].down).slice(0, n);
  return { liked, disliked };
}

export const prettyTag = (tag) => tag.replace(/_/g, " ");
