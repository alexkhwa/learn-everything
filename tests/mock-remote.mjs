import { createServer } from "node:http"; import { readFileSync, existsSync, statSync } from "node:fs"; import { join, extname } from "node:path";
const root = process.argv[2];
const types = { ".json": "application/json", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
createServer((q, r) => { const f = join(root, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404, { "Access-Control-Allow-Origin": "*" }); return r.end("nf"); }
  r.writeHead(200, { "Access-Control-Allow-Origin": "*", "Content-Type": types[extname(f)] || "text/plain" }); r.end(readFileSync(f)); }).listen(8002);
