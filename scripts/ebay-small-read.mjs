// Follow-up small read (22 Dec 2026): Dex and MTG buy_clicks and Dex visits per hour, 21 Dec 00:00 to now. 3 queries, no retries.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const h = { authorization: `Bearer ${token}` };
const projects = (await fetch(`https://api.vercel.com/v9/projects?limit=100&teamId=${team}`, { headers: h }).then((r) => r.json())).projects ?? [];
const pid = (n) => projects.find((x) => x.name === n)?.id;
const now = new Date().toISOString().slice(0, 13) + ":00:00Z";
async function q(name, kind, filter) {
  const f = filter ? `&filter=${encodeURIComponent(filter)}` : "";
  const r = await fetch(`https://api.vercel.com/v1/query/web-analytics/${kind}/aggregate?projectId=${pid(name)}&environment=production&since=2026-12-21T00:00:00Z&until=${now}&by=hour&limit=100${f}&teamId=${team}`, { headers: h });
  const t = await r.text();
  if (!r.ok) { console.log(`HTTP ${r.status} ${t.slice(0, 200)}; stopping`); process.exit(0); }
  return JSON.parse(t).data ?? [];
}
const out = {};
for (const [label, name, kind, filter] of [["dex buy", "dexcompare", "events", "eventName eq 'buy_click'"], ["dex visits", "dexcompare", "visits", ""], ["mtg buy", "mtgcompare", "events", "eventName eq 'buy_click'"]]) {
  for (const row of await q(name, kind, filter)) {
    const k = String(row.hour ?? row.key ?? row.timestamp ?? Object.values(row)[0]).slice(0, 13);
    (out[k] ??= {})[label] = row.count ?? row.visitors ?? row.total;
    if (!out._sample) out._sample = JSON.stringify(row);
  }
}
console.log("sample row", out._sample); delete out._sample;
console.log("hour (UTC)       dexbuy dexvisits mtgbuy");
for (const k of Object.keys(out).sort()) console.log(`${k}  ${String(out[k]["dex buy"] ?? "-").padStart(6)} ${String(out[k]["dex visits"] ?? "-").padStart(9)} ${String(out[k]["mtg buy"] ?? "-").padStart(6)}`);
