const { chromium } = require('playwright'); const U='http://localhost:8000/'; const S=(process.argv[2] || require('os').tmpdir());
(async()=>{ const b=await chromium.launch(); const errs=[];
for (const [w,h] of [[1280,800],[390,800]]) {
  const ctx=await b.newContext({viewport:{width:w,height:h}}); const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{sessionStorage.setItem('le:launched','1'); sessionStorage.setItem('le:prepared','["today@"]');});
  for (const page of ['', 'world-today.html', 'daily-learn.html']) {
    await p.goto(U+page); await p.waitForTimeout(1500);
    const sb = await p.evaluate(()=>{const s=document.querySelector('.sidebar'); const t=document.querySelector('.dl-top'); const m=document.querySelector('.app-main, .dl-shell'); return {side: s&&getComputedStyle(s).display!=='none'? s.getBoundingClientRect().toJSON(): null, top: t? t.getBoundingClientRect().toJSON():null, mainLeft: m? m.getBoundingClientRect().left:null, h: document.documentElement.scrollWidth>innerWidth}});
    await p.mouse.wheel(0, 700); await p.waitForTimeout(400);
    const sb2 = await p.evaluate(()=>{const s=document.querySelector('.sidebar'); const t=document.querySelector('.dl-top'); return {sideTop: s&&getComputedStyle(s).display!=='none'? s.getBoundingClientRect().top:null, topTop: t? t.getBoundingClientRect().top:null}});
    console.log(w+'px', (page||'home').padEnd(16), 'sidebar', sb.side? `x${sb.side.left} y${sb.side.top} w${sb.side.width} h${Math.round(sb.side.height)}`:'-', '| dl-top', sb.top?`h${sb.top.height}`:'-', '| main left', Math.round(sb.mainLeft), '| overflowX', sb.h, '| after scroll sidebar y', sb2.sideTop, 'dl-top y', sb2.topTop);
    await p.screenshot({path:`${S}/layout-${w}-${page.replace('.html','')||'home'}.png`});
  }
  await ctx.close();
}
// splash: no artificial wait — it goes as soon as the first screen is ready
const ctx=await b.newContext({viewport:{width:1280,height:800}}); const p=await ctx.newPage(); const t0=Date.now();
await p.goto(U); await p.waitForFunction(()=>!document.getElementById('splash'), null, {timeout:8000}).catch(()=>{});
console.log('loading screen gone after', Date.now()-t0, 'ms (no minimum hold)');
console.log('errors', errs); await b.close(); })();
