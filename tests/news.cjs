// World Today live news, against made-up feeds (no real news content in the tests):
// grouping across outlets, summaries from the outlets' own words, "Read more" only to
// BBC / NYT / The Economist / Al Jazeera, filtering, saved copy, refresh and offline fallback.
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U = 'http://localhost:8000/';
const H = 3600000;
const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.map((i) => `<item><title>${i.t}</title><link>${i.l}</link><description><![CDATA[${i.d}]]></description><pubDate>${new Date(Date.now() - i.h * H).toUTCString()}</pubDate>${(i.c || []).map((c) => `<category>${c}</category>`).join('')}${i.img ? `<media:thumbnail xmlns:media="http://search.yahoo.com/mrss/" width="240" height="134" url="${i.img}"/>` : ''}</item>`).join('')}</channel></rss>`;
const FEEDS = {
  'feeds.bbci.co.uk/news/world/rss.xml': rss([
    { t: 'Volcano erupts near Reykjavik as thousands evacuated', l: 'https://www.bbc.co.uk/news/a1', d: "Iceland's Reykjanes volcano erupted on Sunday, forcing thousands of residents to leave their homes.", h: 2, img: 'https://ichef.bbci.co.uk/ace/standard/240/test/volcano.jpg' },
    { t: 'Watch: lava pours across a road', l: 'https://www.bbc.co.uk/news/v1', d: 'Video of the lava.', h: 1 },
    { t: 'Old story from last week about elections', l: 'https://www.bbc.co.uk/news/old', d: 'This happened five days ago and should be left out of the briefing.', h: 120 },
  ]),
  'rss.nytimes.com/services/xml/rss/nyt/World.xml': rss([
    { t: 'Iceland Volcano Erupts, Forcing Thousands to Evacuate Homes', l: 'https://www.nytimes.com/a1', d: 'Lava flowed toward the fishing town of Grindavik within hours of the eruption. Officials said nobody had been hurt so far.', h: 1 },
    { t: 'A Small Museum Finds a Lost Painting in Its Basement', l: 'https://www.nytimes.com/b1', d: 'Curators in Lyon found the painting while cataloguing old storage rooms last month.', h: 3 },
  ]),
  'rss.dw.com/rdf/rss-en-world': rss([
    { t: 'Volcano erupts in Iceland, thousands evacuated from homes', l: 'https://www.dw.com/a1', d: 'The volcano on the Reykjanes peninsula erupted again on Sunday morning.', h: 2 },
    { t: 'Kenya floods kill dozens after days of heavy rain', l: 'https://www.dw.com/k1', d: 'Floods in Kenya have killed dozens of people after days of heavy rain, officials said.', h: 4 },
  ]),
  'www.aljazeera.com/xml/rss/all.xml': rss([
    { t: 'Kenya floods leave dozens dead after heavy rain', l: 'https://www.aljazeera.com/k1', d: 'Rescue teams in Kenya are searching for survivors after floods swept through several towns.', h: 3 },
    { t: 'Inside Story: the week in politics', l: 'https://www.aljazeera.com/show1', d: 'Our guests discuss the week.', h: 1, c: ['Show Types'] },
  ]),
};
(async () => {
  const b = await browser.launch(); const errs = []; const out = (k, v) => console.log(k.padEnd(58), v);
  let fetches = 0, fail = false;
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(() => { sessionStorage.setItem('le:launched', '1'); localStorage.setItem('le:source-url', 'http://127.0.0.1:8001/'); });
  await ctx.route('**/__feed?url=*', (r) => {
    fetches++; const u = decodeURIComponent(r.request().url().split('url=')[1]).replace(/^https:\/\//, '');
    if (fail || !FEEDS[u]) return r.fulfill({ status: fail ? 502 : 200, contentType: 'application/xml', body: fail ? 'down' : rss([]) });
    return r.fulfill({ status: 200, contentType: 'application/xml', body: FEEDS[u] });
  });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await ctx.route('https://ichef.bbci.co.uk/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(U + 'world-today.html'); await p.waitForTimeout(400);
  out('1. first open: something on screen at once', !!(await p.$('.wt-gathering, .wt-story')));
  await p.waitForSelector('.wt-story', { timeout: 15000 });
  const lead = await p.$eval('#world .wt-story', (e) => ({ h: e.querySelector('h3').textContent, text: e.querySelector('.wt-story-text')?.textContent, from: e.querySelector('.wt-story-meta').textContent, more: [...e.querySelectorAll('.wt-more a')].map((a) => a.textContent + (a.target === '_blank' ? '' : '(not new window!)')) }));
  out('   top story grouped across outlets:', lead.h);
  out('   summary uses two outlets\' own sentences:', lead.text);
  out('   credited:', lead.from);
  out('   read more (BBC/NYT only, not DW):', lead.more.join(', '));
  const all = await p.$$eval('.wt-story h3', (els) => els.map((e) => e.textContent));
  out('   video, TV show and week-old story left out:', !all.some((t) => /Watch|Inside Story|Old story/.test(t)));
  const kenya = await p.$$eval('.wt-story', (els) => els.filter((e) => /Kenya/.test(e.querySelector('h3').textContent)).map((e) => ({ sec: e.closest('.wt-section').id, more: [...e.querySelectorAll('.wt-more a')].map((a) => a.textContent) })));
  out('2. Kenya story shown once (no repeat in Africa), read more Al Jazeera only:', JSON.stringify(kenya));
  const photo = await p.$eval('#world .wt-story .wt-photo img', (i) => i.getAttribute('src')).catch(() => 'none');
  out('   photo from the feed, at a larger size, not stored:', photo);
  const n1 = fetches; await p.click('#news-refresh'); await p.waitForTimeout(2500);
  out('3. Refresh fetches every feed again:', fetches - n1 >= 30 && fetches - n1 <= 40);
  const n2 = fetches; await p.reload(); await p.waitForTimeout(2500);
  out('4. reopening within 4 hours uses the saved copy:', fetches === n2 && (await p.$$('.wt-story')).length > 0);
  await p.evaluate(() => { const k = 'le:store:news.json'; const d = JSON.parse(localStorage.getItem(k)); d.fetchedAt = new Date(Date.now() - 3.5 * 3600000).toISOString(); localStorage.setItem(k, JSON.stringify(d)); });
  const n2b = fetches; await p.reload(); await p.waitForTimeout(2500);
  out('   a copy 3.5 hours old is still used as it is:', fetches === n2b);
  await p.evaluate(() => { const k = 'le:store:news.json'; const d = JSON.parse(localStorage.getItem(k)); d.fetchedAt = new Date(Date.now() - 4.5 * 3600000).toISOString(); localStorage.setItem(k, JSON.stringify(d)); });
  const n3 = fetches; await p.reload(); await p.waitForTimeout(300); const instant = (await p.$$('.wt-story')).length; await p.waitForTimeout(2500);
  out('   an old copy shows at once, then updates in the background:', instant > 0 && fetches > n3);
  await p.goto(U); await p.waitForTimeout(2500);
  out('5. home card shows the live top story:', (await p.textContent('#wt-headline')).trim() + ' | ' + (await p.textContent('#wt-desc')).trim().slice(0, 40));
  // offline with nothing saved: built-in example briefing with a note
  const ctx2 = await b.newContext(); await ctx2.addInitScript(() => sessionStorage.setItem('le:launched', '1'));
  await ctx2.route('**/__feed?url=*', (r) => r.fulfill({ status: 502, body: 'down' }));
  const q = await ctx2.newPage(); q.on('pageerror', (e) => errs.push(e.message)); await q.goto(U + 'world-today.html'); await q.waitForTimeout(4000);
  out('6. offline, nothing saved: example briefing + note', ((await q.textContent('.sample-banner').catch(() => '')) || '').slice(0, 70));
  // slow connection: what has arrived is shown while the rest is still coming
  const ctx3 = await b.newContext(); await ctx3.addInitScript(() => sessionStorage.setItem('le:launched', '1'));
  let k = 0;
  await ctx3.route('**/__feed?url=*', async (r) => {
    const u = decodeURIComponent(r.request().url().split('url=')[1]).replace(/^https:\/\//, '');
    const slow = (k++ % 2) && !FEEDS[u];
    await new Promise((ok) => setTimeout(ok, slow ? 7000 : 150));
    r.fulfill({ status: 200, contentType: 'application/xml', body: FEEDS[u] || rss([]) }).catch(() => {});
  });
  const s3 = await ctx3.newPage(); s3.on('pageerror', (e) => errs.push(e.message)); await s3.goto(U + 'world-today.html'); await s3.waitForTimeout(4000);
  out('7. slow connection: stories shown before all feeds arrive', (await s3.$$('.wt-story')).length > 0 && /Checking/.test(await s3.textContent('#live-status').catch(() => '')));
  await s3.waitForTimeout(16000);
  out('   then the full set, marked updated', /Updated/.test(await s3.textContent('#live-status').catch(() => '')));
  await p.goto(U + 'world-today.html'); await p.waitForTimeout(1500); await p.screenshot({ path: (process.argv[2] || require('os').tmpdir()) + '/news.png' });
  console.log('errors', errs); await b.close();
})();
