const S={"dexcompare.io":["/","/all-pages.xml"],"tcgprices.app":["/","/sitemap.xml"],"opcompare.app":["/","/sitemap.xml"],"ygocompare.com":["/","/sitemap.xml"],"gundamcompare.com":["/","/sitemap.xml"],"mtgcompare.app":["/","/sitemap.xml"],"riftcompare.com":["/","/sitemaps/cards"],"lorcanacompare.com":["/","/sitemap.xml"],"wargamecompare.com":["/","/sitemap.xml"]};
const g=async u=>{const r=await fetch(u,{headers:{"user-agent":"Mozilla/5.0 (X11; Linux x86_64) Chrome/130"}});return [r.status,await r.text()]};
await Promise.all(Object.entries(S).map(async([h,[,sm]])=>{const out=["== "+h];try{
const [st,x]=await g("https://"+h+sm);let l=[...x.matchAll(/<loc>([^<]+)/g)].map(m=>m[1]).filter(u=>!/\.xml$/.test(u));out.push(`${sm} ${st} ${l.length}`);
const pick=["https://"+h+"/",...Array.from({length:10},(_,i)=>l[Math.floor(i*l.length/10)]).filter(Boolean)];
const home=(await g(pick[0]))[1];const links=[...new Set([...home.matchAll(/href="(\/(?:card|sealed|product|us|sets)\/[^"#?]+)"/g)].map(m=>"https://"+h+m[1]))].slice(0,5);
for(const u of [...pick,...links]){const [s,t]=await g(u);const head=t.slice(0,t.indexOf("</head>"));const k=[...head.matchAll(/.{0,50}noindex.{0,20}/gi)].map(m=>m[0]);out.push(`${s} ${u.replace("https://"+h,"")} ${k.length?JSON.stringify(k):"clean"}`)}
}catch(e){out.push(String(e))}console.log(out.join("\n"))}));
