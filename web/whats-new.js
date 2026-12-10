import { startTelemetry } from "./telemetry.js";
// "What's new": the running record of versions, from changelog.json.
import { mountNav, esc, formatDate, getAppInfo, showAppVersion, showError } from "./common.js";
import { pageReady } from "./splash.js";

mountNav(null);
startTelemetry("whats-new"); // anonymous usage, only with permission (telemetry.js)
showAppVersion();
const list = document.getElementById("changelog");

try {
  const [res, info] = await Promise.all([fetch("changelog.json", { cache: "no-store" }), getAppInfo()]);
  if (!res.ok) throw new Error(`Couldn't load the list of versions (HTTP ${res.status})`);
  const log = await res.json();
  const current = info?.version;
  list.innerHTML = log.entries.map((e) => {
    const isCurrent = e.version === current;
    return `
      <li class="change${isCurrent ? " current" : ""}" id="v${esc(e.version)}">
        <div class="change-head">
          <span class="version-pill">${esc(e.version)}</span>
          <time datetime="${esc(e.date)}">${esc(formatDate(e.date, { day: "numeric", month: "long", year: "numeric" }))}</time>
          ${isCurrent ? `<span class="current-badge">You have this</span>` : ""}
        </div>
        <h2 class="change-title">${esc(e.title)}</h2>
        <ul class="change-list">${e.changes.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
      </li>`;
  }).join("");
  if (log.note) document.getElementById("changelog-note").textContent = log.note;
  // Opened from a specific version link (#v0.1.13): bring it into view.
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
} catch (err) {
  showError(document.getElementById("app"), err);
}

pageReady();
