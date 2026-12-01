// Live date and clock, read from the computer's own clock.
//
// It checks once a second whether the minute (or date) on screen still matches
// the computer, so it follows any change to the computer's time straight away:
// the clock ticking over, a manual change, a time-zone or daylight-saving
// switch, or waking from sleep. The format comes from Settings (system,
// 12-hour or 24-hour). "Resync" in Settings forces an immediate refresh.

import { loadSettings, timeFormatOptions } from "./settings.js";
import { localISODate } from "./common.js";

const DATE_FORMAT = { weekday: "long", day: "numeric", month: "long", year: "numeric" };

/** Start a live clock in the given <time> elements. */
export function startClock({ dateEl, clockEl }) {
  let shown = "";
  const render = (force = false) => {
    const now = new Date();
    const clock = loadSettings().clock;
    const key = `${localISODate(now)} ${now.getHours()}:${now.getMinutes()} ${clock}`;
    if (!force && key === shown) return;
    shown = key;
    dateEl.textContent = now.toLocaleDateString(undefined, DATE_FORMAT);
    dateEl.dateTime = localISODate(now);
    clockEl.textContent = now.toLocaleTimeString(undefined, timeFormatOptions(clock));
    clockEl.dateTime = now.toISOString();
  };
  render(true);
  setInterval(render, 1000);
  for (const ev of ["settingschange", "clockresync"]) document.addEventListener(ev, () => render(true));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(true); });
  window.addEventListener("focus", () => render(true));
}
