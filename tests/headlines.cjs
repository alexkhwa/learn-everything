// Behind the headline: World Today stories link to the lesson that explains them, only on strong matches,
// each lesson once. Made-up feeds; the library is given newsHooks for two lessons (as a published one would have).
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U = 'http://localhost:8000/';
const H = 3600000;
const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.map((i) => `<item><title>${i.t}</title><link>${i.l}</link><description><![CDATA[${i.d}]]></description><pubDate>${new Date(Date.now() - (i.h || 1) * H).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
const FEEDS = {
  'feeds.bbci.co.uk/news/world/rss.xml': rss([
    { t: 'Opec agrees deep cut in oil output', l: 'https://www.bbc.co.uk/news/o1', d: 'Oil producers in the Opec group agreed to cut production, raising fears of a new embargo on exports.' },
    { t: 'Strong earthquake strikes off the coast of Japan', l: 'https://www.bbc.co.uk/news/e1', d: 'A magnitude 7.1 earthquake shook buildings in Tokyo. No tsunami warning was issued.' },
    { t: 'London trial of former bank chiefs begins', l: 'https://www.bbc.co.uk/news/t1', d: 'Four former executives went on trial in Britain accused of fraud.' },
  ]),
  'rss.nytimes.com/services/xml/rss/nyt/World.xml': rss([
    { t: 'Cholera outbreak spreads after floods', l: 'https://www.nytimes.com/c1', d: 'Health officials traced the outbreak to contaminated wells.' },
    { t: 'Opec members meet again over oil prices', l: 'https://www.nytimes.com/o2', d: 'Ministers from Opec discussed the oil market after last month\'s cut.', h: 3 },
    { t: 'Scientists film an octopus opening a jar', l: 'https://www.nytimes.com/x1', d: 'Researchers recorded the animal in an aquarium.' },
  ]),
};
let failed = 0; const check = (label, ok, extra = '') => { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + label.padEnd(62), extra); };
(async () => {
  const b = await browser.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const lib = await (await fetch(U + 'content/lessons/index.json')).json();
  for (const e of lib.lessons) {
    if (e.topicId === 'john-snow-broad-street') e.newsHooks = ['cholera', 'contaminated water'];
    if (e.topicId === 'plate-tectonics') e.newsHooks = ['earthquake', 'tectonic', 'tsunami'];
  }
  await ctx.addInitScript((libText) => {
    sessionStorage.setItem('le:launched', '1');
    const src = 'http://127.0.0.1:8001/';
    localStorage.setItem('le:source-url', src);
    localStorage.setItem('le:store:library.json', libText);
    // Offline here, so the app uses its built-in source: the saved library must belong to it.
    localStorage.setItem('le:store:library-version.json', JSON.stringify({ sourceUrl: new URL('content/', location.href).href, version: 999 }));
  }, JSON.stringify(lib));
  await ctx.route('**/__feed?url=*', (r) => {
    const u = decodeURIComponent(r.request().url().split('url=')[1]).replace(/^https:\/\//, '');
    return r.fulfill({ status: 200, contentType: 'application/xml', body: FEEDS[u] || rss([]) });
  });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(U + 'world-today.html'); await p.waitForSelector('.wt-story'); await p.waitForTimeout(4000);
  await p.$$eval('.wt-show-more', (bs) => bs.forEach((x) => x.click()));
  const links = await p.$$eval('.wt-story', (els) => els.map((e) => [e.querySelector('.wt-story-title').textContent, e.querySelector('.wt-behind')?.dataset.behind || null]));
  const linkOf = (start) => links.filter(([t]) => t.startsWith(start)).map(([, l]) => l);
  check('OPEC story → 1973 oil crisis (two catalogue keywords)', linkOf('Opec agrees')[0] === 'oil-crisis-1973', JSON.stringify(linkOf('Opec agrees')));
  check('   the second OPEC story gets no second link to it', linkOf('Opec members').every((l) => l !== 'oil-crisis-1973'));
  check('earthquake story → Plate Tectonics (the lesson\'s news words)', linkOf('Strong earthquake')[0] === 'plate-tectonics');
  check('cholera story → John Snow and the Broad Street pump', linkOf('Cholera outbreak')[0] === 'john-snow-broad-street');
  check('a London trial links to nothing (common words only)', linkOf('London trial').every((l) => !l));
  check('one loose keyword (octopus) links to nothing', linkOf('Scientists film').every((l) => !l));
  const label = await p.textContent('.wt-behind');
  check('the link reads "Behind the headline" and the lesson title', /Behind the headline/.test(label) && /\w/.test(label), label.replace(/\s+/g, ' ').trim());
  await p.click('.wt-behind[data-behind="plate-tectonics"]'); await p.waitForSelector('.page-title');
  check('clicking it opens the lesson', p.url().includes('daily-learn.html?topic=plate-tectonics'));
  check('no page errors', !errs.length, errs.join('; '));
  await b.close(); console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
})();
