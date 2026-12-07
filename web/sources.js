// Where content comes from, and keeping it on the device.
//
// A content source is a folder on the web with a manifest.json at its root
// (schemas/manifest.schema.json). The manifest says which lesson and World
// Today belong to each day, and points to two shared files:
//   - the topic catalogue (topics.json), refreshed only when its version rises
//   - the lesson library index (lessons/index.json): every published lesson's
//     bite, tags and revision, refreshed when its version rises
// Lessons belong to topics, not dates: lessons/<topic>/lesson.json is published
// once and is the same for everyone.
//
// The app is local-first: it always shows what it already has on the device at
// once, then checks the source in the background and updates what changed.
//   1. saved copy (the device)      -> shown immediately
//   2. the source (the network)     -> checked in the background
//   3. the built-in starter content -> only if nothing was ever downloaded
// Nothing waits for the network except the very first launch, and then only
// for a few seconds.

import { readStore, writeStore, removeStore, jsonGet, jsonSet } from "./store.js";
import { readDate } from "./daily-clock.js";

const SHARED_SOURCE = {
  id: "shared",
  name: "Shared daily edition",
  url: "https://raw.githubusercontent.com/alexkhwa/learn-everything-content-public/main/",
};

const KEEP_DAYS = 14;          // saved World Today days kept on the device
const FRESH_MS = 10 * 60 * 1000; // a manifest checked this recently isn't re-checked
const FIRST_WAIT_MS = 1500; // first launch: how long to wait for the network before showing the built-in content
const BACKGROUND_TIMEOUT_MS = 4000;

/** The source in use. For testing, localStorage "le:source-url" overrides it. */
function activeSource() {
  try {
    const url = localStorage.getItem("le:source-url");
    if (url) return { id: "custom", name: "Custom source", url: new URL(url, location.href).href };
  } catch {}
  return SHARED_SOURCE;
}

const dispatch = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));

// ---------- Device storage (app data folder in the desktop app) ----------

const readJson = async (key) => {
  try { return JSON.parse((await readStore(key)) || "null"); } catch { return null; }
};

/** Remember which World Today days are saved, and drop the oldest beyond KEEP_DAYS. */
async function rememberDay(date) {
  const days = [...new Set([...((await readJson("saved-days.json")) || []), date])].sort();
  for (const old of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) await removeStore(`day-${old}-world-today.json`);
  await writeStore("saved-days.json", JSON.stringify(days.slice(-KEEP_DAYS)));
}

// ---------- Network ----------

