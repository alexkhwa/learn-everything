#!/usr/bin/env node
// Assembles the files the desktop app ships with into dist/:
//   web/      -> dist/
//   content/  -> dist/content/
// This is the same layout tools/serve.mjs serves in the browser preview.

import { rmSync, cpSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(join(root, "web"), dist, { recursive: true });
cpSync(join(root, "content"), join(dist, "content"), { recursive: true });
// The version shown in the app (home page, Settings, sidebar). Cloud builds
// write web/version.json themselves with a build number; for a local build,
// write one from tauri.conf.json, marked as a local build.
if (!existsSync(join(dist, "version.json"))) {
  const version = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8")).version;
  let commit = "";
  try { commit = execSync("git rev-parse --short HEAD", { cwd: root }).toString().trim(); } catch {}
  writeFileSync(join(dist, "version.json"), JSON.stringify({ version, commit, builtAt: new Date().toISOString(), local: true }) + "\n");
}
console.log(`Built ${dist}`);
