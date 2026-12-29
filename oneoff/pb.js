const {webkit}=require('playwright');const fs=require('fs');const S=process.env.SITE,n=S.replace(/\W/g,'-');fs.mkdirSync('out',{recursive:true});
(async()=>{const b=await webkit.launch();const R={site:S};
for(const w of [375,393]){const c=await b.newContext({viewport:{width:w,height:740},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'});
 const p=await c.newPage();const r=R[w]={};
 try{
 await p.addInitScript(()=>{window.__b=[];window.__h=[];const g=()=>[...document.querySelectorAll('header a,header button,header summary,header select')].filter(x=>x.getClientRects().length&&x.getBoundingClientRect().y<70).map(x=>(x.getAttribute('aria-label')||x.innerText||x.tagName).trim().slice(0,12)+'@'+Math.round(x.getBoundingClientRect().x)).join('|');const f=()=>{const e=[...document.querySelectorAll('.pl-menu-btn')].find(e=>e.getClientRects().length);const q=e?e.getBoundingClientRect():null;const k=q?[q.x,q.y,q.width,q.height].map(Math.round).join():'none';const l=window.__b;if(!l.length||l[l.length-1][1]!==k)l.push([Math.round(performance.now()),k]);if(e){const z=g();if(!window.__h.length||window.__h[window.__h.length-1][1]!==z)window.__h.push([Math.round(performance.now()),z])}if(performance.now()<9000)requestAnimationFrame(f)};requestAnimationFrame(f)});
 await p.goto('https://'+S+'/',{waitUntil:'load',timeout:30000});await p.waitForTimeout(6000);
 r.moves=await p.evaluate(()=>window.__b);r.log=await p.evaluate(()=>window.__h);
 const vis=()=>p.evaluate(()=>{const e=[...document.querySelectorAll('.pl-menu-btn')].find(e=>e.getClientRects().length);if(!e)return null;const q=e.getBoundingClientRect();const m=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);const sib=[...e.closest('header').querySelectorAll('a,button')].filter(x=>x!==e&&x.getClientRects().length&&!x.closest('.pl-menu-panel')).map(x=>[(x.innerText||x.getAttribute('aria-label')||'').slice(0,14),x.getBoundingClientRect()]).filter(([,z])=>z.x<q.right&&z.right>q.x&&z.y<q.bottom&&z.bottom>q.y).map(x=>x[0]);const st=getComputedStyle(e);return{x:q.x,y:q.y,w:q.width,h:q.height,hit:e.contains(m),overlaps:sib,wrapsText:e.scrollWidth>e.clientWidth,anim:st.animationName,exp:e.getAttribute('aria-expanded')}});
 const panel=()=>p.evaluate(()=>{const bt=[...document.querySelectorAll('.pl-menu-btn')].find(e=>e.getClientRects().length);const e=[...document.querySelectorAll('.pl-menu-panel,.hp-panel'),bt&&document.getElementById(bt.getAttribute('aria-controls'))].find(e=>e&&!e.hidden&&e.getClientRects().length);if(!e)return null;const q=e.getBoundingClientRect();const h=document.querySelector('header').getBoundingClientRect();const top=document.elementFromPoint(innerWidth/2,Math.min(q.y+60,innerHeight-5));const bot=document.elementFromPoint(innerWidth/2,Math.min(q.bottom,innerHeight)-20);return{x:q.x,y:q.y,w:q.width,b:q.bottom,vh:innerHeight,sh:e.scrollHeight,ch:e.clientHeight,hb:h.bottom,topHit:e.contains(top),botHit:e.contains(bot)?true:(bot&&bot.className+'').slice(0,60)}});
 r.btn=await vis();r.side=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 await p.screenshot({path:`out/${n}-${w}-1.jpg`,type:'jpeg',quality:70});
 if(r.btn){const tap=()=>p.touchscreen.tap(r.btn.x+r.btn.w/2,r.btn.y+r.btn.h/2);
  await tap();await p.waitForTimeout(60);r.p60=await panel();await p.waitForTimeout(700);r.open=await panel();await p.screenshot({path:`out/${n}-${w}-2.jpg`,type:'jpeg',quality:70});
  await p.evaluate(()=>{const e=[...document.querySelectorAll('.pl-menu-panel')].find(e=>!e.hidden);if(e)e.scrollTop=9999});await p.waitForTimeout(200);await p.screenshot({path:`out/${n}-${w}-3.jpg`,type:'jpeg',quality:70});r.after=await panel();
  await tap();await p.waitForTimeout(400);r.closed=!(await panel());
  await tap();await p.waitForTimeout(300);r.reopen=!!(await panel());
  if(r.reopen){await p.evaluate(()=>scrollBy(0,3));await p.waitForTimeout(400);r.shutBy3px=!(await panel())}
  await p.evaluate(()=>scrollTo(0,900));await p.waitForTimeout(700);r.btnScrolled=await vis();if(r.btnScrolled){await p.touchscreen.tap(r.btnScrolled.x+20,r.btnScrolled.y+r.btnScrolled.h/2);await p.waitForTimeout(500);r.openScrolled=await panel();await p.screenshot({path:`out/${n}-${w}-4.jpg`,type:'jpeg',quality:70})}
 }
 await p.goto('https://'+S+'/',{waitUntil:'load',timeout:30000});await p.waitForTimeout(1500);
 const bur=await p.evaluateHandle(()=>[...document.querySelectorAll('header button, header summary, header a')].filter(e=>e.getClientRects().length&&/menu|browse/i.test((e.getAttribute('aria-label')||'')+' '+(e.innerText||''))&&!e.closest('.pl-menu')).pop());
 if(bur.asElement()){await bur.asElement().tap();await p.waitForTimeout(700);
  const row=()=>p.evaluate(()=>{const d=[...document.querySelectorAll('details[data-premium-mobile]')].find(e=>e.getClientRects().length);if(!d)return null;const q=d.querySelector('summary').getBoundingClientRect();return{open:d.open,y:q.y,h:q.height}});
  r.row=await row();await p.screenshot({path:`out/${n}-${w}-5.jpg`,type:'jpeg',quality:70});
  if(r.row){const s=p.locator('details[data-premium-mobile] > summary').locator('visible=true').first();await s.scrollIntoViewIfNeeded();r.rowPre=await row();await s.tap();await p.waitForTimeout(400);r.rowTapped=await row();await p.screenshot({path:`out/${n}-${w}-6.jpg`,type:'jpeg',quality:70});await s.tap();await p.waitForTimeout(400);r.rowAgain=await row()}}
 else r.row='no burger';
 }catch(e){r.err=String(e).slice(0,200)}
 await c.close()}
fs.writeFileSync(`out/${n}.json`,JSON.stringify(R));await b.close()})()
// 29 Dec last check
