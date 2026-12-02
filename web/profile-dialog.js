// The Profile window (loaded the first time it is opened).

import { esc, localISODate } from "./common.js";
import { loadProfile, liveStreak, readToday, setName } from "./profile.js";
import { SETTINGS_ICONS as ICON } from "./icons.js";

let dialog;

function dots(p) {
  const today = localISODate();
  const have = new Set(p.days);
  const out = [];
  for (let i = 13; i >= 0; i--) {
    const d = localISODate(new Date(Date.now() - i * 86400000));
    out.push(`<li class="${have.has(d) ? "on" : ""}${d === today ? " today" : ""}" title="${d}"><span class="visually-hidden">${d}${have.has(d) ? ": read" : ""}</span></li>`);
  }
  return out.join("");
}

function render() {
  const p = loadProfile();
  const streak = liveStreak(p);
  dialog.querySelector(".profile-body").innerHTML = `
    <div class="profile-stats">
      <div class="stat"><b>${streak}</b><span>day streak</span></div>
      <div class="stat"><b>${p.longest}</b><span>longest streak</span></div>
      <div class="stat"><b>${p.read.length}</b><span>${p.read.length === 1 ? "read" : "reads"} finished</span></div>
    </div>
    <p class="profile-note">${readToday(p) ? "Today's read is done, so your streak is safe." : streak ? "Finish a new read today to keep your streak going." : "Finish a new read to start a streak."}</p>
    <ol class="profile-dots" aria-label="The last 14 days">${dots(p)}</ol>
    <label class="profile-name">Your name
      <input type="text" id="profile-name" maxlength="40" value="${esc(p.name)}" placeholder="Optional" autocomplete="off">
    </label>
    <p class="interests-where">Stored on this device only.</p>`;
  dialog.querySelector("#profile-name").addEventListener("input", (e) => setName(e.target.value));
}

export function openProfile() {
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "settings profile";
    dialog.setAttribute("aria-labelledby", "profile-title");
    dialog.innerHTML = `<form method="dialog">
      <div class="settings-head"><h2 id="profile-title">Your profile</h2>
        <button class="icon-btn" value="close" aria-label="Close profile">${ICON.close}</button></div>
      <div class="settings-body profile-body"></div></form>`;
    document.body.append(dialog);
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  }
  render();
  dialog.showModal();
}
