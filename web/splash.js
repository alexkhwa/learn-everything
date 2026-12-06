// The loading screen. It is part of each page's HTML (so it paints in the
// first frame, in the same colour as the app, never a blank white flash) and
// it only appears on the first page when the app is launched (settings-boot.js
// marks that page with data-splash). It stays only until the page is ready
// (or a short maximum), with no extra waiting: an artificial pause made the app
// feel slow. A line about learning fades in if loading takes longer than
// QUOTE_AFTER_MS, so quick starts never flash one.
const QUOTE_AFTER_MS = 750;
const MAX_MS = 5000;

const el = document.getElementById("splash");

function finish() {
  if (!el) return;
  el.classList.add("leaving");
  const remove = () => { el.remove(); document.documentElement.removeAttribute("data-splash"); };
  el.addEventListener("transitionend", remove, { once: true });
  setTimeout(remove, 600);
}

if (el && document.documentElement.hasAttribute("data-splash")) {
  import("./loading-lines.js").then(({ pickLoadingLine }) => {
    const line = pickLoadingLine();
    el.querySelector(".splash-line").textContent = line.text;
    el.querySelector(".splash-src").textContent = line.by ? `${line.by} · ${line.source}` : "";
    setTimeout(() => el.classList.add("quote"), Math.max(0, QUOTE_AFTER_MS - performance.now()));
  }).catch(() => {});

  const ready = new Promise((r) => {
    window.addEventListener("le:ready", r, { once: true });
    setTimeout(r, MAX_MS);
  });
  ready.then(finish);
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
