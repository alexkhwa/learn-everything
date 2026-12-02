// Where daily content comes from, and keeping a copy for offline reading.
//
// A content source is a folder on the web with a manifest.json at its root
// (schemas/manifest.schema.json) that lists every published day. The app:
//   1. downloads the manifest and the day's files from the source,
//   2. saves a copy of each on the device,
//   3. falls back to the saved copy when offline, and to the built-in
//      example day if nothing has ever been downloaded.
//
// Phase 2 will let each profile choose its source (the shared edition or a
// person's own feed); new kinds of source only need to serve the same files.

const SHARED_SOURCE = {
  id: "shared",
  name: "Shared daily edition",
  url: "https://raw.githubusercontent.com/alexkhwa/learn-everything-content-public/main/",
};

const BUNDLED_DATE = "2026-11-30";
const KEEP_DAYS = 14; // saved days kept on the device
const TIMEOUT_MS = 8000;

/** The source in use. For testing, localStorage "le:source-url" overrides it. */
export function activeSource() {
  try {
    const url = localStorage.getItem("le:source-url");
    if (url) return { id: "custom", name: "Custom source", url: new URL(url, location.href).href };
  } catch {}
  return SHARED_SOURCE;
}

// ---------- Device storage (app data folder in the desktop app) ----------

const invoke = () => window.__TAURI__?.core?.invoke;

export async function storeRead(key) {
  const inv = invoke();
  if (inv) {
    try { return await inv("read_store", { key }); } catch { return null; }
  }
  try { return localStorage.getItem(`le:store:${key}`); } catch { return null; }
}

export async function storeWrite(key, text) {
  const inv = invoke();
  if (inv) {
    try { await inv("write_store", { key, contents: text }); } catch {}
    return;
  }
  try { localStorage.setItem(`le:store:${key}`, text); } catch {}
}

async function storeRemove(key) {
  const inv = invoke();
  if (inv) {
    try { await inv("remove_store", { key }); } catch {}
    return;
  }
  try { localStorage.removeItem(`le:store:${key}`); } catch {}
}

/** Remember which days are saved, and drop the oldest beyond KEEP_DAYS. */
async function rememberDay(date) {
  let days = [];
  try { days = JSON.parse((await storeRead("saved-days.json")) || "[]"); } catch {}
  days = [...new Set([...days, date])].sort();
  for (const old of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) {
    await storeRemove(`day-${old}-world-today.json`);
    await storeRemove(`day-${old}-daily-learn.json`);
  }
  await storeWrite("saved-days.json", JSON.stringify(days.slice(-KEEP_DAYS)));
}

// ---------- Network ----------

