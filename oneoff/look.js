const {chromium,devices}=require('playwright');const fs=require('fs');
const S=process.env.SITE;const host=S.split('/')[0];const slug=host.replace(/\W/g,'-');fs.mkdirSync('out',{recursive:true});
const R={host,issues:[]};
const quiet=async c=>{await c.route('**/*',r=>{const q=r.request(),u=q.url();if(/_vercel\/|google-analytics|googletagmanager|\/api\/(track|click|event|view|beacon|visit)/.test(u)||(q.method()==='POST'))return r.fulfill({status:204,body:''});return r.continue()})};
(async()=>{const b=await chromium.launch({channel:'chrome'});
for(const [n,o] of [['pc',{viewport:{width:1366,height:900},deviceScaleFactor:1.5,locale:'en-US',timezoneId:'America/New_York'}],['ph',{...devices['Pixel 7'],locale:'en-US',timezoneId:'America/New_York'}]]){
 const c=await b.newContext(o);await quiet(c);const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
 const shot=(k,full)=>p.screenshot({path:`out/${slug}-${n}-${k}.jpg`,type:'jpeg',quality:72,fullPage:!!full}).catch(()=>{});
 const go=async u=>{const r=await p.goto(u,{waitUntil:'domcontentloaded',timeout:45000}).catch(e=>null);await p.waitForTimeout(2500);return r?r.status():0};
 const st=await go(`https://${host}/`);R[n+'_home']=st;
 // menu
 let ok=false;let btn=p.locator('.pl-menu button:visible').first();
 if(await btn.count()){await (n==='ph'?btn.tap({timeout:4000}):btn.click({timeout:4000})).catch(()=>{});await p.waitForTimeout(600);ok=await p.locator('.pl-menu-panel:visible, .pl-menu-grid:visible').count()>0;await shot('menu');await p.keyboard.press('Escape');}
 R[n+'_header_menu']=ok;
 if(n==='ph'){const h=p.locator('header button[aria-label*="menu" i]:visible, header button[aria-label*="navigation" i]:visible, header summary:visible').last();
  if(await h.count()){await h.click({timeout:4000}).catch(()=>{});await p.waitForTimeout(700);const row=p.locator('button:visible, summary:visible').filter({hasText:/^\s*Premium/}).last();if(await row.count()){await row.scrollIntoViewIfNeeded().catch(()=>{});await row.click({timeout:4000}).catch(()=>{});await p.waitForTimeout(600)}R.ph_drawer_items=await p.locator('.pl-mlist a:visible').count();await shot('drawer');}else R.ph_drawer_items='no burger'}
 const links=[...new Set(await p.evaluate(()=>[...document.querySelectorAll('.pl a[href]')].map(a=>a.href)))];
 if(n==='pc')R.links=links;
 const s2=await go(`https://${host}/premium`);R[n+'_premium']=s2;R[n+'_h1']=(await p.locator('h1').first().textContent().catch(()=>''))?.trim().slice(0,90);
 R[n+'_tiers']=await p.evaluate(()=>['Bronze','Silver','Gold','Diamond'].filter(t=>document.body.innerText.includes(t)).join(','));
 R[n+'_prices']=await p.evaluate(()=>[...new Set(document.body.innerText.match(/(US)?\$\s?\d+(\.\d\d)?/g)||[])].slice(0,14).join(' '));
 R[n+'_burger_right']=await p.evaluate(()=>Math.max(0,...[...document.querySelectorAll('header button,header a')].filter(e=>e.offsetWidth&&e.getBoundingClientRect().top<70).map(e=>Math.round(e.getBoundingClientRect().right)))-innerWidth);
 R[n+'_sideways']=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 await shot('premium');await shot('premium-full',true);
 if(n==='pc'){R.status={};for(const u of links.slice(0,30)){const r=await c.request.get(u,{timeout:40000}).catch(()=>null);R.status[u.replace(`https://${host}`,'')]=r?r.status():0}}
 const tool=(R.links||[]).find(u=>/premium\/(movers|momentum|floor|price-gaps)/.test(u))||(R.links||[]).find(u=>/\/premium\/[a-z]/.test(u));
 if(tool){R.tool=tool;const tools=(R.links||[]).filter(u=>/\/premium\/[a-z]/.test(u));await go(tool+'?v=2');await p.waitForTimeout(1500);R[n+'_toolrows']=await p.evaluate(()=>document.querySelectorAll('.pl li, .pl tr, .pl [class*=row]').length);R[n+'_toolside']=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);await shot('tool');
  if(n==='pc'){R.toolText={};for(const t of tools){await p.goto(t+'?v=2',{waitUntil:'domcontentloaded',timeout:45000}).catch(()=>{});await p.waitForTimeout(1800);R.toolText[t.split('/').pop()]=await p.evaluate(()=>{const m=document.querySelector('main')||document.body;return m.innerText.replace(/\s+/g,' ').slice(0,420)})}}}
 for(const m of ['US'])if(n==='pc'){const r=await c.request.get(`https://${host}/api/gold/${m}`).catch(()=>null);R.gold=r?r.status()+' '+(await r.text()).slice(0,120):0}
 R[n+'_errs']=[...new Set(errs)].slice(0,4);await c.close()}
await b.close();fs.writeFileSync(`out/${slug}.json`,JSON.stringify(R,null,1));})()
