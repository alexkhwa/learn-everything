import { startTelemetry } from "./telemetry.js";
// Statistics: a ranking of the topic tags by score, where the score is the number
// of thumbs up minus the number of thumbs down. Positive scores are green,
// negative red. Built from the ratings on this device (ratings.js).

import { mountNav, esc } from "./common.js";
import { currentProfile, prettyTag } from "./ratings.js";
import { pageReady } from "./splash.js";

mountNav("statistics");
startTelemetry("statistics"); // anonymous usage, only with permission (telemetry.js)
const body = document.getElementById("stats-body");

/** [{ rank, tag, score }], highest score first. Tags with equal scores share a rank (1, 2, 2, 4). */
function rankTags(tags) {
  const rows = Object.entries(tags || {})
    .filter(([, e]) => e.up + e.down > 0)
    .map(([tag, e]) => ({ tag, score: e.up - e.down }))
    .sort((a, b) => b.score - a.score || prettyTag(a.tag).localeCompare(prettyTag(b.tag)));
  return rows.map((r) => ({ ...r, rank: rows.findIndex((x) => x.score === r.score) + 1 }));
}

try {
  const { profile } = await currentProfile();
  const rows = rankTags(profile.tags);
  body.innerHTML = rows.length
    ? `<table class="rank-table">
        <caption class="visually-hidden">Topics ranked by score: thumbs up minus thumbs down</caption>
        <thead><tr><th scope="col" class="rank-num">Rank</th><th scope="col">Topic</th><th scope="col" class="rank-score">Score</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td class="rank-num${r.rank === 1 ? " top" : ""}">${r.rank}</td><th scope="row">${esc(prettyTag(r.tag))}</th><td class="rank-score ${r.score > 0 ? "pos" : r.score < 0 ? "neg" : ""}">${r.score > 0 ? "+" : r.score < 0 ? "\u2212" : ""}${Math.abs(r.score)}</td></tr>`).join("")}</tbody>
      </table>`
    : `<div class="stats-empty"><p><strong>Nothing to rank yet.</strong></p><p>Give a read a thumbs up or down at the end, or a card in Explore, and your topics will be ranked here.</p></div>`;
} catch (err) {
  console.error(err);
  body.innerHTML = `<div class="stats-empty"><p>Couldn't read your statistics.</p></div>`;
}

pageReady();
