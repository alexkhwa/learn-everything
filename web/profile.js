// The reader's profile: a name, a daily streak and how many reads they've finished.
// Kept on this device only (no accounts). Stored in browser storage as `le:profile`.
//
// A read counts once, the first time it is finished. Finishing one adds a day to
// the streak if today (by this computer's calendar) hasn't counted yet; a missed
// day starts the streak again from 1. Re-reading something never counts.

import { localISODate } from "./common.js";

const KEY = "le:profile";
const KEEP_DAYS = 60; // how many reading days to remember (for the dot calendar)

const dayMs = 86400000;
const shift = (iso, n) => localISODate(new Date(new Date(`${iso}T12:00:00`).getTime() + n * dayMs));

function fresh() {
  const read = [];
  // First run: count lessons already finished on this device, without a streak.
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const m = /^le:learn:\d{4}-\d{2}-\d{2}:(.+)$/.exec(k || "");
      if (m && JSON.parse(localStorage.getItem(k) || "null")?.completed && !read.includes(m[1])) read.push(m[1]);
    }
  } catch {}
  return { schemaVersion: 1, name: "", read, days: [], current: 0, longest: 0, lastDay: null };
}

export function loadProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || "null");
    if (p && Array.isArray(p.read) && Array.isArray(p.days)) return p;
  } catch {}
  const p = fresh();
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} // so the first-run count is taken only once
  return p;
}

function save(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  window.dispatchEvent(new CustomEvent("le:profilechange"));
}

/** The streak to show right now: it lapses if neither today nor yesterday counted. */
export function liveStreak(p = loadProfile(), today = localISODate()) {
  return p.lastDay === today || p.lastDay === shift(today, -1) ? p.current : 0;
}

/** True if a read already counted today (so the streak is safe for today). */
export const readToday = (p = loadProfile(), today = localISODate()) => p.lastDay === today;

/**
 * Record that a read was finished. Returns { isNew, increased, streak, longest, total }.
 * `increased` is true when this read added a day to the streak.
 */
export function recordRead(topicId, today = localISODate()) {
  const p = loadProfile();
  const isNew = !p.read.includes(topicId);
  let increased = false;
  if (isNew) {
    p.read.push(topicId);
    if (p.lastDay !== today) {
      p.current = p.lastDay === shift(today, -1) ? p.current + 1 : 1;
      p.lastDay = today;
      p.days = [...new Set([...p.days, today])].sort().slice(-KEEP_DAYS);
      increased = true;
    }
    p.longest = Math.max(p.longest, p.current);
    save(p);
  }
  return { isNew, increased, streak: liveStreak(p, today), longest: p.longest, total: p.read.length };
}

export function setName(name) {
  const p = loadProfile();
  p.name = String(name || "").trim().slice(0, 40);
  save(p);
}
