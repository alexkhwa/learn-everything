// Anonymous usage data, only with the reader's permission.
//
// What: the app was opened, which pages were looked at, how long a read took
// and whether it was finished (with the quiz score), shares, daily review
// answers, Behind the headline taps. Each event carries the app version, the
// kind of computer (macOS, Windows…), the language setting, a random id for
// this launch (to group one visit) and a random id for this install (to see if
// people come back). Never: name, email, location, what's typed, or anything
// from other apps. See privacy.html.
//
// Asked once (home page). Settings › Privacy turns it on or off and shows what
// has been recorded. Clear my Data also resets the install id. Events are
// queued on the device and sent to the analytics service in TELEMETRY below;
// with no app key there, nothing ever leaves the device.

import { jsonGet, jsonSet } from "./store.js";

export const TELEMETRY = {
  provider: "aptabase",
  appKey: "", // e.g. "A-EU-1234567890" (a public id, not a secret). Empty: nothing is sent.
};

const KEY = "le:telemetry";      // { consent: true | false | null, installId, askedAt }
const QUEUE = "le:telemetry-queue"; // events not sent yet
const LOG = "le:telemetry-log";     // the last events, for "See what's collected"
const MAX_QUEUE = 500, MAX_LOG = 100;

const state = () => jsonGet(KEY, null) || { consent: null };
let appVersion = "";
fetch(new URL("version.json", location.href), { cache: "no-store" }).then((r) => r.json()).then((v) => { appVersion = v.version || ""; }).catch(() => {});
const rid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export const consent = () => state().consent; // true, false, or null (not asked yet)

export function setConsent(on) {
  const s = state();
  s.consent = !!on;
  s.askedAt = new Date().toISOString();
  if (on && !s.installId) s.installId = rid();
  if (!on) { jsonSet(QUEUE, []); }
  jsonSet(KEY, s);
  window.dispatchEvent(new CustomEvent("le:telemetrychange"));
  if (on) track("consent_given");
}

function sessionId() {
  try {
    let id = sessionStorage.getItem("le:t-session");
    if (!id) { id = rid(); sessionStorage.setItem("le:t-session", id); sessionStorage.setItem("le:t-start", String(Date.now())); }
    return id;
  } catch { return "no-session"; }
}

function systemProps() {
  const ua = navigator.userAgent;
  const osName = /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "Other";
  return { isDebug: /^(localhost|127\.0\.0\.1)$/.test(location.hostname), osName, osVersion: "", locale: navigator.language || "", appVersion, sdkVersion: "learn-everything-web@1" };
}

/** Record an event (ignored unless the reader said yes). Props: short strings and numbers only. */
export function track(eventName, props = {}) {
  const s = state();
  if (s.consent !== true) return;
  const clean = {};
  for (const [k, v] of Object.entries(props)) if (typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && v.length <= 80)) clean[k] = v;
  const ev = { timestamp: new Date().toISOString(), sessionId: sessionId(), eventName, systemProps: systemProps(), props: { install: s.installId, app: window.__TAURI__ ? "desktop" : "web", ...clean } };
  jsonSet(QUEUE, [...jsonGet(QUEUE, []), ev].slice(-MAX_QUEUE));
  jsonSet(LOG, [...jsonGet(LOG, []), { at: ev.timestamp, event: eventName, props: ev.props }].slice(-MAX_LOG));
  scheduleFlush();
}

/** What has been recorded recently (for Settings). */
export const recentEvents = () => jsonGet(LOG, []);
export const installId = () => state().installId || null;

/** Forget the install id, the queue and the log (Clear my Data). Keeps the yes/no answer. */
export function resetTelemetry() {
  const s = state();
  if (s.installId) s.installId = rid();
  jsonSet(KEY, s);
  jsonSet(QUEUE, []); jsonSet(LOG, []);
}

// The app key, or (for testing only) one set in browser storage.
const appKey = () => { try { return TELEMETRY.appKey || localStorage.getItem("le:telemetry-key") || ""; } catch { return TELEMETRY.appKey; } };
const endpoint = () => {
  const k = appKey();
  if (!k) return null;
  const region = k.split("-")[1]?.toLowerCase();
  return region === "us" ? "https://us.aptabase.com/api/v0/events" : "https://eu.aptabase.com/api/v0/events";
};

let flushing = false, timer = null;
function scheduleFlush() { clearTimeout(timer); timer = setTimeout(flush, 3000); }
export async function flush() {
  const url = endpoint();
  if (!url || flushing || state().consent !== true) return;
  const batch = jsonGet(QUEUE, []).slice(0, 25);
  if (!batch.length) return;
  flushing = true;
  try {
    const r = await fetch(url, { method: "POST", keepalive: true, headers: { "App-Key": appKey(), "Content-Type": "application/json" }, body: JSON.stringify(batch) });
    if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429)) {
      const sent = new Set(batch.map((e) => e.timestamp + e.eventName));
      jsonSet(QUEUE, jsonGet(QUEUE, []).filter((e) => !sent.has(e.timestamp + e.eventName)));
      if (jsonGet(QUEUE, []).length) scheduleFlush();
    }
  } catch {} finally { flushing = false; }
}

// ---------- Automatic events ----------
// Every page: an app_open for the first page of a launch, a page_view, and
// time on the page when it's left. Pages add their own events with track().
export function startTelemetry(page) {
  if (state().consent !== true) return;
  let first = false;
  try { first = !sessionStorage.getItem("le:t-opened"); sessionStorage.setItem("le:t-opened", "1"); } catch {}
  sessionId();
  if (first) track("app_open");
  track("page_view", { page });
  let visibleSince = document.hidden ? null : Date.now(), seconds = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && visibleSince) { seconds += (Date.now() - visibleSince) / 1000; visibleSince = null; }
    else if (!document.hidden) visibleSince = Date.now();
  });
  window.addEventListener("pagehide", () => {
    if (visibleSince) seconds += (Date.now() - visibleSince) / 1000;
    track("page_time", { page, seconds: Math.round(seconds) });
    flush();
  });
  // Pages announce things as window events; record the ones worth knowing.
  window.addEventListener("le:shared", (e) => track("share", { topic: e.detail.topicId, method: e.detail.method }));
  window.addEventListener("le:reviewed", (e) => track("review_answered", { right: !!e.detail.right }));
  window.addEventListener("le:behind", (e) => track("behind_headline", { topic: e.detail.topicId }));
  setTimeout(flush, 2000);
}
