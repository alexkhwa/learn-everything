// How far the reader has got in each read, kept in browser storage as
// `le:learn:<date>:<topic id>`. The Daily Read page writes it; the home page,
// the explore carousel and the profile read it.

import { jsonGet, jsonSet } from "./store.js";

const PREFIX = "le:learn:";

export const progressKey = (date, topicId) => `${PREFIX}${date}:${topicId}`;
export const loadProgress = (key) => jsonGet(key);
export const saveProgress = jsonSet;

/** Ids of the topics finished on this device. */
export function completedTopicIds() {
  const ids = new Set();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) || "";
      // key = le:learn:<yyyy-mm-dd>:<topic id>
      if (key.startsWith(PREFIX) && jsonGet(key, {}).completed) ids.add(key.slice(PREFIX.length + 11));
    }
  } catch {}
  return ids;
}
