// Reads saved for offline: a rolling set of reads kept on the device, text and
// pictures, so a read always opens instantly, with or without a connection.
//
//   - The app keeps up to TARGET reads ready: first the daily reads (today and
//     the next scheduled days), then reads the reader saved with the download
//     button, then the best Explore picks. All within the storage limit set in
//     Settings (default 100 MB). When the limit is lowered, daily reads are kept
//     first and the others fit in after.
//   - A read that is finished (the last page reached, then closed) is removed
//     and another downloaded in its place. Its streak, count, rating and quiz
//     score stay in the profile, and it can be downloaded again to re-read.
//   - A read opened but not opened again for UNFINISHED_DAYS is removed, and
//     the place in it forgotten (never today's read or a read saved by hand); it
//     isn't saved again automatically for SKIP_DAYS.
//   - Pictures are downloaded once, resized, and kept in the app's own storage
//     (the data folder in the desktop and mobile apps); the page shows them from
//     there. Nothing is added to the content repository.
// The index of saved reads lives in browser storage ("le:offline"); the files
// in store.js.

import { loadLessonByTopic, loadLibrary, upcomingDailyTopics, removeSavedLesson } from "./sources.js";
import { readStore, writeStore, removeStore, jsonGet, jsonSet } from "./store.js";
import { completedTopicIds, progressKey } from "./progress.js";

export const TARGET = 10;                 // reads kept ready, besides those saved by hand
export const UNFINISHED_DAYS = 3;
export const CAPACITY = { min: 20, max: 500, step: 10, default: 100 }; // MB
const DAILY_AHEAD = 3;                    // today and the next two scheduled days
const INDEX = "le:offline";
const PENDING = "le:offline-finished";    // reads finished and closed, removed on the next tidy-up
const SKIP = "le:offline-skip";           // reads cleared as forgotten: not saved again for SKIP_DAYS
const SKIP_DAYS = 7;
const IMAGE_MAX_WIDTH = 900;
const PICTURE_GAP_MS = 400;               // a pause between picture downloads, to be gentle on Wikimedia
const BACKOFF_MS = 15 * 60 * 1000;        // if a picture server says "too many requests", wait this long
let backoffUntil = 0;
const DAY = 86400000;

// ---------- The index ----------

/** { capacityMB, reads: { topicId: { bytes, images: [key], savedAt, lastOpened, pinned, builtIn } } } */
export function offlineIndex() {
  const ix = jsonGet(INDEX, {});
  return { capacityMB: Number(ix.capacityMB) || CAPACITY.default, reads: ix.reads && typeof ix.reads === "object" ? ix.reads : {} };
}
const saveIndex = (ix) => { jsonSet(INDEX, ix); window.dispatchEvent(new CustomEvent("le:offlinechange")); };
export const usedBytes = (ix = offlineIndex()) => Object.values(ix.reads).reduce((n, r) => n + (r.bytes || 0), 0);

export function setCapacity(mb) {
  const ix = offlineIndex();
  ix.capacityMB = Math.min(CAPACITY.max, Math.max(CAPACITY.min, Math.round(mb / CAPACITY.step) * CAPACITY.step));
  saveIndex(ix);
  return tidy();
}

// ---------- Pictures ----------

const hash = (s) => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
const imageKey = (absUrl) => `img-${hash(absUrl)}.txt`;

/** Download a picture, shrink it to at most IMAGE_MAX_WIDTH wide, and keep it as a data URL. Returns its size. */
async function savePicture(absUrl) {
  const key = imageKey(absUrl);
  const existing = await readStore(key);
  if (existing) return { key, bytes: existing.length };
  if (Date.now() < backoffUntil) throw new Error("waiting before downloading more pictures");
  const res = await fetch(absUrl, { mode: "cors", cache: "force-cache" });
  if (res.status === 429) backoffUntil = Date.now() + BACKOFF_MS; // asked to slow down: try again later
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  let dataUrl;
  try {
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, IMAGE_MAX_WIDTH / bmp.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    dataUrl = canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    dataUrl = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  }
  await writeStore(key, dataUrl);
  if (!(await readStore(key))) throw new Error("no room to save the picture");
  return { key, bytes: dataUrl.length };
}

