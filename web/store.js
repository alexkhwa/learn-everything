// Saving small things on this device.
//
// Two kinds of storage, both failing quietly (storage can be full or blocked):
//   jsonGet / jsonSet   - browser storage, for small settings and progress
//   readStore / ...     - the app's data folder in the desktop app (browser
//                         storage in the preview), for downloaded content

/** The desktop app's command caller, or undefined in the browser preview. */
export const invoke = () => window.__TAURI__?.core?.invoke;

/** A value saved with jsonSet, or `fallback` if there is none or it can't be read. */
export function jsonGet(key, fallback = null) {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v ?? fallback;
  } catch { return fallback; }
}

export function jsonSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

async function viaApp(command, args, inBrowser) {
  const inv = invoke();
  if (!inv) return inBrowser();
  try { return await inv(command, args); } catch { return null; }
}

const browserKey = (key) => `le:store:${key}`;
const quietly = (fn) => { try { return fn(); } catch { return null; } };

export const readStore = (key) => viaApp("read_store", { key }, () => quietly(() => localStorage.getItem(browserKey(key))));
export const writeStore = (key, text) => viaApp("write_store", { key, contents: text }, () => quietly(() => localStorage.setItem(browserKey(key), text)));
export const removeStore = (key) => viaApp("remove_store", { key }, () => quietly(() => localStorage.removeItem(browserKey(key))));
