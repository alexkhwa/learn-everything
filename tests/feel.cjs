// How the app feels with a trackpad: the window never shifts sideways (sideways swipes are stopped except
// over rows that scroll sideways), text fades in (opacity only, also with Reduce motion), the rating box
// has room around its buttons, and Settings > Card tilt "On" tilts the cards even with Reduce motion.
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U = 'http://localhost:8000/';
let failed = 0; const check = (label, ok, extra = '') => { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + label.padEnd(64), extra); };
(async () => {
  const b = await browser.launch(); const errs = [];
  async function page(opts = {}, init) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, ...opts });
    await ctx.addInitScript((s) => { localStorage.setItem('le:source-url', 'http://127.0.0.1:8001/'); sessionStorage.setItem('le:launched', '1'); if (s) localStorage.setItem('le:settings', s); }, init || null);
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); return { ctx, p };
  }
  const wheelBlocked = (p, sel, dx, dy) => p.evaluate(([sel, dx, dy]) => { const el = document.querySelector(sel); const ev = new WheelEvent('wheel', { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true }); el.dispatchEvent(ev); return ev.defaultPrevented; }, [sel, dx, dy]);

  // 1. Sideways: nothing moves.
  { const { ctx, p } = await page();
    for (const path of ['', 'world-today.html', 'daily-learn.html']) {
      await p.goto(U + path); await p.waitForTimeout(2500);
      const r = await p.evaluate(() => { window.scrollTo(80, 0); const x = window.scrollX; return { x, osb: getComputedStyle(document.documentElement).overscrollBehaviorX, wide: document.documentElement.scrollWidth > innerWidth }; });
      check(`${path || 'home'}: can't be scrolled sideways`, r.x === 0 && !r.wide && r.osb === 'none', JSON.stringify(r));
      check(`   a sideways swipe on the page is stopped`, await wheelBlocked(p, 'main, body', 40, 3));
      check(`   an up-and-down swipe is left alone`, !(await wheelBlocked(p, 'main, body', 3, 40)));
    }
    await p.goto(U); await p.waitForSelector('.carousel .bite'); await p.waitForTimeout(800);
    check('Explore row: a sideways swipe still scrolls it', !(await wheelBlocked(p, '.carousel .bite', 40, 3)));
    await ctx.close(); }

  // 2. Fade-in: opacity only, also with Reduce motion.
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const { ctx, p } = await page({ reducedMotion }); await p.goto(U + 'daily-learn.html'); await p.waitForSelector('.page-title'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const els = [...document.querySelectorAll('.reveal')]; const cs = els.map((e) => getComputedStyle(e)); return { n: els.length, transforms: cs.filter((s) => s.transform !== 'none').length, fades: cs.filter((s) => s.transitionProperty.includes('opacity')).length }; });
    check(`fade-in (${reducedMotion}): blocks fade, none move`, r.n > 0 && r.transforms === 0 && r.fades === r.n, JSON.stringify(r));
    await ctx.close();
  }

  // 3. The rating box has room around the buttons.
  { const { ctx, p } = await page({ colorScheme: 'dark' }); await p.goto(U + 'daily-learn.html?topic=ship-of-theseus'); await p.waitForSelector('.page-title');
    for (let i = 0; i < 30 && !(await p.$('.done')); i++) {
      for (let k = 0; k < 6 && (await p.$('.qz-opt:not(:disabled)')); k++) { await (await p.$('.qz-opt:not(:disabled)')).click(); await p.waitForTimeout(100); const n = await p.$('[data-next]'); if (n) await n.click(); await p.waitForTimeout(100); }
      await p.mouse.wheel(0, 9000); await p.waitForTimeout(300); if (await p.evaluate(() => !document.querySelector('#continue').disabled)) { await p.click('#continue'); await p.waitForTimeout(400); } }
    const g = await p.evaluate(() => { const R = (s) => document.querySelector(s).getBoundingClientRect(); const box = R('.rate'), q = R('.rate-q'), bt = R('.rate-buttons'), n = R('.rate-note'); return { top: Math.round(q.top - box.top), aboveButtons: Math.round(bt.top - q.bottom), belowButtons: Math.round(n.top - bt.bottom), bottom: Math.round(box.bottom - n.bottom) }; });
    check('rating box: space above and below the buttons', g.aboveButtons >= 14 && g.belowButtons >= 14 && g.top >= 18, JSON.stringify(g));
    await p.evaluate(() => document.querySelector('.rate').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await (await p.$('.rate')).screenshot({ path: (process.argv[2] || require('os').tmpdir()) + '/rate.png' });
    await ctx.close(); }

  // 4. Card tilt setting.
  const tilted = async (p) => { await p.goto(U); await p.waitForTimeout(2500); const c = await (await p.$('.home-card.featured')).boundingBox(); await p.mouse.move(c.x + c.width * 0.9, c.y + c.height * 0.15, { steps: 4 }); await p.waitForTimeout(250); return p.evaluate(() => getComputedStyle(document.querySelector('.home-card.featured')).transform); };
  { const { ctx, p } = await page({ reducedMotion: 'reduce' }); const t = await tilted(p); check('Reduce motion, tilt "System": cards stay still', t === 'none', t); await ctx.close(); }
  { const { ctx, p } = await page({ reducedMotion: 'reduce' }, JSON.stringify({ tilt: 'on' })); const t = await tilted(p); check('Reduce motion, tilt "On": cards tilt', t !== 'none' && t.startsWith('matrix3d'), t.slice(0, 40)); await ctx.close(); }
  { const { ctx, p } = await page({}, JSON.stringify({ tilt: 'off' })); const t = await tilted(p); check('tilt "Off": cards stay still', t === 'none' || !t.startsWith('matrix3d'), t.slice(0, 40)); await ctx.close(); }
  { const { ctx, p } = await page({ reducedMotion: 'reduce' }); await p.goto(U); await p.waitForTimeout(1500); await p.click('[data-open-settings]'); await p.waitForSelector('dialog.settings[open]');
    const note = await p.textContent('.tilt-seg + .clock-sync-note'); await p.check('input[name=tilt][value=on]', { force: true }); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const t = await tilted(p); check('Settings shows Card tilt and explains Reduce motion; On works', /Reduce motion/.test(note) && /it is on now/.test(note) && t.startsWith('matrix3d'), note.slice(0, 70)); await ctx.close(); }

  check('no page errors', errs.length === 0, errs.join('; '));
  await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
})();
