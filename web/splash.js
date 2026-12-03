// The loading screen. It is part of each page's HTML (so it paints in the
// first frame, in the same colour as the app, never a blank white flash) and
// it only appears when the app is launched: settings-boot.js marks the page
// with data-splash on the first page of a launch (and on a read opened for the
// first time since launch: data-splash="read"). It stays for a random moment (holdTime),
// then fades out once the page says it is ready (or after a short maximum).

// How long the loading screen stays at least: random each time, so opening
// things feels like it takes a moment of real work. Between 0.5 and 3 s,
// most often around 1.5 s (a triangular spread). It also waits for the page
// to be ready (up to MAX_MS), and the line under the spinner only appears
// after QUOTE_AFTER_MS, so quick loads never flash one.
const FASTEST_MS = 500, TYPICAL_MS = 1500, SLOWEST_MS = 3000;
const QUOTE_AFTER_MS = 750;
const MAX_MS = 5000;

export function holdTime(u = Math.random()) {
  const span = SLOWEST_MS - FASTEST_MS;
  const split = (TYPICAL_MS - FASTEST_MS) / span;
  return u < split
    ? FASTEST_MS + Math.sqrt(u * span * (TYPICAL_MS - FASTEST_MS))
    : SLOWEST_MS - Math.sqrt((1 - u) * span * (SLOWEST_MS - TYPICAL_MS));
}

const el = document.getElementById("splash");

function finish() {
  if (!el) return;
  el.classList.add("leaving");
  const remove = () => { el.remove(); document.documentElement.removeAttribute("data-splash"); };
  el.addEventListener("transitionend", remove, { once: true });
  setTimeout(remove, 600);
}

if (el && document.documentElement.hasAttribute("data-splash")) {
  const isRead = document.documentElement.getAttribute("data-splash") === "read";
  import("./loading-lines.js").then(({ pickLoadingLine, pickReadLine }) => {
    const line = isRead ? pickReadLine() : pickLoadingLine();
    el.querySelector(".splash-line").textContent = line.text;
    el.querySelector(".splash-src").textContent = line.by ? `${line.by} · ${line.source}` : "";
    setTimeout(() => el.classList.add("quote"), Math.max(0, QUOTE_AFTER_MS - performance.now()));
  }).catch(() => {});

  const hold = holdTime();
  const start = performance.now();
  const ready = new Promise((r) => {
    window.addEventListener("le:ready", r, { once: true });
    setTimeout(r, MAX_MS);
  });
  ready.then(() => setTimeout(finish, Math.max(0, hold - (performance.now() - start))));
} else {
  el?.remove();
}

/**
 * Pages call this when their first screen is drawn. On the first page of a
 * launch it also records how long that took (shown in Settings > About).
 */
export function pageReady() {
  try {
    if (document.documentElement.hasAttribute("data-splash") && !sessionStorage.getItem("le:startup")) {
      const nav = performance.getEntriesByType("navigation")[0];
      sessionStorage.setItem("le:startup", JSON.stringify({
        contentMs: Math.round(performance.now()),
        domMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        at: new Date().toISOString(),
      }));
    }
  } catch {}
  window.dispatchEvent(new Event("le:ready"));
}
