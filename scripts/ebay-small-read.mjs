// Small read-only Web Analytics read (21 Dec 2026): Dex + MTG visitors per day and all buy_clicks by placement on 8 vs 20 Dec. ~8 queries, no retries.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const h = { authorization: `Bearer ${token}` };
const projects = (await fetch(`https://api.vercel.com/v9/projects?limit=100&teamId=${team}`, { headers: h }).then((r) => r.json())).projects ?? [];
async function q(path) {
  const r = await fetch(`https://api.vercel.com${path}&teamId=${team}`, { headers: h });
  if (!r.ok) { console.log(`HTTP ${r.status} ${(await r.text()).slice(0, 160)}; stopping`); process.exit(0); }
  return r.json();
}
for (const name of ["dexcompare", "mtgcompare"]) {
  const p = projects.find((x) => x.name === name);
  const v = await q(`/v1/query/web-analytics/visits/aggregate?projectId=${p.id}&environment=production&since=2026-12-05T00:00:00Z&until=2026-12-21T00:00:00Z&by=day&limit=100`);
  console.log(`== ${name} visits by day`);
  for (const r of v.data ?? []) console.log(JSON.stringify(r));
  for (const d of ["2026-12-08", "2026-12-20"]) {
    const since = `${d}T00:00:00Z`, until = new Date(Date.parse(since) + 86400e3).toISOString();
    const j = await q(`/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent("eventData/placement")}&limit=60&filter=${encodeURIComponent("eventName eq 'buy_click'")}`);
    const rows = (j.data ?? []).map((r) => [String(Object.entries(r).find(([k]) => !["count", "devices", "visitors"].includes(k))?.[1]), Number(r.count)]).sort((a, b) => b[1] - a[1]);
    console.log(`-- ${name} buy_click by placement ${d}: total ${rows.reduce((s, r) => s + r[1], 0)}`);
    for (const [k, n] of rows.slice(0, 22)) console.log(`${String(k).slice(0, 34).padEnd(34)}${String(n).padStart(5)}`);
  }
}
