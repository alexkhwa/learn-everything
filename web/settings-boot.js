// Applies saved reader settings before the page is drawn, so it never
// flashes the wrong theme or text size, and marks the first page of each
// app launch so the loading screen shows (sessionStorage lasts for one launch
// of the app, and one tab in a browser). Loaded as a plain script in <head>.
// The Settings window itself lives in settings.js; the loading screen in splash.js.
(function () {
  var SCALES = [0.9, 1, 1.12, 1.25, 1.4];
  var s = {};
  try { s = JSON.parse(localStorage.getItem("le:settings") || "{}") || {}; } catch (e) {}
  var root = document.documentElement;
  if (s.theme === "light" || s.theme === "dark") root.setAttribute("data-theme", s.theme);
  if (s.font === "sans" || s.font === "hyperlegible") root.setAttribute("data-font", s.font);
  if (SCALES[s.size] && s.size !== 1) root.style.setProperty("--text-scale", String(SCALES[s.size]));
  try {
    if (!sessionStorage.getItem("le:launched")) {
      sessionStorage.setItem("le:launched", "1");
      root.setAttribute("data-splash", "");
    }
    // A read opened for the first time since the app started gets its own
    // short loading screen ("Gathering resources..."), once per read per launch.
    if (/daily-learn(\.html)?$/.test(location.pathname)) {
      var q = new URLSearchParams(location.search);
      var key = (q.get("topic") || "today") + "@" + (q.get("date") || "");
      var seen = JSON.parse(sessionStorage.getItem("le:prepared") || "[]");
      if (seen.indexOf(key) < 0) {
        seen.push(key);
        sessionStorage.setItem("le:prepared", JSON.stringify(seen));
        root.setAttribute("data-splash", "read");
      } else if (root.getAttribute("data-splash") === "") {
        root.setAttribute("data-splash", "read");
      }
    }
  } catch (e) {}
})();
