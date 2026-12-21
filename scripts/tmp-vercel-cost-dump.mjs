// One-off (21 Dec 2026): per-day x project x service EffectiveCost, 10-20 Dec. Deleted after the read.
const token = process.env.VERCEL_API_TOKEN, teamId = process.env.VERCEL_TEAM_ID;
const q = new URLSearchParams({ teamId, from: "2026-12-10T00:00:00Z", to: "2026-12-22T00:00:00Z" });
const res = await fetch(`https://api.vercel.com/v1/billing/charges?${q}`, { headers: { Authorization: `Bearer ${token}` } });
const text = await res.text();
if (!res.ok) { console.error(res.status, text.slice(0, 200)); process.exit(1); }
const dp = new Map(), dps = new Map(), ds = new Map();
for (const l of text.split("\n")) {
  if (!l.trim()) continue; let r; try { r = JSON.parse(l); } catch { continue; }
  const day = String(r.ChargePeriodStart ?? "").slice(0, 10); const c = Number(r.EffectiveCost ?? 0);
  if (!c) continue; const p = (r.Tags && r.Tags.ProjectName) || "(unassigned)"; const s = r.ServiceName ?? "";
  if (/domain/i.test(s)) continue;
  const add = (m, k, v, qq) => { const o = m.get(k) ?? { c: 0, q: 0 }; o.c += v; o.q += qq; m.set(k, o); };
  add(dp, `${day}|${p}`, c, 0); add(ds, `${day}|${s}`, c, 0);
  if (day >= "2026-12-17") add(dps, `${day}|${p}|${s}`, c, Number(r.ConsumedQuantity ?? 0) || 0);
}
const pr = (title, m, min) => { console.log(`\n## ${title}`); for (const [k, v] of [...m].sort()) if (v.c >= min) console.log(`${k}\t${v.c.toFixed(2)}\t${v.q ? Math.round(v.q) : ""}`); };
pr("day|project", dp, 0.05); pr("day|service", ds, 0.05); pr("day|project|service (14-20)", dps, 0.08);
