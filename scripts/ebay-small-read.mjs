// Small read-only Web Analytics read (21 Dec 2026): eBay buy_clicks in the SAME UTC window (00:00 to the run's hour) on 9, 10, 14, 20
// and 21 Dec, 6 projects x 5 days = 30 queries. No 429 retries: the first refusal stops the run.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const NAMES = ["dexcompare", "mtgcompare", "riftcompare", "opcompare", "tcgcompare", "scentcompare"];
const days = ["2026-12-09", "2026-12-10", "2026-12-14", "2026-12-20", "2026-12-21"];
const h = { authorization: `Bearer ${token}` };
const now = new Date(), cut = now.getUTCHours() * 3600e3 + now.getUTCMinutes() * 60e3;
console.log(`window 00:00 to ${now.toISOString().slice(11, 16)} UTC each day`);
const projects = (await fetch(`https://api.vercel.com/v9/projects?limit=100&teamId=${team}`, { headers: h }).then((r) => r.json())).projects ?? [];
const filter = encodeURIComponent("eventName eq 'buy_click' and (contains(eventData/retailer,'bay') or contains(eventData/retailer,'Bay'))");
for (const name of NAMES) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log(`${name}: not found`); continue; }
  const table = new Map(), tot = Array(days.length).fill(0);
  for (const [i, d] of days.entries()) {
    const since = `${d}T00:00:00Z`, until = new Date(Date.parse(since) + cut).toISOString();
    const r = await fetch(`https://api.vercel.com/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent("eventData/placement")}&limit=100&filter=${filter}&teamId=${team}`, { headers: h });
    if (!r.ok) { console.log(`${name} ${d}: HTTP ${r.status} ${(await r.text()).slice(0, 120)}, stopping`); process.exit(0); }
    for (const row of (await r.json()).data ?? []) {
      const v = String(Object.entries(row).find(([k]) => !["count", "devices", "visitors"].includes(k))?.[1] ?? "?");
      if (!table.has(v)) table.set(v, Array(days.length).fill(0));
      table.get(v)[i] += Number(row.count) || 0; tot[i] += Number(row.count) || 0;
    }
  }
  console.log(`== ${name} eBay same window  ${days.map((d) => d.slice(8)).map((s) => s.padStart(5)).join("")}`);
  console.log(`${"TOTAL".padEnd(28)}${tot.map((n) => String(n).padStart(5)).join("")}`);
  for (const [v, a] of [...table].sort((x, y) => y[1].reduce((s, n) => s + n, 0) - x[1].reduce((s, n) => s + n, 0)).slice(0, 10)) console.log(`${v.slice(0, 28).padEnd(28)}${a.map((n) => String(n).padStart(5)).join("")}`);
}
