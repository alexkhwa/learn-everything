// "Clear my Data": wipes what this device remembers about the reader, and the
// page that explains it. Everything here is kept on this device only (nothing is
// ever sent anywhere), so this is the only place it needs clearing.
// Appearance settings and the downloaded articles are left alone.

import { clearRatings } from "./ratings.js";
import { removeStore } from "./store.js";
import { SETTINGS_ICONS as ICON } from "./icons.js";

const KEYS = ["le:profile", "le:ratings", "le:daily-picks", "le:review"]; // streak, reads and name; liked topics; (le:daily-picks: left by 0.1.41, no longer used)
const PREFIXES = ["le:learn:"];              // where the reader got to in each article

export async function clearMyData() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (KEYS.includes(key) || PREFIXES.some((p) => key.startsWith(p))) localStorage.removeItem(key);
    }
    sessionStorage.removeItem("le:prepared");
  } catch {}
  await clearRatings().catch(() => {});        // liked topics and interests (a file in the app's data folder)
  await removeStore("quiz-results.json");      // quiz scores
  (await import("./telemetry.js")).resetTelemetry(); // a new anonymous install id; the queue and log emptied
  window.dispatchEvent(new CustomEvent("le:profilechange"));
}

let help;
export function openMyDataHelp() {
  if (!help) {
    help = document.createElement("dialog");
    help.className = "settings my-data-page";
    help.setAttribute("aria-labelledby", "my-data-title");
    help.innerHTML = `<form method="dialog">
      <div class="settings-head"><h2 id="my-data-title">Clear my Data</h2>
        <button class="icon-btn" value="close" aria-label="Close">${ICON.close}</button></div>
      <div class="settings-body">
        <p>Clear my Data wipes everything this app remembers about you, and starts you again from zero. It clears:</p>
        <ul class="my-data-list">
          <li><strong>Your streak</strong>, including your longest streak</li>
          <li><strong>Articles read</strong>, and where you were up to in each one</li>
          <li><strong>Liked topics</strong> and the interests built from your thumbs up and down</li>
          <li>Your quiz scores and your name in the profile</li>
          <li>Your daily review questions and how well you remembered them</li>
        </ul>
        <p>It keeps your appearance settings (theme, text size, font, clock) and the articles already downloaded.</p>
        <p>All of this is stored on this device only. Nothing is ever sent to GitHub or anywhere else, so someone you share the app with starts from zero, and clearing it here cannot be undone.</p>
        <p class="interests-where">To use it: Settings, then Clear my Data at the bottom, and tap it twice.</p>
      </div>
      <div class="settings-foot"><button class="btn-primary" value="done">Got it</button></div>
    </form>`;
    document.body.append(help);
    help.addEventListener("click", (e) => { if (e.target === help) help.close(); });
  }
  help.showModal();
}