async function fetchText(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Manifest ----------

function bundledManifest() {
  return {
    manifest: {
      kind: "manifest",
      name: "Built-in example day",
      latest: BUNDLED_DATE,
      days: [{
        date: BUNDLED_DATE,
        worldToday: `${BUNDLED_DATE}/world-today.json`,
        dailyLearn: `${BUNDLED_DATE}/daily-learn.json`,
        sample: true,
      }],
    },
    base: new URL("content/examples/", location.href).href,
    topicsUrl: new URL("content/topics.json", location.href).href,
    origin: "bundled",
  };
}

let manifestPromise;

/**
 * The manifest to use, with where it came from:
 * origin "network" (just downloaded), "saved" (copy on the device) or "bundled".
 */
export function getManifest() {
  manifestPromise ??= (async () => {
    const source = activeSource();
    const parse = (text) => {
      const m = JSON.parse(text);
      if (m.kind !== "manifest" || !Array.isArray(m.days) || !m.days.length) throw new Error("not a manifest");
      return m;
    };
    const describe = (manifest, origin, fetchedAt) => ({
      manifest,
      base: source.url,
      topicsUrl: manifest.topics ? new URL(manifest.topics, source.url).href : null,
      bitesUrl: manifest.bites ? new URL(manifest.bites, source.url).href : null,
      origin,
      fetchedAt,
      source,
    });
    try {
      const text = await fetchText(new URL("manifest.json", source.url).href);
      const manifest = parse(text);
      const fetchedAt = new Date().toISOString();
      await storeWrite("manifest.json", JSON.stringify({ sourceUrl: source.url, fetchedAt, manifest }));
      return describe(manifest, "network", fetchedAt);
    } catch (err) {
      try {
        const saved = JSON.parse((await storeRead("manifest.json")) || "null");
        if (saved && saved.sourceUrl === source.url) return describe(parse(JSON.stringify(saved.manifest)), "saved", saved.fetchedAt);
      } catch {}
      console.warn("Using the built-in example day:", err.message);
      return bundledManifest();
    }
  })();
  return manifestPromise;
}

// ---------- Day files ----------

const FIELD = { "world-today": "worldToday", "daily-learn": "dailyLearn" };

/**
 * A quick check that a day's file has the parts the pages rely on, so a
 * broken file (valid JSON, wrong shape) is treated like a failed download:
 * it is never saved, and the saved copy or built-in day is used instead.
 * Full validation is tools/validate.mjs; this only guards against crashes.
 */
function questionOk(q) {
  return !!q && typeof q.prompt === "string" && Array.isArray(q.options) && q.options.length >= 2 &&
    Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < q.options.length && typeof q.explanation === "string";
}

function isUsableDay(kind, doc) {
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

async function loadBundled(kind) {
  const info = bundledManifest();
  const url = new URL(`${BUNDLED_DATE}/${kind}.json`, info.base);
  return { doc: JSON.parse(await fetchText(url.href)), base: new URL(".", url), date: BUNDLED_DATE, origin: "bundled" };
}

/**
 * Load one day's file. kind is "world-today" or "daily-learn"; date is
 * optional (the newest day by default). Returns { doc, base, date, origin },
 * where base is the folder that image paths in the file are relative to.
 */
export async function loadDay(kind, date = null) {
  const info = await getManifest();
  if (info.origin === "bundled") return loadBundled(kind);

  const days = info.manifest.days;
  let entry = days.find((d) => d.date === (date || info.manifest.latest)) || days.at(-1);
  // A day may have a lesson but no World Today (or the other way round):
  // show the most recent day that has this kind of content.
  if (!entry[FIELD[kind]]) entry = [...days].reverse().find((d) => d[FIELD[kind]]) || entry;
  const path = entry[FIELD[kind]];
  if (!path) throw new Error(`No ${kind} content for ${entry.date}`);
  const url = new URL(path, info.base);
  const key = `day-${entry.date}-${kind}.json`;
  const result = (doc, origin) => ({ doc, base: new URL(".", url), date: entry.date, origin });

  if (info.origin === "network") {
    try {
      const text = await fetchText(url.href);
      const doc = JSON.parse(text);
      if (!isUsableDay(kind, doc)) throw new Error("the file is incomplete");
      await storeWrite(key, text);
      await rememberDay(entry.date);
      return result(doc, "network");
    } catch (err) {
      console.warn(`Couldn't download ${kind} for ${entry.date}:`, err.message);
    }
  }
  try {
    const saved = await storeRead(key);
    if (saved) {
      const doc = JSON.parse(saved);
      if (isUsableDay(kind, doc)) return result(doc, "saved");
    }
  } catch {}
  return loadBundled(kind);
}

// ---------- Topic catalogue ----------

/** The topic catalogue from the source, the saved copy, or the bundled copy. */
export async function loadTopicsText() {
  const info = await getManifest();
  if (info.topicsUrl && info.origin !== "bundled") {
    if (info.origin === "network") {
      try {
        const text = await fetchText(info.topicsUrl);
        JSON.parse(text);
        await storeWrite("topics.json", text);
        return text;
      } catch {}
    }
    const saved = await storeRead("topics.json");
    if (saved) return saved;
  }
  return fetchText(new URL("content/topics.json", location.href).href);
}

// ---------- Bites ----------

/** The pool of bites from the source, the saved copy, or the bundled copy. */
export async function loadBitesText() {
  const info = await getManifest();
  if (info.bitesUrl && info.origin !== "bundled") {
    if (info.origin === "network") {
      try {
        const text = await fetchText(info.bitesUrl);
        JSON.parse(text);
        await storeWrite("bites.json", text);
        return text;
      } catch {}
    }
    const saved = await storeRead("bites.json");
    if (saved) return saved;
  }
  return fetchText(new URL("content/bites.json", location.href).href);
}

/** The list of bites (empty if none can be loaded). */
export async function loadBites() {
  try {
    const doc = JSON.parse(await loadBitesText());
    return Array.isArray(doc.bites) ? doc.bites.filter((b) => b && b.topicId && b.title && b.text && Array.isArray(b.tags)) : [];
  } catch {
    return [];
  }
}

// ---------- Status for the UI ----------

/** A short description of where the content on screen came from. */
export async function contentStatus() {
  const info = await getManifest();
  const latest = info.manifest.latest;
  if (info.origin === "bundled") return { origin: "bundled", text: "Showing the built-in example day. Daily content will appear here once it can be downloaded." };
  const when = info.fetchedAt ? new Date(info.fetchedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  if (info.origin === "saved") return { origin: "saved", latest, text: `Offline: showing your saved copy (last updated ${when}).` };
  return { origin: "network", latest, text: `${info.source.name} · updated ${when}` };
}
