#!/usr/bin/env node
// Assembles the files the desktop app ships with into dist/:
//   web/      -> dist/
//   content/  -> dist/content/
// This is the same layout tools/serve.mjs serves in the browser preview.

import { rmSync, cpSync, mkdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(join(root, "web"), dist, { recursive: true });
cpSync(join(root, "content"), join(dist, "content"), { recursive: true });
console.log(`Built ${dist}`);
