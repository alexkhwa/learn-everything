#!/usr/bin/env node
// Validates daily content files against the JSON Schemas in schemas/,
// then runs checks a schema cannot express (source references, page order).
//
// Usage:
//   node tools/validate.mjs                 # every *.json under content/
//   node tools/validate.mjs path/to/file.json ...

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false, strictTuples: false });
addFormats(ajv);
for (const name of ["common", "world-today", "daily-learn", "topics", "ratings", "manifest", "changelog"]) {
  ajv.addSchema(readJson(join(root, "schemas", `${name}.schema.json`)));
}
const validators = {
  "world-today": ajv.getSchema("https://learn-everything.local/schemas/world-today.schema.json"),
  "daily-learn": ajv.getSchema("https://learn-everything.local/schemas/daily-learn.schema.json"),
  topics: ajv.getSchema("https://learn-everything.local/schemas/topics.schema.json"),
  ratings: ajv.getSchema("https://learn-everything.local/schemas/ratings.schema.json"),
  manifest: ajv.getSchema("https://learn-everything.local/schemas/manifest.schema.json"),
  changelog: ajv.getSchema("https://learn-everything.local/schemas/changelog.schema.json"),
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

let catalogueIds;
function catalogue() {
  if (!catalogueIds) {
    try { catalogueIds = new Set(readJson(join(root, "content", "topics.json")).topics.map((t) => t.id)); }
    catch { catalogueIds = new Set(); }
  }
  return catalogueIds;
}

function semanticChecks(doc, file) {
  if (doc.kind === "topics") return topicChecks(doc);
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
    const paths = [doc.topics, ...doc.days.flatMap((d) => [d.worldToday, d.dailyLearn])].filter(Boolean);
    for (const p of paths) if (!existsSync(join(dirname(file), p))) errors.push(`file not found: ${p}`);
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

  const checkImages = (blocks, where) => {
    for (const b of blocks) {
      if (b.type === "image" && !/^https?:\/\//.test(b.url)) {
        const p = join(dirname(file), b.url);
        if (!existsSync(p)) errors.push(`${where}: image file not found: ${b.url}`);
      }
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

  if (doc.kind === "daily-learn") {
    if (!catalogue().has(doc.topic.id)) errors.push(`topic id "${doc.topic.id}" is not in content/topics.json`);
    const pages = doc.pages;
    const types = pages.map((p) => p.type);
    for (const d of duplicates(pages.map((p) => p.id))) errors.push(`duplicate page id "${d}"`);
    if (types[0] !== "intro") errors.push(`first page must be "intro", got "${types[0]}"`);
    if (types.at(-2) !== "summary") errors.push(`second-last page must be "summary", got "${types.at(-2)}"`);
    if (types.at(-1) !== "sources") errors.push(`last page must be "sources", got "${types.at(-1)}"`);
    types.slice(1, -2).forEach((t, i) => {
      if (t !== "lesson") errors.push(`page ${i + 2} must be "lesson", got "${t}"`);
    });
    if (!types.slice(1, -2).length) errors.push(`needs at least one "lesson" page`);
    for (const p of pages) {
      if (p.blocks) {
        checkRefs(collectSourceIds(p.blocks), `page "${p.id}"`);
        checkImages(p.blocks, `page "${p.id}"`);
      }
    }
  }

  for (const id of sourceIds) {
    if (!used.has(id)) warnings.push(`source "${id}" is listed but never cited`);
  }
  return { errors, warnings };
}

// Arguments may be files or folders (searched for .json files), e.g. a
// checkout of the content repository.
const files = process.argv.length > 2
  ? process.argv.slice(2).flatMap((p) => (statSync(resolve(p)).isDirectory() ? findJson(resolve(p)) : [resolve(p)]))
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

console.log(`\n${files.length - failed}/${files.length} file(s) valid`);
process.exit(failed ? 1 : 0);
