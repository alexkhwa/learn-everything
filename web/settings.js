// Settings window: theme, text size and reading font.
// Opened by any element with a data-open-settings attribute.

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
const DEFAULTS = { theme: "system", size: 1, font: "serif" };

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
      </div>
      <div class="settings-foot">
        <button type="button" class="btn-secondary" id="settings-reset">Reset to defaults</button>
        <button class="btn-primary" value="done">Done</button>
      </div>
    </form>`;
  document.body.append(dialog);

  const form = dialog.querySelector("form");
  const read = () => ({
    theme: form.elements.theme.value,
    size: Number(form.elements.size.value),
    font: form.elements.font.value,
  });
  form.addEventListener("change", () => {
    const next = read();
    dialog.querySelector("#size-value").textContent = TEXT_SIZES[next.size].label;
    saveSettings(next);
    applySettings(next);
  });
  dialog.querySelector("#settings-reset").addEventListener("click", () => {
    form.elements.theme.value = DEFAULTS.theme;
    form.elements.size.value = String(DEFAULTS.size);
    form.elements.font.value = DEFAULTS.font;
    form.dispatchEvent(new Event("change"));
  });
  // Clicking the dimmed area outside the window closes it.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}

export function openSettings() {
  if (!dialog) buildDialog();
  dialog.showModal();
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
