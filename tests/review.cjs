// Daily review (Remember? on the home page): questions from finished reads, two a day from different
// reads, the same all day; right answers come back later, wrong ones the next day; finishing a read adds its questions.
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U = 'http://localhost:8000/';
let failed = 0; const check = (label, ok, extra = '') => { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + label.padEnd(64), extra); };
(async () => {
  const b = await browser.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { sessionStorage.setItem('le:launched', '1'); localStorage.setItem('le:source-url', 'http://127.0.0.1:8001/'); });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  const at = (iso) => p.clock.setFixedTime(new Date(`${iso}T10:00:00`));
  const review = () => p.evaluate(() => JSON.parse(localStorage.getItem('le:review') || 'null'));

  // 1. A new reader: nothing to review.
  await at('2026-12-09'); await p.goto(U); await p.waitForTimeout(2500);
  check('new reader: no review section', await p.$eval('#review', (e) => e.hidden));

  // 2. Reads finished before the review existed: their questions are added, two shown.
  await p.evaluate(() => localStorage.setItem('le:profile', JSON.stringify({ schemaVersion: 1, name: '', read: ['rosetta-stone', 'octopus-intelligence', 'monty-hall-problem'], days: [], current: 0, longest: 0, lastDay: null })));
  await p.goto(U); await p.waitForSelector('#review:not([hidden]) .rv-q', { timeout: 8000 });
  const qs = await p.$$eval('.rv-q', (els) => els.map((e) => [e.dataset.key, e.querySelector('.rv-from a').textContent]));
  check('earlier reads: two questions, from two different reads', qs.length === 2 && new Set(qs.map(([k]) => k.split('#')[0])).size === 2, qs.map(([, t]) => t).join(' | '));
  const r0 = await review();
  check('   every question of those reads became a card', Object.keys(r0.cards).length >= 12, `${Object.keys(r0.cards).length} cards`);
  await p.reload(); await p.waitForSelector('.rv-q');
  check('   the same two questions after reopening', JSON.stringify(await p.$$eval('.rv-q', (els) => els.map((e) => e.dataset.key))) === JSON.stringify(qs.map(([k]) => k)));

  // 3. Answer the first right and the second wrong.
  const cards = r0.cards;
  const [k1, k2] = qs.map(([k]) => k);
  await p.click(`.rv-q[data-key="${k1}"] .qz-opt[data-opt="${cards[k1].answerIndex}"]`);
  await p.click(`.rv-q[data-key="${k2}"] .qz-opt[data-opt="${(cards[k2].answerIndex + 1) % cards[k2].options.length}"]`);
  check('right answer: "You remembered", wrong: "Not quite" + comes back tomorrow', /You remembered/.test(await p.textContent(`.rv-q[data-key="${k1}"] .qz-explain`)) && /comes back tomorrow/.test(await p.textContent(`.rv-q[data-key="${k2}"] .qz-explain`)));
  check('   "Done for today: 1 of 2 remembered"', /Done for today: 1 of 2/.test(await p.textContent('.rv-sub')));
  const r1 = await review();
  check('   right card comes back in 2 days, wrong one tomorrow', r1.cards[k1].due === '2026-12-11' && r1.cards[k2].due === '2026-12-10', `${r1.cards[k1].due} / ${r1.cards[k2].due}`);
  await p.reload(); await p.waitForSelector('.rv-q');
  check('   answers stay on screen for the rest of the day', (await p.$$('.rv-q .qz-explain')).length === 2);

  // 4. The next day: new questions, including the one answered wrong.
  await at('2026-12-10'); await p.goto(U); await p.waitForSelector('.rv-q');
  const next = await p.$$eval('.rv-q', (els) => els.map((e) => e.dataset.key));
  check('next day: the wrong one is back, the right one is not', next.includes(k2) && !next.includes(k1), next.join(', '));

  // 5. Finishing a read adds its questions (due from tomorrow).
  await p.goto(U + 'daily-learn.html?topic=voyager-golden-record'); await p.waitForSelector('.page-title');
  for (let i = 0; i < 30 && !(await p.$('.done')); i++) {
    for (let k = 0; k < 6 && (await p.$('.qz-opt:not(:disabled)')); k++) { await (await p.$('.qz-opt:not(:disabled)')).click(); await p.waitForTimeout(80); const n = await p.$('[data-next]'); if (n) await n.click(); await p.waitForTimeout(80); }
    await p.mouse.wheel(0, 9000); await p.waitForTimeout(250); if (await p.evaluate(() => !document.querySelector('#continue').disabled)) { await p.click('#continue'); await p.waitForTimeout(350); }
  }
  const r2 = await review();
  const voyager = Object.values(r2.cards).filter((c) => c.topicId === 'voyager-golden-record');
  check('finishing a read adds its questions, due tomorrow', voyager.length >= 4 && voyager.every((c) => c.due === '2026-12-11'), `${voyager.length} cards`);

  // 6. Clear my Data removes the review.
  await p.goto(U); await p.waitForTimeout(800);
  await p.evaluate(async () => (await import('/my-data.js')).clearMyData?.());
  const cleared = await review();
  check('Clear my Data removes the review cards', cleared === null || !Object.keys(cleared.cards || {}).length, cleared ? 'still there' : 'gone');

  check('no page errors', !errs.length, errs.join('; '));
  await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
})();
