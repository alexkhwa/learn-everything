// Cards tilt slightly towards the mouse, settle back when it leaves, and stay still with reduced motion.
const pw = require('playwright'); const chromium = pw[process.env.BROWSER || 'chromium']; const U='http://localhost:8000/'; const S=process.argv[2]||require('os').tmpdir();
(async()=>{ const b=await chromium.launch(); const errs=[];
  for (const reduced of [false,true]) {
    const ctx=await b.newContext({viewport:{width:1300,height:900}, reducedMotion: reduced?'reduce':'no-preference'}); await ctx.addInitScript(()=>{ sessionStorage.setItem('le:launched','1'); localStorage.setItem('le:source-url','http://127.0.0.1:8001/'); });
    const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message)); await p.goto(U); await p.waitForTimeout(3500);
    const tf=(sel)=>p.$eval(sel,e=>({t:getComputedStyle(e).transform, tx:e.style.getPropertyValue('--tx'), ty:e.style.getPropertyValue('--ty')}));
    const test=async(sel,label)=>{ const el=await p.$(sel); const r=await el.boundingBox();
      await p.mouse.move(r.x+r.width*0.9, r.y+Math.min(r.height*0.15,60)); await p.waitForTimeout(250); const hi=await tf(sel);
      await p.mouse.move(r.x+r.width*0.1, r.y+Math.min(r.height*0.15,60)); await p.waitForTimeout(250); const lo=await tf(sel);
      await p.mouse.move(5,5); await p.waitForTimeout(800); const out=await tf(sel);
      console.log((reduced?'reduced-motion ':'normal         ')+label.padEnd(18),'right-top:',hi.tx||'-',hi.ty||'-','| left-top:',lo.tx||'-',lo.ty||'-','| after leaving:',out.tx||'-',out.ty||'-','| transform:',out.t); };
    await test('.home-card.featured','Daily Read card'); await test('.home-cards .home-card:first-child','World Today card'); await test('.carousel .bite:not([data-clone])','first bite');
    // the faded edge cards keep their shrink (scale) as well as the tilt
    console.log('  edge card scale property:', await p.$$eval('.carousel .bite:not([data-clone])',els=>els.slice(0,4).map(e=>e.style.scale||'1')));
    if(!reduced){ const el=await p.$('.home-card.featured'); const r=await el.boundingBox(); await p.mouse.move(r.x+r.width*0.85,r.y+r.height*0.2); await p.waitForTimeout(300); await p.screenshot({path:S+'/tilt.png',clip:{x:230,y:250,width:1070,height:330}}); }
    await ctx.close(); }
  console.log('errors',errs); await b.close(); })();
