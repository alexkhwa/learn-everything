const { chromium } = require('playwright'); const U='http://localhost:8000/'; const S=(process.argv[2] || require('os').tmpdir());
(async()=>{ const b=await chromium.launch(); const errs=[];
// distribution of hold time
const ctx0=await b.newContext(); const p0=await ctx0.newPage(); await p0.goto(U+'whats-new.html'); await p0.waitForTimeout(500);
const d=await p0.evaluate(async()=>{ const m=await import('/splash.js'); const xs=Array.from({length:20000},()=>m.holdTime()); xs.sort((a,b)=>a-b); const q=f=>Math.round(xs[Math.floor(f*xs.length)]); const bins=[0,0,0,0,0]; xs.forEach(x=>bins[Math.min(4,Math.floor((x-500)/500))]++); return {min:Math.round(xs[0]),p10:q(.1),p50:q(.5),p90:q(.9),max:Math.round(xs.at(-1)),mean:Math.round(xs.reduce((a,b)=>a+b)/xs.length),bins:bins.map(n=>Math.round(n/200)+'%')}; });
console.log('hold time ms', JSON.stringify(d));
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
// splash: quote timing
const ctx=await b.newContext({viewport:{width:1280,height:800}}); const p=await ctx.newPage();
await p.addInitScript(()=>{ Math.random = (()=>{ const r=Math.random; return ()=>0.99; })(); });  // longest hold
await p.goto(U); const t0=Date.now(); const seen={};
for (const ms of [200,600,900,1500]) { await p.waitForTimeout(ms - (Date.now()-t0)); seen[ms]=await p.evaluate(()=>({splash:!!document.getElementById('splash'), quote: getComputedStyle(document.querySelector('.splash-line')).opacity, cls: document.getElementById('splash').className})); }
console.log('quote timing (opacity of line) at', JSON.stringify(seen));
console.log('errors', errs); await b.close(); })();
