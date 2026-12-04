#!/usr/bin/env node
// Checks the files that go into the installers (dist/, made by build-web.mjs)
// for anything personal: an email address, a token or private key, a path
// from someone's computer, or a saved copy of a reader's data. Run it by hand or
// in the build; it fails (exit 1) if anything is found.
//
//   npm run build:web && node tools/check-dist.mjs

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

const PATTERNS = [
  ["an email address", /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/],
  ["a GitHub or API token", /\b(ghp_|gho_|ghs_|github_pat_|sk-ant-|AKIA)[A-Za-z0-9_]{8,}/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a path from a computer", /(\/home\/[a-z][\w.-]*\/|\/Users\/[A-Za-z][\w.-]*\/|[A-Za-z]:\\Users\\[A-Za-z][\w.-]*\\)/],
  ["a password or key assignment", /\b(password|passwd|api[_-]?key|secret[_-]?key)\s*[:=]\s*["']?[A-Za-z0-9/+_-]{8,}/i],
];
const USER_DATA_FILES = /(^|\/)(ratings|profile|quiz-results)[^/]*\.json$/;
const TEXT = /\.(html|js|css|json|svg|txt|md|webmanifest)$/i;

const problems = [];
let files = 0;
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { walk(path); continue; }
    files += 1;
    const rel = relative(dist, path).split("\\").join("/");
    if (USER_DATA_FILES.test(rel)) problems.push(`${rel}: looks like a reader's saved data`);
    if (!TEXT.test(name)) continue;
    const text = readFileSync(path, "utf8");
    for (const [what, re] of PATTERNS) {
      const m = re.exec(text);
      if (m) problems.push(`${rel}: ${what} ("${m[0].slice(0, 40)}")`);
    }
  }
})(dist);

console.log(`${problems.length ? "✗" : "✓"} dist/: ${files} files checked for personal data`);
for (const p of problems) console.log(`    ${p}`);
process.exit(problems.length ? 1 : 0);
