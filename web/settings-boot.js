// Applies saved reader settings before the page is drawn, so it never
// flashes the wrong theme or text size. Loaded as a plain script in <head>.
// The Settings window itself lives in settings.js.
(function () {
  var SCALES = [0.9, 1, 1.12, 1.25, 1.4];
  var s = {};
  try { s = JSON.parse(localStorage.getItem("le:settings") || "{}") || {}; } catch (e) {}
  var root = document.documentElement;
  if (s.theme === "light" || s.theme === "dark") root.setAttribute("data-theme", s.theme);
  if (s.font === "sans" || s.font === "hyperlegible") root.setAttribute("data-font", s.font);
  if (SCALES[s.size] && s.size !== 1) root.style.setProperty("--text-scale", String(SCALES[s.size]));
})();
