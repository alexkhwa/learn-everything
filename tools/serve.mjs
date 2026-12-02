#!/usr/bin/env node
// Minimal static file server for previewing the app in a browser.
// Serves web/ at the site root and content/ at /content/, the same layout
// the desktop app is built with (see tools/build-web.mjs).
//
// Usage: node tools/serve.mjs [port]   then open http://localhost:8000/

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname, resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.argv[2] || process.env.PORT || 8000);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const pathname = decodeURIComponent(url.pathname);
  // The browser preview isn't a build: report the configured version, marked as a preview.
  if (pathname === "/version.json" && !existsSync(join(root, "web", "version.json"))) {
    const version = JSON.parse(await readFile(join(root, "src-tauri", "tauri.conf.json"), "utf8")).version;
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ version, preview: true }));
    return;
  }
  const base = pathname.startsWith("/content/") ? root : join(root, "web");
  let path = resolve(join(base, pathname));
  if (path !== base && !path.startsWith(base + sep)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    if ((await stat(path)).isDirectory()) path = join(path, "index.html");
    const body = await readFile(path);
    res.writeHead(200, {
      "Content-Type": types[extname(path)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Serving ${root}\nOpen http://localhost:${port}/`);
});
