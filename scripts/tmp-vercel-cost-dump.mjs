// One-off (21 Dec 2026): per-day x project x service, 16-21 Dec, EffectiveCost and BilledCost. Deleted after.
const token = process.env.VERCEL_API_TOKEN, teamId = process.env.VERCEL_TEAM_ID;
const q = new URLSearchParams({ teamId, from: "2026-12-16T00:00:00Z", to: "2026-12-22T00:00:00Z" });
const res = await fetch(`https://api.vercel.com/v1/billing/charges?${q}`, { headers: { Authorization: `Bearer ${token}` } });
const text = await res.text(); if (!res.ok) { console.error(res.status, text.slice(0, 200)); process.exit(1); }
const m = new Map(), tot = new Map();
for (const l of text.split("\n")) { if (!l.trim()) continue; let r; try { r = JSON.parse(l); } catch { continue; }
  const day = String(r.ChargePeriodStart ?? "").slice(5, 10); const e = Number(r.EffectiveCost ?? 0), b = Number(r.BilledCost ?? 0), lp = Number(r.ListCost ?? r.ContractedCost ?? 0);
  const p = (r.Tags && r.Tags.ProjectName) || "(unassigned)"; const s = r.ServiceName ?? ""; if (/domain/i.test(s)) continue;
  const k = `${day}|${p}|${s}`; const o = m.get(k) ?? { e: 0, b: 0, q: 0 }; o.e += e; o.b += b; o.q += Number(r.ConsumedQuantity ?? 0) || 0; m.set(k, o);
  const t = tot.get(day) ?? { e: 0, b: 0, l: 0 }; t.e += e; t.b += b; t.l += lp; tot.set(day, t); }
for (const [d, t] of [...tot].sort()) console.log(`TOTAL\t${d}\teff=${t.e.toFixed(2)}\tbilled=${t.b.toFixed(2)}\tlist=${t.l.toFixed(2)}`);
for (const [k, v] of [...m].sort()) if (v.e >= 0.05 || v.b >= 0.05) console.log(`ROW\t${k}\t${v.e.toFixed(2)}\t${v.b.toFixed(2)}\t${Math.round(v.q)}`);
