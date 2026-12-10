// The web version's feed relay (Vercel serverless function), reached at /__feed?url=…
//
// Browsers don't let a web page read another site's RSS feed, so the website
// asks this function, which fetches the feed and passes it on. The desktop
// app doesn't need it (it fetches feeds itself). Only the feeds the app lists
// (web/news-sources.js) are relayed, nothing else. Vercel's edge cache keeps
// each feed for 10 minutes, so the news sites see one request per feed per
// 10 minutes, however many people read. Nothing about the reader is kept.

import { FEEDS } from "../web/news-sources.js";

const ALLOWED = new Set(FEEDS.map((f) => f.url));

export default async function handler(req, res) {
  const want = new URL(req.url, "http://x").searchParams.get("url") || "";
  if (!ALLOWED.has(want)) return res.status(403).send("Not an allowed feed");
  try {
    const r = await fetch(want, { headers: { "User-Agent": "Mozilla/5.0 (Learn Everything; news reader)" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(502).send(`The feed answered ${r.status}`);
    const body = await r.text();
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1800");
    return res.status(200).send(body);
  } catch (err) {
    return res.status(502).send(`Couldn't reach the feed: ${err.message}`);
  }
}
