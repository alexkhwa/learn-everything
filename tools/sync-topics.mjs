#!/usr/bin/env node
// Copies the master topic catalogue from the content repository into
// content/topics.json, the copy built into the app for first launch and
// offline use. The content repository's copy is the master because the daily
// task updates its `used` flags.
//
// Usage: node tools/sync-topics.mjs [path to learn-everything-content-public]
//        (default: ../learn-everything-content-public next to this repository)

import { copyFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentRepo = resolve(process.argv[2] || join(root, "..", "learn-everything-content-public"));
const from = join(contentRepo, "topics.json");
if (!existsSync(from)) {
  console.error(`Not found: ${from}\nClone the content repository next to this one, or pass its path.`);
  process.exit(1);
}
copyFileSync(from, join(root, "content", "topics.json"));
console.log(`Copied ${from} -> content/topics.json`);
const bites = join(contentRepo, "bites.json");
if (existsSync(bites)) {
  copyFileSync(bites, join(root, "content", "bites.json"));
  console.log(`Copied ${bites} -> content/bites.json`);
}
