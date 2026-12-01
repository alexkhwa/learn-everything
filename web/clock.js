// Live date and clock, read from the computer's own clock.
//
// It reads the computer's time when the page starts and again on each new
// minute, with no checking in between. If the computer's time changes while
// the app is open, it catches up at the next minute, or straight away with
// "Resync with computer clock" in Settings. The format comes
// from Settings (system, 12-hour or 24-hour).

import { loadSettings, timeFormatOptions } from "./settings.js";
import { localISODate } from "./common.js";

const DATE_FORMAT = { weekday: "long", day: "numeric", month: "long", year: "numeric" };

/** Start a live clock in the given <time> elements. */
export function startClock({ dateEl, clockEl }) {
  let timer;
  const render = () => {
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString(undefined, DATE_FORMAT);
    dateEl.dateTime = localISODate(now);
    clockEl.textContent = now.toLocaleTimeString(undefined, timeFormatOptions(loadSettings().clock));
    clockEl.dateTime = now.toISOString();
  };
  // Sync with the computer's clock, then tick just after each new minute.
  const sync = () => {
    render();
    clearTimeout(timer);
    timer = setTimeout(sync, 60000 - (Date.now() % 60000) + 50);
  };
  sync();
  document.addEventListener("clockresync", sync);
  document.addEventListener("settingschange", render);
}
