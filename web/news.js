// Live World Today: gathers headlines from the news feeds in news-sources.js on
// this device, groups the same story across outlets, and keeps a copy for offline.
//
//   - Fetching: in the desktop and mobile apps through the HTTP plugin (only the
//     allowed feed hosts; see src-tauri/capabilities); in the browser preview
//     through the preview server (tools/serve.mjs, /__feed).
//   - Summaries are put together from the outlets' own descriptions (no AI, no
//     new words): the clearest sentence, plus one from another outlet if it adds
//     something. "Read more" links only point to READ_MORE outlets.
//   - Refreshed when the app opens (if the copy is over 4 hours old), every 4 hours
//     while the app stays open, and on Refresh.

import { FEEDS, OUTLETS, SECTIONS, READ_MORE } from "./news-sources.js";
import { readStore, writeStore } from "./store.js";

const CACHE_KEY = "news.json";
export const FRESH_MS = 4 * 60 * 60 * 1000; // the news is gathered again once the saved copy is this old
const MAX_AGE_HOURS = 72;      // older stories are left out (some feeds are archives)
const FEED_TIMEOUT_MS = 9000;
const PER_SECTION = 6;         // 3 shown, the rest behind "Show more"
const PER_SECTION_LEAD = 6;    // The World Today
const CONCURRENCY = 8;

// ---------- Fetching ----------

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error("timed out")), ms))]);
}

async function fetchFeedText(url) {
  const http = window.__TAURI__?.http;
  if (http?.fetch) {
    const res = await withTimeout(http.fetch(url, { method: "GET", connectTimeout: FEED_TIMEOUT_MS }), FEED_TIMEOUT_MS + 1000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }
  const res = await withTimeout(fetch(`/__feed?url=${encodeURIComponent(url)}`, { cache: "no-store" }), FEED_TIMEOUT_MS + 1000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function mapLimit(list, limit, fn, onEach) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) { const i = next++; out[i] = await fn(list[i]).catch((err) => ({ error: err })); onEach?.(out); }
  }));
  return out;
}

const PARTIAL_AFTER_MS = 2500; // first open: show what has arrived so far after this long

// ---------- Reading a feed ----------

const textOf = (html) => {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
};

const childText = (el, names) => {
  for (const n of names) {
    const c = [...el.children].find((x) => x.localName === n || x.nodeName === n);
    if (c) return c.textContent.trim();
  }
  return "";
};

/** Items from an RSS or Atom document: { title, link, text, time, outlet, feed }. */
export function parseFeed(xml, feed) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("not a feed");
  const entries = [...doc.getElementsByTagName("item"), ...doc.getElementsByTagName("entry")];
  return entries.map((el) => {
    let link = childText(el, ["link"]);
    if (!link) link = [...el.children].find((x) => x.localName === "link")?.getAttribute("href") || "";
    const when = Date.parse(childText(el, ["pubDate", "dc:date", "date", "updated", "published"]));
    const categories = [...el.children].filter((x) => x.localName === "category").map((x) => (x.textContent || x.getAttribute("term") || "").trim());
    const image = imageOf(el);
    return {
      title: cleanTitle(textOf(childText(el, ["title"]))),
      categories,
      image,
      link: link.trim(),
      text: textOf(childText(el, ["description", "summary", "content"])).slice(0, 600),
      time: Number.isFinite(when) ? when : null,
      outlet: feed.outlet,
      feed: feed.url,
    };
  }).filter((it) => it.title && /^https?:\/\//.test(it.link) && !notNews(it));
}

