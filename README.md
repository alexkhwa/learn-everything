# Learn Everything

A daily app with two parts: a short briefing on world events, and a guided lesson on one new topic each day.

## Platforms
- Now: Windows desktop app, downloadable as an installer or a portable program
- Next: macOS and Linux (already set up in the build, switched off for now)
- Later: iPhone (iOS) and Samsung / Android, from the same codebase
- Goal: one shared codebase across all platforms where possible

## Tab 1: World Today
A daily current-events summary, about one to two pages of reading.

**Sections, in order:**
1. World geopolitical summary (1 short section)
2. Politics: United States
3. Politics: Europe
4. Politics: Asia
5. Politics: Africa
6. Economics
7. Technology
8. Environment

**Requirements:**
- Curated each day from a variety of reputable sources
- Each section is a short summary written in the app's own words, not copied text
- Every summary links to the specific articles it draws on, so the user can read the originals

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

## Settings
A Settings window (sidebar, phone tab bar, or the gear in a lesson) offers:
- **Theme:** Light, Dark, or match the system
- **Text size:** five steps; scales reading text but not buttons and menus
- **Reading font:** Caladea (default), Inter, or Atkinson Hyperlegible

Changes apply immediately and are remembered on the device.

## Ratings and interests
At the end of each lesson the reader can give it a thumbs up or down (tap again to undo). Ratings are saved to `ratings.json` in the app's data folder (Windows: `%APPDATA%\app.learneverything.desktop`; macOS: `~/Library/Application Support/app.learneverything.desktop`), separate from the app so they survive updates. The browser preview uses browser storage instead.

The file holds:
- `ratings`: one entry per rated topic (topic id, up or down, when), the permanent record
- `profile`: likes and dislikes tallied per tag, area, era, region and level, each with a score from −1 (disliked) to +1 (liked), recalculated from `ratings` on every save using the topics' current tags

The format is in `schemas/ratings.schema.json`; check a saved file with `node tools/validate.mjs path/to/ratings.json`. Settings shows the profile under "Your interests", where it can also be cleared. Ratings don't affect which topic is picked yet; the data is collected for later use.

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

## Open questions
- Where news and topics come from (news APIs, RSS feeds, etc.)
- How summaries and lessons are generated (e.g. an AI model via API) and what that costs
- Format of the middle Daily Learn pages (for now: titled lists of content blocks)
- Whether content is generated once a day for everyone or per user
- Offline reading support

## Content format
Each day's content is two JSON files, defined by JSON Schemas in `schemas/`:

- `world-today.json`: the eight sections, in order, each with a headline, content blocks and the ids of the articles it draws on
- `daily-learn.json`: the topic plus its pages (`intro`, one or more `lesson`, `summary`, `sources`)

Both files share a `sources` list. Text cites sources by id, so the app can link every summary to its originals. Text is made of typed blocks (`paragraph`, `callout`, `keyTerm`, `list`, `quote`, `image`, `heading`), and apps skip block types they don't recognise. Text may only use `**bold**` and `*italic*`.

`content/topics.json` lists every Daily Learn topic: 1,095 of them, three years' worth, across the 33 areas in `docs/topic-areas.md`. One topic per line, each with an id, title, area, level (known, mid or niche), era, region, five tags, a few keywords, a one-line hook and a `used` flag.

Tags come from a fixed vocabulary of 194 general tags in 10 groups (`tagVocabulary` at the top of the file), such as `urban_planning`, `cold_war`, `paradoxes` or `unsung_heroes`. Every tag is shared by at least five topics, so a rating on one topic tells the interests profile something about others; the validator enforces both rules. Specific names and places (`brazil`, `buses`) go in `keywords`, which are kept for search but not used for profiling. Topics are picked at random with equal chance from those not yet used, so nothing repeats until all have been used; level doesn't affect picking.

Example files are in `content/examples/2026-11-30/`. The World Today example is invented, with placeholder sources; the Daily Learn example is a real lesson with real sources.

## Status
Early prototype. Content schemas, one example day, the app pages and a Windows desktop build exist. Content is bundled example data; there is no live news or lesson generation yet.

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
```

The validator also checks what a schema can't express: every cited source exists, sections cite at least two publishers, and Daily Learn pages are in the right order.

The app's pages in `web/` are plain HTML, CSS and JavaScript with no build step. The preview server serves `web/` at the site root and `content/` at `/content/`. Pages need to be served over HTTP (not opened as files) because they load the JSON with `fetch`. The layout is desktop-first (sidebar navigation) and switches to a phone layout with a bottom tab bar below 900px wide. Add `?date=YYYY-MM-DD` to load another folder from `content/examples/`. Lesson progress is saved in the browser; clear site data to start again.

### Desktop app
The app ships with its pages, fonts and the example days built in, so it needs no server or internet connection.

**Getting the Windows app:** every build in GitHub Actions produces two files, under **Artifacts** on the run's page in the repository's Actions tab:
- `Learn Everything <version> Setup.exe` installs the app for the current user (no administrator rights needed) and adds it to the Start menu
- `Learn Everything <version> Portable.exe` runs straight away without installing

Builds run automatically whenever anything that goes into the app changes. To publish a version as a GitHub Release with both files attached, push a tag:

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
