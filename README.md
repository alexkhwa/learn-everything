# Learn Everything

A daily app with two parts: a short briefing on world events, and a guided lesson on one new topic each day.

## Platforms
- Now: Windows desktop app (installer or portable program) and macOS app (Apple Silicon and Intel)
- Next: Linux (already set up in the build, switched off for now)
- Later: iPhone (iOS) and Samsung / Android, from the same codebase
- Goal: one shared codebase across all platforms where possible

### Installing on a Mac without the "can't be opened" prompt
The app isn't notarised by Apple (that needs a paid Apple Developer account), so a copy downloaded in a browser is quarantined and macOS asks before opening it, for every new build. Installing from Terminal avoids that: files curl downloads aren't quarantined, and the app is signed ad hoc, which is all Apple Silicon needs. One command installs or updates to the newest build:

```bash
curl -fsSL https://raw.githubusercontent.com/alexkhwa/learn-everything/claude/friendly-fermi-e5nsnq/tools/install-mac.sh | bash
```

(`tools/install-mac.sh`: finds the newest Mac build on the `latest` release, copies the app into /Applications, replacing the old one, and opens it.) The prompt-free route for everyone else is notarisation: an Apple Developer account ($99 a year) and signing in CI.

## Tab 1: World Today
Live headlines from around the world, gathered by the app itself when it opens (if the saved copy is over 4 hours old), every 4 hours while it stays open, and when you press Refresh. No server and no AI: everything happens on the device, on every platform the app runs on (Mac, Windows, and later iPhone and Android).

**Sections, in order:** The World Today, United States, Europe, Asia, Middle East, Africa, Economics, Technology, Science, Environment (5-6 stories each).

**How it works** (`web/news.js`, feeds in `web/news-sources.js`):
- **Feeds** from established news organisations: BBC News, The New York Times, The Economist and Al Jazeera, plus DW, France 24, CBC News and The Washington Post for wider coverage. Each feed fills its sections; general world feeds are sorted into regions by the places they mention.
- **The same story from several outlets is grouped**, and stories covered by more outlets, and more recently, come first. Videos, podcasts, TV shows, newsletters and anything over three days old are left out.
- **Summaries use the outlets' own words:** the clearest sentence from their descriptions, plus one from another outlet if it adds something new. Nothing is rewritten or invented. Every story says which outlets it comes from.
- **"Read more" links only go to BBC News, The New York Times, The Economist and Al Jazeera**, and open in your browser.
- **Saved for offline:** the last copy is kept on the device. If the news has never been reached, the built-in example briefing is shown with a note.
- **Fetching:** the app may only fetch the feed hosts in `src-tauri/capabilities/default.json` (checked against `web/news-sources.js` by `npm run validate`), through Tauri's HTTP plugin, which works on desktop and mobile. In the browser preview, `npm run serve` fetches the feeds for the page (`/__feed`, allowed feeds only).

## Tab 2: Daily Learn (core feature)
Each day the app picks one topic and teaches it as a short sequence of pages.

**Topic selection:**
- Any subject to start with; scope filters may be added later

**Page structure:**
- First page: Introduction
- Middle pages: to be defined (format still in development)
- Second-last page: Summary sheet, recapping the key points
- Last page: Sources used to build the lesson, with links

**Navigation rules:**
- The next page unlocks only once the user reaches the bottom of the current page
- After reaching the bottom, the user can scroll back up and still move on
- Earlier pages can always be revisited
- Progress bar at the top, split into one rounded rectangle per page, filling as pages are completed

## Planning notes
- [`docs/topic-areas.md`](docs/topic-areas.md): every Daily Learn topic area, what it covers and example topics (reference only; not used by the app)
- [`docs/lesson-format.md`](docs/lesson-format.md): the structure of a Daily Learn lesson (pages, length, questions, images, bites), which the daily writing task follows
- [`docs/overnight-2026-12-07.md`](docs/overnight-2026-12-07.md): the overnight work report (7 Dec 2026)
- [`docs/on-device-ai.md`](docs/on-device-ai.md): research on AI running on the device (summaries now, lesson writing next)
- [`pipeline/DAILY_LEARN.md`](pipeline/DAILY_LEARN.md): the instructions for the daily lesson-writing task
- [`docs/bug-log.md`](docs/bug-log.md): a record of larger bugs, their causes, fixes and the tests that now guard against them (not used by the app)
- [`docs/stress-test-2026-12-01.md`](docs/stress-test-2026-12-01.md): stress test results and the fixes they led to

