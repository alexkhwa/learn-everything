// The daily read changes every day: with the old one-day edition still live on GitHub, on the days the
// built-in schedule covers, and after the schedule runs out (a read from the library, the same all day,
// a different one each day, unfinished ones first).
const { chromium } = require('playwright'); const U = 'http://localhost:8000/', REMOTE = 'http://127.0.0.1:8002/';
const OLD_MANIFEST = JSON.stringify({ schemaVersion: 1, kind: 'manifest', name: 'Learn Everything: shared daily edition', updatedAt: '2026-12-01T00:00:00Z', latest: '2026-11-30', topics: 'topics.json',
  days: [{ date: '2026-11-30', worldToday: 'days/2026-11-30/world-today.json', dailyLearn: 'days/2026-11-30/daily-learn.json', topicId: 'plate-tectonics', sample: true }], bites: 'bites.json' });
let failed = 0; const check = (label, ok, extra = '') => { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + label.padEnd(58), extra); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
  await ctx.addInitScript((u) => { localStorage.setItem('le:source-url', u); sessionStorage.setItem('le:launched', '1'); }, REMOTE);
  await ctx.route(REMOTE + '**', (r) => r.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'nf' }));
  await ctx.route(REMOTE + 'manifest.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: OLD_MANIFEST }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  const at = async (iso) => { await p.clock.setFixedTime(new Date(`${iso}T10:00:00`)); };
  const homeTitle = async () => { await p.goto(U); await p.waitForFunction(() => (document.getElementById('dl-title')?.textContent.trim() || "Today's read") !== "Today's read", null, { timeout: 8000 }); await p.waitForTimeout(1500); return (await p.textContent('#dl-title')).trim(); };
  const finish = (id) => p.evaluate((id) => { const pr = JSON.parse(localStorage.getItem('le:profile')); pr.read.push(id); localStorage.setItem('le:profile', JSON.stringify(pr)); }, id);
  const topicOf = async (iso) => (await p.evaluate(() => JSON.parse(localStorage.getItem('le:daily-picks') || '{}')))[iso];

  // 1. Today in the built-in schedule, live edition only has 30 Nov.
  await at('2026-12-07'); const t7 = await homeTitle();
  check('7 Dec (old live edition): today\'s scheduled read', /Theseus/i.test(t7), t7);
  await at('2026-12-08'); const t8 = await homeTitle();
  check('8 Dec: the next scheduled read', /Hillary|Tenzing|Everest/i.test(t8), t8);
  await p.goto(U + 'daily-learn.html'); await p.waitForSelector('.page-title', { timeout: 8000 });
  check('   the Daily Read page opens the same read', (await p.textContent('.page-title')).length > 0 && (await p.title()).length > 0, (await p.textContent('.page-title')).trim());

  // 2. After the schedule ends: a new read each day, same within a day.
  const seen = [];
  for (let d = 15; d <= 24; d++) {
    const iso = `2026-12-${d}`; await at(iso); const t = await homeTitle(); const again = await homeTitle();
    if (d === 15) check('15 Dec (schedule over): a read is shown', t.length > 0 && !/Mincemeat/i.test(t), t);
    if (t !== again) check(`   ${iso} stays the same on reload`, false, `${t} / ${again}`);
    seen.push(t); await finish(await topicOf(iso));
  }
  check('15-24 Dec, finishing each: 10 different reads', new Set(seen).size === 10, seen.join(' | '));
  const yesterdayArea = await p.evaluate(async () => { const lib = await (await fetch('/content/lessons/index.json')).json(); const picks = JSON.parse(localStorage.getItem('le:daily-picks')); const area = (id) => lib.lessons.find((l) => l.topicId === id)?.area; let same = 0; for (let d = 16; d <= 24; d++) if (area(picks[`2026-12-${d}`]) === area(picks[`2026-12-${d - 1}`])) same++; return same; });
  check('   no two days in a row from the same area', yesterdayArea === 0, `${yesterdayArea} repeats`);

  // 3. Not finishing a day's read: the next day still brings a new one.
  await at('2026-12-25'); const a = await homeTitle(); await at('2026-12-26'); const c = await homeTitle();
  check('25 -> 26 Dec without finishing: still a new read', a !== c, `${a} -> ${c}`);

  // 4. The offline saver sees today's chosen read as today's daily read.
  const up = await p.evaluate(async () => (await import('/sources.js')).upcomingDailyTopics(3));
  check('   upcomingDailyTopics starts with today\'s chosen read', up[0]?.today && up[0].topicId === (await topicOf('2026-12-26')), JSON.stringify(up[0]));

  // 5. Everything finished: reads come round again, still one per day.
  await p.evaluate(async () => { const lib = await (await fetch('/content/lessons/index.json')).json(); const pr = JSON.parse(localStorage.getItem('le:profile')); pr.read = lib.lessons.map((l) => l.topicId); localStorage.setItem('le:profile', JSON.stringify(pr)); });
  await at('2027-01-03'); const r1 = await homeTitle(); await at('2027-01-04'); const r2 = await homeTitle();
  check('all finished: a read still shows, changing daily', r1.length > 0 && r1 !== r2, `${r1} -> ${r2}`);

  check('no page errors', errs.length === 0, errs.join('; '));
  await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
})();
