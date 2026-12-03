#!/usr/bin/env node
// Publishes the content repository (lessons, World Today, topics, manifest).
//
//   npm run publish                 send to the `review` branch (default)
//   npm run publish -- --main       send straight to `main` (what the app reads)
//   npm run publish -- --dry-run    do everything except commit and push
//   npm run publish -- --content <folder>   content repository (default: ../learn-everything-content-public)
//   npm run publish -- -m "message"         commit message
//   npm run publish -- --remote <url|name>  push somewhere else (used by tests)
//
// It uses your own git login (the same one you use to push anything), so
// there is no key or password inside the app or in any file. Steps:
//   1. rebuild the lesson library and manifest from the lesson folders,
//   2. check every file against the schemas (stops here if anything is wrong),
//   3. scan the files that would be published for anything that looks like a
//      password, key or email address (stops here if anything does),
//   4. commit and push, then say what to do next.
//
// The app only ever reads `main`. Publishing to `review` changes nothing for
// readers until you merge the review branch into main on GitHub ("Create a
// merge commit", not squash, so later publishes stay in step).

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const dryRun = flag("--dry-run");
const toMain = flag("--main");
const target = toMain ? "main" : "review";
const repo = resolve(value("--content") || join(here, "..", "learn-everything-content-public"));
const remote = value("--remote") || "origin";
const message = value("-m");

const fail = (text) => { console.error(`\n✗ ${text}`); process.exit(1); };
const step = (text) => console.log(`\n• ${text}`);
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" }).trim();
const gitTry = (...a) => { try { return git(...a); } catch { return null; } };

if (!existsSync(join(repo, ".git"))) fail(`${repo} is not a git repository. Pass the content repository with --content <folder>.`);
if (!existsSync(join(repo, "manifest.json"))) fail(`No manifest.json in ${repo}: is that the content repository?`);

// 1. Rebuild the library index and manifest.
step("Updating the lesson library and manifest");
let r = spawnSync(process.execPath, [join(here, "tools", "update-library.mjs"), repo], { stdio: "inherit" });
if (r.status !== 0) fail("Updating the library failed (see above).");

// 2. Validate everything.
step("Checking every file against the schemas");
r = spawnSync(process.execPath, [join(here, "tools", "validate.mjs"), repo], { stdio: "inherit" });
if (r.status !== 0) fail("Validation failed (see above). Nothing was published.");

// 3. Stage and scan for private information.
git("add", "-A");
const changed = git("diff", "--cached", "--name-status");
// A commit may already exist from an earlier run whose push failed.
const remoteTip = (gitTry("ls-remote", remote, `refs/heads/${target}`) || "").split(/\s/)[0];
const unpushed = !changed && remoteTip !== git("rev-parse", "HEAD");
if (!changed && !unpushed) {
  console.log("\nNothing to publish: the content repository has no changes.");
  process.exit(0);
}
if (unpushed) console.log(`\nNothing new to commit, but ${target} on ${remote} is not up to date with your last commit: pushing that.`);
if (changed) {
  step("Changes to publish:");
  console.log(changed.split("\n").map((l) => "    " + l).join("\n"));
}

const PATTERNS = [
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, "an email address"],
  [/gh[pousr]_[A-Za-z0-9]{20,}/, "a GitHub token"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/(password|passwd|secret|api[_-]?key)\s*[:=]\s*["']?[^\s"']{6,}/i, "something that looks like a password or key"],
  [/\b(?:[A-Z]:\\Users\\|\/Users\/|\/home\/)[A-Za-z0-9._-]+/, "a path on someone's computer"],
];
const added = git("diff", "--cached", "-U0", "--no-color").split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
const hits = [];
for (const line of added) for (const [re, what] of PATTERNS) if (re.test(line)) hits.push(`${what}: ${line.slice(1, 90)}`);
if (hits.length) {
  git("reset", "-q");
  fail(`Possible private information in the files to publish, so nothing was published:\n  - ${hits.join("\n  - ")}\nRemove it (or tell me if it is a false alarm) and run again.`);
}

if (dryRun) {
  git("reset", "-q");
  console.log(`\nDry run: everything checks out. Would commit and push to "${target}". Nothing was committed or pushed.`);
  process.exit(0);
}

// 4. Commit and push.
const summary = message || `Publish content ${new Date().toISOString().slice(0, 10)}`;
if (changed) {
  step(`Committing: ${summary}`);
  git("commit", "-q", "-m", summary);
}

step(`Pushing to ${remote}/${target}`);
const branch = git("rev-parse", "--abbrev-ref", "HEAD");
const refspec = `${branch}:refs/heads/${target}`;
// `review` is a staging branch that is rewritten to match your latest work; `main` must only move forward.
// The lease names the branch tip we just looked up, so it works even when this folder has never fetched `review`.
let lease = [];
if (!toMain) {
  const tip = git("ls-remote", remote, `refs/heads/${target}`).split(/\s+/)[0];
  lease = tip ? [`--force-with-lease=refs/heads/${target}:${tip}`] : [];
}
const push = spawnSync("git", ["push", ...lease, remote, refspec], { cwd: repo, stdio: "inherit" });
if (push.status !== 0) {
  fail(toMain
    ? `The push to main was refused. If main has changed on GitHub, run "git pull" in ${repo} first.`
    : "The push was refused. Check your GitHub login (try pushing from that folder by hand), then run again.");
}

console.log(toMain
  ? "\n✓ Published to main. The app picks it up the next time it checks for content."
  : "\n✓ Sent to the review branch. Nothing changes in the app until you merge it:\n  GitHub → the content repository → Pull requests → New → base: main, compare: review → merge (use \"Create a merge commit\").\n  Then run \"git pull\" in the content folder so your copy catches up.");
