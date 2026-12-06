# On-device AI: summaries now, lesson writing next

Research notes (2026-12-07) on running AI models inside Learn Everything or on the owner's own computer, so no outside AI service (and no Claude account) is needed. Model names and sizes are as known when this was written; newer and better small models appear often, so check again before choosing.

## 1. World Today summaries in the app (built, experimental)

**What is in the app now** (`web/ai.js`, switched on in Settings, "Experimental"):
- **Engine:** [Transformers.js](https://huggingface.co/docs/transformers.js) 4.3.2, which runs ONNX models in WebAssembly inside the app's own web view. Nothing is sent to an AI service.
- **Model:** `Xenova/distilbart-cnn-6-6` (DistilBART fine-tuned on CNN/Daily Mail news summaries; Apache 2.0), 8-bit: about **290 MB**, downloaded once from Hugging Face when the setting is switched on, then kept in the web view's cache.
- **What it does:** for each World Today story, as it scrolls into view, it reads the headline and all the outlets' descriptions and writes a 2-3 sentence summary, labelled "Summary written on this device". Summaries are saved, so each is written once.
- **Tested:** in Chromium and WebKit here: model ready in about 12-15 seconds on a fast connection, then about a second per summary; works again after reopening without downloading.
- **Platforms:** WebAssembly runs in every web view the app uses (WebView2 on Windows, WKWebView on Mac and iPhone, Android WebView). On phones the 290 MB download and memory use (about 0.5-1 GB while running) are the limit; it should stay opt-in there.

**Known limits and things to check on a real Mac:**
- **Caching on macOS:** the model is cached with the browser Cache API. If the Mac app's web view (custom `tauri://` address) does not keep that cache, the model would download again each launch. If so, the fix is to save the model files through the app's own storage instead.
- **Library from a CDN:** the library and its WebAssembly engine are loaded from cdn.jsdelivr.net, pinned to one version (the content security policy allows only that host, Hugging Face for the model, and `wasm-unsafe-eval`). Bundling them into the app would remove the CDN, at about 20 MB more installer.
- **Quality:** a model this small summarises well but sometimes repeats itself ("thousands evacuated ... as thousands flee") or blurs details, which is why the summaries are labelled and the original outlets stay linked. The default (no AI) summaries never invent words.

**Better options when it graduates from experimental:**

| Option | Size | Quality | Where it runs | Notes |
|---|---|---|---|---|
| DistilBART-CNN (current) | 290 MB | Fair, news-style | Everywhere (WebAssembly) | Fast, abstractive, occasional repetition |
| Qwen2.5-0.5B / 1.5B Instruct (Apache 2.0) | 0.5-1.1 GB | Good / very good | Fast with WebGPU (Windows, newer Macs and iPhones); slow on WebAssembly alone | Can follow instructions ("one sentence, neutral tone") |
| Apple's on-device model (Foundation Models) | built in | Very good | Macs and iPhones with Apple silicon and Apple Intelligence on | No download, but Apple only; needs a small native plugin |
| llama.cpp in the app's Rust side | 0.5-4 GB | Depends on model | Everywhere natively | Fastest, but a bigger change (native code per platform) |

## 2. Writing lessons on a local model (to replace the daily Claude task)

A lesson is about 1,400 words of carefully sourced text, a quiz, a summary and a bite, in a strict JSON format, with every paragraph citing sources that were actually read. That is much harder than a summary, and small models are most likely to get facts wrong exactly where it matters.

**What would work:**
- **Run it on the owner's Mac, not in every user's app.** One computer writes the day's lesson and publishes it to the `review` branch, exactly like the daily Claude task (`pipeline/DAILY_LEARN.md`); every user gets the same reviewed lesson.
- **Ground it on real sources.** A script first downloads the source texts (Wikipedia and others, the same way this project's research was done), then asks the model to write only from those texts and to cite them. The existing validator checks the format, word counts, sources and colour tags; anything that fails is not published.
- **Model size:** a 7-14 billion parameter instruct model is the practical minimum for this kind of writing, for example Qwen2.5-7B or 14B Instruct (Apache 2.0), Llama 3.1 8B Instruct (Llama licence) or Gemma 3 12B (Gemma terms). Quantised to 4 bits these need about 5-9 GB of memory and run at roughly 15-40 words a second on an Apple silicon Mac, so a lesson takes a few minutes.
- **Tools:** Ollama or llama.cpp to run the model; a small Node script in `pipeline/` to fetch sources, call the model section by section (intro, story pages, quiz, summary), assemble the JSON, run `tools/validate.mjs`, and `npm run publish` to `review`.

**Trade-offs:**
- **Free and private**, no account needed, but the Mac has to be on at night (or run it whenever it is on).
- **Quality will be below the current lessons** at first: plan to review every lesson for the first weeks, and keep the Claude task as a fallback until the local lessons are consistently good.
- **Phones can't do this**, and it shouldn't run in users' apps: lessons need to be the same for everyone and checked before publishing.

**Suggested next step:** a prototype `pipeline/local-writer.mjs` using Ollama with Qwen2.5-7B-Instruct on the owner's Mac, writing one lesson from downloaded Wikipedia text, to compare side by side with a Claude-written one.
