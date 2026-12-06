# Overnight report, 7 December 2026

Everything below is pushed: the app to `claude/friendly-fermi-e5nsnq`, built as **version 0.1.36** (Windows and Mac builds passed; on the Releases page as Latest build), and the lesson changes to the content repository's `review` branch. Nothing was merged.

## Done

**1. No artificial loading screens**
- The loading screen on launch now goes as soon as the first page is ready (it measured about 1 second here), with no minimum time. The "Gathering resources…" screen when opening a read is gone: reads open straight away.
- The quote under the spinner only appears if loading takes over 0.75 s, so a quick start shows none.

**2. World Today, tidier**
- **Each story appears once.** Sections are filled in order, and a story already shown higher up (it shares an article) is skipped below. Checked on the live feeds: 66 stories, no repeats.
- **"Show more":** each section shows 3 stories, with "Show 3 more" for the rest (6 per section).
- **Finance section** added after Economics (markets, banks, companies, deals), fed by The New York Times Business feed, The Economist's Business feed, and the BBC Business and Economist Finance feeds sorted between Economics and Finance. Middle East and Science were already there; there are now **11 sections**.
- **The cut-off section labels:** the row of section names ("Economics", "United States"...) was clipping the pills at its edges. It now fades out at both ends instead, so nothing looks cut.
- **Photos from the outlets:** BBC and NYT stories show the outlet's own photo, a wide one for each section's first story and a small one beside the others, with "Photo: BBC News". Loaded from the outlet when shown, never stored; a photo that fails to load is simply removed. On the live feeds: 52 stories with photos.
- **Phone tab bar** keeps all five tabs on one line (Statistics had pushed Settings onto a second row).

**3. Pictures for the reads**
- **25 hand-picked pictures across 12 reads**, from Wikimedia Commons (public domain, CC0, CC BY, CC BY-SA, each with its credit), placed beside the paragraph they illustrate, with an intro-page picture in 7 reads. For example: John Snow's portrait and the replica pump; the Old Bailey, a courtroom plan drawn during the Chatterley trial and E. M. Forster; an empty Dutch motorway on a car-free Sunday in 1973; a coconut octopus in its shell and close-up chromatophores; the Silfra rift and Wegener; Nijinsky and the Théâtre des Champs-Élysées; the Pale Blue Dot; Theseus on a Greek cup, Hobbes and the Ise Grand Shrine; Champollion and Thomas Young.
- **Nothing added to the repository:** the lessons link to Wikimedia's own copy and the app loads it when the page is shown (`tools/commons-image.mjs link`). Without a connection a linked picture is left out. The lesson format, schema and validator allow this (only Wikimedia's two picture hosts).
- **Weak matches got no picture:** Monty Hall, Operation Mincemeat, the Sikh langar and the Montgomery boycott (apart from the bus) kept what they had. I stopped the slow search before those last three topics, since they already have one picture each.
- One thing seen here: when this container had made many Wikimedia requests, a few pictures were briefly refused and the app hid them; a minute later they loaded. Normal use should not hit that, but if pictures ever go missing, the next step is to save each picture through the app the first time it is shown.

**4. On-device AI summaries (experimental, switch in Settings)**
- Settings > Experimental > **"Summaries written on this device"** (off by default). Switching it on downloads a small summarising model once (DistilBART-CNN, Apache 2.0, about 290 MB) and the library that runs it (Transformers.js, in WebAssembly). After that, each World Today story's summary is rewritten on the device as it scrolls into view, labelled **"Summary written on this device"**. Nothing is sent to an AI service.
- Tested in Chromium and WebKit: ready in about 15 s on a fast connection, then about a second per summary, and it works again after reopening without downloading. Example: "Lava flowed toward the fishing town of Grindavik within hours of the eruption. Nobody has been hurt so far, officials say." (It sometimes repeats itself, which is why it's labelled and experimental.)
- **Please check on your Mac:** that the setting downloads and works, and that after closing and reopening the app it doesn't download the model again (the Mac app's web view may not keep the cache; there's a fix if not). The full comparison of options is in `docs/on-device-ai.md`.

**5. Research: on-device AI** (`docs/on-device-ai.md`)
- Summaries: what is built, its limits, and better options (Qwen2.5 0.5-1.5B with WebGPU, Apple's built-in model, llama.cpp natively).
- **Writing lessons on a local model**, so you don't need the daily Claude task: realistic on your Mac (not in users' apps) with a 7-14B model (for example Qwen2.5-7B Instruct, Apache 2.0) via Ollama, grounded on downloaded source texts and checked by our validator, about a few minutes per lesson. Quality would start below the current lessons, so keep reviewing and keep the Claude task as a fallback. Suggested next step: a prototype `pipeline/local-writer.mjs`.

**6. The daily lesson prompt** (`pipeline/DAILY_LEARN.md`)
- Complete instructions for a scheduled Claude task: choose a random unused topic (varying areas), research 3-6 real sources, write the lesson to `docs/lesson-format.md` (word counts, colours, quiz, bite), link Commons pictures (no downloads), schedule it for the day after tomorrow, validate, and publish to `review` only. Plus how to set it up (daily, 00:02 Paris time). I did not create the scheduled task: it needs your account, and you may prefer the local-model route.

## Checks
- All test suites pass: network stress 13/13, load stress 9/9, news (made-up feeds, now also photos and no repeats), statistics, Clear my Data, carousel, looping, tilt, fade-in, layout, and the new optional AI test (Chromium and WebKit).
- The real desktop app, built here on Linux (same WebKit engine as the Mac app): fetched all 34 feeds and filled all 11 sections, 52 stories with photos.
- Validator: 20/20 app files, 19/19 content files. Installer contents: no personal data.

## Needs you
1. **Merge `review` into `main`** in the content repository (Pull requests > New > base `main`, compare `review` > Create a merge commit). That makes the 15 reads, colours and new pictures live.
2. **Try the new build on your Mac:** World Today (Finance, Show more, photos), reads opening instantly, the pictures, and the AI switch in Settings.
3. **Decide the lesson-writing route:** the daily Claude task now (instructions ready), or a local-model prototype on your Mac first.

## Not done
- The local-model lesson writer itself (researched only, as planned).
- Pictures for Monty Hall, Mincemeat and the langar read (no strong matches found or searched).
- Better "Read more" matching across differently worded headlines (the grouping is unchanged apart from the no-repeats rule).
