// The Settings window (loaded the first time it is opened).

import { currentProfile, topEntries, prettyTag, clearRatings, ratingsLocation } from "./ratings.js";
import { showAppVersion } from "./common.js";
import { loadLibrary } from "./sources.js";
import { loadSettings, saveSettings, applySettings, TEXT_SIZES, FONTS, DEFAULTS, timeFormatOptions, formatTime } from "./prefs.js";
import { SETTINGS_ICONS as ICON } from "./icons.js";

let dialog;
function radio(name, value, checked, inner, extraClass = "") {
  return `<label class="${extraClass}"><input type="radio" name="${name}" value="${value}"${checked ? " checked" : ""}>${inner}</label>`;
}

function buildDialog() {
  const s = loadSettings();
  dialog = document.createElement("dialog");
  dialog.className = "settings";
  dialog.setAttribute("aria-labelledby", "settings-title");
  dialog.innerHTML = `
    <form method="dialog">
      <div class="settings-head">
        <h2 id="settings-title">Settings</h2>
        <button class="icon-btn" value="close" aria-label="Close settings">${ICON.close}</button>
      </div>
      <div class="settings-body">
        <fieldset>
          <legend>Theme</legend>
          <div class="seg">
            ${radio("theme", "light", s.theme === "light", `${ICON.sun}Light`)}
            ${radio("theme", "dark", s.theme === "dark", `${ICON.moon}Dark`)}
            ${radio("theme", "system", s.theme === "system", `${ICON.monitor}System`)}
          </div>
        </fieldset>

        <fieldset>
          <legend>Text size <span class="value" id="size-value">${TEXT_SIZES[s.size].label}</span></legend>
          <div class="seg size-seg">
            ${TEXT_SIZES.map((t, i) =>
              radio("size", i, s.size === i, `<span style="font-size:${Math.round(13 + i * 4)}px" aria-hidden="true">A</span><span class="visually-hidden">${t.label}</span>`),
            ).join("")}
          </div>
        </fieldset>

        <fieldset>
          <legend>Reading font</legend>
          <div class="font-options">
            ${FONTS.map((f) =>
              radio("font", f.id, s.font === f.id,
                `<span class="sample" style="font-family:${f.family}" aria-hidden="true">Aa</span><span class="name">${f.name}</span><span class="note">${f.note}</span>`,
                "font-option"),
            ).join("")}
          </div>
        </fieldset>

        <div class="settings-preview" aria-hidden="true">
          <div class="eyebrow">Preview</div>
          <p class="b-paragraph">Right now, the continent you are sitting on is drifting, about as fast as your <strong>fingernails grow</strong>.</p>
        </div>

        <fieldset>
          <legend>Clock <span class="value" id="clock-now"></span></legend>
          <div class="seg clock-seg">
            ${radio("clock", "system", s.clock === "system", "System")}
            ${radio("clock", "12", s.clock === "12", "12-hour")}
            ${radio("clock", "24", s.clock === "24", "24-hour")}
          </div>
          <div class="clock-sync">
            <button type="button" class="btn-secondary" id="clock-resync">Resync with computer clock</button>
            <span class="clock-sync-note" id="clock-sync-note">The clock reads your computer's time at start-up and on each new minute. Resync to update straight away after changing your computer's time.</span>
          </div>
        </fieldset>

        <fieldset>
          <legend>Card tilt</legend>
          <div class="seg tilt-seg">
            ${radio("tilt", "system", s.tilt === "system", "System")}
            ${radio("tilt", "on", s.tilt === "on", "On")}
            ${radio("tilt", "off", s.tilt === "off", "Off")}
          </div>
          <p class="clock-sync-note">Cards lean towards the pointer. System turns this off when your computer's Reduce motion setting is on${matchMedia("(prefers-reduced-motion: reduce)").matches ? " (it is on now, so choose On to see the tilt)" : ""}.</p>
        </fieldset>

        <section class="interests" aria-labelledby="interests-title">
          <h3 class="interests-title" id="interests-title">Your interests</h3>
          <div id="interests-body"><p class="interests-empty">Loading…</p></div>
        </section>

        <section class="interests" aria-labelledby="offline-title">
          <h3 class="interests-title" id="offline-title">Saved for offline</h3>
          <p class="interests-summary">Reads are kept on this device, text and pictures, so they open instantly without a connection. A finished read makes way for a new one.</p>
          <div class="storage-bar" role="meter" aria-labelledby="offline-title" aria-valuemin="0" id="storage-bar"><span id="storage-fill"></span></div>
          <p class="storage-text" id="storage-text">…</p>
          <label class="storage-limit">Storage limit <strong id="storage-cap"></strong>
            <input type="range" id="storage-range">
          </label>
          <p class="interests-where">When the limit is lowered, the daily reads are kept first and other reads fit in after.</p>
          <button type="button" class="btn-secondary" id="storage-refresh">Update saved reads now</button>
        </section>

        <section class="interests" aria-labelledby="ai-title">
          <h3 class="interests-title" id="ai-title">Experimental</h3>
          <label class="ai-toggle"><input type="checkbox" id="ai-summaries"> <span><strong>Summaries written on this device</strong><br>World Today stories get a short summary written by a small AI model that runs inside the app. Nothing is sent to an AI service. The first time, it downloads the model (<span id="ai-size"></span>), then works offline. Summaries can contain mistakes, so they are labelled.</span></label>
          <p class="interests-where" id="ai-status" role="status"></p>
        </section>

        <section class="interests" aria-labelledby="privacy-title">
          <h3 class="interests-title" id="privacy-title">Privacy</h3>
          <label class="ai-toggle"><input type="checkbox" id="telemetry-on"> <span><strong>Share anonymous usage</strong><br>When you open the app, what you read and for how long, and what you share, so the app can be improved. No name, email or location; never sold or shared. <a href="privacy.html">Privacy policy</a></span></label>
          <details class="telemetry-log"><summary>See what's been recorded</summary><p class="interests-where" id="telemetry-id"></p><ol id="telemetry-events"></ol></details>
        </section>

        <section class="about" aria-labelledby="about-title">
          <h3 class="interests-title" id="about-title">About</h3>
          <p class="about-name">Learn Everything</p>
          <p class="about-version" data-app-version="long">Version …</p>
          <p class="about-version" id="about-startup"></p>
        </section>

        <div class="my-data">
          <button type="button" class="link-btn" id="clear-my-data">Clear my Data</button>
          <button type="button" class="help-btn" id="my-data-help" aria-label="What does Clear my Data do?" aria-haspopup="dialog">?</button>
        </div>
      </div>
      <div class="settings-foot">
        <button type="button" class="btn-secondary" id="settings-reset">Reset to defaults</button>
        <button class="btn-primary" value="done">Done</button>
      </div>
    </form>`;
  document.body.append(dialog);
  showAppVersion(dialog);
  try {
    const st = JSON.parse(sessionStorage.getItem("le:startup") || "null");
    if (st) dialog.querySelector("#about-startup").textContent = `This launch: first screen ready after ${st.contentMs} ms.`;
  } catch {}

  const form = dialog.querySelector("form");
  const read = () => ({
    theme: form.elements.theme.value,
    size: Number(form.elements.size.value),
    font: form.elements.font.value,
    clock: form.elements.clock.value,
    tilt: form.elements.tilt.value,
  });
  // Live preview of the current time in the chosen format.
  const showClockNow = () => {
    dialog.querySelector("#clock-now").textContent = formatTime(new Date(), form.elements.clock.value);
  };
  showClockNow();
  setInterval(() => { if (dialog.open) showClockNow(); }, 1000);
  dialog.querySelector("#clock-resync").addEventListener("click", () => {
    const now = new Date();
    document.dispatchEvent(new CustomEvent("clockresync"));
    showClockNow();
    dialog.querySelector("#clock-sync-note").textContent =
      `Synced with your computer's clock at ${now.toLocaleTimeString(undefined, { ...timeFormatOptions(form.elements.clock.value), second: "2-digit" })}.`;
  });
  form.addEventListener("change", () => {
    const next = read();
    dialog.querySelector("#size-value").textContent = TEXT_SIZES[next.size].label;
    saveSettings(next);
    applySettings(next);
    showClockNow();
  });
  dialog.querySelector("#settings-reset").addEventListener("click", () => {
    form.elements.theme.value = DEFAULTS.theme;
    form.elements.size.value = String(DEFAULTS.size);
    form.elements.font.value = DEFAULTS.font;
    form.elements.clock.value = DEFAULTS.clock;
    form.elements.tilt.value = DEFAULTS.tilt;
    form.dispatchEvent(new Event("change"));
  });
  // Saved for offline (offline.js, loaded only when Settings opens).
  import("./offline.js").then((off) => {
    const range = dialog.querySelector("#storage-range");
    Object.assign(range, { min: off.CAPACITY.min, max: off.CAPACITY.max, step: off.CAPACITY.step });
    const mb = (b) => (b / 1e6 < 10 ? (b / 1e6).toFixed(1) : Math.round(b / 1e6));
    const draw = () => {
      const ix = off.offlineIndex();
      const used = off.usedBytes(ix);
      const n = Object.keys(ix.reads).length;
      const pinned = Object.values(ix.reads).filter((r) => r.pinned).length;
      range.value = String(ix.capacityMB);
      dialog.querySelector("#storage-cap").textContent = `${ix.capacityMB} MB`;
      dialog.querySelector("#storage-fill").style.width = `${Math.min(100, (used / (ix.capacityMB * 1e6)) * 100)}%`;
      const bar = dialog.querySelector("#storage-bar");
      bar.setAttribute("aria-valuemax", String(ix.capacityMB));
      bar.setAttribute("aria-valuenow", String(mb(used)));
      dialog.querySelector("#storage-text").textContent = `${n} read${n === 1 ? "" : "s"} saved${pinned ? ` (${pinned} saved by you)` : ""} · ${mb(used)} MB of ${ix.capacityMB} MB`;
    };
    draw();
    window.addEventListener("le:offlinechange", draw);
    range.addEventListener("input", () => { dialog.querySelector("#storage-cap").textContent = `${range.value} MB`; });
    range.addEventListener("change", () => off.setCapacity(Number(range.value)).then(draw));
    const refresh = dialog.querySelector("#storage-refresh");
    refresh.addEventListener("click", async () => {
      refresh.disabled = true; refresh.textContent = "Updating…";
      await off.tidy().catch(() => {});
      refresh.disabled = false; refresh.textContent = "Update saved reads now";
      draw();
    });
  }).catch(() => {});

  // Privacy: anonymous usage information (telemetry.js).
  import("./telemetry.js").then((t) => {
    const box = dialog.querySelector("#telemetry-on");
    const list = dialog.querySelector("#telemetry-events");
    const draw = () => {
      box.checked = t.consent() === true;
      dialog.querySelector("#telemetry-id").textContent = t.consent() === true ? `Installation id: ${t.installId()}. The last ${Math.min(20, t.recentEvents().length)} events, newest first:` : "Off: nothing is recorded or sent.";
      list.innerHTML = t.consent() === true ? t.recentEvents().slice(-20).reverse().map((e) => {
        const props = Object.entries(e.props).filter(([k]) => k !== "install").map(([k, v]) => `${k}: ${v}`).join(", ");
        return `<li><b>${e.event.replace(/_/g, " ")}</b> ${new Date(e.at).toLocaleString()}${props ? ` · ${props.replace(/[<>&]/g, "")}` : ""}</li>`;
      }).join("") : "";
    };
    box.addEventListener("change", () => { t.setConsent(box.checked); draw(); });
    draw();
  });

  // Experimental on-device summaries (ai.js, loaded only when used).
  const aiBox = dialog.querySelector("#ai-summaries");
  const aiStatus = dialog.querySelector("#ai-status");
  import("./ai.js").then(async (ai) => {
    dialog.querySelector("#ai-size").textContent = ai.MODEL_SIZE;
    aiBox.checked = ai.aiEnabled();
    const prepare = async () => {
      aiStatus.textContent = "Getting the model ready…";
      try {
        await ai.loadModel((f) => { aiStatus.textContent = `Downloading the model… ${Math.round(f * 100)}%`; });
        aiStatus.textContent = "On: World Today summaries are written on this device.";
      } catch (err) {
        console.error(err);
        aiStatus.textContent = "Couldn't download the model. Check your connection and try again.";
        aiBox.checked = false;
        ai.setAiEnabled(false);
      }
    };
    if (aiBox.checked) aiStatus.textContent = "On: World Today summaries are written on this device.";
    aiBox.addEventListener("change", () => {
      ai.setAiEnabled(aiBox.checked);
      if (aiBox.checked) prepare(); else aiStatus.textContent = "Off.";
    });
  }).catch(() => { aiBox.disabled = true; });

  // Clear my Data: two taps, so it can't happen by accident; "?" explains it.
  const clearBtn = dialog.querySelector("#clear-my-data");
  clearBtn.addEventListener("click", async () => {
    if (!clearBtn.dataset.armed) {
      clearBtn.dataset.armed = "1";
      clearBtn.textContent = "Tap again to clear everything";
      setTimeout(() => {
        if (clearBtn.isConnected && clearBtn.dataset.armed) { delete clearBtn.dataset.armed; clearBtn.textContent = "Clear my Data"; }
      }, 4000);
      return;
    }
    delete clearBtn.dataset.armed;
    clearBtn.disabled = true;
    const { clearMyData } = await import("./my-data.js");
    await clearMyData();
    clearBtn.textContent = "Cleared";
    setTimeout(() => location.reload(), 500);
  });
  dialog.querySelector("#my-data-help").addEventListener("click", async () => (await import("./my-data.js")).openMyDataHelp());
  // Clicking the dimmed area outside the window closes it.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}

const escHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function chips(entries, kind) {
  return entries
    .map(([key, e]) => `<li class="chip chip-${kind}" title="${e.up} up, ${e.down} down">${escHtml(prettyTag(key))}</li>`)
    .join("");
}

/** Fill the "Your interests" section from the saved ratings. */
async function renderInterests() {
  const body = dialog.querySelector("#interests-body");
  let profile, areas;
  try { ({ profile, areas } = await currentProfile()); } catch { profile = { ratingCount: 0 }; }
  if (!profile.ratingCount) {
    body.innerHTML = `<p class="interests-empty">Rate reads with a thumbs up or down at the end, and the subjects you enjoy will appear here.</p>`;
    return;
  }
  const tags = topEntries(profile.tags);
  if (!areas) areas = (await loadLibrary().catch(() => ({ areas: {} }))).areas || {};
  const topAreas = topEntries(profile.areas, 3).liked.map(([a, e]) => [areas[a]?.name || a, e]);
  const where = await ratingsLocation();
  body.innerHTML = `
    <p class="interests-summary">From <strong>${profile.ratingCount}</strong> rating${profile.ratingCount === 1 ? "" : "s"}: ${profile.up} up, ${profile.down} down.</p>
    ${tags.liked.length ? `<div class="interests-group"><div class="interests-label">You like</div><ul class="chips">${chips(tags.liked, "like")}</ul></div>` : ""}
    ${tags.disliked.length ? `<div class="interests-group"><div class="interests-label">Less for you</div><ul class="chips">${chips(tags.disliked, "dislike")}</ul></div>` : ""}
    ${topAreas.length ? `<div class="interests-group"><div class="interests-label">Favourite areas</div><ul class="chips">${chips(topAreas, "area")}</ul></div>` : ""}
    <p class="interests-where">Saved in ${escHtml(where)}</p>
    <button type="button" class="btn-secondary danger" id="clear-ratings">Clear all ratings</button>`;
  // Two taps to clear, so it can't happen by accident.
  const btn = body.querySelector("#clear-ratings");
  btn.addEventListener("click", async () => {
    if (btn.dataset.armed) {
      await clearRatings();
      renderInterests();
      return;
    }
    btn.dataset.armed = "1";
    btn.textContent = "Tap again to clear every rating";
    setTimeout(() => {
      if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = "Clear all ratings"; }
    }, 4000);
  });
}

export function openSettings() {
  if (!dialog) buildDialog();
  dialog.showModal();
  renderInterests();
}
