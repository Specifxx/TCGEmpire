// One small read-only Web Analytics read (21 Dec 2026): buy_click by retailer, 3 projects x 3 UTC days = 9 queries. No 429 retries.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const NAMES = ["dexcompare", "mtgcompare", "scentcompare"];
const days = ["2026-12-18", "2026-12-19", "2026-12-20"];
const h = { authorization: `Bearer ${token}` };
const projects = (await fetch(`https://api.vercel.com/v9/projects?limit=100&teamId=${team}`, { headers: h }).then((r) => r.json())).projects ?? [];
for (const name of NAMES) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log(`${name}: not found`); continue; }
  const table = new Map();
  for (const [i, d] of days.entries()) {
    const since = `${d}T00:00:00Z`, until = new Date(Date.parse(since) + 86400e3).toISOString();
    const r = await fetch(`https://api.vercel.com/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent("eventData/retailer")}&limit=100&filter=${encodeURIComponent("eventName eq 'buy_click'")}&teamId=${team}`, { headers: h });
    if (!r.ok) { console.log(`${name} ${d}: HTTP ${r.status}, stopping`); process.exit(0); }
    for (const row of (await r.json()).data ?? []) {
      const v = String(Object.entries(row).find(([k]) => !["count", "devices", "visitors"].includes(k))?.[1] ?? "?");
      if (!table.has(v)) table.set(v, [0, 0, 0]);
      table.get(v)[i] += Number(row.count) || 0;
    }
  }
  console.log(`== ${name}   18   19   20`);
  for (const [v, a] of [...table].sort((x, y) => y[1][2] - x[1][2]).slice(0, 25)) console.log(`${v.slice(0, 28).padEnd(28)}${a.map((n) => String(n).padStart(5)).join("")}`);
}
