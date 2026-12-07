# Bug log

A record of larger bugs: what went wrong, why, and how it was fixed. Not read by the app. Add an entry whenever a bug is big enough that a future change could bring it back (a crash, lost data, a wrong result users would notice, a build or publishing failure).

Newest first. Each entry: **symptom** (what you'd see), **cause**, **fix**, **guard** (the test or check that now catches it).

## Entry template

```
### 2026-12-07 · The window could be nudged sideways and bounced back
- Where: `web/styles.css`, `web/prefs.js`
- Symptom: in the Mac app, a trackpad swipe moved the whole window's content sideways a little before it bounced back, which got in the way of scrolling.
- Cause: macOS rubber-bands the page sideways as well as up and down, even when nothing is wider than the window.
- Fix: `overscroll-behavior-x: none` and `overflow-x: clip` on the page; a mostly sideways swipe is stopped unless it is over a row that scrolls sideways.
- Guard: `tests/feel.cjs` (Chromium and WebKit).

### 2026-12-07 · No fade-in and no card tilt on the owner's Mac
- Where: `web/reveal.js`, `web/tilt.js`, `web/styles.css`
- Symptom: lesson text appeared without fading in, and the cards never tilted.
- Cause: both were switched off when the computer asks for reduced motion (macOS "Reduce motion"), with no way to turn them back on in the app.
- Fix: the fade is now opacity only (nothing moves), so it always runs; Settings > Card tilt (System / On / Off) lets "On" override Reduce motion.
- Guard: `tests/feel.cjs`.

### 2026-12-07 · The rating box at the end of a read was cramped
- Where: `web/styles.css`
- Symptom: "Did you enjoy this topic?" and the note under it almost touched the thumb buttons.
- Cause: the finish page's rule `.done p { margin: 0 auto }` is more specific than `.rate-q` and `.rate-note`, so their margins (and colours) were ignored.
- Fix: the rating rules are written as `.done .rate-q` / `.done .rate-note`, with a little more room.
- Guard: `tests/feel.cjs` measures the gaps.

### 2026-12-07 · The daily read was always Plate Tectonics
- Where: `web/sources.js`, `content/manifest.json`, the content repository's `main` branch
- Symptom: every time the app opened, the daily read was Plate Tectonics, never the read scheduled for that day.
- Cause: the published content on GitHub (`main` of the content repository) still lists a single day, 30 Nov (the other 14 are waiting on its `review` branch). The app uses the downloaded schedule over the built-in one, and with no day after 30 Nov it showed the newest day it had: 30 Nov. Even with all days published, the schedule ends on 14 Dec, and the app would then show the 14 Dec read forever.
- Fix: the built-in schedule fills dates the downloaded one doesn't cover; a day nothing schedules gets an unfinished library read, chosen once for that date and remembered.
- Guard: `tests/daily-rotation.cjs` (checked to fail on the old code). `tests/carousel-reads.cjs` "old live content" now really serves the old manifest: Playwright uses the route added last first, so the catch-all 404 had been answering the manifest request too.

### YYYY-MM-DD · Short title
- Where: file(s) or area
- Symptom:
- Cause:
- Fix: (commit or version)
- Guard: (test, validator rule or habit that would catch it again)
```

---

### 2026-12-07 · Wikimedia moved its picture copies to a new address
- Where: `tools/commons-image.mjs` (`link`), `tools/validate.mjs`
- Symptom: linking a Commons picture failed with "Unexpected image address".
- Cause: Commons now gives its scaled copies on thumb.wikimedia.org (with tracking parameters), not upload.wikimedia.org.
- Fix: accept both hosts and drop the parameters; the validator allows exactly these two hosts.
- Guard: the validator's image check; a picture that fails to load in the app is hidden, not shown broken.

### 2026-12-07 · World Today stories stayed invisible after "Show more"
- Where: `web/reveal.js`
- Symptom: after opening "Show more", stories further down the page never appeared (left at zero opacity).
- Cause: each fade-in call disconnected the one shared observer, so stories waiting to appear were never revealed.
- Fix: each call has its own observer; pages disconnect theirs when they redraw.
- Guard: the World Today check that every section's stories are visible after "Show more".

### 2026-12-06 · GitHub Actions minutes used up by automatic builds
- Where: `.github/workflows/desktop.yml`
- Symptom: GitHub emailed that the account's Actions minutes were used up.
- Cause: every push that touched the app started a full Windows + macOS build. The repository is private, where macOS minutes count ten times and Windows twice: 33 builds in six days came to about 1,960 of the free 2,000 minutes a month, about 1,690 of them macOS.
- Fix: builds ran only on request for a day; then the repository was made public (2026-12-06), where GitHub's standard runners are free, and automatic builds were turned back on.
- Guard: if the repository ever goes private again, remove the workflow's `branches` trigger first.

### 2026-12-04 · Looping Explore row jumped back and forth at rest
- Where: `web/discover.js` (`wrap`)
- Symptom: found by a test sampling the row: the row sat on the boundary between the real cards and the copies, jumping a whole set every ~0.15 s (invisible, but it kept scrolling and could interrupt a swipe).
- Cause: the cards snap 2 px before their own position (the scroll padding), so the position just inside the real cards counted as outside, and the jump to fix that landed on the other edge.
- Fix: keep the position within half a set either side of the first real card, a window as wide as one set, so one jump always settles it.
- Guard: `tests/carousel-loop.cjs` checks the resting row does not move.

### 2026-12-03 · `npm run publish` refused to update the `review` branch
- Where: `tools/publish.mjs`
- Symptom: the second publish to `review` failed with "rejected (stale info)".
- Cause: `--force-with-lease` with no expected value needs a remembered copy of the remote branch, and the content folder had never fetched `review`.
- Fix: the tool looks up the branch tip on GitHub and passes it as the lease. (`git ls-remote`)
- Guard: publish twice in a row to the same branch when changing this tool.

### 2026-12-03 · Sidebar and top bar bounced with the page on a Mac
- Where: `web/styles.css` (`.sidebar`, `.dl-top`)
- Symptom: scrolling past the top or bottom of a page lifted the whole window, including the sidebar, showing empty space under the content.
- Cause: the sidebar and the read's top bar were `position: sticky`, which moves with the page's elastic "rubber band" scroll on macOS.
- Fix: both are now `position: fixed` (the read page leaves room for its bar), so only the content bounces. A first attempt (`overscroll-behavior: none`) was dropped: the bounce is acceptable, the sidebar moving was the problem. Not verifiable here (no Mac); confirm on a Mac.
- Guard: none automated (a Chromium test can't show the Mac bounce); `layout2` check that the sidebar and bar stay at y=0 after scrolling.

### 2026-12-02 · Mac build failed while making the .dmg (runner flake)
- Where: GitHub Actions, `Desktop builds` (macOS job), step "Build app"
- Symptom: the Windows build passed but the Mac build failed with `bundle_dmg.sh: Searching for mounted interstitial disk image`.
- Cause: the macOS runner's disk-image tool failed to mount a disk image. Nothing in the app changed; the next two runs passed.
- Fix: none needed; re-run the job (or push again).
- Guard: check both builds are green before downloading installers.

### 2026-12-02 · Streak reset when the computer's clock was set back
- Where: `web/profile.js` (`recordRead`, `liveStreak`)
- Symptom: after the system clock moved backwards, the next finished read set the streak to 1 and later days started from scratch.
- Cause: a last-read day later than today matched neither "today" nor "yesterday", so it counted as a missed day.
- Fix: a last-read day in the future keeps the streak as it is; the read still counts. (`1abab30`)
- Guard: `tests/streak-edge.cjs` ("clock moved backwards", plus daylight-saving, year-end, leap-day and gap cases).

### 2026-12-02 · First read of a new profile counted as "already read"
- Where: `web/profile.js`, `web/daily-learn.js`
- Symptom: finishing your first read showed "You've read this one before" and the streak stayed at 0.
- Cause: on first run the profile counts reads already finished on the device. The read was saved as completed just before the profile was created, so it was counted as old.
- Fix: record the read before saving "completed", and save the new profile as soon as it is created. (`7e04edc`)
- Guard: `profile-test` (first read, same-day repeat, next day, lapse).

### 2026-12-02 · Test routes poisoned the built-in content
- Where: stress tests only
- Symptom: tests of "bad data from the server" failed with the home page blank.
- Cause: the test route `**/manifest.json` also matched the app's own bundled `content/manifest.json`, so the fallback was corrupted too.
- Fix: scope test routes to the fake remote's address. (`1abab30`)
- Guard: `tests/stress-network.cjs` routes only `127.0.0.1:8002`.

### 2026-12-02 · First launch waited up to 5 seconds on the network
- Where: `web/sources.js` (`getManifest`)
- Symptom: the very first start sat on the loading screen for as long as the download took (up to 5 s on a slow connection).
- Cause: the first launch waited for the manifest download before showing anything.
- Fix: wait at most 1.5 s, then show the built-in content and swap in the download when it arrives.
- Guard: "Slow network" and "Hanging network" in `tests/stress-network.cjs`.

### 2026-12-02 · Settings split lost the saved theme on some pages
- Where: `web/common.js`, `web/prefs.js`, `web/settings.js`
- Symptom: after moving the Settings window into its own file, pages stopped applying saved settings.
- Cause: `common.js` had been getting that behaviour as a side effect of importing `settings.js`.
- Fix: `common.js` imports `prefs.js` explicitly.
- Guard: smoke test checks the theme after reload.

### 2026-12-01 · Publishing could report "nothing to publish" after a failed push
- Where: `tools/publish.mjs`
- Symptom: if the commit worked but the push failed, running it again said there was nothing to publish.
- Cause: it only compared the working folder with the last commit.
- Fix: it also compares the remote branch tip with the local commit and pushes if they differ.
- Guard: publish test against a local bare remote (needs `receive.shallowUpdate true` for shallow clones).

### 2026-12-01 · Wrong facts caught while writing the demo reads
- Where: `content/lessons/*` (demo reads)
- Symptom: drafts contained claims the sources did not support (Everest baggage weight, Chatterley trial witnesses and sales figures, Rosa Parks wording, langar origins, the date of the IEA's founding).
- Cause: wording from memory instead of from the opened sources.
- Fix: each claim rechecked against the fetched source text and corrected or removed; `reviewNotes` on each read say what was checked.
- Guard: every read lists 3 to 6 sources and is marked `reviewed: false` until a person has checked it.
