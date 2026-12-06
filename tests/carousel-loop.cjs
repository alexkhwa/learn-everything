// The Explore row loops: next/previous never stop, the same cards go round, ratings show on every copy.
const pw = require('playwright'); const chromium = pw[process.env.BROWSER || 'chromium']; const U='http://localhost:8000/';
(async()=>{ const b=await chromium.launch(); const errs=[]; const out=(k,v)=>console.log(k.padEnd(56), v);
  for (const width of [1300, 700]) {
    const ctx=await b.newContext({viewport:{width,height:900}}); await ctx.addInitScript(()=>{ sessionStorage.setItem('le:launched','1'); localStorage.setItem('le:source-url','http://127.0.0.1:8001/'); });
    const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); await p.goto(U); await p.waitForTimeout(3500);
    const info=()=>p.evaluate(()=>{ const c=document.querySelector('.carousel'); const cards=[...c.querySelectorAll('.bite')]; const real=cards.filter(x=>!('clone' in x.dataset)); 
      const left=cards.map(x=>[Math.abs(x.offsetLeft-c.scrollLeft), x.dataset.topic]).sort((a,b)=>a[0]-b[0])[0][1];
      return { total:cards.length, real:real.length, left, scroll:Math.round(c.scrollLeft), prevOff:document.querySelector('#discover-prev').disabled, nextOff:document.querySelector('#discover-next').disabled, ids:real.map(x=>x.dataset.topic) }; });
    const rest=[]; for (let i=0;i<5;i++){ rest.push((await info()).scroll); await p.waitForTimeout(110); } out('  resting row does not move (no jumping back and forth):', new Set(rest).size===1);
    const a=await info(); out(`${width}px  cards (real + copies):`, a.total+' ('+a.real+' real)'); out('  previous arrow enabled at the start:', !a.prevOff);
    const order=a.ids; const seen=[a.left];
    for (let i=0;i<order.length+3;i++){ await p.click('#discover-next'); await p.waitForTimeout(700); seen.push((await info()).left); }
    const expected=Array.from({length:order.length+4},(_,i)=>order[i%order.length]);
    out('  next x'+(order.length+3)+': same cards go round, in order:', JSON.stringify(seen)===JSON.stringify(expected));
    const e=await info(); out('  next arrow still enabled after a full lap:', !e.nextOff);
    // back past the start
    await p.click('#discover-next'); await p.waitForTimeout(500);
    const back=[]; for (let i=0;i<4;i++){ await p.click('#discover-prev'); await p.waitForTimeout(700); back.push((await info()).left); }
    const idx=order.indexOf(seen.at(-1)); out('  previous goes back through the same cards:', JSON.stringify(back.slice(0,3))===JSON.stringify([1,2,3].map(k=>order[((idx+1-k)%order.length+order.length)%order.length])));
    // fling with the wheel far past the end
    const box=await (await p.$('.carousel')).boundingBox(); await p.mouse.move(box.x+300,box.y+100);
    for (let i=0;i<30;i++){ await p.mouse.wheel(900,0); await p.waitForTimeout(40); } await p.waitForTimeout(900);
    const w=await info(); out('  wheel flung far to the right: still inside the row:', w.scroll>=0 && w.scroll<(await p.evaluate(()=>document.querySelector('.carousel').scrollWidth))-100);
    for (let i=0;i<30;i++){ await p.mouse.wheel(-900,0); await p.waitForTimeout(40); } await p.waitForTimeout(900);
    const w2=await info(); out('  wheel flung far to the left: still inside the row:', w2.scroll>0);
    if (width===1300){ // rating shows on every copy of a card
      const id=order[3]; await p.evaluate((id)=>document.querySelector('.carousel').scrollTo({left:0}),id);
      const n=await p.$$eval(`.carousel .bite[data-topic="${order[0]}"]`,els=>els.length); out('  copies of one card in the row:', n);
      await p.$eval(`.carousel .bite[data-topic="${order[0]}"]:not([data-clone]) .thumb-up`, el=>el.click()); await p.waitForTimeout(300);
      out('  thumbs-up shown on all copies:', JSON.stringify(await p.$$eval(`.carousel .bite[data-topic="${order[0]}"] .thumb-up`,els=>els.map(e=>e.getAttribute('aria-pressed')))));
    }
    await ctx.close(); }
  console.log('errors',errs); await b.close(); })();