## Sharing, review and Behind the headline
- **Result card** (`web/share.js`): the end of a read offers a card to share: the story, quiz squares (🟩 right, ⬜ wrong) and the streak, as text or as a picture drawn on the device (Share where the system has a share sheet, Copy text, Copy picture). The text ends with where to get the app (`SHARE_URL`).
- **Behind the headline** (`web/headlines.js`): a World Today story links to a lesson that explains its background. A lesson's `newsHooks` (a few specific words, set when it's written) match on one hit; otherwise the catalogue keywords need two hits, ignoring common news words. Each lesson is linked from one story at most.
- **Remember?** (`web/review.js`): a finished read's quiz and check questions become review cards; the home page asks two a day from different reads, chosen once a day. Right: the card comes back after 1, 2, 4, 8, 16, 32, then 64 days; wrong: the next day (and first in line). Kept on the device; Clear my Data removes it.

## Privacy and usage data
Everything about the reader stays on the device. If they agree (asked once on the home page; Settings › Privacy changes it and shows the recent events), the app sends anonymous usage events: app opened, page views and time on page, reads started, finished (time and quiz score) or left, shares, review answers and Behind the headline taps, with the app version, kind of computer, language, a launch id and a random install id. Nothing personal. Sent to Aptabase (EU, privacy-first analytics) once `TELEMETRY.appKey` in `web/telemetry.js` is set; until then nothing leaves the device. The policy is `web/privacy.html` (in the app) and `PRIVACY.md`.

## Settings
A Settings window (sidebar, phone tab bar, or the gear in a lesson) offers:
- **Theme:** Light, Dark, or match the system
- **Text size:** five steps; scales reading text but not buttons and menus
- **Reading font:** Caladea (default), Inter, or Atkinson Hyperlegible
- **Clock:** system format (default), 12-hour or 24-hour for the clock on the home page, plus "Resync with computer clock". The clock reads the computer's time at start-up and on each new minute, with no checking in between; after the computer's time changes it catches up at the next minute, or straight away with Resync

Changes apply immediately and are remembered on the device.

