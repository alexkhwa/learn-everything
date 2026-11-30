# Learn Everything

A daily app with two parts: a short briefing on world events, and a guided lesson on one new topic each day.

## Platforms
- Desktop: Windows, Linux, macOS
- Mobile: iPhone (iOS), Samsung / Android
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
- Primary: black and white; a slight cream for elements that need to stand out gently
- Secondary: a medium blue and a medium red (neither dark nor bright), used sparingly for emphasis

## Open questions
- Tech stack and cross-platform framework
- Where news and topics come from (news APIs, RSS feeds, etc.)
- How summaries and lessons are generated (e.g. an AI model via API) and what that costs
- Format of the middle Daily Learn pages
- Whether content is generated once a day for everyone or per user
- Offline reading support

## Status
Planning stage. Nothing built yet.

## How to run
To be added once the first version works.