// The story's picture, if the feed has one (BBC: media:thumbnail; NYT: media:content).
// Only pictures from the outlets' own image servers; they are loaded by the app
// when shown, never stored in the repository.
const IMAGE_HOSTS = /^https:\/\/(ichef\.bbci\.co\.uk|static01\.nyt\.com)\//;
function imageOf(el) {
  const media = [...el.children].filter((x) => /^(thumbnail|content)$/.test(x.localName) && x.getAttribute("url"))
    .filter((x) => !x.getAttribute("medium") || x.getAttribute("medium") === "image");
  const enclosure = [...el.children].find((x) => x.localName === "enclosure" && /^image\//.test(x.getAttribute("type") || ""));
  const url = (media.sort((a, b) => (Number(b.getAttribute("width")) || 0) - (Number(a.getAttribute("width")) || 0))[0]?.getAttribute("url")) || enclosure?.getAttribute("url") || "";
  return IMAGE_HOSTS.test(url) ? url : null;
}

/** A version of a feed picture about `width` pixels wide, where the outlet supports it. */
export function sizedImage(url, width) {
  if (!url) return null;
  return url.replace(/(ichef\.bbci\.co\.uk\/ace\/standard\/)\d+\//, `$1${width >= 600 ? 800 : 480}/`);
}

// "Live Updates: Talks resume" -> "Talks resume".
const cleanTitle = (t) => t.replace(/^(live updates?|live|breaking|update)\s*[:|–-]\s*/i, "").trim();
// Videos, podcasts, TV shows, newsletters and quizzes are not news stories.
const notNews = (it) => /^(watch|video|listen|podcast|quiz|in pictures)\b/i.test(it.title) || /\bnewsletter\b/i.test(it.title) ||
  it.categories.some((c) => /^(tv shows?|show types|podcasts?|videos?)$/i.test(c));

// ---------- Placing stories in sections ----------

const PLACES = {
  us: ["united states", "america", "american", "americans", "u\\.s\\.", "washington", "white house", "congress", "senate", "pentagon", "supreme court", "trump", "biden", "new york", "california", "texas", "florida", "chicago", "canada", "canadian", "mexico", "mexican"],
  europe: ["europe", "european", "eu", "britain", "british", "uk", "england", "scotland", "london", "france", "french", "paris", "germany", "german", "berlin", "italy", "italian", "rome", "spain", "spanish", "madrid", "poland", "ukraine", "ukrainian", "kyiv", "russia", "russian", "moscow", "kremlin", "putin", "nato", "brussels", "netherlands", "dutch", "belgium", "sweden", "norway", "denmark", "finland", "iceland", "greece", "hungary", "romania", "ireland", "portugal", "austria", "switzerland", "serbia", "croatia", "bosnia", "kosovo", "albania", "bulgaria", "slovakia", "czech", "estonia", "latvia", "lithuania", "moldova", "belarus", "georgia", "armenia", "azerbaijan", "balkans"],
  asia: ["asia", "asian", "china", "chinese", "beijing", "shanghai", "hong kong", "taiwan", "taipei", "japan", "japanese", "tokyo", "korea", "korean", "seoul", "pyongyang", "india", "indian", "delhi", "mumbai", "pakistan", "bangladesh", "sri lanka", "nepal", "afghanistan", "taliban", "myanmar", "thailand", "vietnam", "cambodia", "indonesia", "malaysia", "singapore", "philippines", "laos", "mongolia", "kazakhstan", "uzbekistan", "kashmir", "balochistan", "australia", "new zealand"],
  "middle-east": ["middle east", "israel", "israeli", "gaza", "palestinian", "palestinians", "west bank", "hamas", "hezbollah", "iran", "iranian", "tehran", "iraq", "iraqi", "syria", "syrian", "lebanon", "lebanese", "saudi", "yemen", "houthi", "houthis", "jordan", "qatar", "emirates", "uae", "dubai", "kuwait", "oman", "bahrain", "turkey", "turkish"],
  africa: ["africa", "african", "nigeria", "nigerian", "kenya", "kenyan", "ethiopia", "ethiopian", "eritrea", "djibouti", "sudan", "sudanese", "south sudan", "somalia", "somali", "congo", "drc", "ghana", "uganda", "tanzania", "rwanda", "burundi", "sahel", "mali", "burkina faso", "niger", "chad", "cameroon", "senegal", "gambia", "gambian", "guinea", "sierra leone", "liberia", "ivory coast", "cote d'ivoire", "benin", "togo", "mauritania", "zimbabwe", "zambia", "malawi", "mozambique", "angola", "namibia", "botswana", "lesotho", "eswatini", "madagascar", "libya", "tunisia", "algeria", "morocco", "egypt", "egyptian", "cairo"],
};
const SUBJECTS = {
  economics: ["economy", "economic", "economies", "economists?", "inflation", "interest rates?", "central bank", "federal reserve", "recession", "gdp", "growth", "trade", "tariffs?", "exports?", "imports?", "budget", "deficit", "debt", "jobs", "unemployment", "wages", "prices", "cost of living", "oil prices?", "taxe?s?"],
  finance: ["markets?", "stocks?", "shares", "investors?", "investment", "banks?", "banking", "bankers?", "bonds?", "wall street", "ftse", "dow", "nasdaq", "s&p", "earnings", "profits?", "revenue", "deals?", "mergers?", "takeovers?", "acquisitions?", "ipo", "crypto", "bitcoin", "funds?", "hedge funds?", "private equity", "companies", "company", "firms?", "chief executive", "boss", "billionaires?", "valuation"],
  technology: ["technology", "tech", "ai", "artificial intelligence", "chatbots?", "software", "chips?", "semiconductors?", "smartphones?", "apple", "google", "microsoft", "meta", "amazon", "nvidia", "openai", "cyber", "hackers?", "robots?", "internet", "social media"],
  science: ["science", "scientists?", "research", "researchers", "study", "space", "nasa", "astronomers?", "telescope", "moon", "mars", "physics", "biology", "fossils?", "dinosaurs?", "genes?", "vaccines?", "medicine", "medical"],
  environment: ["climate", "climate change", "emissions", "carbon", "global warming", "warming", "environment", "environmental", "pollution", "floods?", "flooding", "drought", "wildfires?", "heatwave", "heat wave", "hurricanes?", "storms?", "cyclone", "biodiversity", "species", "wildlife", "deforestation", "renewable", "solar", "wind power", "plastic"],
};
const toRe = (words) => new RegExp(`\\b(?:${words.join("|")})\\b`, "i");
const MATCH = Object.fromEntries(Object.entries({ ...PLACES, ...SUBJECTS }).map(([k, v]) => [k, toRe(v)]));
const US_CAPS = /\bUS\b/; // "US" in capitals (not "us")

function sectionsFor(item, feed) {
  if (!feed.sort) return feed.sections;
  const text = `${item.title}. ${item.text}`;
  const hits = Object.keys(MATCH).filter((k) => MATCH[k].test(text) || (k === "us" && US_CAPS.test(text)));
  if (feed.sections.includes("world")) return ["world", ...hits.filter((k) => k in PLACES)]; // general world feeds
  const chosen = feed.sections.filter((s) => hits.includes(s));
  return chosen.length ? chosen : [feed.sections[0]];
}

// ---------- Grouping the same story ----------

const STOP = new Set("the a an and or but of to in on at for from by with as is are was were be been has have had will would can could may might it its this that these those their there they them he she his her who what when where why how not no new says said after over into about than more most also just up out off amid against during under before while one two three first last year years week day days people says live latest video watch listen".split(" "));

function tokens(s) {
  return new Set((s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]+/g) || [])
    .filter((w) => w.length > 2 && !STOP.has(w)));
}
const shared = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };

