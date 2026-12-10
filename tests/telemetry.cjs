// Anonymous usage information: asked once; nothing recorded or sent without a yes; with a yes, the events
// (opens, pages, reading time, finishes, shares, review answers) are sent to the analytics service with no
// personal details; Settings shows them and turns it off; Clear my Data gives a new install id.
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U = 'http://localhost:8000/';
let failed = 0; const check = (label, ok, extra = '') => { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + label.padEnd(66), extra); };
(async () => {
  const b = await browser.launch(); const errs = [];
  async function context() {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8000' });
    await ctx.addInitScript(() => { sessionStorage.setItem('le:launched', '1'); localStorage.setItem('le:source-url', 'http://127.0.0.1:8001/'); localStorage.setItem('le:telemetry-key', 'A-EU-0000000000'); });
    const sent = [];
    await ctx.route('https://eu.aptabase.com/**', (r) => { sent.push({ key: r.request().headers()['app-key'], events: JSON.parse(r.request().postData() || '[]') }); r.fulfill({ status: 200, body: '' }); });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    return { ctx, p, sent };
  }
  const events = (sent) => sent.flatMap((s) => s.events);

  // 1. Not answered yet / No thanks: nothing recorded or sent.
  { const { ctx, p, sent } = await context();
    await p.goto(U); await p.waitForTimeout(1500);
    check('first launch: the question is shown', !(await p.$eval('#consent', (e) => e.hidden)));
    await p.goto(U + 'world-today.html'); await p.waitForTimeout(800); await p.goto(U); await p.waitForTimeout(500);
    check('   before answering: nothing recorded, nothing sent', sent.length === 0 && (await p.evaluate(() => (JSON.parse(localStorage.getItem('le:telemetry-log') || '[]')).length)) === 0);
    await p.click('[data-consent="no"]'); await p.waitForTimeout(300);
    check('"No thanks": the question goes and doesn\'t come back', await p.$eval('#consent', (e) => e.hidden) && (await p.reload(), await p.waitForTimeout(800), await p.$eval('#consent', (e) => e.hidden)));
    await p.goto(U + 'daily-learn.html'); await p.waitForSelector('.page-title'); await p.goto(U); await p.waitForTimeout(4500);
    check('   after "No thanks": still nothing sent', sent.length === 0);
    await ctx.close(); }

  // 2. Yes: the events, and what they contain.
  const { ctx, p, sent } = await context();
  await p.goto(U); await p.waitForTimeout(1200);
  await p.click('[data-consent="yes"]'); await p.waitForTimeout(500);
  await p.evaluate(() => localStorage.setItem('le:profile', JSON.stringify({ schemaVersion: 1, name: 'Private Person', read: [], days: [], current: 0, longest: 0, lastDay: null })));
  await p.goto(U + 'daily-learn.html'); await p.waitForSelector('.page-title');
  for (let i = 0; i < 30 && !(await p.$('.done')); i++) {
    for (let k = 0; k < 6 && (await p.$('.qz-opt:not(:disabled)')); k++) { await (await p.$('.qz-opt:not(:disabled)')).click(); await p.waitForTimeout(80); const n = await p.$('[data-next]'); if (n) await n.click(); await p.waitForTimeout(80); }
    await p.mouse.wheel(0, 9000); await p.waitForTimeout(250); if (await p.evaluate(() => !document.querySelector('#continue').disabled)) { await p.click('#continue'); await p.waitForTimeout(350); }
  }
  await p.waitForSelector('#share-text'); await p.click('[data-share="text"]'); await p.waitForTimeout(300);
  await p.goto(U); await p.waitForTimeout(5000);
  const ev = events(sent);
  const names = ev.map((e) => e.eventName);
  check('yes: sent with the app key', sent.length > 0 && sent.every((s) => s.key === 'A-EU-0000000000'));
  for (const n of ['consent_given', 'app_open', 'page_view', 'read_started', 'read_finished', 'share', 'page_time']) check(`   event "${n}"`, names.includes(n));
  const fin = ev.find((e) => e.eventName === 'read_finished');
  check('   read_finished has the read, its reading time and quiz score', !!fin && typeof fin.props.topic === 'string' && fin.props.seconds >= 0 && Number.isInteger(fin.props.quizTotal), JSON.stringify(fin?.props));
  check('   every event: one install id, a launch id, the computer kind', new Set(ev.map((e) => e.props.install)).size === 1 && ev.every((e) => e.sessionId && e.systemProps.osName));
  check('   nothing personal: the profile name is never sent', !JSON.stringify(sent).includes('Private Person'));

  // 3. Settings shows it and turns it off.
  await p.click('[data-open-settings]'); await p.waitForSelector('dialog.settings[open]');
  await p.click('.telemetry-log summary');
  const shown = await p.textContent('#telemetry-events');
  check('Settings › Privacy lists the recent events', /read finished/.test(shown) && /share/.test(shown));
  await p.uncheck('#telemetry-on', { force: true }); await p.keyboard.press('Escape');
  const before = sent.length;
  await p.goto(U + 'world-today.html'); await p.waitForTimeout(800); await p.goto(U); await p.waitForTimeout(4500);
  check('   turned off: nothing more is sent, and the question isn\'t asked again', sent.length === before && await p.$eval('#consent', (e) => e.hidden));

  // 4. Clear my Data gives a new install id.
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('le:telemetry')); s.consent = true; localStorage.setItem('le:telemetry', JSON.stringify(s)); });
  const id1 = await p.evaluate(() => JSON.parse(localStorage.getItem('le:telemetry')).installId);
  await p.evaluate(async () => (await import('/my-data.js')).clearMyData());
  const id2 = await p.evaluate(() => JSON.parse(localStorage.getItem('le:telemetry')).installId);
  check('Clear my Data: a new install id', id1 && id2 && id1 !== id2);

  await p.goto(U + 'privacy.html'); await p.waitForSelector('h1');
  check('the privacy policy page opens', /never sold|not sold/i.test(await p.textContent('main')));
  check('no page errors', !errs.length, errs.join('; '));
  await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
})();
