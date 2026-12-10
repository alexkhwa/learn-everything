# Stress tests

Run against the browser preview. They need Playwright (`npm i -g playwright` once) and three servers:

```bash
npm run build:web                                   # the preview serves dist/
npm run serve &                                     # http://localhost:8000
node tests/mock-remote.mjs ../learn-everything-content-public &   # fake "live" content on :8002
node tests/stress-network.cjs   # slow, hanging, offline, flaky and corrupt network; corrupt and full storage
node tests/stress-load.cjs      # 1,095 ratings, rapid clicks, 100 page loads, 48 h clock, 14 window sizes
node tests/streak-edge.cjs      # streak across DST, year ends, leap day, gaps and a clock set backwards
node tests/layout-and-splash.cjs  # sidebar and top bar stay fixed; loading-screen length spread; quote delay
node tests/clear-my-data.cjs      # Settings > Clear my Data: what it clears and what it keeps
node tests/statistics.cjs         # the Statistics page: empty state, ranking with ties, sidebar item
node tests/carousel-reads.cjs     # Explore: reads first, every card opens (even with old live content), teasers only fill the end
node tests/card-tilt.cjs          # cards tilt towards the mouse, settle back, and stay still with reduced motion
node tests/carousel-loop.cjs      # Explore row loops: next/previous never stop, order stays, ratings show on every copy
node tests/lesson-reveal.cjs      # reads: blocks fade in one direction per page, bold words in colour, none with reduced motion
node tests/news.cjs               # World Today live news against made-up feeds: grouping, summaries, read-more outlets, saved copy, offline
node tests/offline.cjs            # reads saved for offline: topped up, open offline with pictures, finished/forgotten reads replaced, download button, storage limit
node tests/daily-rotation.cjs      # a new daily read every day, the same for every reader: old one-day live edition, built-in schedule, after the schedule runs out
node tests/daily-countdown.cjs     # the daily read changes at 00:05 Paris time in any time zone; the card's countdown and live switch; summer time
node tests/feel.cjs                # trackpad feel: no sideways movement or bounce, opacity fade-in, rating box spacing, Card tilt setting (also BROWSER=webkit)
node tests/headlines.cjs           # Behind the headline: strong matches link World Today stories to lessons, weak ones don't, each lesson once
node tests/review.cjs              # Remember?: two questions a day from finished reads; right ones come back later, missed ones the next day
node tests/telemetry.cjs           # anonymous usage: asked once, nothing without a yes, the events sent, Settings shows and stops it, privacy page
node tests/ai-summaries.cjs       # optional: downloads the ~290 MB model; on-device World Today summaries, labelled, cached
```

`card-tilt.cjs` and `carousel-loop.cjs` also run in WebKit, the engine of the Mac app (`BROWSER=webkit`, after installing Playwright's WebKit build and its system libraries into a folder of your choice with `PLAYWRIGHT_BROWSERS_PATH`).
