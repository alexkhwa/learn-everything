// Daily Read polish: blocks fade in as they scroll into view (one direction per page,
// varying between pages), bold words are coloured, and reduced motion shows everything at once.
const pw = require('playwright'); const browser = pw[process.env.BROWSER || 'chromium']; const U='http://localhost:8000/';
const S=process.argv[2]||require('os').tmpdir();
(async()=>{ const b=await browser.launch(); const errs=[]; const out=(k,v)=>console.log(k.padEnd(50), v);
  for (const reduced of [false,true]) {
    const ctx=await b.newContext({viewport:{width:1100,height:800}, reducedMotion: reduced?'reduce':'no-preference'});
    await ctx.addInitScript(()=>{ sessionStorage.setItem('le:launched','1'); sessionStorage.setItem('le:prepared','["rosetta-stone@"]'); localStorage.setItem('le:source-url','http://127.0.0.1:8001/'); });
    const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message));
    await p.goto(U+'daily-learn.html?topic=rosetta-stone'); await p.waitForTimeout(1500);
    const state=()=>p.evaluate(()=>{ const els=[...document.querySelectorAll('.dl-page .reveal')]; const vis=(e)=>{const r=e.getBoundingClientRect(); return r.top<innerHeight && r.bottom>0;};
      return { n:els.length, dir:[...new Set(els.map(e=>[...e.classList].find(c=>c.startsWith('from-'))))].join(','), shownInView:els.filter(e=>vis(e)&&e.classList.contains('shown')).length, inView:els.filter(vis).length, hiddenBelow:els.filter(e=>!vis(e)&&!e.classList.contains('shown')).length,
        opacityBelow: (()=>{const e=els.find(x=>!vis(x)); return e?getComputedStyle(e).opacity:'-';})() }; });
    const dirs=[];
    for (let pg=0; pg<4; pg++) {
      const s0=await state(); dirs.push(s0.dir||'none');
      if (!reduced && pg===1) { out('page 2: blocks on screen shown / on screen', s0.shownInView+' / '+s0.inView); out('page 2: blocks below waiting (opacity)', s0.hiddenBelow+' ('+s0.opacityBelow+')');
        await p.mouse.wheel(0,600); await p.waitForTimeout(700); const s1=await state(); out('page 2: after scrolling, still waiting below', s1.hiddenBelow);
        await p.mouse.wheel(0,-600); await p.waitForTimeout(400); await p.screenshot({path:S+'/reveal.png'}); }
      await p.mouse.wheel(0,9000); await p.waitForTimeout(700);
      if (!reduced) { const left=await p.$$eval('.dl-page .reveal:not(.shown)',els=>els.length); if (left) out('page '+(pg+1)+': blocks still hidden at the bottom (should be 0)', left); }
      if (await p.$('.qz-opt:not(:disabled)')) { await p.click('.qz-opt[data-opt="0"]'); await p.waitForTimeout(200); }
      await p.click('#continue'); await p.waitForTimeout(700);
    }
    out((reduced?'reduced motion':'normal')+': direction on pages 1-4', dirs.join(' | '));
    if (reduced) { const s=await state(); out('reduced motion: animated blocks', s.n); }
    if (!reduced) {
      await p.goto(U+'daily-learn.html?topic=john-snow-broad-street'); await p.waitForTimeout(1200);
      out('bold words: colour', JSON.stringify(await p.$$eval('.dl-page strong.em',els=>els.slice(0,2).map(e=>e.className+' '+getComputedStyle(e).color))));
    }
    await ctx.close(); }
  console.log('errors',errs); await b.close(); })();
