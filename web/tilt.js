// A slight 3D tilt towards the mouse on the cards (home cards and the Explore
// bites), with a soft light that follows the cursor, for a little depth. Only with
// a mouse or trackpad (not touch). Settings > Card tilt: "System" (the default)
// leaves it off when the computer asks for less motion ("Reduce motion" on a
// Mac), "On" and "Off" override that. Applied through the CSS variables
// --tx, --ty (tilt) and --mx, --my (light): see "Card tilt" in styles.css.

const MAX_DEG = 7;   // the most a card tilts, in degrees, at its edges
const CARDS = ".home-card, .bite";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
// <html data-tilt="on|off"> is set by prefs.js from the saved setting; no attribute means "System".
const tiltOn = () => {
  const t = document.documentElement.dataset.tilt;
  return t === "on" || (t !== "off" && !calm.matches);
};

function reset(card) {
  card.classList.add("tilt-out");
  card.classList.remove("tilting");
  for (const v of ["--tx", "--ty", "--mx", "--my"]) card.style.removeProperty(v);
}

// Mouse events rather than pointer events, and no matchMedia("(hover: hover)")
// check: the desktop app's web view on a Mac handles these most reliably. A tap on
// a touch screen also sends a mouse event, which is skipped where the browser says so.
document.addEventListener("mousemove", (e) => {
  if (!tiltOn() || e.sourceCapabilities?.firesTouchEvents) return;
  const card = e.target.closest?.(CARDS);
  if (!card) return;
  const r = card.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;   // -0.5 (left) to 0.5 (right)
  const y = (e.clientY - r.top) / r.height - 0.5;   // -0.5 (top) to 0.5 (bottom)
  card.classList.remove("tilt-out");
  card.classList.add("tilting");
  card.style.setProperty("--mx", `${((x + 0.5) * 100).toFixed(1)}%`);
  card.style.setProperty("--my", `${((y + 0.5) * 100).toFixed(1)}%`);
  card.style.setProperty("--ty", `${(x * 2 * MAX_DEG).toFixed(2)}deg`);
  card.style.setProperty("--tx", `${(-y * 2 * MAX_DEG).toFixed(2)}deg`);
});

// Leaving a card (or the window) lets it settle back, more slowly than it tilted.
document.addEventListener("mouseout", (e) => {
  const card = e.target.closest?.(CARDS);
  if (card && !card.contains(e.relatedTarget)) reset(card);
});
document.documentElement.addEventListener("mouseleave", () => document.querySelectorAll(`${CARDS}`).forEach(reset));
