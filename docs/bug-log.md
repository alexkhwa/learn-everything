# Bug log

A record of larger bugs: what went wrong, why, and how it was fixed. Not read by the app. Add an entry whenever a bug is big enough that a future change could bring it back (a crash, lost data, a wrong result users would notice, a build or publishing failure).

Newest first. Each entry: **symptom** (what you'd see), **cause**, **fix**, **guard** (the test or check that now catches it).

## Entry template

```
### YYYY-MM-DD · Short title
- Where: file(s) or area
- Symptom:
- Cause:
- Fix: (commit or version)
- Guard: (test, validator rule or habit that would catch it again)
```

---

### 2026-12-03 · Whole page bounced past the sidebar on a Mac
- Where: `web/styles.css` (page and body scrolling)
- Symptom: scrolling to the top or bottom of any page lifted the whole window, showing empty space under the content while the sidebar and bars stayed put.
- Cause: macOS's elastic "rubber band" scrolling applies to the whole page.
- Fix: `overscroll-behavior: none` on the page and body, and `contain` on the sideways carousel. Not verifiable here (no Mac); confirm on a Mac. If it still bounces, the next step is to scroll inside a container instead of the page.
- Guard: none automated (a Chromium test can't see the Mac effect); check by hand on a Mac after each release.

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