/** Point a read's pictures at the saved copies, where there are any (call before showing it). */
export async function useSavedPictures(doc, base) {
  for (const page of doc.pages || []) {
    for (const b of page.blocks || []) {
      if (b.type !== "image" || !b.url) continue;
      let abs;
      try { abs = new URL(b.url, base).href; } catch { continue; }
      const saved = await readStore(imageKey(abs));
      if (saved) b.url = saved;
    }
  }
  return doc;
}

// ---------- Saving and removing a read ----------

const remotePictures = (doc, base, origin) => (doc.pages || []).flatMap((p) => p.blocks || [])
  .filter((b) => b.type === "image" && b.url)
  .map((b) => { try { return new URL(b.url, base); } catch { return null; } })
  .filter((u) => u && /^https?:$/.test(u.protocol) && !(origin === "bundled" && u.origin === location.origin))
  .map((u) => u.href);

const saving = new Map();

/** Make sure a read is saved (text and pictures). `pinned`: saved by hand with the download button. */
export function saveRead(topicId, { pinned = false } = {}) {
  if (saving.has(topicId)) return saving.get(topicId);
  const job = (async () => {
    const { doc, base, origin } = await loadLessonByTopic(topicId); // downloads and saves the text if needed
    let bytes = JSON.stringify(doc).length;
    const images = [];
    for (const url of remotePictures(doc, base, origin)) {
      try { const p = await savePicture(url); images.push(p.key); bytes += p.bytes; } catch (err) { console.warn(`Couldn't save a picture for ${topicId}:`, err.message); }
      await new Promise((ok) => setTimeout(ok, PICTURE_GAP_MS));
    }
    const ix = offlineIndex();
    const old = ix.reads[topicId] || {};
    ix.reads[topicId] = { bytes, images, savedAt: old.savedAt || Date.now(), lastOpened: old.lastOpened || null, pinned: pinned || !!old.pinned, builtIn: origin === "bundled" };
    saveIndex(ix);
    return ix.reads[topicId];
  })().finally(() => saving.delete(topicId));
  saving.set(topicId, job);
  return job;
}

export async function removeRead(topicId, { forgetPlace = false } = {}) {
  const ix = offlineIndex();
  const r = ix.reads[topicId];
  if (r) {
    for (const key of r.images || []) {
      if (!Object.entries(ix.reads).some(([id, o]) => id !== topicId && o.images?.includes(key))) await removeStore(key);
    }
    if (!r.builtIn) await removeSavedLesson(topicId);
    delete ix.reads[topicId];
    saveIndex(ix);
  }
  if (forgetPlace) try { for (const k of Object.keys(localStorage)) if (k.startsWith("le:learn:") && k.endsWith(`:${topicId}`)) localStorage.removeItem(k); } catch {}
}

/** The download button: save a read for offline, or (if it is saved by hand) remove it. */
export async function togglePinned(topicId) {
  const r = offlineIndex().reads[topicId];
  if (r?.pinned) { await removeRead(topicId); return false; }
  await saveRead(topicId, { pinned: true });
  return true;
}

export const isSaved = (topicId) => !!offlineIndex().reads[topicId];

// ---------- Opening and finishing ----------

/** A read was opened (keeps it from being cleared as forgotten). */
export function openedRead(topicId) {
  const ix = offlineIndex();
  if (ix.reads[topicId]) { ix.reads[topicId].lastOpened = Date.now(); saveIndex(ix); }
}

/** A finished read was closed: remove it on the next tidy-up (done this way so it works as the page closes). */
export function finishedRead(topicId) {
  const list = jsonGet(PENDING, []);
  if (!list.includes(topicId)) jsonSet(PENDING, [...list, topicId]);
}

// ---------- Keeping the set topped up ----------

let tidying = null;

/**
 * Remove finished and forgotten reads, top the set back up, and keep within
 * the storage limit. Runs quietly in the background; safe to call often.
 */
