// A slight 3D tilt towards the mouse on the cards (home cards and the Explore
// bites), for a little depth. Only with a mouse or trackpad, and not for people
// who asked their system for less motion. The tilt is applied through the CSS
// variables --tx and --ty (see "Card tilt" in styles.css).

const MAX_DEG = 4;   // the most a card tilts, in degrees
const CARDS = ".home-card, .bite";

const fine = matchMedia("(hover: hover) and (pointer: fine)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

function reset(card) {
  card.classList.add("tilt-out");
  card.style.removeProperty("--tx");
  card.style.removeProperty("--ty");
}

document.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" || !fine.matches || calm.matches) return;
  const card = e.target.closest?.(CARDS);
  if (!card) return;
  const r = card.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;   // -0.5 (left) to 0.5 (right)
  const y = (e.clientY - r.top) / r.height - 0.5;   // -0.5 (top) to 0.5 (bottom)
  card.classList.remove("tilt-out");
  card.style.setProperty("--ty", `${(x * 2 * MAX_DEG).toFixed(2)}deg`);
  card.style.setProperty("--tx", `${(-y * 2 * MAX_DEG).toFixed(2)}deg`);
});

// Leaving a card (or the window) lets it settle back, more slowly than it tilted.
document.addEventListener("pointerout", (e) => {
  const card = e.target.closest?.(CARDS);
  if (card && !card.contains(e.relatedTarget)) reset(card);
});
document.documentElement.addEventListener("pointerleave", () => document.querySelectorAll(`${CARDS}`).forEach(reset));
