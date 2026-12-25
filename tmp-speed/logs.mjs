// Counts only: how real people's price requests were answered in the last 24 h.
import {execFileSync} from "child_process";
const bot=/bot|crawl|spider|probe|globalping|curl|node|python|headless|monitor|facebookexternal|GPT|Claude|Perplex/i;
for(const[p,q]of[["dexcompare","requestPath:/api/quick*"],["mtgcompare","requestPath:/api/quick*"],["riftcompare","requestPath:/api/card*"],["dexcompare","requestPath:/us*"],["riftcompare","requestPath:/browse*"]]){
 let o="";try{o=execFileSync("vercel",["logs","requests","-p",p,"-q",q,"--since","24h","-n","10000","--json","--records-only","--fields","timestamp,requestPath,cacheResult,edgeNetworkRegion,clientIpCountry,clientUserAgent,httpStatus,wafAction","--scope",process.env.S,"--token",process.env.T],{maxBuffer:1e9,stdio:["ignore","pipe","ignore"]}).toString()}catch(e){console.log(p,q,"failed");continue}
 const r=o.trim().split("\n").filter(Boolean).map(x=>JSON.parse(x)).filter(x=>!bot.test(x.clientUserAgent||"")&&!/challenge|deny/.test(x.wafAction||""));
 const c=(f,l=r)=>{const m={};for(const x of l)m[f(x)]=(m[f(x)]||0)+1;return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>`${k}:${v}`).join(" ")};
 console.log("##",p,q,"n",r.length,"from",r.at(-1)?.timestamp);console.log("  cache",c(x=>x.cacheResult));console.log("  edge",c(x=>x.edgeNetworkRegion));console.log("  status",c(x=>x.httpStatus));
 for(const g of [["iad1/cle1/us",x=>/iad|cle|sfo|pdx/.test(x.edgeNetworkRegion)],["elsewhere",x=>!/iad|cle|sfo|pdx/.test(x.edgeNetworkRegion)]])console.log("  ",g[0],c(x=>x.cacheResult,r.filter(g[1])));
}