async function fetchText(url, timeoutMs = BACKGROUND_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Built-in starter content ----------
// content/ in the app mirrors the layout of the content repository: a manifest,
// the topic catalogue, the lesson library and one starter lesson.

const BUNDLED_SOURCE = { id: "bundled", name: "Built-in example", get url() { return new URL("content/", location.href).href; } };

let bundledPromise;
function bundled() {
  bundledPromise ??= fetchText(new URL("manifest.json", BUNDLED_SOURCE.url).href, 10000).then((t) => ({
    manifest: JSON.parse(t), base: BUNDLED_SOURCE.url, source: BUNDLED_SOURCE, origin: "bundled", fetchedAt: null,
  }));
  return bundledPromise;
}

// ---------- Manifest ----------

const sync = { refresh: "idle" }; // idle | pending | ok | failed
function setRefresh(state) {
  sync.refresh = state;
  dispatch("le:contentstatus");
}

function parseManifest(text) {
  const m = JSON.parse(text);
  if (m.kind !== "manifest" || !Array.isArray(m.days) || !m.days.length) throw new Error("not a manifest");
  return m;
}

const describe = (source, manifest, origin, fetchedAt) => ({ manifest, base: source.url, source, origin, fetchedAt });

async function downloadManifest(source, timeoutMs) {
  const manifest = parseManifest(await fetchText(new URL("manifest.json", source.url).href, timeoutMs));
  const fetchedAt = new Date().toISOString();
  await writeStore("manifest.json", JSON.stringify({ sourceUrl: source.url, fetchedAt, manifest }));
  return describe(source, manifest, "network", fetchedAt);
}

let manifestPromise;

/**
 * The manifest to use, with where it came from: origin "saved" (a copy on the
 * device), "network" (just downloaded) or "bundled" (built-in starter content).
 * Returns at once when a saved copy exists; any refresh happens in the background.
 */
function getManifest() {
  manifestPromise ??= (async () => {
    const source = activeSource();
    const saved = await readJson("manifest.json");
    if (saved && saved.sourceUrl === source.url) {
      try {
        const info = describe(source, parseManifest(JSON.stringify(saved.manifest)), "saved", saved.fetchedAt);
        const age = Date.now() - Date.parse(saved.fetchedAt);
        if (age < FRESH_MS) {
          sync.refresh = "ok";
          syncShared(info);
        } else {
          refreshInBackground(source);
        }
        return info;
      } catch {}
    }
    // Nothing saved yet (the first launch): give the network a moment (the
    // loading screen is on for that long anyway), then carry on with the
    // built-in content and swap in the download if it arrives later.
    setRefresh("pending");
    const download = downloadManifest(source, BACKGROUND_TIMEOUT_MS);
    const late = Symbol("late");
    try {
      const info = await Promise.race([download, new Promise((r) => setTimeout(r, FIRST_WAIT_MS, late))]);
      if (info !== late) {
        setRefresh("ok");
        syncShared(info);
        return info;
      }
      download.then((info) => {
        manifestPromise = Promise.resolve(info);
        setRefresh("ok");
        dispatch("le:contentupdated", { what: "manifest" });
        syncShared(info);
      }).catch((err) => { console.warn("Couldn't download content:", err.message); setRefresh("failed"); });
      return bundled();
    } catch (err) {
      console.warn("Using the built-in starter content:", err.message);
      setRefresh("failed");
      return bundled();
    }
    })();
  return manifestPromise;
}

async function refreshInBackground(source) {
  setRefresh("pending");
  try {
    const info = await downloadManifest(source, BACKGROUND_TIMEOUT_MS);
    const before = JSON.stringify((await manifestPromise)?.manifest);
    setRefresh("ok");
    if (JSON.stringify(info.manifest) !== before) {
      manifestPromise = Promise.resolve(info);
      dispatch("le:contentupdated", { what: "manifest" });
    }
    syncShared(info);
  } catch (err) {
    console.warn("Couldn't check for new content:", err.message);
    setRefresh("failed");
  }
}

// ---------- Shared data: topic catalogue and lesson library ----------
// Each is saved on the device with the version it was downloaded at, and
// downloaded again only when the manifest advertises a higher version.

const versionKey = (name) => `${name}-version.json`;

async function savedVersion(name, source) {
  const v = await readJson(versionKey(name));
  return v && v.sourceUrl === source.url && Number.isFinite(v.version) ? v.version : 0;
}

async function syncOne(name, path, version, source) {
  if (!path) return;
  const have = await savedVersion(name, source);
  if (have && (version == null || have >= version)) return;
  try {
    const text = await fetchText(new URL(path, source.url).href, BACKGROUND_TIMEOUT_MS);
    JSON.parse(text);
    await writeStore(`${name}.json`, text);
    await writeStore(versionKey(name), JSON.stringify({ sourceUrl: source.url, version: version ?? 1 }));
    dispatch("le:contentupdated", { what: name });
  } catch (err) {
    console.warn(`Couldn't update the ${name}:`, err.message);
  }
}

function syncShared(info) {
  if (info.origin === "bundled") return;
  const m = info.manifest;
  syncOne("topics", m.topics, m.topicsVersion, info.source);
  syncOne("library", m.library ?? m.bites, m.libraryVersion, info.source);
}

/** The newer of the saved copy and the built-in copy of a shared file. */
async function loadShared(name, bundledPath, bundledVersion, info) {
  const source = info.source;
  const have = await savedVersion(name, source);
  const bVersion = bundledVersion ?? 0;
  if (have > 0 && have >= bVersion) {
    const text = await readStore(`${name}.json`);
    if (text) return text;
  }
  return fetchText(new URL(bundledPath, BUNDLED_SOURCE.url).href, 10000);
}

/** The topic catalogue as text: the saved copy or the built-in one. Never waits for the network. */
export async function loadTopicsText() {
  const info = await getManifest();
  const b = (await bundled()).manifest;
  return loadShared("topics", b.topics || "topics.json", b.topicsVersion, info);
}

/** The lesson library: { entries, areas }. Never waits for the network. */
export async function loadLibrary() {
  try {
    const info = await getManifest();
    const b = (await bundled()).manifest;
    const doc = JSON.parse(await loadShared("library", b.library || b.bites, b.libraryVersion, info));
    const entries = (Array.isArray(doc.lessons) ? doc.lessons : []).filter((e) => e && e.topicId && e.title && e.text && Array.isArray(e.tags));
    return { entries, areas: doc.areas || {} };
  } catch {
    return { entries: [], areas: {} };
  }
}

// ---------- Lessons and World Today ----------

/**
 * A quick check that a file has the parts the pages rely on, so a broken file
 * (valid JSON, wrong shape) is treated like a failed download: it is never
 * saved, and the saved copy or built-in content is used instead.
 * Full validation is tools/validate.mjs; this only guards against crashes.
 */
function questionOk(q) {
  return !!q && typeof q.prompt === "string" && Array.isArray(q.options) && q.options.length >= 2 &&
    Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < q.options.length && typeof q.explanation === "string";
}

function isUsable(kind, doc) {
  if (!doc || doc.kind !== kind || !Array.isArray(doc.sources)) return false;
  const blocksOk = (blocks) => Array.isArray(blocks) && blocks.every((b) => b && typeof b.type === "string");
  if (kind === "world-today") {
    return Array.isArray(doc.sections) && doc.sections.length > 0 &&
      doc.sections.every((s) => s && s.id && s.title && s.headline && blocksOk(s.blocks) && Array.isArray(s.sourceIds));
  }
  if (kind === "daily-learn") {
    const p = doc.pages;
    return !!(doc.topic && doc.topic.id && doc.topic.title) && Array.isArray(p) && p.length >= 4 &&
      p.every((page) => page && page.id && page.type && page.title) &&
      p.filter((page) => page.type === "intro" || page.type === "lesson").every((page) => blocksOk(page.blocks)) &&
      p.filter((page) => page.type === "summary").every((page) => Array.isArray(page.keyPoints)) &&
      p.filter((page) => page.type === "check").every((page) => questionOk(page.question)) &&
      p.filter((page) => page.type === "quiz").every((page) => Array.isArray(page.questions) && page.questions.length > 0 && page.questions.every(questionOk)) &&
      p.filter((page) => page.type === "connections").every((page) => Array.isArray(page.items) && page.items.every((c) => c && c.area && c.title && c.why));
  }
  return false;
}

const folderOf = (url) => new URL(".", url);

/**
 * Load a lesson by its file. `ref` is { topicId, path, revision? } with path
 * relative to the source. Order: the saved copy (if its revision is current),
 * then the source, then an older saved copy, then the built-in lesson.
 * Returns { doc, base, date, origin }; base is the folder image paths use.
 */
async function loadLessonFile(ref, info) {
  const key = `lesson-${ref.topicId}.json`;
  let saved = null;
  try { saved = JSON.parse((await readStore(key)) || "null"); } catch {}
  if (!isUsable("daily-learn", saved)) saved = null;
  const url = new URL(ref.path, info.base);
  const result = (doc, origin, u = url) => ({ doc, base: folderOf(u), date: doc.date, origin });

  if (saved && (ref.revision == null || (saved.revision ?? 1) === ref.revision)) return result(saved, "saved");
  if (info.origin !== "bundled") {
    try {
      const doc = JSON.parse(await fetchText(url.href, BACKGROUND_TIMEOUT_MS));
      if (!isUsable("daily-learn", doc)) throw new Error("the file is incomplete");
      await writeStore(key, JSON.stringify(doc));
      return result(doc, "network");
    } catch (err) {
      console.warn(`Couldn't download the ${ref.topicId} lesson:`, err.message);
    }
  }
  if (saved) return result(saved, "saved");
  // Built-in starter lesson, if it is this one.
  const b = await bundled();
  const entry = b.manifest.days.find((d) => d.topicId === ref.topicId && d.dailyLearn);
  if (entry) {
    const u = new URL(entry.dailyLearn, b.base);
    return result(JSON.parse(await fetchText(u.href, 10000)), "bundled", u);
  }
  throw new Error("This lesson isn't available yet.");
}

/** Load one lesson by topic id (from the library). */
export async function loadLessonByTopic(topicId) {
  const info = await getManifest();
  const { entries } = await loadLibrary();
  const e = entries.find((x) => x.topicId === topicId);
  if (e?.lessonPath) return loadLessonFile({ topicId, path: e.lessonPath, revision: e.revision }, info);
  // Not in the library: maybe it's a scheduled day we know about.
  const day = info.manifest.days.find((d) => d.topicId === topicId && d.dailyLearn);
  if (day) return loadLessonFile({ topicId, path: day.dailyLearn }, info);
  throw new Error("This lesson isn't available yet.");
}

// ---------- The daily schedule ----------
// Each day has one daily read; a new day's read appears at 00:05 Paris time
// (daily-clock.js). A day the manifest schedules gets that read.
// The built-in schedule fills dates the downloaded one doesn't cover (so an
// app with newer starter reads isn't held back by an older published
// schedule). A day nothing schedules -- a gap, or after the schedule runs
// out -- gets a read from the library the reader hasn't finished, chosen once
// and remembered for that date (browser storage `le:daily-picks`), so it stays
// the same all day and a new one comes the next day.

const PICKS_KEY = "le:daily-picks";
const KEEP_PICKS = 60; // dates of chosen reads remembered

const isoDate = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
const byDate = (a, b) => a.date.localeCompare(b.date);

/** Scheduled daily reads, soonest first: { date, topicId, path, from } (from: the manifest info its path is relative to). */
async function scheduledReads(info) {
  const own = info.manifest.days.filter((d) => d.dailyLearn && d.topicId).map((d) => ({ date: d.date, topicId: d.topicId, path: d.dailyLearn, from: info }));
  if (info.origin === "bundled") return own.sort(byDate);
  const b = await bundled().catch(() => null);
  if (!b) return own.sort(byDate);
  const dates = new Set(own.map((d) => d.date));
  const topics = new Set(own.map((d) => d.topicId));
  const fill = b.manifest.days.filter((d) => d.dailyLearn && d.topicId && !dates.has(d.date) && !topics.has(d.topicId))
    .map((d) => ({ date: d.date, topicId: d.topicId, path: d.dailyLearn, from: b }));
  return [...own, ...fill].sort(byDate);
}

// A small, stable number from a string (picks vary by date but repeat for the same date).
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/**
 * Choose the read for a date nothing schedules: a library read that isn't
 * finished, isn't coming up on a later scheduled day and wasn't picked
 * recently, preferring a different area from the day before. When every read
 * is finished, the one picked longest ago comes round again.
 */
function chooseRead(date, lib, ahead, picks) {
  const finished = new Set(jsonGet("le:profile")?.read ?? []);
  const pickedOn = new Map(Object.entries(picks).filter(([d]) => d !== date).map(([d, t]) => [t, d]));
  const notAhead = lib.filter((e) => !ahead.has(e.topicId));
  const pool = notAhead.length ? notAhead : lib;
  let candidates = pool.filter((e) => !finished.has(e.topicId) && !pickedOn.has(e.topicId));
  if (!candidates.length) candidates = pool.filter((e) => !finished.has(e.topicId));
  if (!candidates.length) {
    // Everything is finished: the reads picked longest ago (or never) come round first.
    const when = (e) => pickedOn.get(e.topicId) ?? "";
    const oldest = pool.map(when).sort()[0];
    candidates = pool.filter((e) => when(e) === oldest);
  }
  const yesterday = lib.find((e) => e.topicId === picks[isoDate(new Date(new Date(`${date}T12:00:00`).getTime() - 86400000))]);
  const varied = candidates.filter((e) => !yesterday || e.area !== yesterday.area);
  const list = varied.length ? varied : candidates;
  return list[hash(date) % list.length];
}

/** The read for a date (today by default): { date, topicId, path, from, revision?, today }. */
async function dailyRead(info, date = readDate()) {
  const days = await scheduledReads(info);
  const exact = days.find((d) => d.date === date);
  if (exact) return { ...exact, today: true };
  const lib = (await loadLibrary()).entries.filter((e) => e.lessonPath);
  if (lib.length) {
    const picks = jsonGet(PICKS_KEY, {}) || {};
    let e = lib.find((x) => x.topicId === picks[date]);
    if (!e) {
      const ahead = new Set(days.filter((d) => d.date > date).map((d) => d.topicId));
      e = chooseRead(date, lib, ahead, picks);
      picks[date] = e.topicId;
      jsonSet(PICKS_KEY, Object.fromEntries(Object.entries(picks).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEEP_PICKS)));
    }
    return { date, topicId: e.topicId, path: e.lessonPath, revision: e.revision, from: info, today: true, chosen: true };
  }
  // No library: the newest scheduled read before this date, or the first.
  const before = [...days].reverse().find((d) => d.date <= date) || days[0];
  return before ? { ...before, today: true } : null;
}

