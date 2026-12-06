// Experimental on-device summaries (downloads the ~290 MB model the first time, so not part of the quick run).
// Switches the setting on in Settings, waits for the model, then checks that World Today stories get a
// summary written on the device, labelled as such.
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U = 'http://localhost:8000/';
const H = 3600000;
const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.map((i) => `<item><title>${i.t}</title><link>${i.l}</link><description>${i.d}</description><pubDate>${new Date(Date.now() - i.h * H).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
const FEEDS = {
  'feeds.bbci.co.uk/news/world/rss.xml': rss([{ t: 'Volcano erupts near Reykjavik as thousands evacuated', l: 'https://www.bbc.co.uk/news/a1', d: "Iceland's Reykjanes volcano erupted on Sunday, forcing thousands of residents to leave their homes as lava spread towards roads and power lines.", h: 2 }]),
  'rss.nytimes.com/services/xml/rss/nyt/World.xml': rss([{ t: 'Iceland Volcano Erupts, Forcing Thousands to Evacuate Homes', l: 'https://www.nytimes.com/a1', d: 'Lava flowed toward the fishing town of Grindavik within hours of the eruption. Officials said nobody had been hurt so far and that the airport remained open.', h: 1 }]),
};
(async () => {
  const b = await browser.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(() => sessionStorage.setItem('le:launched', '1'));
  await ctx.route('**/__feed?url=*', (r) => { const u = decodeURIComponent(r.request().url().split('url=')[1]).replace(/^https:\/\//, ''); r.fulfill({ status: 200, contentType: 'application/xml', body: FEEDS[u] || rss([]) }); });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(U + 'world-today.html'); await p.waitForSelector('.wt-story', { timeout: 20000 });
  await p.click('.sidebar [data-open-settings]'); await p.waitForTimeout(800);
  await p.check('#ai-summaries'); const t0 = Date.now();
  await p.waitForFunction(() => /On:|Couldn't/.test(document.querySelector('#ai-status').textContent), null, { timeout: 900000 });
  console.log('model ready after', Math.round((Date.now() - t0) / 1000), 's:', await p.textContent('#ai-status'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  const t1 = Date.now(); await p.waitForSelector('.wt-ai', { timeout: 120000 }).catch(() => {});
  console.log('first summary after', Math.round((Date.now() - t1) / 1000), 's');
  const s = await p.$eval('#world .wt-story', (e) => ({ text: e.querySelector('.wt-story-text').textContent, label: e.querySelector('.wt-ai')?.textContent || 'NO LABEL' })).catch(() => null);
  console.log('summary:', s && s.text); console.log('label:', s && s.label);
  await p.reload(); await p.waitForSelector('.wt-ai', { timeout: 60000 }).catch(() => {});
  console.log('after reopening (cached model and summary):', !!(await p.$('.wt-ai')));
  console.log('errors', errs.filter((e) => !/favicon/.test(e))); await b.close();
})();
