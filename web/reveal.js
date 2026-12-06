// Fade-in as you scroll: elements fade in as they come into view, from just
// below or from one side. Used by the Daily Read (a direction per page) and,
// more gently, by World Today. Off when the system asks for reduced motion.

/**
 * Watch `items` and fade each in when it comes into view.
 * `dir`: "up" | "left" | "right" | "soft" (World Today: a shorter, gentler rise).
 * Returns the observer (call .disconnect() when the items are replaced), or null.
 */
export function revealOnScroll(items, dir = "up") {
  if (!items.length || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  for (const el of items) el.classList.add("reveal", `from-${dir}`);
  const observer = new IntersectionObserver((entries) => {
    // Elements that come into view together appear one after another.
    entries.filter((e) => e.isIntersecting).forEach((e, k) => {
      e.target.style.transitionDelay = `${Math.min(k, 4) * 70}ms`;
      e.target.classList.add("shown");
      observer.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
  items.forEach((el) => observer.observe(el));
  return observer;
}
