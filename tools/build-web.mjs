#!/usr/bin/env node
// Assembles the files the desktop app ships with into dist/:
//   web/      -> dist/
//   content/  -> dist/content/
// This is the same layout tools/serve.mjs serves in the browser preview.
//
// The page scripts are bundled and minified (one file per page plus shared
// chunks, so a page only loads what it uses) and the style sheets minified.
// Pass --plain to skip that and copy the sources as they are.

import { rmSync, cpSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { build } from "esbuild";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
const plain = process.argv.includes("--plain");
// When bundling, the page scripts are written by esbuild below instead of copied.
cpSync(join(root, "web"), dist, { recursive: true, filter: (src) => plain || !/[\\/]web[\\/][^\\/]+\.js$/.test(src) });
cpSync(join(root, "content"), join(dist, "content"), { recursive: true });
if (!plain) {
  const pages = ["home", "daily-learn", "world-today", "whats-new", "statistics"].map((n) => join(root, "web", `${n}.js`));
  await build({
    entryPoints: pages,
    outdir: dist,
    bundle: true,
    splitting: true,
    format: "esm",
    minify: true,
    target: "es2022",
    legalComments: "none",
    logLevel: "warning",
  });
  await build({ entryPoints: [join(root, "web", "styles.css"), join(root, "web", "fonts", "fonts.css")], outdir: dist, outbase: join(root, "web"), minify: true, allowOverwrite: true, logLevel: "warning", loader: { ".woff2": "copy" }, bundle: false });
  // The remaining plain scripts are tiny: minify them in place.
  await build({ entryPoints: [join(root, "web", "settings-boot.js")], outdir: dist, minify: true, allowOverwrite: true, logLevel: "warning" });
}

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
