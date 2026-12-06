// Experimental: World Today summaries written on this device by a small AI model.
//
// Off by default; switched on in Settings ("Summaries written on this device").
// Nothing is sent to an AI service: the model runs inside the app (WebAssembly),
// using Transformers.js. The first time, the library (about 0.6 MB, with its WebAssembly engine) and the model
// (DistilBART-CNN, Apache 2.0, about 290 MB) are downloaded and kept in the app's
// cache; after that it works offline. The summaries are labelled in World Today.
// See docs/on-device-ai.md.

const LIBRARY = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";
export const MODEL = "Xenova/distilbart-cnn-6-6";
export const MODEL_SIZE = "about 290 MB";
const KEY = "le:ai-summaries";          // "on" when switched on
const CACHE_PREFIX = "le:ai:";          // one summary per story, kept on the device

export const aiEnabled = () => { try { return localStorage.getItem(KEY) === "on"; } catch { return false; } };
export function setAiEnabled(on) {
  try { on ? localStorage.setItem(KEY, "on") : localStorage.removeItem(KEY); } catch {}
  window.dispatchEvent(new CustomEvent("le:aichange", { detail: { on } }));
}

let loading = null;
/** Load the model (downloading it the first time). `onProgress(fraction)` reports the download. */
export function loadModel(onProgress) {
  loading ??= (async () => {
    const { pipeline, env } = await import(/* @vite-ignore */ LIBRARY);
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.numThreads = 1; // no shared memory in the app's web view
    const files = new Map();
    return pipeline("summarization", MODEL, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (p) => {
        if (p.status === "progress" && p.total) files.set(p.file, [p.loaded, p.total]);
        if (onProgress && files.size) {
          const [l, t] = [...files.values()].reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
          onProgress(t ? l / t : 0);
        }
      },
    });
  })().catch((err) => { loading = null; throw err; });
  return loading;
}

const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

/** A short summary of `text`, written by the model (kept so it's only written once). */
export async function writeSummary(text) {
  const key = CACHE_PREFIX + hash(text);
  try { const saved = localStorage.getItem(key); if (saved) return saved; } catch {}
  const summarise = await loadModel();
  const [out] = await summarise(text, { max_new_tokens: 70, min_length: 20, no_repeat_ngram_size: 3 });
  const summary = (out?.summary_text || "").replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
  if (summary) try { localStorage.setItem(key, summary); } catch {}
  return summary;
}
