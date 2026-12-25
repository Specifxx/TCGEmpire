// One-off speed probe (read only). Times pages and the quick view's own requests, cold and warm.
const S={dex:["https://dexcompare.io",["us","au","uk"]],mtg:["https://mtgcompare.app",["us","au","uk"]],rift:["https://riftcompare.com",[]]};
const UA={"user-agent":"CompareEmpireSpeedProbe/1.0"};
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s.length?Math.round(s[Math.min(s.length-1,Math.floor(p*s.length))]):null};
async function hit(u){const t=performance.now();const r=await fetch(u,{headers:UA});const f=performance.now()-t;const b=await r.text();return{u,s:r.status,ttfb:f,tot:performance.now()-t,kb:b.length/1024|0,c:r.headers.get("x-vercel-cache"),age:r.headers.get("age"),id:(r.headers.get("x-vercel-id")||"").split("::").slice(0,-1).join(">"),b}}
const show=(l,rs)=>{for(const c of [...new Set(rs.map(r=>r.c))]){const x=rs.filter(r=>r.c===c);console.log(`${l} ${c} n=${x.length} p50=${q(x.map(r=>r.tot),.5)} p90=${q(x.map(r=>r.tot),.9)} max=${q(x.map(r=>r.tot),1)} kb=${q(x.map(r=>r.kb),.5)} ages=${x.slice(0,4).map(r=>r.age)} ${x[0].id} st=${[...new Set(x.map(r=>r.s))]}`)}};
const sh=a=>a.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
for(const k of Object.keys(S)){const[o,regs]=S[k];console.log("=====",k);
 const lists=k==="rift"?["/","/browse","/sealed","/movers"]:regs.flatMap(r=>["/"+r,`/${r}/sealed`,`/${r}/deals`]);
 const pages=[];for(const l of lists){const r=await hit(o+l);pages.push(r);console.log(l,r.s,r.c,"age",r.age,"ttfb",r.ttfb|0,"tot",r.tot|0,r.kb+"KB",r.id)}
 const re=k==="rift"?/href="(\/card\/[^"\/?#]+)"/g:/href="(\/(?:us|au|uk)\/p\/[^"\/?#]+)"/g;
 const links=sh([...new Set(pages.flatMap(p=>[...p.b.matchAll(re)].map(m=>m[1])))]);console.log("links",links.length);
 const pick=links.slice(0,30);
 const api=pick.map(l=>k==="rift"?`/api/card/${l.split("/")[2]}/history?country=US`:"/api/quick/"+l.split("/")[1]+"/"+l.split("/")[3]);
 for(const n of [1,2]){const rs=[];for(const a of api)rs.push(await hit(o+a));show(`quick pass${n}`,rs);if(n===1)console.log(rs.map(r=>`${r.c}:${r.tot|0}`).join(" "))}
 for(const n of [1,2]){const rs=[];for(const a of pick)rs.push(await hit(o+a));show(`product pass${n}`,rs);if(n===1)console.log(rs.map(r=>`${r.c}:${r.tot|0}`).join(" "))}
}