export function tidy() {
  tidying ??= (async () => {
    // 1. Finished and closed.
    for (const id of jsonGet(PENDING, [])) await removeRead(id);
    jsonSet(PENDING, []);

    const daily = await upcomingDailyTopics(DAILY_AHEAD).catch(() => []);
    const todayId = daily.find((d) => d.today)?.topicId;
    const done = completedTopicIds();

    // 2. Opened but not finished, and not opened again for a while.
    for (const [id, r] of Object.entries(offlineIndex().reads)) {
      if (r.pinned || id === todayId || done.has(id)) continue;
      if (r.lastOpened && Date.now() - r.lastOpened > UNFINISHED_DAYS * DAY) {
        await removeRead(id, { forgetPlace: true });
        jsonSet(SKIP, { ...jsonGet(SKIP, {}), [id]: Date.now() + SKIP_DAYS * DAY }); // don't fetch it straight back
      }
    }
    const skip = Object.fromEntries(Object.entries(jsonGet(SKIP, {})).filter(([, until]) => until > Date.now()));
    jsonSet(SKIP, skip);

    // 3. Top up: daily reads first, then the best Explore picks.
    const wanted = [...daily.map((d) => d.topicId).filter((id) => !done.has(id))];
    const picks = await explorePicks(done).catch(() => []);
    for (const id of picks) if (!wanted.includes(id) && !skip[id]) wanted.push(id);
    const auto = () => Object.values(offlineIndex().reads).filter((r) => !r.pinned).length;
    for (const id of wanted) {
      if (auto() >= TARGET && !daily.some((d) => d.topicId === id)) break;
      if (offlineIndex().reads[id]) continue;
      try { await saveRead(id); } catch (err) { console.warn(`Couldn't save ${id} for offline:`, err.message); if (!navigator.onLine) break; }
      if (usedBytes() > offlineIndex().capacityMB * 1e6) break;
    }

    // 4. Within the limit: drop Explore picks first (least wanted first), then
    // reads saved by hand (oldest first), then daily reads (furthest first). Never today's.
    const rank = (id, r) => {
      const d = daily.findIndex((x) => x.topicId === id);
      if (id === todayId) return 1e9;
      if (d >= 0) return 1e6 - d;
      if (r.pinned) return 1e3 + (r.savedAt || 0) / 1e13;
      const w = wanted.indexOf(id);
      return w >= 0 ? 100 - w : 0;
    };
    while (usedBytes() > offlineIndex().capacityMB * 1e6) {
      const [id] = Object.entries(offlineIndex().reads).filter(([id]) => id !== todayId).sort((a, b) => rank(...a) - rank(...b))[0] || [];
      if (!id) break;
      await removeRead(id);
    }
    // Keep the auto set at TARGET when the limit allows more than that.
    const extras = Object.entries(offlineIndex().reads).filter(([id, r]) => !r.pinned && !daily.some((d) => d.topicId === id)).sort((a, b) => rank(...a) - rank(...b));
    while (auto() > TARGET + DAILY_AHEAD && extras.length) await removeRead(extras.shift()[0]);
  })().finally(() => { tidying = null; });
  return tidying;
}

/** Explore's choices, in its order: reads (not teasers) not yet finished or rated. */
async function explorePicks(done) {
  const [{ buildCarousel }, ratingsMod, lib] = await Promise.all([import("./discover.js"), import("./ratings.js"), loadLibrary()]);
  const [ratings, { profile }] = await Promise.all([ratingsMod.loadRatings(), ratingsMod.currentProfile()]);
  const scheduled = (await upcomingDailyTopics(99).catch(() => [])).map((d) => d.topicId); // saved as daily reads instead (when not read yet)
  const excluded = new Set([...done, ...ratings.ratings.map((r) => r.topicId), ...scheduled]);
  return buildCarousel({ bites: lib.entries, profile, excluded, rng: () => 0.5 }).filter((b) => !b.preview).map((b) => b.topicId);
}
