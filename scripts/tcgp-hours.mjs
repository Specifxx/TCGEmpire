// Read-only: TCGplayer buy_click in the same UTC hour window (00:00 to NOW's hour) on several days, per card site. Like-for-like.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, teamId, tries = 5) {
  const r = await fetch(`https://api.vercel.com${path}&teamId=${teamId}`, { headers: { authorization: `Bearer ${token}` } });
  if ((r.status === 429 || r.status >= 500) && tries > 0) { await sleep(r.status === 429 ? 20000 : 4000); return get(path, teamId, tries - 1); }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
const now = new Date(); const hrs = now.getUTCHours();
const day0 = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
const back = [0, 1, 2, 7, 8, 9, 13, 14];
const teams = [team];
try { const t = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json()); for (const x of t.teams ?? []) if (!teams.includes(x.id)) teams.push(x.id); } catch {}
const projects = [];
for (const id of teams) { try { for (const p of (await get("/v9/projects?limit=100", id)).projects ?? []) projects.push({ ...p, teamId: id }); } catch {} }
console.log("projects:", projects.map((p) => p.name).join(" "));
console.log(`window 00:00-${String(hrs).padStart(2, "0")}:00 UTC; days back ${back.join(",")}`);
const tot = Array(back.length).fill(0);
for (const p of projects.filter((x) => /^(dexcompare|riftcompare|tcg-empire|mtgcompare|tcgprices|tcgcompare|opcompare|op-compare|op_compare)/.test(x.name))) {
  const row = [];
  for (const [i, b] of back.entries()) {
    const since = new Date(day0 - b * 86400e3).toISOString(), until = new Date(day0 - b * 86400e3 + hrs * 3600e3).toISOString();
    const j = await get(`/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent("eventData/retailer")}&limit=100&filter=${encodeURIComponent("eventName eq 'buy_click'")}`, p.teamId).catch((e) => { console.log("ERR", e.message); return { data: [] }; });
    let n = 0; for (const r of j.data ?? []) { const v = String(Object.entries(r).find(([k]) => !["count", "devices", "visitors"].includes(k))?.[1] ?? ""); if (/tcgplayer/i.test(v)) n += Number(r.count) || 0; }
    row.push(n); tot[i] += n; await sleep(100);
  }
  console.log(`${p.name.padEnd(16)}${row.map((n) => String(n).padStart(6)).join("")}`);
}
console.log(`${"TOTAL".padEnd(16)}${tot.map((n) => String(n).padStart(6)).join("")}`);
console.log(`days: ${back.map((b) => new Date(day0 - b * 86400e3).toISOString().slice(5, 10)).join(" ")}`);
