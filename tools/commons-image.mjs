#!/usr/bin/env node
// Finds and downloads images from Wikimedia Commons for lessons.
//
//   node tools/commons-image.mjs search "<words>" [--limit 8]
//        lists matching files with their licence, so you can choose
//   node tools/commons-image.mjs get "File:Name.jpg" --out <folder> [--name hero.jpg] [--width 800]
//        downloads the original and saves a resized .jpg (at most 200 KB; needs ImageMagick)
//        and prints the `credit` block to paste into the lesson
//
// Only public domain, CC0, CC BY and CC BY-SA files are accepted. Requests go
// one at a time, with pauses and retries, because Commons limits how fast
// anonymous clients may ask. No personal information is sent.

import { writeFileSync, mkdirSync, statSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const UA = "LearnEverythingDemo/0.1 (educational app; image fetch tool)";
const API = "https://commons.wikimedia.org/w/api.php";
const MAX_BYTES = 200 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (lic) => /^(public domain|pd|cc0|cc[ -]by(?!-n)(?!.*-nc)(?!.*-nd)|cc[ -]by-sa(?!.*-nc)(?!.*-nd))/i.test(lic) && !/-nc|-nd/i.test(lic);

// Uses curl so it follows the computer's proxy settings (Node's own fetch does not).
async function fetchRetry(url, binary = false) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = spawnSync("curl", ["-sS", "-m", "60", "-A", UA, "-w", "\n%{http_code}", url], { maxBuffer: 50 * 1024 * 1024 });
    if (r.status !== 0) throw new Error(`curl failed for ${url}: ${r.stderr.toString().trim()}`);
    const all = r.stdout;
    const nl = all.lastIndexOf(10);
    const status = Number(all.subarray(nl + 1).toString());
    const body = all.subarray(0, nl);
    if (status === 200) return binary ? Buffer.from(body) : JSON.parse(body.toString());
    if (status !== 429 && status < 500) throw new Error(`HTTP ${status} for ${url}`);
    await sleep(Math.min(60000, 8000 * (attempt + 1)));
  }
  throw new Error(`Gave up after repeated rate limiting: ${url}`);
}
// Credits in the form the lesson schema expects ("CC0 1.0", https links).
const tidyLicence = (l) => (/^cc0$/i.test(l) ? "CC0 1.0" : /^public domain/i.test(l) ? "Public domain" : l);
const tidyUrl = (u) => (u ? u.replace(/^http:\/\//, "https://") : "");
const strip = (h) => String(h ?? "").replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();

async function info(title, width) {
  const q = new URLSearchParams({ action: "query", format: "json", titles: title, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: String(width), iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|DateTimeOriginal|AttributionRequired" });
  const data = await fetchRetry(`${API}?${q}`);
  const page = Object.values(data.query.pages)[0];
  const ii = page?.imageinfo?.[0];
  if (!ii) throw new Error(`No such file: ${title}`);
  const m = ii.extmetadata || {};
  return { page, ii, licence: strip(m.LicenseShortName?.value), licenceUrl: strip(m.LicenseUrl?.value), artist: strip(m.Artist?.value), desc: strip(m.ImageDescription?.value) };
}

const [cmd, arg, ...rest] = process.argv.slice(2);
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d);

if (cmd === "search") {
  const q = new URLSearchParams({ action: "query", format: "json", list: "search", srsearch: arg, srnamespace: "6", srlimit: opt("--limit", "8") });
  const hits = (await fetchRetry(`${API}?${q}`)).query.search;
  for (const h of hits) {
    await sleep(2500);
    try {
      const i = await info(h.title, 400);
      console.log(`${ok(i.licence) ? "OK " : "NO "} ${h.title}\n     ${i.licence} | ${i.ii.width}x${i.ii.height} | ${i.ii.mime} | ${i.artist.slice(0, 60)}\n     ${i.desc.slice(0, 110)}`);
    } catch (e) { console.log(`?? ${h.title}: ${e.message}`); }
  }
} else if (cmd === "get") {
  // Downloads Commons' own scaled copy (or the original, if there isn't one),
  // then makes sure it is a .jpg of at most 200 KB with ImageMagick.
  const out = opt("--out", ".");
  const start = Number(opt("--width", "800"));
  const i = await info(arg, start);
  if (!ok(i.licence)) throw new Error(`Licence not allowed: ${i.licence}`);
  mkdirSync(out, { recursive: true });
  const name = opt("--name", "image.jpg");
  const tmp = join(tmpdir(), `commons-${process.pid}-${Date.now()}`);
  await sleep(2500);
  writeFileSync(tmp, await fetchRetry(i.ii.thumburl || i.ii.url, true));
  const magick = ["magick", "convert"].find((c) => spawnSync(c, ["-version"]).status === 0);
  if (!magick) throw new Error("ImageMagick (magick or convert) is needed to resize images");
  const dest = join(out, name);
  let done = false;
  for (let width = start; width >= 300 && !done; width -= 100) {
    for (const quality of [82, 74, 66, 58]) {
      const r = spawnSync(magick, [`${tmp}[0]`, "-auto-orient", "-background", "white", "-flatten", "-resize", `${width}x>`, "-strip", "-interlace", "Plane", "-quality", String(quality), dest]);
      if (r.status !== 0) throw new Error(`resize failed: ${r.stderr}`);
      if (statSync(dest).size <= MAX_BYTES) { done = true; break; }
    }
  }
  unlinkSync(tmp);
  if (!done) throw new Error("Could not get it under 200 KB");
  const identify = magick === "magick" ? ["magick", ["identify"]] : ["identify", []];
  const dim = spawnSync(identify[0], [...identify[1], "-format", "%w %h", dest], { encoding: "utf8" }).stdout.trim().split(" ").map(Number);
  const credit = {
    title: arg.replace(/^File:/, ""),
    author: i.artist || "Unknown",
    license: tidyLicence(i.licence),
    licenseUrl: tidyUrl(i.licenceUrl) || "https://commons.wikimedia.org/wiki/Commons:Licensing",
    sourceUrl: i.page.canonicalurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(arg.replace(/ /g, "_"))}`,
    retrievedAt: new Date().toISOString().slice(0, 10),
  };
  console.log(JSON.stringify({ saved: dest, bytes: statSync(dest).size, width: dim[0], height: dim[1], credit, description: i.desc }, null, 2));
} else if (cmd === "link") {
  // No download: prints the address of Commons' own scaled copy (on
  // upload.wikimedia.org) and the credit, for a lesson that loads the picture
  // when it is shown instead of storing it in the content repository.
  const i = await info(arg, Number(opt("--width", "800")));
  if (!ok(i.licence)) throw new Error(`Licence not allowed: ${i.licence}`);
  const url = (i.ii.thumburl || i.ii.url).split("?")[0]; // without Wikimedia's tracking parameters
  if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(url)) throw new Error(`Unexpected image address: ${url}`);
  const credit = {
    title: arg.replace(/^File:/, ""),
    author: i.artist || "Unknown",
    license: tidyLicence(i.licence),
    licenseUrl: tidyUrl(i.licenceUrl) || "https://commons.wikimedia.org/wiki/Commons:Licensing",
    sourceUrl: i.page.canonicalurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(arg.replace(/ /g, "_"))}`,
    retrievedAt: new Date().toISOString().slice(0, 10),
  };
  console.log(JSON.stringify({ url, width: i.ii.thumbwidth || i.ii.width, height: i.ii.thumbheight || i.ii.height, credit, description: i.desc }, null, 2));
} else {
  console.error('Usage: commons-image.mjs search "<words>" | get "File:Name.jpg" --out <folder> [--name x.jpg] [--width 800] | link "File:Name.jpg" [--width 800]');
  process.exit(1);
}
