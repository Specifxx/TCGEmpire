// Follow-up small read (22 Dec 2026): Dex all buy_clicks by placement, 21 vs 22 Dec same window, bubble opens; plus a live /api/ebay
// check (no analytics). 3 analytics queries, no retries.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const h = { authorization: `Bearer ${token}` };
const projects = (await fetch(`https://api.vercel.com/v9/projects?limit=100&teamId=${team}`, { headers: h }).then((r) => r.json())).projects ?? [];
const pid = (n) => projects.find((x) => x.name === n)?.id;
async function q(name, since, until, by, filter) {
  const r = await fetch(`https://api.vercel.com/v1/query/web-analytics/events/aggregate?projectId=${pid(name)}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent(by)}&limit=60&filter=${encodeURIComponent(filter)}&teamId=${team}`, { headers: h });
  if (!r.ok) { console.log(`HTTP ${r.status} ${(await r.text()).slice(0, 140)}; stopping`); process.exit(0); }
  return ((await r.json()).data ?? []).map((row) => [String(Object.entries(row).find(([k]) => !["count", "devices", "visitors"].includes(k))?.[1]), Number(row.count) || 0]).sort((a, b) => b[1] - a[1]);
}
const show = (label, rows) => { console.log(`-- ${label}: total ${rows.reduce((s, r) => s + r[1], 0)}`); for (const [k, n] of rows.slice(0, 24)) console.log(`   ${String(k).slice(0, 40).padEnd(40)}${String(n).padStart(5)}`); };
const now = new Date().toISOString().slice(0, 16) + ":00Z", cut = now.slice(11);
console.log(`now ${now}`);
for (const d of ["2026-12-21", "2026-12-22"]) show(`dex ALL buy_click by placement ${d} 00:00-${cut}`, await q("dexcompare", `${d}T00:00:00Z`, `${d}T${cut}`, "eventData/placement", "eventName eq 'buy_click'"));
show("dex bubble events by k, 21 Dec 11:10Z-now", await q("dexcompare", "2026-12-21T11:10:00Z", now, "eventData/k", "eventName eq 'bubble'"));
const home = await fetch("https://dexcompare.io/us").then((r) => r.text());
const slugs = [...new Set([...home.matchAll(/\/us\/p\/([a-z0-9-]+)/g)].map((m) => m[1]))].slice(0, 6);
console.log(`== live /api/ebay, ${slugs.length} products`);
for (const s of slugs) {
  const r = await fetch(`https://dexcompare.io/api/ebay/us?c=item:${s}`);
  const j = await r.json().catch(() => ({}));
  console.log(`${s.padEnd(50)} ${r.status} items=${(j.items ?? j.listings ?? []).length} fetchedAt=${j.fetchedAt ?? "-"} reason=${j.reason ?? ""}`);
}
