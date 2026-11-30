# Learn Everything

A daily app with two parts: a short briefing on world events, and a guided lesson on one new topic each day.

## Platforms
- Now: desktop app for Windows and macOS, plus Linux at no extra cost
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

Example files are in `content/examples/2026-11-30/`. The World Today example is invented, with placeholder sources; the Daily Learn example is a real lesson with real sources.

## Status
Planning stage. Content schemas, example files and a web preview exist; the app itself is not built yet.

## Tech stack
- **App pages:** plain HTML, CSS and JavaScript in `web/`, no framework or build step
- **Desktop app:** [Tauri 2](https://tauri.app) in `src-tauri/`. It wraps the same pages in a native window using the system's web engine (Edge WebView2 on Windows, WebKit on macOS and Linux), so installers stay small. Tauri can also build iOS and Android apps from the same code later.
- No accounts or paid services are needed to build or run the app.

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
Building the app on your own computer needs, in addition to Node.js:
- [Rust](https://rustup.rs) (free, no account)
- Windows: Microsoft C++ Build Tools ("Desktop development with C++"). WebView2 is already part of Windows 10 and 11.
- macOS: Xcode Command Line Tools (`xcode-select --install`; a free Apple ID is not needed for this)
- Linux: the WebKitGTK packages listed in [Tauri's prerequisites](https://v2.tauri.app/start/prerequisites/)

```bash
npm run app:dev     # open the app in a window, reloading on changes
npm run app:build   # build an installer for the current platform
```

Installers end up in `src-tauri/target/release/bundle/`. A Mac app can only be built on a Mac, so the GitHub Actions workflow in `.github/workflows/desktop.yml` builds all three platforms in the cloud. Download the results from the run's **Artifacts** section in the repository's Actions tab.

The builds are not code-signed, which costs money and isn't needed for personal use. The first time you open the app:
- **Windows:** SmartScreen may say it protected your PC. Click **More info**, then **Run anyway**.
- **macOS:** the app is blocked because the developer can't be verified. Open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. Alternatively, run `xattr -dr com.apple.quarantine "/Applications/Learn Everything.app"` once.
