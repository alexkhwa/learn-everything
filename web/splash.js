// The loading screen. It is part of each page's HTML (so it paints in the
// first frame, in the same colour as the app, never a blank white flash) and
// it only appears when the app is launched: settings-boot.js marks the page
// with data-splash on the first page of a launch (and on a read opened for the
// first time since launch: data-splash="read"). It stays at least 1.5 s,
// then fades out once the page says it is ready (or after a short maximum).

const MIN_MS = 1500;
const READ_MIN_MS = 2200; // a read: a touch longer, so the line can be read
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
  const isRead = document.documentElement.getAttribute("data-splash") === "read";
  import("./loading-lines.js").then(({ pickLoadingLine, pickReadLine }) => {
    const line = isRead ? pickReadLine() : pickLoadingLine();
    el.querySelector(".splash-line").textContent = line.text;
    el.querySelector(".splash-src").textContent = line.by ? `${line.by} · ${line.source}` : "";
  }).catch(() => {});

  const start = performance.now();
  const ready = new Promise((r) => {
    window.addEventListener("le:ready", r, { once: true });
    setTimeout(r, MAX_MS);
  });
  ready.then(() => setTimeout(finish, Math.max(0, (isRead ? READ_MIN_MS : MIN_MS) - (performance.now() - start))));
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
