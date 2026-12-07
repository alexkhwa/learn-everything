// The carousel: real reads first, every one opens (also when the live content on GitHub is still the old edition), teasers only fill a short row.
const { chromium } = require('playwright'); const U='http://localhost:8000/', REMOTE='http://127.0.0.1:8002/';
const OLD_MANIFEST = "{\"schemaVersion\": 1, \"kind\": \"manifest\", \"name\": \"Learn Everything: shared daily edition\", \"updatedAt\": \"2026-12-01T00:00:00Z\", \"latest\": \"2026-11-30\", \"topics\": \"topics.json\", \"days\": [{\"date\": \"2026-11-30\", \"worldToday\": \"days/2026-11-30/world-today.json\", \"dailyLearn\": \"days/2026-11-30/daily-learn.json\", \"topicId\": \"plate-tectonics\", \"sample\": true}], \"bites\": \"bites.json\"}";
(async()=>{ const b=await chromium.launch(); const errs=[]; const out=(k,v)=>console.log(k.padEnd(52), v);
  async function page(setup, opts={}) { const ctx=await b.newContext({viewport:{width:1300,height:900}}); await ctx.addInitScript(()=>{ if(!sessionStorage.getItem('s')){ sessionStorage.setItem('s','1'); sessionStorage.setItem('le:launched','1'); } });
    if (opts.oldLive) { await ctx.addInitScript((u)=>localStorage.setItem('le:source-url',u), REMOTE);
      await ctx.route(REMOTE+'manifest.json', r=>r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:OLD_MANIFEST}));
      await ctx.route(REMOTE+'**', r=>r.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'},body:'nf'})); }
    else await ctx.addInitScript(()=>localStorage.setItem('le:source-url','http://127.0.0.1:8001/'));
    const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); if (setup) await setup(p); return {ctx,p}; }
  const cards = (p)=>p.$$eval('.carousel .bite:not([data-clone])',els=>els.map(e=>({id:e.dataset.topic, preview:e.classList.contains('bite-preview'), link:!!e.querySelector('.bite-link')})));
  // 1. brand-new reader
  { const {ctx,p}=await page(); await p.goto(U); await p.waitForTimeout(3500); const c=await cards(p);
    out('1. fresh start: cards / readable / teasers', c.length+' / '+c.filter(x=>!x.preview).length+' / '+c.filter(x=>x.preview).length+'  | unique: '+new Set(c.map(x=>x.id)).size);
    out('   first card is a read:', !c[0].preview);
    // click the card body (not the title text) of the 3rd card
    const third = (await p.$$('.carousel .bite:not([data-clone])'))[1]; const id=(await cards(p))[1].id; const box=await third.boundingBox(); await p.mouse.click(box.x+box.width/2, box.y+22);
    await p.waitForTimeout(3500); out('   clicking the card body opens it:', p.url().includes('topic='+id)+'  ('+(await p.textContent('.page-title').catch(()=>'?'))+')'); await ctx.close(); }
  // 2. old live edition on GitHub: reads must still open from the bundled copies
  { const {ctx,p}=await page(null,{oldLive:true}); await p.goto(U); await p.waitForTimeout(5500); const c=await cards(p);
    out('2. old live content: readable cards', c.filter(x=>!x.preview).length+' of '+c.length);
    const read=c.find(x=>!x.preview); await p.click('.carousel .bite:not([data-clone])[data-topic="'+read.id+'"] .bite-link'); await p.waitForTimeout(4500);
    const title=await p.textContent('.page-title').catch(()=>null); const err=title?'':((await p.textContent('.load-error').catch(()=>'?'))||'').slice(0,60); out('   opening one:', p.url().includes('topic='+read.id)+'  ('+(title||'ERROR: '+err)+')'); await ctx.close(); }
  // 3. most reads already rated: teasers fill the end, never the start
  { const {ctx,p}=await page(async(p)=>{ await p.goto(U+'whats-new.html'); await p.evaluate(async()=>{ const m=await import('/ratings.js'); for (const id of ['rosetta-stone','monty-hall-problem','operation-mincemeat','ship-of-theseus','octopus-intelligence','john-snow-broad-street','voyager-golden-record']) await m.rateTopic(id,'up'); }); });
    await p.goto(U); await p.waitForTimeout(4500); const c=await cards(p); const firstTeaser=c.findIndex(x=>x.preview);
    out('3. 7 of 15 rated: cards / readable / teasers', c.length+' / '+c.filter(x=>!x.preview).length+' / '+c.filter(x=>x.preview).length);
    out('   all readable before every teaser:', firstTeaser < 0 || c.slice(firstTeaser).every(x=>x.preview)); await p.screenshot({path:(process.argv[2]||require('os').tmpdir())+'/carousel-reads.png',clip:{x:230,y:560,width:1070,height:330}}); await ctx.close(); }
  console.log('errors', errs); await b.close(); })();
