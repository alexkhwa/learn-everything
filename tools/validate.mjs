#!/usr/bin/env node
// Validates daily content files against the JSON Schemas in schemas/,
// then runs checks a schema cannot express (source references, page order).
//
// Usage:
//   node tools/validate.mjs                 # every *.json under content/
//   node tools/validate.mjs path/to/file.json ...

import { pathToFileURL } from "node:url";
import { readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { readJson } from "./util.mjs";
import { sourcingReport } from "./sourcing.mjs";

// --strict-sources: the source-diversity rules (tools/sourcing.mjs) are errors, not warnings.
// The lesson studio uses it when a lesson is approved; new lessons must pass it.
const ARGS = process.argv.slice(2);
const STRICT_SOURCES = ARGS.includes("--strict-sources");
const PATHS = ARGS.filter((a) => !a.startsWith("--"));

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false, strictTuples: false });
addFormats(ajv);
for (const name of ["common", "world-today", "daily-learn", "topics", "ratings", "manifest", "changelog", "library"]) {
  ajv.addSchema(readJson(join(root, "schemas", `${name}.schema.json`)));
}
const validators = {
  "world-today": ajv.getSchema("https://learn-everything.local/schemas/world-today.schema.json"),
  "daily-learn": ajv.getSchema("https://learn-everything.local/schemas/daily-learn.schema.json"),
  topics: ajv.getSchema("https://learn-everything.local/schemas/topics.schema.json"),
  ratings: ajv.getSchema("https://learn-everything.local/schemas/ratings.schema.json"),
  manifest: ajv.getSchema("https://learn-everything.local/schemas/manifest.schema.json"),
  changelog: ajv.getSchema("https://learn-everything.local/schemas/changelog.schema.json"),
  library: ajv.getSchema("https://learn-everything.local/schemas/library.schema.json"),
};

function findJson(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return findJson(p);
    return name.endsWith(".json") ? [p] : [];
  });
}

function collectSourceIds(blocks = []) {
  return blocks.flatMap((b) => b.sourceIds ?? []);
}

function duplicates(values) {
  return [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];
}

// Checks for the topic catalogue (content/topics.json).
function topicChecks(doc) {
  const errors = [];
  const warnings = [];
  const ids = doc.topics.map((t) => t.id);
  for (const d of duplicates(ids)) errors.push(`duplicate topic id "${d}"`);

  const norm = (s) => s.toLowerCase().replace(/^the /, "").replace(/[^a-z0-9]/g, "");
  for (const d of duplicates(doc.topics.map((t) => norm(t.title)))) errors.push(`duplicate topic title "${d}"`);

  const areas = new Set(Object.keys(doc.areas));
  const perArea = {};
  for (const t of doc.topics) {
    if (!areas.has(t.area)) errors.push(`topic "${t.id}": unknown area "${t.area}"`);
    perArea[t.area] = (perArea[t.area] || 0) + 1;
  }
  for (const a of areas) if (!perArea[a]) warnings.push(`area "${a}" has no topics`);

  // Tags must come from the vocabulary, and each must be shared by enough
  // topics to be useful for the interests profile.
  const MIN_TAG_USES = 5;
  const vocab = new Map();
  for (const [group, tags] of Object.entries(doc.tagVocabulary)) {
    for (const tag of tags) {
      if (vocab.has(tag)) errors.push(`tag "${tag}" is in both "${vocab.get(tag)}" and "${group}"`);
      vocab.set(tag, group);
    }
  }
  const tagUses = new Map([...vocab.keys()].map((t) => [t, 0]));
  for (const t of doc.topics) {
    for (const tag of t.tags) {
      if (!vocab.has(tag)) errors.push(`topic "${t.id}": tag "${tag}" is not in tagVocabulary`);
      else tagUses.set(tag, tagUses.get(tag) + 1);
    }
  }
  for (const [tag, n] of tagUses) {
    if (n < MIN_TAG_USES) errors.push(`tag "${tag}" is used by ${n} topic(s); needs at least ${MIN_TAG_USES}`);
  }

  const used = doc.topics.filter((t) => t.used).length;
  const levels = Object.entries(
    doc.topics.reduce((m, t) => ((m[t.level] = (m[t.level] || 0) + 1), m), {}),
  ).map(([k, v]) => `${k} ${v}`).join(", ");
  console.log(`    ${doc.topics.length} topics in ${areas.size} areas; ${vocab.size} tags; ${used} used; levels: ${levels}`);
  return { errors, warnings };
}

