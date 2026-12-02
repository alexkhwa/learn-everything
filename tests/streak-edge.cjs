const { chromium } = require('playwright');
(async()=>{ const b=await chromium.launch(); const ctx=await b.newContext({timezoneId:'Europe/Paris'}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8000/whats-new.html'); await p.waitForTimeout(800);
const run = (seq) => p.evaluate(async (seq) => { localStorage.removeItem('le:profile'); const m = await import('/profile.js'); const out=[]; let n=0;
  for (const d of seq) { const r = m.recordRead('t'+(n++), d); out.push(`${d}:${r.streak}${r.increased?'+':''}`); } return out.join(' '); }, seq);
const cases = {
 'consecutive across DST (Paris 2026-03-28..04-01)': ['2026-03-27','2026-03-28','2026-03-29','2026-03-30','2026-03-31'],
 'consecutive across autumn DST': ['2026-10-24','2026-10-25','2026-10-26'],
 'year boundary': ['2026-12-30','2026-12-31','2027-01-01'],
 'leap day': ['2028-02-28','2028-02-29','2028-03-01'],
 'gap resets': ['2026-12-01','2026-12-02','2026-12-04'],
 'same day twice': ['2026-12-01','2026-12-01','2026-12-02'],
 'clock moved backwards': ['2026-12-05','2026-12-06','2026-12-02','2026-12-07'],
};
for (const [k,v] of Object.entries(cases)) console.log(k.padEnd(48), await run(v));
console.log('errors', errs); await b.close(); })();