/** Topic ids of the daily reads for today and the next scheduled days (soonest first). */
export async function upcomingDailyTopics(n = 3) {
  const info = await getManifest();
  const today = readDate();
  const current = await dailyRead(info, today);
  const ahead = (await scheduledReads(info)).filter((d) => d.date > today && d.topicId !== current?.topicId);
  return [...(current ? [current] : []), ...ahead].slice(0, n).map((d) => ({ topicId: d.topicId, date: d.date, today: d === current }));
}

/** Forget the saved copy of a read's text (it downloads again if opened). */
export const removeSavedLesson = (topicId) => removeStore(`lesson-${topicId}.json`);

const FIELD = { "world-today": "worldToday", "daily-learn": "dailyLearn" };

/**
 * Load one day's file. kind is "world-today" or "daily-learn"; date is
 * optional (the newest day by default). Returns { doc, base, date, origin }.
 */
export async function loadDay(kind, date = null) {
  const info = await getManifest();
  const days = info.manifest.days;
  const todayISO = isoDate();

  if (kind === "daily-learn") {
    // Today's read (or the one for the date asked for); see "The daily schedule".
    const day = date || readDate();
    const read = await dailyRead(info, day);
    if (!read) throw new Error(`No daily-learn content for ${day}`);
    const lib = (await loadLibrary()).entries.find((e) => e.topicId === read.topicId);
    const r = await loadLessonFile({ topicId: read.topicId, path: read.path, revision: read.revision ?? lib?.revision }, read.from);
    return { ...r, date: read.date };
  }

  // No date asked for: today's entry, or the newest one up to today (so a
  // schedule that runs ahead, like the demo's, shows one day at a time).
  const upTo = (iso) => [...days].reverse().find((d) => d.date <= iso);
  let entry = days.find((d) => d.date === date) || (upTo(date || todayISO) || days[0]);
  // A day may have a lesson but no World Today (or the other way round):
  // show the most recent day that has this kind of content.
  if (!entry[FIELD[kind]]) entry = [...days].reverse().find((d) => d[FIELD[kind]]) || entry;
  const path = entry[FIELD[kind]];
  if (!path) throw new Error(`No ${kind} content for ${entry.date}`);

  // World Today for a date never changes, so a saved copy is final.
  const key = `day-${entry.date}-world-today.json`;
  const url = new URL(path, info.base);
  const result = (doc, origin, u = url) => ({ doc, base: folderOf(u), date: entry.date, origin });
  let saved = await readJson(key);
  if (isUsable(kind, saved)) return result(saved, "saved");
  if (info.origin !== "bundled") {
    try {
      const doc = JSON.parse(await fetchText(url.href, BACKGROUND_TIMEOUT_MS));
      if (!isUsable(kind, doc)) throw new Error("the file is incomplete");
      await writeStore(key, JSON.stringify(doc));
      await rememberDay(entry.date);
      return result(doc, "network");
    } catch (err) {
      console.warn(`Couldn't download World Today for ${entry.date}:`, err.message);
    }
  }
  const b = await bundled();
  const bEntry = [...b.manifest.days].reverse().find((d) => d.worldToday);
  if (bEntry) {
    const u = new URL(bEntry.worldToday, b.base);
    return result(JSON.parse(await fetchText(u.href, 10000)), "bundled", u);
  }
  throw new Error(`No ${kind} content available`);
}

// ---------- Status for the UI ----------

/** A short description of where the content on screen came from. */
export async function contentStatus() {
  const info = await getManifest();
  if (info.origin === "bundled") return { origin: "bundled", text: "Showing the built-in example day. Daily content will appear here once it can be downloaded." };
  const when = info.fetchedAt ? new Date(info.fetchedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  if (sync.refresh === "failed") return { origin: "saved", text: `Offline: showing your saved copy (last updated ${when}).` };
  if (sync.refresh === "pending") return { origin: "saved", text: `${info.source.name} · checking for updates…` };
  return { origin: "network", text: `${info.source.name} · updated ${when}` };
}