/** The folder holding manifest.json, found by walking up from a file. */
function findManifestRoot(file) {
  for (let dir = dirname(file), i = 0; i < 4; i++, dir = dirname(dir)) if (existsSync(join(dir, "manifest.json"))) return dir;
  return null;
}

let catalogueTopics;
let catalogueAreas = new Set();
/** The topic catalogue as a Map of id -> topic (empty if it can't be read). */
function catalogue() {
  if (!catalogueTopics) {
    try {
      const c = readJson(join(root, "content", "topics.json"));
      catalogueTopics = new Map(c.topics.map((t) => [t.id, t]));
      catalogueAreas = new Set(Object.keys(c.areas));
    } catch { catalogueTopics = new Map(); }
  }
  return catalogueTopics;
}

function semanticChecks(doc, file) {
  if (doc.kind === "topics") return topicChecks(doc);
  if (doc.kind === "library") {
    // The index must describe the lessons that are really there.
    const errors = [];
    const warnings = [];
    const repoRoot = findManifestRoot(file);
    for (const d of duplicates(doc.lessons.map((b) => b.topicId))) errors.push(`topic "${d}" is listed more than once`);
    for (const e of doc.lessons) {
      const t = catalogue().get(e.topicId);
      if (t) {
        if (t.area !== e.area) errors.push(`"${e.topicId}": area "${e.area}" doesn't match the catalogue ("${t.area}")`);
        if (t.tags.join() !== e.tags.join()) errors.push(`"${e.topicId}": tags don't match the catalogue`);
      } else if (catalogue().size) errors.push(`"${e.topicId}" is not in the topic catalogue`);
      if (!(e.area in doc.areas)) errors.push(`"${e.topicId}": area "${e.area}" is not in the index's areas`);
      if (repoRoot) {
        const lf = join(repoRoot, e.lessonPath);
        if (!existsSync(lf)) { errors.push(`"${e.topicId}": ${e.lessonPath} doesn't exist`); continue; }
        const lesson = readJson(lf);
        if (lesson.topic.id !== e.topicId) errors.push(`"${e.topicId}": ${e.lessonPath} is the lesson for "${lesson.topic.id}"`);
        if ((lesson.revision ?? 1) !== e.revision) errors.push(`"${e.topicId}": index says revision ${e.revision}, the lesson says ${lesson.revision ?? 1}; run tools/update-library.mjs`);
        if (lesson.bite.text !== e.text) errors.push(`"${e.topicId}": the index's bite differs from the lesson's; run tools/update-library.mjs`);
      }
      const words = e.text.trim().split(/\s+/).length;
      if (words < 45 || words > 100) warnings.push(`"${e.topicId}": the bite has ${words} words; about 70 is the target`);
    }
    console.log(`    ${doc.lessons.length} lesson${doc.lessons.length === 1 ? "" : "s"} in the library`);
    return { errors, warnings };
  }
  if (doc.kind === "changelog") {
    const errors = [];
    const key = (v) => v.split(".").map(Number).reduce((a, n) => a * 100000 + n, 0);
    const versions = doc.entries.map((e) => e.version);
    for (const d of duplicates(versions)) errors.push(`version ${d} is listed more than once`);
    for (let i = 1; i < versions.length; i++) {
      if (key(versions[i]) >= key(versions[i - 1])) errors.push(`versions must be newest first: ${versions[i - 1]} then ${versions[i]}`);
      if (doc.entries[i].date > doc.entries[i - 1].date) errors.push(`dates must not go forward down the list: ${versions[i]}`);
    }
    return { errors, warnings: [] };
  }
  if (doc.kind === "manifest") {
    const errors = [];
    const dates = doc.days.map((d) => d.date);
    for (const d of duplicates(dates)) errors.push(`day ${d} is listed more than once`);
    if ([...dates].sort().join() !== dates.join()) errors.push("days must be listed oldest first");
    if (!dates.includes(doc.latest)) errors.push(`latest (${doc.latest}) is not in days`);
    else if (doc.latest !== dates.at(-1)) errors.push(`latest (${doc.latest}) is not the newest day`);
    const paths = [doc.topics, doc.library, ...doc.days.flatMap((d) => [d.worldToday, d.dailyLearn])].filter(Boolean);
    for (const p of paths) if (!existsSync(join(dirname(file), p))) errors.push(`file not found: ${p}`);
    if (doc.topics && !doc.topicsVersion) errors.push("topics is set but topicsVersion is missing; run tools/update-library.mjs");
    if (doc.library && !doc.libraryVersion) errors.push("library is set but libraryVersion is missing; run tools/update-library.mjs");
    for (const d of doc.days) {
      if (!d.dailyLearn) continue;
      if (!d.topicId) { errors.push(`day ${d.date} has a lesson but no topicId`); continue; }
      const lf = join(dirname(file), d.dailyLearn);
      if (existsSync(lf) && readJson(lf).topic.id !== d.topicId) errors.push(`day ${d.date}: topicId "${d.topicId}" doesn't match its lesson`);
      if (d.dailyLearn !== `lessons/${d.topicId}/lesson.json`) errors.push(`day ${d.date}: the lesson should be at lessons/${d.topicId}/lesson.json`);
    }
    return { errors, warnings: [] };
  }
  if (doc.kind === "ratings") {
    const errors = duplicates(doc.ratings.map((r) => r.topicId)).map((d) => `topic "${d}" is rated more than once`);
    const warnings = doc.ratings.filter((r) => !catalogue().has(r.topicId)).map((r) => `rated topic "${r.topicId}" is not in content/topics.json`);
    return { errors, warnings };
  }
  const errors = [];
  const warnings = [];
  const sourceIds = doc.sources.map((s) => s.id);
  const known = new Set(sourceIds);
  const used = new Set();

  for (const d of duplicates(sourceIds)) errors.push(`duplicate source id "${d}"`);

  const checkRefs = (ids, where) => {
    for (const id of ids) {
      used.add(id);
      if (!known.has(id)) errors.push(`${where}: unknown source id "${id}"`);
    }
  };

  const MAX_IMAGE_BYTES = 200 * 1024;
  const checkImages = (blocks, where) => {
    for (const b of blocks) {
      if (b.type !== "image") continue;
      if (/^https?:\/\//.test(b.url)) {
        // Loaded by the app when shown: only Wikimedia Commons' own copies (tools/commons-image.mjs link).
        if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/[^?#]+$/.test(b.url)) errors.push(`${where}: image "${b.url}" must be stored with the lesson or be a Wikimedia Commons address (upload.wikimedia.org or thumb.wikimedia.org, without extra parameters)`);
        continue;
      }
      const p = join(dirname(file), b.url);
      if (!existsSync(p)) errors.push(`${where}: image file not found: ${b.url}`);
      else if (statSync(p).size > MAX_IMAGE_BYTES) errors.push(`${where}: image ${b.url} is ${Math.round(statSync(p).size / 1024)} KB; the limit is ${MAX_IMAGE_BYTES / 1024} KB`);
    }
  };

  if (doc.kind === "world-today") {
    for (const s of doc.sections) {
      const where = `section "${s.id}"`;
      checkRefs(s.sourceIds, where);
      const blockRefs = collectSourceIds(s.blocks);
      checkRefs(blockRefs, where);
      for (const id of blockRefs) {
        if (!s.sourceIds.includes(id)) {
          errors.push(`${where}: block cites "${id}" but the section's sourceIds does not list it`);
        }
      }
      const publishers = new Set(
        s.sourceIds.map((id) => doc.sources.find((x) => x.id === id)?.publisher).filter(Boolean),
      );
      if (publishers.size < 2) errors.push(`${where}: needs sources from at least 2 publishers`);
      checkImages(s.blocks, where);
    }
  }

  // Coloured emphasis: **phrase**{red}. Only the app's colours, and only right after a bold phrase.
  if (doc.kind === "daily-learn" || doc.kind === "world-today") {
    const COLOURS = ["blue", "red", "green"];
    const texts = [];
    (function walk(v, where) {
      if (typeof v === "string") texts.push([v, where]);
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}/${i}`));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!["url", "id", "sourceIds", "topicId"].includes(k)) walk(x, `${where}/${k}`);
    })(doc.pages || doc.sections, "");
    for (const [t, where] of texts) {
      for (const m of t.matchAll(/\*\*[^*]+\*\*\{([^}]*)\}/g)) {
        if (!COLOURS.includes(m[1])) errors.push(`${where}: unknown colour "{${m[1]}}" (use ${COLOURS.map((c) => `{${c}}`).join(", ")})`);
      }
      const stray = t.replace(/\*\*[^*]+\*\*\{[^}]*\}/g, "").match(/\{(blue|red|green)\}/);
      if (stray) errors.push(`${where}: "{${stray[1]}}" must come straight after a **bold** phrase`);
      if ((t.match(/\*\*/g) || []).length % 2) errors.push(`${where}: a **bold** phrase is not closed`);
    }
  }

  if (doc.kind === "daily-learn") {
    const folder = /(?:^|\/)lessons\/([^/]+)\/lesson\.json$/.exec(file.split("\\").join("/"))?.[1];
    if (folder && folder !== doc.topic.id) errors.push(`this lesson is for "${doc.topic.id}" but sits in the folder "${folder}"`);
    const topic = catalogue().get(doc.topic.id);
    if (!topic) errors.push(`topic id "${doc.topic.id}" is not in content/topics.json`);
    else {
      if (topic.area !== doc.topic.area) errors.push(`topic area "${doc.topic.area}" doesn't match the catalogue ("${topic.area}")`);
      if (topic.tags.join() !== doc.topic.tags.join()) errors.push(`topic tags don't match the catalogue (${topic.tags.join(", ")})`);
    }
    for (const id of doc.related) {
      if (id === doc.topic.id) errors.push(`related lists the lesson's own topic "${id}"`);
      else if (catalogue().size && !catalogue().has(id)) errors.push(`related topic "${id}" is not in the catalogue`);
    }

    // Page order: intro, lessons with one check in the middle, connections, quiz, summary, sources.
    const pages = doc.pages;
    const types = pages.map((p) => p.type);
    for (const d of duplicates(pages.map((p) => p.id))) errors.push(`duplicate page id "${d}"`);
    const tail = ["connections", "quiz", "summary", "sources"];
    tail.forEach((t, k) => {
      const at = types.length - tail.length + k;
      if (types[at] !== t) errors.push(`page ${at + 1} must be "${t}", got "${types[at]}"`);
    });
    if (types[0] !== "intro") errors.push(`first page must be "intro", got "${types[0]}"`);
    const middle = types.slice(1, -tail.length);
    middle.forEach((t, k) => { if (t !== "lesson" && t !== "check") errors.push(`page ${k + 2} must be "lesson" or "check", got "${t}"`); });
    const lessonCount = middle.filter((t) => t === "lesson").length;
    if (lessonCount < 4) errors.push(`needs at least 4 lesson pages, has ${lessonCount}`);
    if (middle.filter((t) => t === "check").length !== 1) errors.push(`needs exactly one "check" page`);
    else if (middle[0] === "check" || middle.at(-1) === "check") errors.push(`the "check" page must sit between lesson pages`);

    // Questions: the answer must be one of the options.
    const questions = pages.flatMap((p) => (p.type === "check" ? [p.question] : p.type === "quiz" ? p.questions : []));
    for (const q of questions) {
      if (q.answerIndex >= q.options.length) errors.push(`question "${q.prompt.slice(0, 40)}": answerIndex ${q.answerIndex} is not one of its ${q.options.length} options`);
      checkRefs(q.sourceIds || [], `question "${q.prompt.slice(0, 40)}"`);
    }

    // Connections point at real areas and topics.
    for (const c of pages.find((p) => p.type === "connections")?.items ?? []) {
      if (catalogueAreas.size && !catalogueAreas.has(c.area)) errors.push(`connection "${c.title}": unknown area "${c.area}"`);
      if (c.topicId && catalogue().size && !catalogue().has(c.topicId)) errors.push(`connection "${c.title}": topic "${c.topicId}" is not in the catalogue`);
    }

    // Citations and images. Every paragraph must cite a source.
    for (const p of pages) {
      if (!p.blocks) continue;
      checkRefs(collectSourceIds(p.blocks), `page "${p.id}"`);
      checkImages(p.blocks, `page "${p.id}"`);
      for (const b of p.blocks) if (b.type === "paragraph" && !b.sourceIds?.length) errors.push(`page "${p.id}": a paragraph has no source ("${b.text.slice(0, 40)}…")`);
    }

    // Sources: several kinds, not one encyclopedia (tools/sourcing.mjs).
    if (doc.sources.length < 1) errors.push("needs sources");
    for (const p of sourcingReport(doc).problems) (p.rule && STRICT_SOURCES ? errors : warnings).push(`sources: ${p.text}`);

    // Length: about 6 to 7 minutes of reading (at about 215 words a minute).
    const plain = (t) => String(t ?? "").replace(/\*\*?/g, "");
    const count = (t) => (plain(t).trim().match(/\S+/g) || []).length;
    const blockWords = (b) => {
      switch (b.type) {
        case "paragraph": case "callout": case "heading": case "quote": return count(b.text);
        case "list": return b.items.reduce((n, i) => n + count(i), 0);
        case "keyTerm": return count(b.term) + count(b.definition);
        case "bigNumber": return count(b.value) + count(b.label);
        case "timeline": return b.items.reduce((n, i) => n + count(i.when) + count(i.text), 0);
        case "mythFact": return count(b.myth) + count(b.fact);
        case "comparison": return count(b.leftTitle) + count(b.rightTitle) + b.rows.reduce((n, r) => n + count(r.label) + count(r.left) + count(r.right), 0);
        case "image": return count(b.caption);
        default: return 0;
      }
    };
    const pageWords = (p) => {
      if (p.blocks) return p.blocks.reduce((n, b) => n + blockWords(b), 0);
      if (p.type === "connections") return count(p.intro) + p.items.reduce((n, c) => n + count(c.title) + count(c.why), 0);
      return 0;
    };
    let reading = 0;
    for (const p of pages) {
      const w = pageWords(p);
      reading += w;
      if (w > 400) errors.push(`page "${p.id}" has ${w} words; the limit is 400`);
      else if (w > 320) warnings.push(`page "${p.id}" has ${w} words; about 250 is the target`);
    }
    if (reading < 900 || reading > 2000) errors.push(`the lesson has ${reading} words of reading; it should be about 1,400 (6 to 7 minutes)`);
    else if (reading < 1250 || reading > 1550) warnings.push(`the lesson has ${reading} words of reading; about 1,400 is the target`);
    const minutes = Math.round(reading / 215 + 3);
    if (Math.abs(minutes - doc.topic.estimatedMinutes) > 2) warnings.push(`estimatedMinutes is ${doc.topic.estimatedMinutes} but the length suggests about ${minutes}`);
    console.log(`    ${reading} words of reading (about ${(reading / 215).toFixed(1)} min), ${questions.length} questions, ${doc.sources.length} sources`);
  }

  for (const id of sourceIds) {
    if (!used.has(id)) warnings.push(`source "${id}" is listed but never cited`);
  }
  return { errors, warnings };
}

// Arguments may be files or folders (searched for .json files), e.g. a
// checkout of the content repository.
const files = PATHS.length
  ? PATHS.flatMap((p) => (statSync(resolve(p)).isDirectory() ? findJson(resolve(p)) : [resolve(p)]))
  : [...findJson(join(root, "content")), join(root, "web", "changelog.json")];

let failed = 0;
for (const file of files) {
  const name = relative(root, file);
  let doc;
  try {
    doc = readJson(file);
  } catch (e) {
    console.log(`✗ ${name}\n    invalid JSON: ${e.message}`);
    failed++;
    continue;
  }
  const validate = validators[doc.kind];
  if (!validate) {
    console.log(`✗ ${name}\n    unknown "kind": ${JSON.stringify(doc.kind)}`);
    failed++;
    continue;
  }
  const errors = [];
  if (!validate(doc)) {
    for (const e of validate.errors) errors.push(`${e.instancePath || "/"} ${e.message}`);
  }
  const extra = errors.length ? { errors: [], warnings: [] } : semanticChecks(doc, file);
  errors.push(...extra.errors);

  console.log(`${errors.length ? "✗" : "✓"} ${name} (${doc.kind})`);
  for (const e of errors) console.log(`    error: ${e}`);
  for (const w of extra.warnings) console.log(`    warning: ${w}`);
  if (errors.length) failed++;
}

// The news feed hosts the app may fetch must match web/news-sources.js (only when validating the app).
if (!PATHS.length) {
  const { FEED_HOSTS } = await import(pathToFileURL(join(root, "web", "news-sources.js")).href);
  const cap = readJson(join(root, "src-tauri", "capabilities", "default.json"));
  const allowed = (cap.permissions.find((p) => p?.identifier === "http:default")?.allow || []).map((a) => new URL(a.url.replace("/*", "/")).host);
  const missing = FEED_HOSTS.filter((h) => !allowed.includes(h));
  const extra = allowed.filter((h) => !FEED_HOSTS.includes(h));
  const ok = !missing.length && !extra.length;
  console.log(`${ok ? "✓" : "✗"} news feeds: ${FEED_HOSTS.length} hosts, matching src-tauri/capabilities/default.json`);
  if (missing.length) console.log(`    error: not allowed in the app (add to capabilities): ${missing.join(", ")}`);
  if (extra.length) console.log(`    error: allowed in the app but not a feed (remove from capabilities): ${extra.join(", ")}`);
  if (!ok) failed++;
}

// The loading-screen lines (only checked when validating the app's own files).
if (!PATHS.length) {
  const { QUOTES, APP_LINES } = await import(pathToFileURL(join(root, "web", "loading-lines.js")).href);
  const problems = [];
  for (const q of QUOTES) {
    if (!q.text || !q.by || !q.source) problems.push(`quote needs text, by and source: ${JSON.stringify(q).slice(0, 60)}`);
    if (q.text && q.text.length > 160) problems.push(`quote too long for the loading screen (${q.text.length} characters): ${q.text.slice(0, 40)}…`);
  }
  for (const l of APP_LINES) if (typeof l !== "string" || !l || l.length > 100) problems.push(`app line empty or over 100 characters: ${String(l).slice(0, 40)}`);
  console.log(`${problems.length ? "✗" : "✓"} web/loading-lines.js (${QUOTES.length} quotes, ${APP_LINES.length} app lines)`);
  for (const p of problems) console.log(`    error: ${p}`);
  if (problems.length) failed++;
}

console.log(`\n${files.length - failed}/${files.length} file(s) valid`);
process.exit(failed ? 1 : 0);
