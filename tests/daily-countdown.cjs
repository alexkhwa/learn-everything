// The daily read changes at 00:05 Paris time wherever the reader is, with a countdown on the
// Daily Read card that redraws the card when the time comes. Also: summer-time changes in Paris.
const { chromium } = require('playwright'); const U = 'http://localhost:8000/';
let failed = 0; const check = (label, ok, extra = '') => { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + label.padEnd(60), extra); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function open(timezoneId, utc) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, timezoneId });
    await ctx.addInitScript(() => { localStorage.setItem('le:source-url', 'http://127.0.0.1:8001/'); sessionStorage.setItem('le:launched', '1'); });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.clock.setFixedTime(new Date(utc)); await p.goto(U);
    await p.waitForFunction(() => (document.getElementById('dl-title')?.textContent.trim() || "Today's read") !== "Today's read", null, { timeout: 8000 });
    await p.waitForTimeout(1200);
    const read = async () => ({ title: (await p.textContent('#dl-title')).trim(), next: (await p.textContent('#dl-next')).trim(), day: (await p.textContent('#dl-day')).trim() });
    return { ctx, p, read };
  }

  // Paris, 23:00 on 7 Dec (22:00 UTC): 1h 05m to go, today's read is the 7 Dec one.
  { const { ctx, p, read } = await open('Europe/Paris', '2026-12-07T22:00:00Z'); const r = await read();
    check('Paris 23:00: countdown', r.next === 'New read in 1h 05m', r.next);
    check('   7 Dec read, no date label', /Theseus/.test(r.title) && r.day === '', `${r.title} "${r.day}"`);
    const tip = await p.getAttribute('#dl-next', 'title'); check('   tooltip gives the local time', /00:05/.test(tip), tip);
    // Live change: 00:04 -> 00:06 Paris with the page open.
    await p.clock.setFixedTime(new Date('2026-12-07T23:04:30Z')); await p.waitForTimeout(16000); const r2 = await read();
    check('Paris 00:04:30: still 7 Dec read, under a minute left', /Theseus/.test(r2.title) && r2.next === 'New read in less than a minute', `${r2.title} | ${r2.next}`);
    await p.clock.setFixedTime(new Date('2026-12-07T23:06:00Z')); await p.waitForTimeout(17000); const r3 = await read();
    check('Paris 00:06: card switched to the 8 Dec read by itself', /Hillary/.test(r3.title) && r3.next === 'New read in 23h 59m', `${r3.title} | ${r3.next}`);
    await p.screenshot({ path: (process.argv[2] || require('os').tmpdir()) + '/countdown.png', clip: { x: 230, y: 100, width: 1070, height: 460 } });
    await ctx.close(); }

  // New York, 18:03 on 7 Dec (= 00:03 Paris on 8 Dec): still the 7 Dec read.
  { const { ctx, read } = await open('America/New_York', '2026-12-07T23:03:00Z'); const r = await read();
    check('New York 18:03 (00:03 Paris): 7 Dec read, 2m left', /Theseus/.test(r.title) && r.next === 'New read in 2m', `${r.title} | ${r.next}`); await ctx.close(); }
  { const { ctx, read } = await open('America/New_York', '2026-12-07T23:10:00Z'); const r = await read();
    check('New York 18:10 (00:10 Paris): 8 Dec read, no date label', /Hillary/.test(r.title) && r.day === '', `${r.title} "${r.day}"`); await ctx.close(); }

  // Singapore, 08:00 on 8 Dec (= 01:00 Paris on 8 Dec).
  { const { ctx, read } = await open('Asia/Singapore', '2026-12-08T00:00:00Z'); const r = await read();
    check('Singapore 08:00 (01:00 Paris): 8 Dec read, 23h 05m left', /Hillary/.test(r.title) && r.next === 'New read in 23h 05m', `${r.title} | ${r.next}`); await ctx.close(); }

  // Summer time in Paris (clocks go forward 28 Mar 2027, back 31 Oct 2027).
  { const { ctx, p } = await open('UTC', '2027-03-27T11:00:00Z');
    const t = await p.evaluate(async () => { const m = await import('/daily-clock.js'); const n = (s) => m.nextReadAt(new Date(s)).toISOString();
      return [n('2027-03-27T11:00:00Z'), n('2027-03-28T11:00:00Z'), n('2027-10-30T11:00:00Z'), n('2027-10-31T11:00:00Z'), m.readDate(new Date('2027-07-01T22:04:00Z')), m.readDate(new Date('2027-07-01T22:06:00Z'))]; });
    check('spring forward: 00:05 CET, then 00:05 CEST', t[0] === '2027-03-27T23:05:00.000Z' && t[1] === '2027-03-28T22:05:00.000Z', `${t[0]} ${t[1]}`);
    check('fall back: 00:05 CEST, then 00:05 CET', t[2] === '2027-10-30T22:05:00.000Z' && t[3] === '2027-10-31T23:05:00.000Z', `${t[2]} ${t[3]}`);
    check('summer: read date flips at 22:05 UTC', t[4] === '2027-07-01' && t[5] === '2027-07-02', `${t[4]} ${t[5]}`);
    await ctx.close(); }

  check('no page errors', errs.length === 0, errs.join('; '));
  await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
})();
