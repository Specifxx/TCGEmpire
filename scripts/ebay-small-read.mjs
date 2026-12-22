// ONE small read-only Web Analytics read (22 Dec 2026): the deals bubble's eBay half, first day. 12 queries, no retries: the first
// refusal stops the run.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const h = { authorization: `Bearer ${token}` };
const projects = (await fetch(`https://api.vercel.com/v9/projects?limit=100&teamId=${team}`, { headers: h }).then((r) => r.json())).projects ?? [];
const pid = (n) => projects.find((x) => x.name === n)?.id;
const EBAY = "eventName eq 'buy_click' and (contains(eventData/retailer,'bay') or contains(eventData/retailer,'Bay'))";
async function q(name, kind, since, until, by, filter) {
  const r = await fetch(`https://api.vercel.com/v1/query/web-analytics/${kind}/aggregate?projectId=${pid(name)}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent(by)}&limit=60&filter=${encodeURIComponent(filter)}&teamId=${team}`, { headers: h });
  if (!r.ok) { console.log(`HTTP ${r.status} ${(await r.text()).slice(0, 140)}; stopping`); process.exit(0); }
  return ((await r.json()).data ?? []).map((row) => [String(Object.entries(row).find(([k]) => !["count", "devices", "visitors"].includes(k))?.[1]), Number(row.count) || 0]).sort((a, b) => b[1] - a[1]);
}
const show = (label, rows) => { console.log(`-- ${label}: total ${rows.reduce((s, r) => s + r[1], 0)}`); for (const [k, n] of rows.slice(0, 10)) console.log(`   ${String(k).slice(0, 40).padEnd(40)}${String(n).padStart(5)}`); };
const now = new Date().toISOString().slice(0, 16) + ":00Z", cut = now.slice(11);
console.log(`now ${now}`);
// 1) Bubble clicks by store, since the split went live (21 Dec 11:10Z) to now: dex, mtg, rift.
for (const n of ["dexcompare", "mtgcompare", "riftcompare"]) show(`${n} bubble events k=click by v, 21 Dec 11:10Z-now`, await q(n, "events", "2026-12-21T11:10:00Z", now, "eventData/v", "eventName eq 'bubble' and eventData/k eq 'click'"));
for (const n of ["dexcompare", "mtgcompare", "riftcompare"]) show(`${n} bubble events k=shown by v, 21 Dec 11:10Z-now`, await q(n, "events", "2026-12-21T11:10:00Z", now, "eventData/v", "eventName eq 'bubble' and eventData/k eq 'shown'"));
// 2) Dex + MTG eBay buy_click by placement, 22 Dec 00:00-now.
for (const n of ["dexcompare", "mtgcompare"]) show(`${n} eBay buy_click by placement 22 Dec 00:00-${cut}`, await q(n, "events", "2026-12-22T00:00:00Z", now, "eventData/placement", EBAY));
// 3) Dex eBay total in the same window on 9, 10, 21 Dec.
for (const d of ["2026-12-09", "2026-12-10", "2026-12-21"]) show(`dexcompare eBay buy_click ${d} 00:00-${cut}`, await q("dexcompare", "events", `${d}T00:00:00Z`, `${d}T${cut}`, "eventData/placement", EBAY));
