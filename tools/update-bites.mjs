#!/usr/bin/env node
// Builds bites.json, the pool behind the home page carousel, in the content
// repository. A bite is the short trailer card (about 70 words) that each
// lesson carries in its `bite` field. This reads every published lesson,
// adds or refreshes its bite, keeps the others, and makes sure manifest.json
// points at bites.json.
//
// Usage: node tools/update-bites.mjs [path to content repository] [--previews N]
//        (default: ../learn-everything-content-public next to this repository)
//
// --previews N adds up to N placeholder cards for topics without a lesson yet,
// using the topic's one-line hook, spread across different areas. They show as
// "Preview · lesson coming soon" and are replaced when that topic gets a lesson.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const previewsAt = args.indexOf("--previews");
const previewCount = previewsAt >= 0 ? Number(args[previewsAt + 1]) : 0;
const repo = resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--previews") || join(root, "..", "learn-everything-content-public"));

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const manifestPath = join(repo, "manifest.json");
if (!existsSync(manifestPath)) { console.error(`No manifest.json in ${repo}`); process.exit(1); }
const manifest = readJson(manifestPath);
const topics = readJson(join(repo, manifest.topics || "topics.json")).topics;
const byId = new Map(topics.map((t) => [t.id, t]));

const bitesPath = join(repo, "bites.json");
const existing = existsSync(bitesPath) ? readJson(bitesPath).bites : [];
const pool = new Map(existing.map((b) => [b.topicId, b]));

// One bite per published lesson.
let fromLessons = 0;
for (const day of manifest.days) {
  if (!day.dailyLearn) continue;
  const lesson = readJson(join(repo, day.dailyLearn));
  const t = byId.get(lesson.topic.id);
  if (!t || !lesson.bite?.text) { console.warn(`Skipping ${day.date}: no catalogue topic or no bite`); continue; }
  pool.set(t.id, { topicId: t.id, title: lesson.topic.title, area: t.area, tags: t.tags, text: lesson.bite.text, lessonDate: day.date });
  fromLessons++;
}

// Optional placeholders, one per area, until there are enough real bites.
if (previewCount > 0) {
  const have = new Set(pool.keys());
  const byArea = new Map();
  for (const t of topics) if (!have.has(t.id) && t.level !== "known") (byArea.get(t.area) ?? byArea.set(t.area, []).get(t.area)).push(t);
  let added = 0;
  for (let round = 0; added < previewCount && round < 3; round++) {
    for (const list of byArea.values()) {
      if (added >= previewCount) break;
      const t = list[round * 7 % Math.max(list.length, 1)];
      if (t && !pool.has(t.id)) { pool.set(t.id, { topicId: t.id, title: t.title, area: t.area, tags: t.tags, text: t.hook, preview: true }); added++; }
    }
  }
}

const bites = [...pool.values()].sort((a, b) => (b.lessonDate || "").localeCompare(a.lessonDate || "") || a.topicId.localeCompare(b.topicId));
writeFileSync(bitesPath, JSON.stringify({ schemaVersion: 1, kind: "bites", updatedAt: new Date().toISOString(), bites }, null, 2) + "\n");
if (manifest.bites !== "bites.json") {
  manifest.bites = "bites.json";
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
console.log(`Wrote ${bitesPath}: ${bites.length} bites (${fromLessons} from lessons, ${bites.filter((b) => b.preview).length} previews)`);
