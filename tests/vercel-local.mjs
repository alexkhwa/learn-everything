// Runs the built site the way Vercel serves it: dist/ with the headers from
// vercel.json, and /__feed handled by api/feed.js. For checking the web version
// locally (node tests/vercel-local.mjs [port]; build first with npm run build:web).
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, extname, resolve, sep, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import handler from "../api/feed.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const config = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const port = Number(process.argv[2] || 8100);

const headersFor = (path) => config.headers.filter((h) => new RegExp(`^${h.source.replace(/\(\.\*\)/g, ".*")}$`).test(path)).flatMap((h) => h.headers);

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  for (const { key, value } of headersFor(url.pathname)) res.setHeader(key, value);
  if (url.pathname === "/__feed") {
    // A minimal stand-in for Vercel's Node response helpers.
    res.status = (c) => { res.statusCode = c; return res; };
    res.send = (b) => { res.end(b); return res; };
    return handler(req, res);
  }
  let path = resolve(join(dist, decodeURIComponent(url.pathname)));
  if (path !== dist && !path.startsWith(dist + sep)) { res.writeHead(403).end(); return; }
  try {
    if ((await stat(path)).isDirectory()) path = join(path, "index.html");
    res.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream" });
    res.end(await readFile(path));
  } catch { res.writeHead(404).end("Not found"); }
}).listen(port, () => console.log(`Vercel-like site on http://localhost:${port}`));
