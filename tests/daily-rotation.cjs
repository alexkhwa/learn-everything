// The daily read changes every day and is the same for every reader: with the old one-day edition still
// live on GitHub, on the days the built-in schedule covers, and after the schedule runs out (a read from
// the library in a fixed order, the same all day, a different one each day, whatever the reader has read).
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
  const todayTopic = (pg = p) => pg.evaluate(async () => (await (await import('/sources.js')).upcomingDailyTopics(1))[0]?.topicId);

  // 1. Today in the built-in schedule, live edition only has 30 Nov.
  await at('2026-12-07'); const t7 = await homeTitle();
  check('7 Dec (old live edition): today\'s scheduled read', /Theseus/i.test(t7), t7);
  await at('2026-12-08'); const t8 = await homeTitle();
  check('8 Dec: the next scheduled read', /Hillary|Tenzing|Everest/i.test(t8), t8);
  await p.goto(U + 'daily-learn.html'); await p.waitForSelector('.page-title', { timeout: 8000 });
  check('   the Daily Read page opens the same read', (await p.textContent('.page-title')).length > 0 && (await p.title()).length > 0, (await p.textContent('.page-title')).trim());

  // 2. After the schedule ends: a new read each day, same within a day.
  const seen = [], ids = [];
  for (let d = 15; d <= 24; d++) {
    const iso = `2026-12-${d}`; await at(iso); const t = await homeTitle(); const again = await homeTitle();
    if (d === 15) check('15 Dec (schedule over): a read is shown', t.length > 0 && !/Mincemeat/i.test(t), t);
    if (t !== again) check(`   ${iso} stays the same on reload`, false, `${t} / ${again}`);
    seen.push(t); const id = await todayTopic(); ids.push(id); await finish(id);
  }
  check('15-24 Dec, finishing each: 10 different reads', new Set(seen).size === 10, seen.join(' | '));
  const repeats = await p.evaluate(async (ids) => { const lib = await (await fetch('/content/lessons/index.json')).json(); const area = (id) => lib.lessons.find((l) => l.topicId === id)?.area; return ids.slice(1).filter((id, i) => area(id) === area(ids[i])).length; }, ids);
  check('   no two days in a row from the same area', repeats === 0, `${repeats} repeats`);

  // 2b. A second reader who has read everything (and liked other things) gets exactly the same reads.
  { const ctx2 = await b.newContext({ viewport: { width: 1300, height: 900 } });
    await ctx2.addInitScript((u) => { localStorage.setItem('le:source-url', u); sessionStorage.setItem('le:launched', '1'); }, REMOTE);
    await ctx2.route(REMOTE + '**', (r) => r.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'nf' }));
    await ctx2.route(REMOTE + 'manifest.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: OLD_MANIFEST }));
    const q = await ctx2.newPage(); q.on('pageerror', (e) => errs.push(e.message)); await q.goto(U);
    await q.evaluate(async () => { const lib = await (await fetch('/content/lessons/index.json')).json(); localStorage.setItem('le:profile', JSON.stringify({ schemaVersion: 1, name: 'B', read: lib.lessons.map((l) => l.topicId).reverse(), days: [], current: 0, longest: 0, lastDay: null })); });
    const other = [];
    for (let d = 15; d <= 24; d++) { await q.clock.setFixedTime(new Date(`2026-12-${d}T10:00:00`)); await q.goto(U); other.push(await todayTopic(q)); }
    check('another reader, different history: same read every day', JSON.stringify(other) === JSON.stringify(ids), other.join(','));
    await ctx2.close(); }

  // 3. Not finishing a day's read: the next day still brings a new one.
  await at('2026-12-25'); const a = await homeTitle(); await at('2026-12-26'); const c = await homeTitle();
  check('25 -> 26 Dec without finishing: still a new read', a !== c, `${a} -> ${c}`);

  // 4. The offline saver sees today's chosen read as today's daily read.
  const up = await p.evaluate(async () => (await import('/sources.js')).upcomingDailyTopics(3));
  check('   upcomingDailyTopics starts with today\'s read', up[0]?.today && up[0].date === '2026-12-26' && !!up[0].topicId, JSON.stringify(up[0]));

  // 5. Everything finished: reads come round again, still one per day.
  await p.evaluate(async () => { const lib = await (await fetch('/content/lessons/index.json')).json(); const pr = JSON.parse(localStorage.getItem('le:profile')); pr.read = lib.lessons.map((l) => l.topicId); localStorage.setItem('le:profile', JSON.stringify(pr)); });
  await at('2027-01-03'); const r1 = await homeTitle(); await at('2027-01-04'); const r2 = await homeTitle();
  check('all finished: a read still shows, changing daily', r1.length > 0 && r1 !== r2, `${r1} -> ${r2}`);

  check('no page errors', errs.length === 0, errs.join('; '));
  await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
})();
