// The result card at the end of a read: something small to send to a friend.
//
//   📚 Learn Everything · Daily Read, 9 Dec
//   The Rosetta Stone
//   Quiz 🟩🟩⬜🟩🟩 4/5
//   🔥 12-day streak
//
// plus the same as a picture (drawn on a canvas, with the area's illustration).
// Share uses the system share sheet where there is one; Copy text and Copy
// picture always work. Nothing is uploaded anywhere.

import { areaArt } from "./area-art.js";

/** Where people can get the app. Shown at the end of the shared text. */
export const SHARE_URL = "https://github.com/alexkhwa/learn-everything/releases";

const shortDate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
};

/**
 * r = { title, area, date (YYYY-MM-DD, the daily read's date) or null, quiz: [true, false, …] or null, streak, isDaily }
 */
export function shareText(r) {
  const lines = [`📚 Learn Everything${r.isDaily && r.date ? ` · Daily Read, ${shortDate(r.date)}` : ""}`, r.title];
  if (r.quiz?.length) lines.push(`Quiz ${r.quiz.map((ok) => (ok ? "🟩" : "⬜")).join("")} ${r.quiz.filter(Boolean).length}/${r.quiz.length}`);
  if (r.streak > 1) lines.push(`🔥 ${r.streak}-day streak`);
  lines.push(SHARE_URL);
  return lines.join("\n");
}

// The area's illustration with its colours written in, so it can be drawn on a canvas.
function artImage(area) {
  const { hue, art } = areaArt(area);
  const c = { bg: `hsl(${hue} 42% 94%)`, a1: `hsl(${hue} 38% 83%)`, a2: `hsl(${hue} 34% 64%)`, a3: `hsl(${hue} 32% 42%)` };
  const style = `<style>.a1{fill:${c.a1}}.a2{fill:${c.a2}}.a3{fill:${c.a3}}.s0,.s1,.s2,.s3{fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.s0{stroke:${c.bg}}.s1{stroke:${c.a2}}.s2{stroke:${c.a3}}.s3{stroke:${c.a3};stroke-width:4}</style>`;
  const svg = art.replace(/^<svg /, `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="480" `).replace(/(<svg[^>]*>)/, `$1${style}`);
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok({ img, colours: c, hue });
    img.onerror = fail;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The card as { blob, dataUrl } (PNG, 1080 x 1080). The app's security policy allows data: pictures, not blob: ones. */
export async function shareImage(r) {
  const S = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext("2d");
  await Promise.all(["700 72px Caladea", "600 34px Inter", "500 30px Inter"].map((f) => document.fonts?.load(f).catch(() => {})));
  const { img, colours, hue } = await artImage(r.area);

  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = colours.bg; ctx.fillRect(0, 0, S, 470);
  ctx.drawImage(img, 60, -10, 960, 480);

  let y = 560;
  ctx.fillStyle = `hsl(${hue} 38% 34%)`;
  ctx.font = "600 30px Inter, system-ui, sans-serif";
  const label = (r.isDaily && r.date ? `DAILY READ · ${shortDate(r.date).toUpperCase()}` : "LEARN EVERYTHING");
  ctx.fillText(label.split("").join(String.fromCharCode(8202)), 80, y);

  ctx.fillStyle = "#17181b";
  ctx.font = "700 76px Caladea, Georgia, serif";
  const titleLines = wrap(ctx, r.title, S - 160).slice(0, 3);
  y += 30;
  for (const line of titleLines) { y += 86; ctx.fillText(line, 80, y); }

  y += 70;
  if (r.quiz?.length) {
    const size = 64, gap = 14;
    r.quiz.forEach((ok, i) => {
      roundRect(ctx, 80 + i * (size + gap), y, size, size, 14);
      ctx.fillStyle = ok ? "#4caf6e" : "#e2e2dc";
      ctx.fill();
    });
    ctx.fillStyle = "#4a4c52";
    ctx.font = "500 34px Inter, system-ui, sans-serif";
    ctx.fillText(`${r.quiz.filter(Boolean).length}/${r.quiz.length} on the quiz`, 80 + r.quiz.length * (size + gap) + 18, y + 45);
    y += size + 30;
  }
  if (r.streak > 1) {
    ctx.fillStyle = "#4a4c52";
    ctx.font = "500 34px Inter, system-ui, sans-serif";
    ctx.fillText(`🔥 ${r.streak}-day streak`, 80, y + 40);
  }

  ctx.fillStyle = "#e66855";
  roundRect(ctx, 80, S - 120, 56, 56, 14); ctx.fill();
  ctx.fillStyle = "#ffffff"; ctx.font = "700 24px Inter, system-ui, sans-serif"; ctx.fillText("LE", 92, S - 83);
  ctx.fillStyle = "#17181b"; ctx.font = "600 32px Inter, system-ui, sans-serif"; ctx.fillText("Learn Everything", 154, S - 80);
  ctx.fillStyle = "#7a7c83"; ctx.font = "500 26px Inter, system-ui, sans-serif"; ctx.fillText("One story a day", S - 80 - ctx.measureText("One story a day").width, S - 80);

  const blob = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
  return { blob, dataUrl: canvas.toDataURL("image/png") };
}

/** The share section's markup. */
export function shareSection() {
  return `<div class="share" id="share">
    <p class="share-q">Share today's read</p>
    <img class="share-preview" id="share-preview" alt="" hidden>
    <pre class="share-text" id="share-text"></pre>
    <div class="share-buttons">
      <button type="button" class="btn-secondary" data-share="system" hidden>Share…</button>
      <button type="button" class="btn-secondary" data-share="text">Copy text</button>
      <button type="button" class="btn-secondary" data-share="image">Copy picture</button>
    </div>
    <p class="share-note" id="share-note" aria-live="polite"></p>
  </div>`;
}

/** Fill in and wire up the share section. onShared(method) is told what was used. */
export async function wireShare(box, r, onShared = () => {}) {
  if (!box) return;
  const text = shareText(r);
  box.querySelector("#share-text").textContent = text;
  const note = box.querySelector("#share-note");
  const say = (t) => { note.textContent = t; };
  let blob = null;
  try {
    const pic = await shareImage(r);
    blob = pic.blob;
    const prev = box.querySelector("#share-preview");
    prev.src = pic.dataUrl;
    prev.alt = `A picture of your result: ${r.title}`;
    prev.hidden = false;
  } catch (err) { console.warn("Couldn't draw the share picture:", err); }
  const file = blob && new File([blob], "learn-everything.png", { type: "image/png" });
  const sys = box.querySelector('[data-share="system"]');
  sys.hidden = !navigator.share;
  if (!blob || !window.ClipboardItem) box.querySelector('[data-share="image"]').hidden = true;

  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-share]");
    if (!b) return;
    try {
      if (b.dataset.share === "system") {
        const data = file && navigator.canShare?.({ files: [file] }) ? { text, files: [file] } : { text };
        await navigator.share(data);
        onShared("system");
      } else if (b.dataset.share === "text") {
        await navigator.clipboard.writeText(text);
        say("Copied. Paste it into a message.");
        onShared("text");
      } else {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        say("Picture copied. Paste it into a message.");
        onShared("image");
      }
    } catch (err) {
      if (err?.name !== "AbortError") { say("Couldn't share from here. Try Copy text."); console.warn(err); }
    }
  });
}