## Lessons, quizzes and the explore carousel
A lesson takes about 9 minutes: about 6-7 reading and 2-3 on a *Check yourself* question, a short end quiz and the summary. It follows a fixed arc (intro, setting the scene, the story, the twist, the wider picture, connections to other areas); see [`docs/lesson-format.md`](docs/lesson-format.md).
- **Quiz scores** are kept on the device only: the latest score per lesson in a small file, `quiz-results.json`, next to the saved content copies (at most 500 lessons).
- **Images** come from Wikimedia Commons with their credit shown under each picture and listed on the sources page. Older lessons store them with the lesson; newer ones link to Wikimedia Commons' own copy and the app loads the picture when the page is shown, so nothing new is added to the repository (made with `tools/commons-image.mjs link`). Without a connection, a linked picture is simply left out.
- **Reads ready offline** (`web/offline.js`): the app keeps about ten reads saved on the device, text and pictures (resized, in the app's data folder), so they open instantly without a connection. Order: today's and the next two daily reads, then reads saved with the download button on an Explore card, then Explore's best picks. Today's and upcoming daily reads also appear in Explore; once read they say "Already read" in grey, at the end of the row. Each Explore card shows a picture for its area (`web/area-art.js`: 33 small drawings, each in three shades of its area's colour). A read finished to the last page and closed is removed and replaced (its streak, count, rating and quiz score stay in the profile); a read opened but not opened again for three days is removed and its place forgotten (never today's read or one saved by hand). Settings shows a storage bar and a limit (20-500 MB, default 100 MB); lowering it keeps the daily reads first. Topped up quietly a moment after the home page opens.
- **Bold words are coloured:** blue for key ideas (the default), red for myths, dangers and losses, green for outcomes and breakthroughs. A lesson file picks the colour with a tag after the bold phrase, `**like this**{red}`; see "Bold and colour" in the lesson format.
- **Paragraphs fade in** as you scroll: a plain opacity fade, nothing moves, so it also runs when the system asks for reduced motion. This is done by the app; lesson files need nothing for it.
- **Cards tilt** towards the mouse (home cards and Explore). Settings > Card tilt: System (the default: off when the computer's Reduce motion is on), On or Off.
- **The window never moves sideways.** No page is wider than the window, the trackpad's sideways bounce is switched off (`overscroll-behavior-x`), and a mostly sideways swipe is stopped unless it is over a row that scrolls sideways (the Explore row, the World Today section chips): see the end of `web/prefs.js`.
- **Bites** are ~70-word trailers, one per lesson, stored inside the lesson file (`bite`) and collected into the lesson library index, `lessons/index.json`. The home page *Explore more for you* carousel shows ten at a time, chosen from the interests profile with about one pick in five a surprise, leaving out anything you've read or rated. *Refresh* draws a new selection. Until you've read or rated something it says "Nothing here yet". Cards marked *Preview* are topics without a lesson yet; they are built on the device from the catalogue's title and hook. `npm run update-library` rebuilds the index from the lesson folders.

## Lesson library and loading
- **One lesson per topic, the same for everyone.** Lessons live in the content repository at `lessons/<topic-id>/lesson.json` (images beside it). The manifest's `days` list is only a schedule (date to topic). The built-in schedule fills dates the downloaded one doesn't cover, and a day nothing schedules (a gap, or after the schedule runs out) gets a library read in a fixed rotation worked out from the library and schedule alone (never from the reader's history), avoiding the previous day's area and topics scheduled within 60 days. So every reader gets the same daily read, and a new one every day. The published schedule is meant to run well ahead; the rotation is only a safety net. A new day's read appears at 00:05 Paris time (CET, or CEST in summer) wherever the reader is, a few minutes after the 00:02 publishing run (`web/daily-clock.js`); the Daily Read card on the home page counts down to it and switches by itself. The streak still follows the device's own calendar day. The app opens a lesson by topic: the saved copy if its `revision` matches the library, otherwise a download, otherwise "coming soon". Corrected lessons get a higher `revision`. Lesson text is kept forever once opened; World Today days older than 14 days are dropped.
- **Local first.** The app draws from what is saved on the device and checks for new content quietly in the background (at most every 10 minutes). The topic catalogue and library index are saved too, and downloaded again only when the manifest's `topicsVersion` or `libraryVersion` goes up. On the very first launch it waits up to 1.5 s for the network (hidden behind the loading screen), then uses the built-in content.
- **Loading screen.** Shown on the first page of a launch only for as long as that page really takes to appear (no artificial wait), in the app's own colours so there's no white flash; a blue-and-red spinner, and a quote or a line about the app (`web/loading-lines.js`) if loading takes more than 0.75 s. The desktop window itself opens in the remembered theme colour (`remember_window_color` in `src-tauri/src/lib.rs`).
- **Fast pages.** Page scripts are bundled and minified with esbuild (`tools/build-web.mjs`; `--plain` skips it), the Settings window and the loading-line list load only when needed, and the home page draws a snapshot of the last headlines straight away. Settings > About shows how long the last start took.
- **Publishing.** The app has no write key. Lessons are published with `npm run publish` (your own GitHub login; sends to the `review` branch, then merge on GitHub; `--main` publishes directly, `--dry-run` only checks). It rebuilds the library, validates every file and stops if anything looks like a password, key or email address. The app only reads `main`.

## What's new
Clicking the version number (home page, sidebar or Settings) opens the What's new page: every version, newest first, with what changed. The record lives in `web/changelog.json` (`schemas/changelog.schema.json`). Each change adds an entry for the next build number (`0.1.<build number>`) in the same commit; the cloud build warns if the newest entry doesn't match the version it stamps.

## Ratings and interests
At the end of each lesson the reader can give it a thumbs up or down (tap again to undo). Ratings are saved to `ratings.json` in the app's data folder (Windows: `%APPDATA%\app.learneverything.desktop`; macOS: `~/Library/Application Support/app.learneverything.desktop`), separate from the app so they survive updates. The browser preview uses browser storage instead.

The file holds:
- `ratings`: one entry per rated topic (topic id, up or down, when), the permanent record
- `profile`: likes and dislikes tallied per tag, area, era, region and level, each with a score from −1 (disliked) to +1 (liked), recalculated from `ratings` on every save using the topics' current tags

If `ratings.json` is ever damaged, the app keeps it as `ratings.damaged-<time>.json` next to it before writing a new file, so earlier ratings can be recovered. The format is in `schemas/ratings.schema.json`; check a saved file with `node tools/validate.mjs path/to/ratings.json`. Settings shows the profile under "Your interests", where it can also be cleared. Ratings don't affect which topic is picked yet; the data is collected for later use.

## Design
**Feel:** minimal and tappable, similar to Duolingo or Brilliant. Moving through the pages should feel like a journey that encourages the reader to keep going.

**Principles:**
- One main action per page (e.g. a single "Continue" button)
- Content split into separate, clearly spaced blocks for readability
- Clean, professional, article-style typography that is easy to read on a phone

**Colours:**
- Primary: black and white, with cream used only rarely
- Blue `#7195e3` for main interactive elements: progress, buttons, citations, selected navigation, key terms
- Red `#e66855` for moments that need extra pop: the top story, the final step, lesson completion
- Fills use dark text (white text on these colours is too low-contrast); small coloured text on white uses deeper shades `#3f6bc9` and `#c24a37`

## Content format
Each day's content is two JSON files, defined by JSON Schemas in `schemas/`:

- `world-today.json`: the eight sections, in order, each with a headline, content blocks and the ids of the articles it draws on
- `lessons/<topic-id>/lesson.json` (schema `daily-learn.schema.json`): the topic plus its pages (`intro`, one or more `lesson`, `summary`, `sources`), a `bite` and a `revision`

Both files share a `sources` list. Text cites sources by id, so the app can link every summary to its originals. Text is made of typed blocks (`paragraph`, `callout`, `keyTerm`, `list`, `quote`, `image`, `heading`), and apps skip block types they don't recognise. Text may only use `**bold**` and `*italic*`.

Content is published in the content repository [`alexkhwa/learn-everything-content-public`](https://github.com/alexkhwa/learn-everything-content-public): a `manifest.json` (`schemas/manifest.schema.json`) holds the date-to-topic schedule, the catalogue and library versions and file hashes, and the app reads it first. The app's download code is in `web/sources.js`; saved copies live in the app data folder's `cache` folder (browser storage in the preview). Check a checkout of the content repository with `node tools/validate.mjs ../learn-everything-content-public`.

The topic catalogue lists every Daily Learn topic: 1,095 of them, three years' worth, across the 33 areas in `docs/topic-areas.md`. One topic per line, each with an id, title, area, level (known, mid or niche), era, region, five tags, a few keywords, a one-line hook and a `used` flag.

Tags come from a fixed vocabulary of 194 general tags in 10 groups (`tagVocabulary` at the top of the file), such as `urban_planning`, `cold_war`, `paradoxes` or `unsung_heroes`. Every tag is shared by at least five topics, so a rating on one topic tells the interests profile something about others; the validator enforces both rules. Specific names and places (`brazil`, `buses`) go in `keywords`, which are kept for search but not used for profiling. Topics are picked at random with equal chance from those not yet used, so nothing repeats until all have been used; level doesn't affect picking.

The master catalogue is `topics.json` in the content repository, where the daily task marks topics as used. `content/topics.json` here is the copy built into the app for first launch and offline use; refresh it with `npm run sync-content` (expects the content repository cloned next to this one).

`content/` in this repository is a copy of the content repository's current files (made by `npm run sync-content`), built into the app as the first-launch and offline fallback. The World Today example is invented, with placeholder sources; the Daily Learn example is a real lesson with real sources.

## Status
Proof of concept. Built so far: the app pages (home, World Today, Daily Learn, Settings), thumbs-up/down ratings with an interests profile, the 1,095-topic catalogue with its tag vocabulary, file formats and a validator, and a Windows desktop build. All content is still the bundled demo day: nothing generates or downloads daily content yet.

## Roadmap
The plan agreed on 1 December 2026. Tick items off as they land; add new ones rather than rewriting history.

### Phase 1: Daily content pipeline (shared edition)
Every day at 00:02 Paris time (all year, so CET in winter and CEST in summer), a Claude scheduled task writes that day's content and publishes it; the app downloads it.
- [x] Content repository [`alexkhwa/learn-everything-content-public`](https://github.com/alexkhwa/learn-everything-content-public), holding only content files (no code): `manifest.json`, one folder per day, and the master `topics.json`.
- [x] App: downloads the newest day listed in the manifest, keeps a copy on the device for offline reading (last 14 days), falls back to the saved copy or the built-in demo day, and shows on the home page where the content came from and when it was updated
- [ ] `pipeline/` in this repo: the daily prompt, a list of news feeds, and helper scripts to pick a random unused topic, read the feeds, validate the output and publish it
- [x] World Today live from news feeds (BBC News, The New York Times, The Economist, Al Jazeera, DW, France 24, CBC News, The Washington Post), gathered on the device, the same story grouped across outlets, summaries from the outlets' own descriptions, "Read more" links to BBC, NYT, The Economist and Al Jazeera
- [ ] Optional on-device AI summaries (a small open model run inside the app, opt-in download)
- [ ] "Read more" matching improvements and story ratings for World Today
- [ ] Daily Learn lesson on a random unused topic, with real sources found on the web; the task marks the topic as used
- [ ] A test run by hand, then the daily schedule

### Phase 2: Profiles and "sign in with your own Claude"
- [ ] Profiles on the device: a "Who's reading?" screen, sign out, and separate ratings, progress and settings per person
- [ ] Each profile picks its content source: the shared daily edition (default), or its own
- [ ] "Use my own Claude": a setup guide so another person can run the same scheduled task in their own Claude account, publishing to their own content repository; the app connects to it by its address. Their Claude writes their content and nothing runs on anyone else's account.

### Phase 3: Discover carousel
- [ ] The daily task adds to a growing pool: each day's lesson bite (done in the format and `npm run update-library`), and later tagged news articles from the feeds
- [x] A carousel of about 10 picks on the home page, below the World Today and Daily Learn cards, ordered by the reader's interests profile with roughly one surprise in five so the profile keeps learning (empty until the reader has read or rated something)
- [x] A refresh button for a new selection
- [x] Thumbs up/down on carousel cards, feeding the same profile

### Phase 4: Games (later)
- [ ] A Play section
- [x] A short quiz on the day's lesson, built into every lesson (the daily task writes the questions)
- [ ] A five-letter word game with its own name and design (not a copy of Wordle)
- [ ] A daily 5×5 mini crossword: grid filled by a script, clues written by the daily task
- [ ] Simple brain games such as memory matching, sequences and mental maths

### Phase 5: Beyond the proof of concept
Only if people like the app:
- Finding new content automatically, and news or knowledge APIs alongside RSS (for example The Guardian's free developer API)
- A server of our own, with cloud accounts that sync across devices
- A Linux build (already in the build file, switched off), then Android and iPhone
- Letting the interests profile shape which lesson topics are picked
- A public download page

## Architecture: staying open to the future
These rules keep later phases, new APIs and new content types from needing a rewrite:
- **The app never calls an AI and holds no secrets.** It only reads content files. Anything that writes valid files can feed it: a Claude scheduled task today, an API-driven pipeline or a server later.
- **Content sources are pluggable.** The app reads each day's files from a source: the bundled demo, the shared daily edition, or a person's own feed. A server or API-backed source can be added as another kind of source.
- **File formats are versioned and checked.** Every file carries `schemaVersion`, the schemas in `schemas/` define it, and `npm run validate` checks it. The app skips block types and item types it doesn't recognise, so newer content doesn't break older apps.
- **News sources are adapters.** Each feed or API is turned into one shared article format in the pipeline, so adding a source doesn't touch the app.
- **Storage sits behind small modules** (as `web/ratings.js` does for ratings), so local storage can later sync to an account without changing the pages.
- **Features are self-contained modules**, so games and future sections plug into the navigation without reshaping existing pages.

## Decisions log
| Date | Decision | Why |
|---|---|---|
| 2026-11-30 | Tauri for the desktop app; Windows first | Small installers, one codebase for desktop and later mobile, free to build |
| 2026-12-01 | No paid services in the proof of concept | Keep it free |
| 2026-12-01 | Thumbs up/down ratings, saved on the device in `ratings.json` | Simple to answer; data kept for personalisation |
| 2026-12-01 | Topics picked at random with equal chance; level doesn't affect picking | Even coverage of the catalogue |
| 2026-12-01 | Fixed 194-tag vocabulary, each tag on at least 5 topics | Ratings on one topic carry over to others |
| 2026-12-01 | Daily content written by a Claude scheduled task, published to a public content repository | Free with a Claude plan; the app needs a public address to download from |
| 2026-12-01 | "Sign in" means connecting a profile to a content source, not signing in with a Claude account | There's no official way for another app to sign in with a Claude account and use its plan: apps reach Claude only through API keys or developer sign-ins, which are billed separately. Each person's own Claude scheduled task writing their own feed achieves the same goal for free |
| 2026-12-01 | A carousel with a refresh button instead of infinite scroll | More efficient; works from a growing pool rather than generating on demand |
| 2026-12-01 | Games come after the carousel | Core reading loop first |
| 2026-12-02 | Lesson format: about 9 minutes (6-7 reading, 2-3 questions), a wider-picture page and a connections page in every lesson, one Check yourself question and an end quiz | Teach why a topic matters, link areas of knowledge, and help it stick |
| 2026-12-02 | Quiz scores kept on the device only, as the latest score per lesson | Tiny, private, enough for later progress features |
| 2026-12-02 | Images from Wikimedia Commons (public domain, CC0, CC BY, CC BY-SA only), stored with the lesson with credits | Free, properly credited and readable offline |
| 2026-12-02 | The carousel is empty until the reader has read or rated something | Nothing to personalise from before then |
| 2026-12-01 | Daily schedule at 00:02 Paris time all year | Follows local clock changes |
| 2026-12-01 | Content is published in the public repository `learn-everything-content-public` (the first, private `learn-everything-content` couldn't be made public and is no longer used) | The app needs a public address to download from |
| 2026-12-02 | Lessons stored per topic (`lessons/<topic>/lesson.json`) with a revision number; the manifest is only a schedule | Everyone gets identical lesson text; corrections can be pushed |
| 2026-12-02 | Local-first loading; catalogue and library re-downloaded only when their version rises | Fast starts, works offline, little data |
| 2026-12-02 | Loading screen on app launch only, in the app's background colour | No white flash |
| 2026-12-07 | No artificial loading time: the loading screen goes as soon as the page is ready, and reads open straight away | Feedback that the pauses made the app feel slow |
| 2026-12-07 | Lesson pictures linked from Wikimedia Commons and loaded by the app, not stored | Keeps the repository small; the app does the work |
| 2026-12-07 | On-device AI summaries as an opt-in experiment (Transformers.js, DistilBART-CNN) | No outside AI service; see docs/on-device-ai.md |
| 2026-12-02 | No admin key in the app. Publishing is `npm run publish` (own GitHub login), through a `review` branch at first | A key in a public app would be public; review catches mistakes |
| 2026-12-01 | The content repository holds the master topic catalogue; the app bundles a copy (`npm run sync-content`) | The daily task updates `used` flags there; the bundled copy covers first launch and offline use |

## Open questions
- Final news feed list (starting list in phase 1)
- Format of the middle Daily Learn pages (for now: titled lists of content blocks)
- Balance of the topic catalogue: it leans niche (6% well known), towards Europe and North America, and towards the 20th century
- Whether World Today sections get ratings too (they have no tags yet)
- How many surprise picks the carousel should mix in

## Tech stack
- **App pages:** plain HTML, CSS and JavaScript in `web/`, no framework or build step
- **Desktop app:** [Tauri 2](https://tauri.app) in `src-tauri/`. It wraps the same pages in a native window using the system's web engine (Edge WebView2 on Windows, WebKit on macOS and Linux), so installers stay small. Tauri can also build iOS and Android apps from the same code later.
- **Fonts:** Caladea, Inter and Atkinson Hyperlegible are bundled in `web/fonts/` under the SIL Open Font License, so the app looks the same on every system and offline.
- No accounts or services are needed to build or run the app.

## How to run
Requires Node.js 18 or later.

```bash
npm install
npm run validate   # check every file under content/ against the schemas
npm run serve      # preview at http://localhost:8000/
npm run publish    # publish content to the review branch (see "Lesson library and loading")
```

The validator also checks what a schema can't express: every cited source exists, sections cite at least two publishers, and Daily Learn pages are in the right order.

The app's pages in `web/` are plain HTML, CSS and JavaScript with no build step. The preview server serves `web/` at the site root and `content/` at `/content/`. Pages need to be served over HTTP (not opened as files) because they load the JSON with `fetch`. The layout is desktop-first (sidebar navigation) and switches to a phone layout with a bottom tab bar below 900px wide. Add `?date=YYYY-MM-DD` to load another folder from `content/examples/`. Lesson progress is saved in the browser; clear site data to start again.

### Desktop app
The app ships with its pages, fonts and the example days built in, so it needs no server or internet connection.

**Getting the app:** the installers are on the repository's Releases page, as plain files: https://github.com/alexkhwa/learn-everything/releases/tag/latest
- `Learn-Everything-Mac-<version>.dmg`: open it and drag the app into Applications (Apple Silicon and Intel)
- `Learn-Everything-Windows-<version>-Setup.exe` installs the app for the current user (no administrator rights needed) and adds it to the Start menu
- `Learn-Everything-Windows-<version>-Portable.exe` runs straight away without installing

**Builds run automatically** whenever anything that goes into the app is pushed, and the newest installers replace "Latest build". The repository is public, so this costs no GitHub Actions minutes (if it ever goes private again, see the bug log: builds would need to be on request only).

To publish a permanent version as a GitHub Release instead, push a version tag:

```bash
git tag v0.1.0
```

```bash
git push origin v0.1.0
```

A release's download links work for anyone who can see the repository, so they become public web links only if the repository is public.

The app is not code-signed, so the first time it runs, Windows SmartScreen may say it protected your PC: click **More info**, then **Run anyway**. The app needs Microsoft Edge WebView2, which is built into Windows 10 and 11; on older systems the installer fetches it automatically.

Lesson progress and the window's size and position are saved between launches.

**Building on your own computer** needs, in addition to Node.js:
- [Rust](https://rustup.rs)
- Windows: Microsoft C++ Build Tools ("Desktop development with C++")
- macOS: Xcode Command Line Tools (`xcode-select --install`)
- Linux: the WebKitGTK packages listed in [Tauri's prerequisites](https://v2.tauri.app/start/prerequisites/)

```bash
npm run app:dev     # open the app in a window, reloading on changes
npm run app:build   # build for the current platform
```

Results end up in `src-tauri/target/release/bundle/`. To add macOS or Linux to the cloud builds, uncomment their entries in `.github/workflows/desktop.yml`. A Mac app can only be built on a Mac, which is why the cloud builds exist.
