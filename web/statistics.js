// Statistics: a ranking of the topic tags the reader has liked most, with the
// number of likes for each. Built from the ratings on this device (ratings.js).

import { mountNav, esc } from "./common.js";
import { currentProfile, prettyTag } from "./ratings.js";
import { pageReady } from "./splash.js";

mountNav("statistics");
const body = document.getElementById("stats-body");

/** [{ rank, tag, likes }], most likes first. Tags with equal likes share a rank (1, 2, 2, 4). */
function rankTags(tags) {
  const rows = Object.entries(tags || {})
    .filter(([, e]) => e.up > 0)
    .map(([tag, e]) => ({ tag, likes: e.up }))
    .sort((a, b) => b.likes - a.likes || prettyTag(a.tag).localeCompare(prettyTag(b.tag)));
  return rows.map((r) => ({ ...r, rank: rows.findIndex((x) => x.likes === r.likes) + 1 }));
}

try {
  const { profile } = await currentProfile();
  const rows = rankTags(profile.tags);
  body.innerHTML = rows.length
    ? `<table class="rank-table">
        <caption class="visually-hidden">Topics ranked by number of likes</caption>
        <thead><tr><th scope="col" class="rank-num">Rank</th><th scope="col">Topic</th><th scope="col" class="rank-likes">Likes</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td class="rank-num${r.rank === 1 ? " top" : ""}">${r.rank}</td><th scope="row">${esc(prettyTag(r.tag))}</th><td class="rank-likes">${r.likes}</td></tr>`).join("")}</tbody>
      </table>`
    : `<div class="stats-empty"><p><strong>Nothing to rank yet.</strong></p><p>Give a read a thumbs up at the end, or a card in Explore, and the topics you like most will appear here.</p></div>`;
} catch (err) {
  console.error(err);
  body.innerHTML = `<div class="stats-empty"><p>Couldn't read your statistics.</p></div>`;
}

pageReady();
