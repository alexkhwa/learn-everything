# Stress test, 1 December 2026

Run before the first download of the Windows app. The app's pages were tested in Chromium (the same code the desktop app runs), and the desktop app itself was tested as a Linux build on a virtual screen. The Windows build itself wasn't run; its cloud build passed.

## Network and data (12/12 passed)
- Slow network (6 s per request): live content still loads
- Hanging network: times out after 8 s and shows the built-in day
- No internet on first launch: built-in day
- Online once, then offline: saved copy on every page
- Flaky network (every other request fails), 10 reloads: never blank
- Bad manifest from the server (HTML page, cut-off JSON, wrong file, HTTP 500): clean fallback
- Corrupt lesson file from the server: lesson still opens
- Corrupted settings, ratings, lesson progress and saved content: every page still works
- Device storage full: app loads and lessons still advance

## Scale, interaction and layout (9/9 passed)
- Rated all 1,095 topics: 2.3 s in total, slowest single rating 16 ms, ratings file 397 KB
- "Your interests" with 1,095 ratings: renders in under 20 ms
- Settings opened, changed and closed 200 times: one dialog, no memory growth
- 300 rapid clicks and key presses in a lesson: always exactly one page on screen
- 100 page loads in a row: about 40 ms each, no memory growth
- 48 hours of running on a simulated clock: clock right at every hourly check, date rolls over
- No sideways scrolling at 14 window widths from 320 to 2560 px, on every page
- Largest text, extra-readable font and dark mode on a 320 px screen: everything fits
- No script errors in the whole run

## Desktop app (Linux build)
- Window appears 1.5 s after launch; downloads live content from the public content repository and saves copies
- Memory rises on first use of each page, then stays flat over six rounds of navigation (no leak)
- Five quick restarts: all started
- Damaged ratings and cache files on disk: app still works and re-downloads content
- No internet with saved content: "Offline: showing your saved copy"; with nothing saved: built-in day

## Problems found and fixed
1. A day file that was valid JSON but incomplete broke the page and was saved for offline use. Downloaded days are now checked for the parts the pages need, and incomplete files are refused (`web/sources.js`).
2. The "System" clock format showed 0:00 and 9:05 instead of 00:00 and 09:05 on 24-hour computers (`web/settings.js`).
3. A damaged `ratings.json` would have been overwritten at the next rating. It is now kept as `ratings.damaged-<time>.json` before a new file is written (`src-tauri/src/lib.rs`).
