import { chromium } from "playwright";
const b=await chromium.launch();setTimeout(()=>{console.log("STOPPED at 100 s");process.exit(0)},100000);
const L=[["dex","https://dexcompare.io/us/sealed",'main a[href*="/us/p/"]'],["dex","https://dexcompare.io/us",'main a[href*="/us/p/"]'],["mtg","https://mtgcompare.app/us/sealed",'main a[href*="/us/p/"]'],["rift","https://riftcompare.com/browse",'main a[href^="/card/"]'],["rift","https://riftcompare.com/sealed",'main a[href^="/sealed/"]']];
const[,,VPX,IX]=process.argv;const vp=VPX;for(const[k,u,sel]of [L[+IX]]){
 const ctx=await b.newContext(vp==="phone"?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}});
 await ctx.route(/_vercel\/(insights|speed-insights)\/(view|event|vitals)|google-analytics\.com|\/api\/(track|beacon|click|view|demand)/,r=>r.abort());
 const p=await ctx.newPage();
 await p.addInitScript(()=>{window.__l=[];window.__lcp=0;new PerformanceObserver(l=>{for(const e of l.getEntries())__lcp=e.startTime}).observe({type:"largest-contentful-paint",buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())__l.push([e.startTime|0,e.duration|0])}).observe({type:"longtask",buffered:true})});
 const c=await ctx.newCDPSession(p);if(vp==="phone")await c.send("Emulation.setCPUThrottlingRate",{rate:4});
 try{await p.goto(u,{waitUntil:"load",timeout:60000});await p.waitForTimeout(3500);
 const n=await p.evaluate(()=>{const n=performance.getEntriesByType("navigation")[0];const r=performance.getEntriesByType("resource");return{ttfb:n.responseStart|0,load:n.loadEventEnd|0,html:n.decodedBodySize/1024|0,dom:document.querySelectorAll("*").length,js:r.filter(x=>x.initiatorType=="script").reduce((a,x)=>a+x.decodedBodySize,0)/1024|0,reqs:r.length,lcp:__lcp|0,tbt:__l.reduce((a,x)=>a+Math.max(0,x[1]-50),0)}});
 console.log(vp,k,u.replace(/https:..[^/]+/,""),JSON.stringify(n));
 const els=p.locator(sel);const N=await els.count();const out=[];
 for(let i=0;i<5;i++){const el=els.nth(Math.floor((i+.5)*N/5));try{await el.scrollIntoViewIfNeeded({timeout:4000});await p.waitForTimeout(400);
  const reqs=[];const on=r=>{const t=r.request().timing();if(/\/api\/|_rsc/.test(r.url()))reqs.push(new URL(r.url()).pathname.slice(0,44)+" "+r.headers()["x-vercel-cache"]+" "+(t.responseStart|0))};p.on("response",on);
  await p.evaluate(()=>{window.__l=[];window.__t0=0;window.__d=0;addEventListener("click",()=>{if(!window.__t0)window.__t0=performance.now()},{capture:true,once:true});
   const f=()=>{const t=performance.now();const d=[...document.querySelectorAll('dialog[open],[role=dialog]')].find(x=>x.getBoundingClientRect().height>0);if(__t0&&d&&!__d)__d=t-__t0;if(__t0&&d&&d.querySelectorAll('a[target=_blank],a[rel*=sponsored]').length>=2){window.__r=t-__t0;return}if(!window.__stop)requestAnimationFrame(f)};window.__r=0;window.__stop=0;requestAnimationFrame(f)});
  const u0=p.url();await el.click({timeout:5000});await p.waitForFunction(()=>window.__r>0,null,{timeout:9000}).catch(()=>{});
  out.push(await p.evaluate(()=>`dialog ${window.__d|0} rows ${window.__r|0} block ${(window.__l||[]).reduce((a,x)=>a+x[1],0)}`)+` {${reqs.join("; ")}}`+(p.url()!==u0?" url→"+new URL(p.url()).pathname:""));
  p.off("response",on);await p.evaluate(()=>{window.__stop=1});await p.keyboard.press("Escape");await p.waitForTimeout(600);if(!p.url().startsWith(u0)){await p.goto(u,{waitUntil:"load"});await p.waitForTimeout(1500)}
 }catch(e){out.push("ERR "+String(e).slice(0,90))}}
 out.forEach(x=>console.log("   tap",x));
 }catch(e){console.log(vp,k,"ERR",String(e).slice(0,200))}
 await ctx.close()}
await b.close();