function cluster(items) {
  const groups = [];
  for (const it of items) {
    const t = tokens(it.title);
    const all = tokens(`${it.title} ${it.text}`);
    let best = null, bestScore = 0;
    for (const g of groups) {
      if (g.items.some((x) => x.outlet === it.outlet && x.link === it.link)) { best = g; bestScore = 9; break; }
      const titleShared = shared(t, g.titleTokens);
      const allShared = shared(all, g.allTokens);
      const score = titleShared / Math.max(1, Math.min(t.size, g.titleTokens.size)) + allShared / Math.max(1, Math.min(all.size, g.allTokens.size));
      if (((titleShared >= 2 && score >= 0.75) || (allShared >= 4 && score >= 0.9)) && score > bestScore) { best = g; bestScore = score; }
    }
    if (best) {
      if (!best.items.some((x) => x.link === it.link)) best.items.push(it);
      t.forEach((x) => best.titleTokens.add(x)); all.forEach((x) => best.allTokens.add(x));
    } else groups.push({ items: [it], titleTokens: t, allTokens: all });
  }
  return groups;
}

// ---------- Writing a story ----------

const PREFER = ["bbc", "nyt", "aljazeera", "economist", "wapo", "cbc", "dw", "france24"];
const rank = (o) => { const i = PREFER.indexOf(o); return i < 0 ? 99 : i; };

