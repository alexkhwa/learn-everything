#!/usr/bin/env node
// Rebuilds the lesson library index (lessons/index.json) in a content repository
// from the published lessons, and keeps the manifest's version numbers right.
//
// Layout of a content repository:
//   manifest.json                  the schedule (date -> lesson + World Today) and versions
//   topics.json                    the topic catalogue
//   lessons/index.json             one entry per published lesson (built by this tool)
//   lessons/<topic>/lesson.json    a lesson, published once, the same for everyone
//   lessons/<topic>/images/        its images
//   days/<date>/world-today.json   that day's World Today
//
// The index entry for a lesson is copied from the lesson itself (its title,
// tags and bite), so nothing is written twice. The app downloads the topic
// catalogue and the index again only when their version rises, so this tool
// raises topicsVersion / libraryVersion exactly when the content changed
// (the `used` flags in topics.json don't count, they change daily).
//
// Usage: node tools/update-library.mjs [path to content repository]
//        (default: ../learn-everything-content-public next to this repository)

import { writeFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readJson } from "./util.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(process.argv[2] || join(root, "..", "learn-everything-content-public"));
const hash = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

const manifestPath = join(repo, "manifest.json");
if (!existsSync(manifestPath)) { console.error(`No manifest.json in ${repo}`); process.exit(1); }
const manifest = readJson(manifestPath);
const catalogue = readJson(join(repo, manifest.topics || "topics.json"));
const byId = new Map(catalogue.topics.map((t) => [t.id, t]));

// One entry per lesson folder.
const lessonsDir = join(repo, "lessons");
const entries = [];
for (const dir of existsSync(lessonsDir) ? readdirSync(lessonsDir).sort() : []) {
  const file = join(lessonsDir, dir, "lesson.json");
  if (!existsSync(file)) continue;
  const lesson = readJson(file);
  const t = byId.get(lesson.topic.id);
  if (!t) { console.warn(`Skipping lessons/${dir}: topic "${lesson.topic.id}" is not in the catalogue`); continue; }
  if (!lesson.bite?.text) { console.warn(`Skipping lessons/${dir}: it has no bite`); continue; }
  const scheduled = manifest.days.find((d) => d.topicId === t.id)?.date;
  entries.push({
    topicId: t.id, title: lesson.topic.title, area: t.area, tags: t.tags, text: lesson.bite.text,
    lessonPath: `lessons/${dir}/lesson.json`, revision: lesson.revision ?? 1, lessonDate: scheduled ?? lesson.date,
    ...(lesson.newsHooks?.length ? { newsHooks: lesson.newsHooks } : {}),
  });
}
entries.sort((a, b) => b.lessonDate.localeCompare(a.lessonDate) || a.topicId.localeCompare(b.topicId));

// The index (area names are copied from the catalogue so the home page needn't load it).
const indexPath = join(lessonsDir, "index.json");
const content = { areas: catalogue.areas, lessons: entries };
const libraryHash = hash(content);
const indexDoc = { schemaVersion: 1, kind: "library", ...content };
writeFileSync(indexPath, JSON.stringify(indexDoc, null, 2) + "\n");

// Versions: raise only when the content changed.
const topicsHash = hash({ areas: catalogue.areas, tagVocabulary: catalogue.tagVocabulary, topics: catalogue.topics.map(({ used, ...t }) => t) });
let changed = [];
if (manifest.topicsHash !== topicsHash) { manifest.topicsVersion = (manifest.topicsVersion ?? 0) + 1; manifest.topicsHash = topicsHash; changed.push(`topics -> v${manifest.topicsVersion}`); }
if (manifest.libraryHash !== libraryHash) { manifest.libraryVersion = (manifest.libraryVersion ?? 0) + 1; manifest.libraryHash = libraryHash; changed.push(`library -> v${manifest.libraryVersion}`); }
manifest.topics = manifest.topics || "topics.json";
manifest.library = "lessons/index.json";
delete manifest.bites;
const ordered = {};
for (const k of ["schemaVersion", "kind", "name", "updatedAt", "latest", "topics", "topicsVersion", "topicsHash", "library", "libraryVersion", "libraryHash", "days"]) if (k in manifest) ordered[k] = manifest[k];
writeFileSync(manifestPath, JSON.stringify({ ...ordered, ...Object.fromEntries(Object.entries(manifest).filter(([k]) => !(k in ordered))) }, null, 2) + "\n");
console.log(`Wrote ${indexPath}: ${entries.length} lesson${entries.length === 1 ? "" : "s"}. ${changed.length ? "Raised " + changed.join(", ") : "Versions unchanged"}.`);
