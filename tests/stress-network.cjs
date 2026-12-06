// Stress test part 1 (v2): network conditions and corrupted saved data, against a local mock "remote" (127.0.0.1:8002).
const { chromium } = require('playwright'); const fs = require('fs');
const U = 'http://localhost:8000/', REMOTE = 'http://127.0.0.1:8002/', RAW = REMOTE + '**';
const results = [];
const record = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const man = JSON.parse(fs.readFileSync(__dirname + '/../content/manifest.json', 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const day = [...man.days].filter(d => d.date <= today).sort((a, b) => a.date < b.date ? 1 : -1)[0] || man.days[0];
const builtin = JSON.parse(fs.readFileSync(__dirname + '/../content/' + day.dailyLearn, 'utf8'));
const BUILTIN = builtin.topic.title, PAGE1 = builtin.pages[0].title, PAGE2 = builtin.pages[1].title;
const useRemote = (ctx) => ctx.addInitScript((u) => { try { if (!localStorage.getItem('le:source-url')) localStorage.setItem('le:source-url', u); } catch {} }, REMOTE);

(async () => {
  const b = await chromium.launch();
  const fresh = async (setup) => { const ctx = await b.newContext(); await useRemote(ctx); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); if (setup) await setup(ctx, p); return { ctx, p, errs }; };
  const st = async (p) => (await p.waitForFunction(() => document.querySelector('#dl-title').textContent !== "Today's read", null, { timeout: 8000 }).catch(() => {}), { status: (await p.textContent('#content-status')).trim(), title: (await p.textContent('#dl-title')).trim(), wt: (await p.textContent('#wt-headline')).trim() });
  const settle = (p, ms = 25000) => p.waitForFunction(() => { const t = document.querySelector('#content-status')?.textContent.trim(); return t && !t.includes('checking'); }, null, { timeout: ms }).catch(() => {});

  { const { ctx, p, errs } = await fresh(async (ctx) => ctx.route(RAW, async r => { await new Promise(x => setTimeout(x, 3000)); r.continue(); }));
    const t = Date.now(); await p.goto(U); await p.waitForFunction(() => document.querySelector('#content-status').textContent.startsWith('Custom'), null, { timeout: 30000 }).catch(() => {}); const s = await st(p);
    record('Slow network (3 s per request): home appears at once, live content arrives', s.title === BUILTIN && s.status.startsWith('Custom source') && !errs.length, `${((Date.now() - t) / 1000).toFixed(1)} s, "${s.status.slice(0, 50)}"`); await ctx.close(); }

  { const { ctx, p, errs } = await fresh(async (ctx) => ctx.route(RAW, async r => { await new Promise(x => setTimeout(x, 20000)); r.continue().catch(() => {}); }));
    const t = Date.now(); await p.goto(U); await p.waitForFunction(() => document.querySelector('#dl-title').textContent !== "Today's read", null, { timeout: 8000 });
    const first = ((Date.now() - t) / 1000).toFixed(1); await settle(p, 30000); const s = await st(p);
    record('Hanging network: built-in shown fast, then falls back to built-in status', s.status.startsWith('Showing the built-in') && s.title === BUILTIN && !errs.length, `first content ${first} s, settled ${((Date.now() - t) / 1000).toFixed(1)} s`); await ctx.close(); }

  { const { ctx, p, errs } = await fresh(async (ctx) => ctx.route(RAW, r => r.abort('internetdisconnected')));
    await p.goto(U); await settle(p); const s = await st(p);
    record('No internet, first launch: built-in day shown', s.title === BUILTIN && s.status.startsWith('Showing the built-in') && !errs.length, s.status.slice(0, 40)); await ctx.close(); }

  { const ctx = await b.newContext(); await useRemote(ctx); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(U); await settle(p); await p.waitForTimeout(1500);
    await ctx.route(RAW, r => r.abort('internetdisconnected'));
    for (const page of ['', 'world-today.html', 'daily-learn.html']) { await p.goto(U + page); await p.waitForTimeout(800); }
    await p.goto(U); await settle(p); const s = await st(p);
    record('Online once, then offline: saved copy used', (s.status.startsWith('Offline') || s.status.startsWith('Custom source')) && s.title === BUILTIN && !errs.length, s.status.slice(0, 50)); await ctx.close(); }

  { let n = 0; const { ctx, p, errs } = await fresh(async (ctx) => ctx.route(RAW, r => (n++ % 2 ? r.abort('failed') : r.continue())));
    let blank = 0; for (let i = 0; i < 10; i++) { await p.goto(U); await p.waitForTimeout(900); const s = await st(p); if (s.title === "Today's read" || !s.status) blank++; }
    record('Flaky network (every other request fails), 10 reloads: never blank', blank === 0 && !errs.length, `${blank} blank loads`); await ctx.close(); }

  for (const [label, body, status] of [['HTML error page', '<html>500</html>', 200], ['truncated JSON', '{"schemaVersion":1,"kind":"manif', 200], ['wrong kind of file', '{"kind":"something-else"}', 200], ['HTTP 500', 'oops', 500]]) {
    const { ctx, p, errs } = await fresh(async (ctx) => ctx.route(REMOTE + 'manifest.json', r => r.fulfill({ status, body, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' } })));
    await p.goto(U); await settle(p); const s = await st(p);
    record(`Bad manifest from server (${label}): falls back cleanly`, s.title === BUILTIN && !errs.length, s.status.slice(0, 40)); await ctx.close(); }
  for (const [label, body] of [['truncated JSON', '{"kind":"daily-learn","pages":'], ['empty object', '{}']]) {
    const { ctx, p, errs } = await fresh(async (ctx) => ctx.route(REMOTE + 'lessons/**/lesson.json', r => r.fulfill({ status: 200, body, headers: { 'Access-Control-Allow-Origin': '*' } })));
    await p.goto(U + 'daily-learn.html'); await p.waitForTimeout(2500);
    const title = await p.textContent('.page-title').catch(() => null);
    record(`Corrupt lesson file from server (${label}): lesson still opens`, title === PAGE1 && !errs.length, `title: ${title}`); await ctx.close(); }

  { const ctx = await b.newContext(); await useRemote(ctx); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(U); await p.waitForTimeout(500);
    await p.evaluate((d) => {
      for (const [k, v] of Object.entries({ 'le:settings': '{not json', 'le:ratings': '[[[', 'le:profile': '{"read":"x","days":5}', 'le:home-snapshot': '[1,2', 'le:store:manifest.json': 'garbage',
        'le:store:saved-days.json': '{"a":1}', 'le:store:topics.json': 'nope', 'le:store:library.json': '{"x":', [`le:learn:${d}`]: '{"current":999,"furthest":-5,"done":"x"}' })) localStorage.setItem(k, v);
    }, `${day.date}:${day.topicId}`);
    await ctx.route(RAW, r => r.abort('internetdisconnected'));
    const pages = {};
    for (const page of ['', 'world-today.html', 'daily-learn.html', 'whats-new.html']) { await p.goto(U + page); await p.waitForTimeout(1500); if (page === 'world-today.html') await p.waitForSelector('.wt-story, .wt-section', { timeout: 20000 }).catch(() => {}); pages[page || 'home'] = await p.evaluate(() => document.body.innerText.length); }
    const lessonOk = await p.goto(U + 'daily-learn.html').then(() => p.waitForTimeout(800)).then(() => p.textContent('.page-title')).catch(() => null);
    await p.goto(U); await p.waitForTimeout(800); await p.click('.sidebar [data-open-settings]'); await p.waitForTimeout(600);
    const interests = (await p.textContent('#interests-body')).trim().slice(0, 40);
    await p.keyboard.press('Escape'); await p.click('#streak-chip'); await p.waitForTimeout(400); const prof = (await p.textContent('.profile-stats')).trim().replace(/\s+/g, ' ');
    record('Corrupted settings, ratings, profile, progress, saved content: every page works', !errs.length && Object.values(pages).every(n => n > 150) && !!lessonOk, `lesson page: "${lessonOk}", profile: "${prof.slice(0, 40)}"${errs.length ? ' errors: ' + errs.join(' | ') : ''}`);
    await ctx.close(); }

  { const { ctx, p, errs } = await fresh(async (ctx) => ctx.addInitScript(() => { Storage.prototype.setItem = function () { throw new DOMException('QuotaExceededError', 'QuotaExceededError'); }; }));
    await p.goto(U); await settle(p); const s = await st(p);
    await p.goto(U + 'daily-learn.html'); await p.waitForTimeout(1200);
    await p.mouse.wheel(0, 6000); await p.waitForTimeout(400); await p.click('#continue'); await p.waitForTimeout(600);
    const t2 = await p.textContent('.page-title');
    // finish the whole read with storage full: profile must not crash
    for (let i = 0; i < 30 && !(await p.$('.done')); i++) {
      const o = await p.$('.qz-opt:not(:disabled)'); if (o) for (let k = 0; k < 6 && (await p.$('.qz-opt:not(:disabled)')); k++) { await (await p.$('.qz-opt:not(:disabled)')).click(); await p.waitForTimeout(100); const n = await p.$('[data-next]'); if (n) await n.click(); await p.waitForTimeout(100); }
      await p.mouse.wheel(0, 9000); await p.waitForTimeout(300); if (await p.evaluate(() => !document.querySelector('#continue').disabled)) { await p.click('#continue'); await p.waitForTimeout(400); } }
    record('Device storage full: app loads, read advances and can be finished', s.title === BUILTIN && t2 === PAGE2 && !!(await p.$('.done')) && !errs.length, errs.join(' | ') || `finish screen: ${!!(await p.$('.done'))}`);
    await ctx.close(); }

  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
  fs.writeFileSync((process.argv[2] || require('os').tmpdir()) + '/stress-network.json', JSON.stringify(results, null, 2));
  await b.close();
})();
