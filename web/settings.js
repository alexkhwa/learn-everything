// Settings window: theme, text size and reading font.
// Opened by any element with a data-open-settings attribute.

import { currentProfile, topEntries, prettyTag, clearRatings, ratingsLocation } from "./ratings.js";
import { showAppVersion } from "./common.js";

const KEY = "le:settings";
export const TEXT_SIZES = [
  { scale: 0.9, label: "Smaller" },
  { scale: 1, label: "Default" },
  { scale: 1.12, label: "Large" },
  { scale: 1.25, label: "Larger" },
  { scale: 1.4, label: "Largest" },
];
const FONTS = [
  // Single quotes inside: these go into a style="..." attribute.
  { id: "serif", name: "Caladea", note: "Classic serif", family: "'Caladea', Georgia, serif" },
  { id: "sans", name: "Inter", note: "Modern sans", family: "'Inter', system-ui, sans-serif" },
  { id: "hyperlegible", name: "Atkinson", note: "Extra readable", family: "'Atkinson Hyperlegible', sans-serif" },
];
const DEFAULTS = { theme: "system", size: 1, font: "serif", clock: "system" };
const CLOCKS = ["system", "12", "24"];

/**
 * Intl options for showing a time in the chosen clock format:
 * "system" follows the computer's own setting, "12" or "24" force one.
 */
export function timeFormatOptions(clock = loadSettings().clock) {
  if (clock === "12") return { hour: "numeric", minute: "2-digit", hour12: true };
  if (clock === "24") return { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
  // System: follow the computer's own 12/24-hour choice. 24-hour clocks get
  // two-digit hours (09:05, not 9:05); 12-hour clocks don't (9:05 AM).
  return systemUses24Hour() ? { hour: "2-digit", minute: "2-digit" } : { hour: "numeric", minute: "2-digit" };
}

function systemUses24Hour() {
  const cycle = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle;
  return cycle === "h23" || cycle === "h24";
}

export const formatTime = (date, clock) => date.toLocaleTimeString(undefined, timeFormatOptions(clock));

const ICON = {
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v2M12 20.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M1.5 12h2M20.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  monitor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
export { ICON as SETTINGS_ICONS };

export function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch {}
  return {
    theme: ["light", "dark", "system"].includes(s.theme) ? s.theme : DEFAULTS.theme,
    size: Number.isInteger(s.size) && TEXT_SIZES[s.size] ? s.size : DEFAULTS.size,
    font: FONTS.some((f) => f.id === s.font) ? s.font : DEFAULTS.font,
    clock: CLOCKS.includes(s.clock) ? s.clock : DEFAULTS.clock,
  };
}

function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** Apply settings to the page (and the desktop window's title bar). */
export function applySettings(s) {
  const root = document.documentElement;
  if (s.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", s.theme);
  if (s.font === "serif") root.removeAttribute("data-font");
  else root.setAttribute("data-font", s.font);
  root.style.setProperty("--text-scale", String(TEXT_SIZES[s.size].scale));

  // In the desktop app, match the window's title bar to the chosen theme.
  try {
    window.__TAURI__?.window?.getCurrentWindow?.().setTheme(s.theme === "system" ? null : s.theme).catch(() => {});
  } catch {}
  document.dispatchEvent(new CustomEvent("settingschange", { detail: s }));
}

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

        <section class="interests" aria-labelledby="interests-title">
          <h3 class="interests-title" id="interests-title">Your interests</h3>
          <div id="interests-body"><p class="interests-empty">Loading…</p></div>
        </section>

        <section class="about" aria-labelledby="about-title">
          <h3 class="interests-title" id="about-title">About</h3>
          <p class="about-name">Learn Everything</p>
          <p class="about-version" data-app-version="long">Version …</p>
        </section>
      </div>
      <div class="settings-foot">
        <button type="button" class="btn-secondary" id="settings-reset">Reset to defaults</button>
        <button class="btn-primary" value="done">Done</button>
      </div>
    </form>`;
  document.body.append(dialog);
  showAppVersion(dialog);

  const form = dialog.querySelector("form");
  const read = () => ({
    theme: form.elements.theme.value,
    size: Number(form.elements.size.value),
    font: form.elements.font.value,
    clock: form.elements.clock.value,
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
    form.dispatchEvent(new Event("change"));
  });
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
    body.innerHTML = `<p class="interests-empty">Rate lessons with a thumbs up or down at the end, and the subjects you enjoy will appear here.</p>`;
    return;
  }
  const tags = topEntries(profile.tags);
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

// Any element with data-open-settings opens the window.
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-open-settings]")) {
    e.preventDefault();
    openSettings();
  }
});

// Re-apply on start so the desktop title bar matches the saved theme.
applySettings(loadSettings());