function sentences(text) {
  return (text.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).map((s) => s.trim()).filter(Boolean);
}
const goodSentence = (s) => s.split(/\s+/).length >= 6 && !/\?$/.test(s) && !/^(watch|listen|read|subscribe|sign up)\b/i.test(s);

function summarise(items, primary) {
  const ordered = [primary, ...items.filter((x) => x !== primary).sort((a, b) => rank(a.outlet) - rank(b.outlet))];
  const candidates = ordered.flatMap((it) => sentences(it.text).filter(goodSentence).map((s) => ({ s, outlet: it.outlet })));
  if (!candidates.length) return { text: primary.text, outlets: primary.text ? [primary.outlet] : [] };
  const picked = [candidates[0]];
  const seen = tokens(candidates[0].s);
  for (const c of candidates.slice(1)) {
    const t = tokens(c.s);
    const fresh = [...t].filter((x) => !seen.has(x)).length;
    const words = picked.reduce((n, p) => n + p.s.split(/\s+/).length, 0) + c.s.split(/\s+/).length;
    if (fresh >= 4 && fresh / Math.max(1, t.size) >= 0.5 && words <= 60) { picked.push(c); t.forEach((x) => seen.add(x)); }
    if (picked.length >= 2) break;
  }
  return { text: picked.map((p) => p.s).join(" "), outlets: [...new Set(picked.map((p) => p.outlet))] };
}

function toStory(group) {
  const items = group.items;
  const primary = [...items].sort((a, b) => rank(a.outlet) - rank(b.outlet) || (b.time || 0) - (a.time || 0))[0];
  const summary = summarise(items, primary);
  const readMore = [];
  for (const o of READ_MORE) {
    const it = items.find((x) => x.outlet === o);
    if (it) readMore.push({ outlet: o, name: OUTLETS[o].name, link: it.link, title: it.title });
  }
  const image = primary.image || items.find((x) => x.image)?.image || null;
  return {
    headline: primary.title,
    image,
    imageFrom: image ? OUTLETS[(primary.image ? primary : items.find((x) => x.image)).outlet]?.name : null,
    summary: summary.text,
    from: [...new Set([primary.outlet, ...summary.outlets])].map((o) => OUTLETS[o]?.name || o),
    readMore,
    texts: [...new Set(items.map((x) => x.text).filter(Boolean))].slice(0, 4), // for on-device summaries (ai.js)
    outlets: [...new Set(items.map((x) => x.outlet))].length,
    time: Math.max(...items.map((x) => x.time || 0)) || null,
  };
}

function score(story, now) {
  const hours = story.time ? (now - story.time) / 3600000 : 24;
  return 3 * story.outlets + 2 * Math.exp(-hours / 18) + (story.readMore.length ? 1 : 0);
}

