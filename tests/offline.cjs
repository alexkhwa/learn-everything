// Reads saved for offline (web/offline.js): the set is kept topped up (daily reads first), reads open
// with their pictures offline, finished reads make way for new ones, forgotten reads go after 3 days,
// the download button saves and removes, and a lower storage limit keeps the daily reads.
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U = 'http://localhost:8000/';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const b = await browser.launch(); const errs = []; const out = (k, v) => console.log(k.padEnd(62), v);
  const ctx = await b.newContext({ viewport: { width: 1250, height: 900 } });
  await ctx.addInitScript(() => { sessionStorage.setItem('le:launched', '1'); localStorage.setItem('le:source-url', 'http://127.0.0.1:8001/'); });
  let online = true;
  await ctx.route(/wikimedia\.org/, (r) => (online ? r.fulfill({ status: 200, contentType: 'image/png', body: PNG }) : r.abort('internetdisconnected')));
  await ctx.route('**/__feed?url=*', (r) => r.fulfill({ status: 200, contentType: 'application/xml', body: '<rss><channel></channel></rss>' }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  const ix = () => p.evaluate(() => JSON.parse(localStorage.getItem('le:offline') || '{"reads":{}}'));
  const settle = async () => { let last = -1; for (let i = 0; i < 40; i++) { await p.waitForTimeout(500); const n = Object.keys((await ix()).reads).length; if (n === last && n > 0) break; last = n; } };
  const tidy = () => p.evaluate(async () => (await import('/offline.js')).tidy());

  await p.goto(U); await p.waitForTimeout(2000); await tidy(); // waits for the top-up the home page started
  let x = await ix(); const ids = Object.keys(x.reads);
  const daily = await p.evaluate(async () => (await import('/sources.js')).upcomingDailyTopics(3));
  out('1. topped up on app open: reads saved', `${ids.length} (target 10 + daily)`);
  out('   includes today and the next daily reads', daily.every((d) => ids.includes(d.topicId)) + '  ' + daily.map((d) => d.topicId).join(', '));
  const withPics = ids.find((id) => x.reads[id].images.length);
  out('   pictures saved with them', `${ids.filter((id) => x.reads[id].images.length).length} reads have saved pictures`);

  online = false;
  await p.goto(U + 'daily-learn.html?topic=' + withPics); await p.waitForTimeout(1500);
  for (let i = 0; i < 6 && !(await p.$('.dl-page .b-image img')); i++) { await p.mouse.wheel(0, 9000); await p.waitForTimeout(400); if (await p.$('.qz-opt:not(:disabled)')) await p.click('.qz-opt[data-opt="0"]'); await p.click('#continue').catch(() => {}); await p.waitForTimeout(500); }
  const img = await p.$eval('.dl-page .b-image img', (i) => ({ data: i.src.startsWith('data:'), ok: i.complete && i.naturalWidth > 0 })).catch(() => null);
  out('2. offline: a saved read opens with its pictures from the device', JSON.stringify(img));
  online = true;

  // 3. finish a read, close it: removed and replaced
  const victim = ids.find((id) => !daily.some((d) => d.topicId === id));
  await p.evaluate(async (id) => { const m = await import('/offline.js'); localStorage.setItem(`le:learn:2026-12-01:${id}`, JSON.stringify({ completed: true, furthest: 11, current: 11, done: [] })); m.finishedRead(id); }, victim);
  await p.goto(U); await p.waitForTimeout(1500); await tidy(); x = await ix();
  out('3. finished + closed: removed, and the set refilled', `${!x.reads[victim]} | now ${Object.keys(x.reads).length} saved`);

  // 4. opened 4 days ago, not finished: removed, place forgotten
  const old = Object.keys(x.reads).find((id) => !daily.some((d) => d.topicId === id));
  await p.evaluate((id) => { const d = JSON.parse(localStorage.getItem('le:offline')); d.reads[id].lastOpened = Date.now() - 4 * 86400000; localStorage.setItem('le:offline', JSON.stringify(d)); localStorage.setItem(`le:learn:2026-12-02:${id}`, JSON.stringify({ completed: false, furthest: 3, current: 3 })); }, old);
  await tidy(); x = await ix();
  out('4. unfinished, untouched for 4 days: removed and place forgotten', `${!x.reads[old]} | progress kept: ${await p.evaluate((id) => !!localStorage.getItem(`le:learn:2026-12-02:${id}`), old)}`);
  const todayId = daily.find((d) => d.today)?.topicId;
  await p.evaluate((id) => { const d = JSON.parse(localStorage.getItem('le:offline')); if (d.reads[id]) d.reads[id].lastOpened = Date.now() - 9 * 86400000; localStorage.setItem('le:offline', JSON.stringify(d)); }, todayId);
  await tidy(); out('   today\'s read is never removed that way', !!(await ix()).reads[todayId]);

  // 5. download button on an Explore card
  await p.goto(U); await p.waitForTimeout(2500);
  const btn = await p.$('.carousel .bite:not([data-clone]) .bite-save'); const tid = await btn.evaluate((b) => b.closest('.bite').dataset.topic);
  await btn.click(); await p.waitForTimeout(1500);
  const st = await p.$eval(`.carousel .bite:not([data-clone])[data-topic="${tid}"] .bite-save`, (b) => b.dataset.state);
  out('5. download button saves the read (pinned)', `${st} | pinned: ${!!(await ix()).reads[tid]?.pinned}`);
  await p.click(`.carousel .bite:not([data-clone])[data-topic="${tid}"] .bite-save`); await p.waitForTimeout(1000);
  out('   tapping again removes it', !(await ix()).reads[tid]);

  // 6. lower the limit: daily reads are kept first
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('le:offline')); for (const r of Object.values(d.reads)) r.bytes = 4e6; localStorage.setItem('le:offline', JSON.stringify(d)); });
  await p.evaluate(async () => (await import('/offline.js')).setCapacity(20)); x = await ix();
  const left = Object.keys(x.reads);
  out('6. limit lowered to 20 MB (each read 4 MB): reads kept', `${left.length} | all daily kept: ${daily.every((d) => left.includes(d.topicId))}`);

  // 7. Settings bar
  await p.click('.sidebar [data-open-settings]'); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('#offline-title').scrollIntoView());
  out('7. Settings shows the storage bar', `${await p.textContent('#storage-text')} | limit ${await p.textContent('#storage-cap')}`);
  await p.screenshot({ path: (process.argv[2] || require('os').tmpdir()) + '/offline-settings.png' });
  console.log('errors', errs); await b.close();
})();
