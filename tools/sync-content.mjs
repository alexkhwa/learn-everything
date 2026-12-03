#!/usr/bin/env node
// Copies the starter content built into the app (content/) from a content
// repository, so a new install has something to show before it has downloaded
// anything and works fully offline. It mirrors the repository's layout:
// the manifest, the topic catalogue, the lesson library index, and the lesson
// and World Today for the newest N days (default 20).
//
// Usage: node tools/sync-content.mjs [path to content repository] [--days N]
//        (default: ../learn-everything-content-public next to this repository)

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const at = args.indexOf("--days");
const keepDays = at >= 0 ? Number(args[at + 1]) : 20;
const repo = resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--days") || join(root, "..", "learn-everything-content-public"));
if (!existsSync(join(repo, "manifest.json"))) { console.error(`No manifest.json in ${repo}`); process.exit(1); }

const manifest = JSON.parse(readFileSync(join(repo, "manifest.json"), "utf8"));
const out = join(root, "content");
for (const p of ["lessons", "days", "examples", "bites.json"]) rmSync(join(out, p), { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const days = manifest.days.slice(-keepDays);
const starter = { ...manifest, days };
writeFileSync(join(out, "manifest.json"), JSON.stringify(starter, null, 2) + "\n");
cpSync(join(repo, "topics.json"), join(out, "topics.json"));
mkdirSync(join(out, "lessons"), { recursive: true });
cpSync(join(repo, manifest.library), join(out, manifest.library));
for (const d of days) {
  if (d.worldToday) cpSync(join(repo, dirname(d.worldToday)), join(out, dirname(d.worldToday)), { recursive: true });
  if (d.dailyLearn) cpSync(join(repo, dirname(d.dailyLearn)), join(out, dirname(d.dailyLearn)), { recursive: true });
}
console.log(`Copied the manifest, catalogue, library index and ${days.length} day(s) from ${repo} into content/`);
