// When the daily read changes: at 00:05 Paris time (CET in winter, CEST in
// summer), everywhere in the world. The daily content is published at 00:02
// Paris time, so a few minutes later it is there. Elsewhere that is a
// different local hour (18:05 in New York in winter, 07:05 in Singapore).
//
// The streak still follows this computer's own calendar day (profile.js).

const ZONE = "Europe/Paris";
const AT_MINUTES = 5; // 00:05

const parts = (t) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(t).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second };
};

// How far Paris wall-clock time is ahead of UTC at instant t (ms).
const offset = (t) => { const p = parts(t); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(t / 1000) * 1000; };

const iso = (y, m, d) => { const u = new Date(Date.UTC(y, m - 1, d)); return u.toISOString().slice(0, 10); };

/** The date (YYYY-MM-DD) whose daily read is showing at `now`. */
export function readDate(now = new Date()) {
  const p = parts(new Date(now.getTime() - AT_MINUTES * 60000));
  return iso(p.y, p.m, p.d);
}

/** The moment the next daily read appears. */
export function nextReadAt(now = new Date()) {
  const [y, m, d] = readDate(now).split("-").map(Number);
  const wall = Date.UTC(y, m - 1, d + 1, 0, AT_MINUTES); // next day's 00:05, as if Paris were UTC
  let t = wall - offset(wall);
  t = wall - offset(t); // again, in case summer time starts or ends in between
  return new Date(t);
}

/** "5h 12m", "37m", "less than a minute". */
export function formatWait(ms) {
  const mins = Math.ceil(ms / 60000);
  if (mins <= 1) return "less than a minute";
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}
