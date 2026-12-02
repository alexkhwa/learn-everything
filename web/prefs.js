// Saved preferences (theme, text size, font, clock) and applying them.
// Small on purpose: every page loads this. The Settings window itself is in
// settings.js and is only loaded when someone opens it.


const KEY = "le:settings";
export const TEXT_SIZES = [
  { scale: 0.9, label: "Smaller" },
  { scale: 1, label: "Default" },
  { scale: 1.12, label: "Large" },
  { scale: 1.25, label: "Larger" },
  { scale: 1.4, label: "Largest" },
];
export const FONTS = [
  // Single quotes inside: these go into a style="..." attribute.
  { id: "serif", name: "Caladea", note: "Classic serif", family: "'Caladea', Georgia, serif" },
  { id: "sans", name: "Inter", note: "Modern sans", family: "'Inter', system-ui, sans-serif" },
  { id: "hyperlegible", name: "Atkinson", note: "Extra readable", family: "'Atkinson Hyperlegible', sans-serif" },
];
export const DEFAULTS = { theme: "system", size: 1, font: "serif", clock: "system" };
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

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** Tell the desktop app which background the window should open with next time. */
function rememberWindowColor(theme) {
  const inv = window.__TAURI__?.core?.invoke;
  if (!inv) return;
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  inv("remember_window_color", { dark }).catch(() => {});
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
  rememberWindowColor(s.theme);
  document.dispatchEvent(new CustomEvent("settingschange", { detail: s }));
}

// Any element with data-open-settings opens the window (loaded on first use).
document.addEventListener("click", async (e) => {
  if (!e.target.closest("[data-open-settings]")) return;
  e.preventDefault();
  (await import("./settings.js")).openSettings();
});

// Any element with data-open-profile opens the profile window.
document.addEventListener("click", async (e) => {
  if (!e.target.closest("[data-open-profile]")) return;
  e.preventDefault();
  (await import("./profile-dialog.js")).openProfile();
});

// Apply on start so the page and the desktop title bar match the saved settings.
applySettings(loadSettings());
