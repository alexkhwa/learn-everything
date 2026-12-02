// Stress test part 2: scale, rapid interaction, long running, layouts, memory.
const { chromium } = require('playwright');
const U = 'http://localhost:8000/';
const results = [];
const record = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

(async () => {
  const b = await chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const heap = async () => p.evaluate(() => { if (window.gc) window.gc(); return Math.round(performance.memory.usedJSHeapSize / 1024 / 1024 * 10) / 10; });

  // 1. Rate every one of the 1,095 topics
  await p.goto(U); await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => {
    const m = await import('/ratings.js'); const { topics } = await m.loadCatalogue();
    const ids = [...topics.keys()]; const t0 = performance.now(); let slowest = 0;
    for (let i = 0; i < ids.length; i++) { const t = performance.now(); await m.rateTopic(ids[i], i % 3 ? 'up' : 'down'); slowest = Math.max(slowest, performance.now() - t); }
    const total = performance.now() - t0; const t1 = performance.now(); const { profile } = await m.currentProfile();
    return { n: ids.length, total, slowest, profileMs: performance.now() - t1, count: profile.ratingCount, tags: Object.keys(profile.tags).length, kb: Math.round(localStorage.getItem('le:ratings').length / 1024) };
  });
  record('Rate all 1,095 topics', r.count === 1095 && r.slowest < 500, `${(r.total / 1000).toFixed(1)} s total, slowest single rating ${r.slowest.toFixed(0)} ms, profile rebuild ${r.profileMs.toFixed(0)} ms, ${r.tags} tags tracked, ratings file ${r.kb} KB`);
  await p.click('.sidebar [data-open-settings]');
  const t = Date.now(); await p.waitForFunction(() => document.querySelector('#interests-body')?.textContent.includes('1095'), null, { timeout: 10000 });
  record('Settings "Your interests" with 1,095 ratings', true, `rendered in ${Date.now() - t} ms`);
  await p.keyboard.press('Escape');

  // 2. Settings dialog opened/closed 200 times with option changes
  const h0 = await heap();
  for (let i = 0; i < 200; i++) {
    await p.evaluate(() => document.querySelector('.sidebar [data-open-settings]').click());
    await p.evaluate((i) => {
      const f = document.querySelector('.settings form');
      f.elements.theme.value = ['light', 'dark', 'system'][i % 3]; f.elements.size.value = String(i % 5);
      f.elements.font.value = ['serif', 'sans', 'hyperlegible'][i % 3]; f.elements.clock.value = ['system', '12', '24'][i % 3];
      f.dispatchEvent(new Event('change'));
      document.querySelector('dialog.settings').close();
    }, i);
  }
  const dialogs = await p.evaluate(() => document.querySelectorAll('dialog.settings').length);
  const h1 = await heap();
  record('Settings opened, changed and closed 200 times', dialogs === 1 && !errs.length, `${dialogs} dialog in page, memory ${h0} → ${h1} MB`);
  await p.evaluate(() => localStorage.removeItem('le:settings'));

  // 3. Lesson: 300 rapid Continue / Back / progress-bar clicks
  await p.goto(U + 'daily-learn.html'); await p.waitForTimeout(1200);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  let homeTrips = 0; let furthest = 0;
  for (let i = 0; i < 300; i++) {
    // Finishing the lesson and pressing "Back to home" leaves the page on purpose; go back in.
    if (!p.url().includes('daily-learn')) { homeTrips++; await p.goto(U + 'daily-learn.html'); await p.waitForTimeout(300); }
    const action = i % 5;
    if (action === 0) await p.mouse.wheel(0, 9000);
    else if (action === 1) await p.click('#continue', { force: true, noWaitAfter: true, timeout: 2000 }).catch(() => {});
    else if (action === 2) await p.keyboard.press('ArrowRight');
    else if (action === 3) await p.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight');
    else await p.evaluate(() => { const bs = [...document.querySelectorAll('.progress button:not(:disabled)')]; bs[Math.floor(Math.random() * bs.length)]?.click(); }).catch(() => {});
    furthest = Math.max(furthest, await p.evaluate(() => Number((document.querySelector('#count')?.textContent || '0/').split('/')[0]) || (document.querySelector('.done') ? 7 : 0)).catch(() => 0));
  }
  if (!p.url().includes('daily-learn')) { await p.goto(U + 'daily-learn.html'); }
  await p.waitForTimeout(500);
  const lessonState = await p.evaluate(() => ({ pages: document.querySelectorAll('.dl-page').length, title: document.querySelector('.page-title, .done h1')?.textContent }));
  record('300 rapid clicks and key presses in a lesson', lessonState.pages === 1 && !!lessonState.title && !errs.length, `reached page ${furthest > 6 ? 'the end' : furthest} of 6, finished the lesson ${homeTrips} times; one page on screen, showing "${lessonState.title}"`);

  // 4. 100 page loads cycling through the app
  const h2 = await heap(); const t3 = Date.now();
  for (let i = 0; i < 100; i++) await p.goto(U + ['', 'world-today.html', 'daily-learn.html'][i % 3], { waitUntil: 'load' });
  await p.waitForTimeout(800);
  record('100 page loads in a row', !errs.length, `${((Date.now() - t3) / 100).toFixed(0)} ms per page on average, memory ${h2} → ${await heap()} MB`);

  // 5. 48 hours of running, on a simulated clock
  const c2 = await b.newContext({ timezoneId: 'Europe/Paris', locale: 'en-GB' }); const q = await c2.newPage(); const e2 = [];
  q.on('pageerror', e => e2.push(e.message));
  await q.clock.install({ time: new Date('2026-12-01T10:00:00Z') });
  await q.goto(U); await q.waitForTimeout(800);
  const hq0 = await q.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : 0);
  let wrong = 0;
  for (let hour = 1; hour <= 48; hour++) {
    await q.clock.runFor(3600000);
    const shown = (await q.textContent('#clock')).trim();
    const expected = await q.evaluate(() => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    if (shown !== expected) wrong++;
  }
  const hq1 = await q.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : 0);
  const day = (await q.textContent('#today-date')).trim();
  record('48 hours of running (simulated clock)', wrong === 0 && day.startsWith('Thursday') && !e2.length, `clock wrong at ${wrong} of 48 hourly checks, date now "${day}"${e2.length ? ' | errors: ' + e2.slice(0, 3).join(' | ') : ''}`);
  await c2.close();

  // 6. Every window size from 320 to 2560 px wide
  const overflow = [];
  for (const w of [320, 360, 390, 480, 600, 768, 899, 900, 1024, 1180, 1366, 1600, 1920, 2560]) {
    await p.setViewportSize({ width: w, height: 800 });
    for (const page of ['', 'world-today.html', 'daily-learn.html']) {
      await p.goto(U + page); await p.waitForTimeout(250);
      if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) overflow.push(`${w}px ${page || 'home'}`);
    }
  }
  record('No sideways scrolling at 14 window widths (320–2560 px) on every page', overflow.length === 0, overflow.join(', '));

  // 7. Largest text size + extra-readable font at phone width
  await p.setViewportSize({ width: 320, height: 640 });
  await p.evaluate(() => localStorage.setItem('le:settings', JSON.stringify({ size: 4, font: 'hyperlegible', theme: 'dark' })));
  const over2 = [];
  for (const page of ['', 'world-today.html', 'daily-learn.html']) { await p.goto(U + page); await p.waitForTimeout(300); if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) over2.push(page || 'home'); }
  await p.goto(U); await p.waitForTimeout(300);
  await p.click('.tabbar [data-open-settings]'); await p.waitForTimeout(300);
  const dlgFits = await p.evaluate(() => { const r = document.querySelector('dialog.settings').getBoundingClientRect(); return r.width <= window.innerWidth && r.height <= window.innerHeight; });
  record('Largest text, extra-readable font, dark mode on a 320 px screen', over2.length === 0 && dlgFits, over2.length ? over2.join(', ') : 'all pages and Settings fit');

  record('No script errors anywhere in this run', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
  require('fs').writeFileSync((process.argv[2] || require('os').tmpdir()) + '/stress-load.json', JSON.stringify(results, null, 2));
  await b.close();
})();