/** Turn fetched items into { sectionId: [story] }. Exported for tests. */
export function buildSections(items, now = Date.now()) {
  const fresh = items.filter((it) => !it.time || now - it.time <= MAX_AGE_HOURS * 3600000);
  const bySection = Object.fromEntries(SECTIONS.map((s) => [s.id, []]));
  for (const it of fresh) for (const s of it.sections) bySection[s]?.push(it);
  // Each story appears once: sections are filled in order, and a story already
  // shown higher up (it shares an article with one) is skipped further down.
  const out = {};
  const shown = new Set();
  for (const s of SECTIONS) {
    const list = bySection[s.id].sort((a, b) => (b.time || 0) - (a.time || 0));
    const stories = cluster(list).map((g) => ({ g, story: toStory(g) })).sort((a, b) => score(b.story, now) - score(a.story, now));
    const keep = [];
    for (const { g, story } of stories) {
      if (g.items.some((it) => shown.has(it.link))) continue;
      keep.push(story);
      g.items.forEach((it) => shown.add(it.link));
      if (keep.length >= (s.id === "world" ? PER_SECTION_LEAD : PER_SECTION)) break;
    }
    out[s.id] = keep;
  }
  return out;
}

// ---------- Gathering, with a saved copy ----------

let inFlight = null;

/** Download every feed and build the sections. Saves the result. */
export function refreshNews() {
  inFlight ??= (async () => {
    const started = Date.now();
    let partialSent = false, sofar = [];
    // Slow connection: once a few feeds are in, show those while the rest arrive.
    const maybePartial = () => {
      const ok = sofar.filter((r) => Array.isArray(r));
      if (partialSent || ok.length < 6 || Date.now() - started < PARTIAL_AFTER_MS) return;
      partialSent = true;
      window.dispatchEvent(new CustomEvent("le:newsprogress", { detail: { fetchedAt: new Date().toISOString(), partial: true, sections: buildSections(ok.flat()) } }));
    };
    const timer = setTimeout(maybePartial, PARTIAL_AFTER_MS + 50);
    const results = await mapLimit(FEEDS, CONCURRENCY, async (feed) => {
      const items = parseFeed(await fetchFeedText(feed.url), feed);
      return items.map((it) => ({ ...it, sections: sectionsFor(it, feed) }));
    }, (out) => { sofar = out; maybePartial(); });
    clearTimeout(timer);
    const ok = results.filter((r) => Array.isArray(r));
    if (!ok.length) throw new Error("Couldn't reach any news feed");
    const sections = buildSections(ok.flat());
    const doc = { fetchedAt: new Date().toISOString(), feeds: { ok: ok.length, total: FEEDS.length }, sections };
    await writeStore(CACHE_KEY, JSON.stringify(doc));
    window.dispatchEvent(new CustomEvent("le:newsupdated", { detail: doc }));
    return doc;
  })().finally(() => { inFlight = null; });
  return inFlight;
}

/** The saved copy, or null. */
export async function savedNews() {
  try {
    const doc = JSON.parse((await readStore(CACHE_KEY)) || "null");
    return doc?.sections && doc.fetchedAt ? doc : null;
  } catch { return null; }
}

/** Saved copy at once (if any); refreshes in the background when it is stale. */
export async function getNews({ force = false } = {}) {
  const saved = await savedNews();
  const stale = isStale(saved);
  if (force || stale) {
    const job = refreshNews();
    if (!saved || force) return job;
    job.catch((err) => console.warn("Couldn't refresh the news:", err.message));
  }
  return saved;
}

/** True when there is no saved copy or it is older than FRESH_MS. */
export const isStale = (doc, now = Date.now()) => !doc || now - Date.parse(doc.fetchedAt) > FRESH_MS;

/**
 * While a page stays open, call `refresh` whenever the saved copy goes stale:
 * checked every few minutes and when the window comes back into view (a
 * computer waking from sleep). Nothing runs while a refresh is in progress.
 */
export function keepNewsFresh(refresh, everyMs = 5 * 60 * 1000, retryMs = 30 * 60 * 1000) {
  let lastTry = Date.now(); // the page's own start-up already gathered (or tried to)
  const check = async () => {
    if (document.hidden || inFlight || Date.now() - lastTry < retryMs) return; // offline: try again every 30 min, not every check
    if (!isStale(await savedNews())) return;
    lastTry = Date.now();
    refresh();
  };
  setInterval(check, everyMs);
  document.addEventListener("visibilitychange", check);
}

export { SECTIONS, OUTLETS };
