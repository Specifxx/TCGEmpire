// A pretend member on the live page: every account answer is made up in the browser, nothing is sent.
const {chromium}=require('playwright');const fs=require('fs');
const host=process.env.SITE,slug=host.replace(/\W/g,'-'),B='https://'+host,R={host,errs:[]};
const KEYS=['dex_premium_v1','mtg_premium_v1','tcgprices_premium_v1','gundam_premium_v1','ygo_premium_v1','wargame_premium_v1','scent_premium_v1','cam_premium_v1','ce_premium_v1','brick_member_v1',...['lorcana','cyberpunk','fab','swu','figure','trd','rtb'].map(k=>k+'_premium_v1')];
if(host==='riftcompare.com')process.exit(0);
(async()=>{const b=await chromium.launch({channel:'chrome'});
await Promise.all([['gold',1366],['silver',390]].map(async([level,w])=>{const until=new Date(Date.now()+25*864e5).toISOString();
 const st={t:'x.y.z',premium:true,until,who:'m***@example.com',source:'subscription',level,checkedAt:Date.now()};
 const ctx=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:1.5,locale:'en-US',timezoneId:'America/New_York'});
 await ctx.addCookies([{name:'oc_auth',value:'1',url:B}]);
 await ctx.addInitScript(([ks,v])=>{for(const k of ks)localStorage.setItem(k,v);localStorage.setItem('op:member','1')},[KEYS,JSON.stringify(st)]);
 const p=await ctx.newPage();p.on('pageerror',e=>R.errs.push(level+' '+e.message.slice(0,160)));
 await p.route('**/*',r=>{const q=r.request(),u=q.url(),h={'access-control-allow-origin':'*','access-control-allow-headers':'*'};const J=j=>r.fulfill({status:200,headers:h,contentType:'application/json',body:JSON.stringify(j)});
  if(u.includes('/api/sister-')){if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});
   return J(u.includes('watches')?{ok:true,premium:true,watches:[]}:u.includes('plan')?{ok:true,level,plan:'monthly',canUpgradeGold:level==='silver',canGoSilver:level==='gold',canKeep:false,cancelling:false,canSwitchAnnual:true,trialing:false}:{ok:true,premium:true,until,who:st.who,source:'subscription',level})}
  if(u.endsWith('/api/me'))return J({user:{name:'Sam',email:'sam@example.com',avatar:null},tier:'premium',level,until,source:'subscription',billing:true});
  if(u.includes('/api/premium/subscription'))return J({subscription:{tier:level==='silver'?'premium':level,interval:'month',status:'active',periodEnd:until,cancelAtPeriodEnd:false,annualAvailable:true}});
  if(u.includes('/api/alerts/watchlist'))return J({items:[]});if(u.includes('/api/notifications'))return J({notifications:[],unreadCount:0});
  if(q.method()==='POST'||/_vercel\/|google-analytics|googletagmanager/.test(u))return r.fulfill({status:204,body:''});return r.continue()});
 await p.goto(B+'/premium?v=3',{waitUntil:'domcontentloaded',timeout:45000});await p.waitForTimeout(5000);
 R[level]=await p.evaluate(()=>({dash:!!document.querySelector('.pl-you-act'),side:document.documentElement.scrollWidth-innerWidth,text:(document.querySelector('main')||document.body).innerText.replace(/\s+/g,' ').slice(0,260)}));
 await p.screenshot({path:`out/${slug}-member-${level}.jpg`,type:'jpeg',quality:72,fullPage:true});
 const c=p.locator('.pl-you-act button',{hasText:'Change plan'});if(await c.count()){await c.click().catch(()=>{});await p.waitForTimeout(900);R[level].change=await p.locator('#plans .pl-btn').filter({hasText:/Upgrade to Gold|Move to Silver/}).count();await p.screenshot({path:`out/${slug}-member-${level}-change.jpg`,type:'jpeg',quality:72})}
})).catch(e=>R.errs.push(String(e).slice(0,200)));
fs.mkdirSync('out',{recursive:true});fs.writeFileSync(`out/${slug}-member.json`,JSON.stringify(R,null,1));await b.close()})();
