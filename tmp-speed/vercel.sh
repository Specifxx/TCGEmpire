m(){ echo "--- $*"; vercel metrics "$@" --since 1d --scope "$S" --token "$T" 2>&1 | head -${N:-40}; }
vercel metrics --help 2>&1 | head -60
vercel metrics schema --scope "$S" --token "$T" 2>&1 | grep -iE "function|speed|cdn|vital|cold|start" | head -80
curl -s -H "Authorization: Bearer $T" "https://api.vercel.com/v9/projects?teamId=$S&limit=100" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const p of JSON.parse(s).projects)if(/dex|mtg|rift|tcgempire/i.test(p.name))console.log(p.name,JSON.stringify({r:p.serverlessFunctionRegion,res:p.resourceConfig,def:p.defaultResourceConfig,node:p.nodeVersion,si:p.speedInsights}))})'
