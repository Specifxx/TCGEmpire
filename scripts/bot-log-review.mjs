// READ-ONLY review of the 18 Dec log-mode bot rules (settings now in src/lib/ops/firewall.ts) on Dex, MTG and TCG Prices. Changes nothing.
// 1) Per project per day cost lines (Fluid CPU, invocations, analytics, transfer) from the FOCUS billing export.
// 2) Firewall: the active config, then whatever firewall event/analytics endpoints answer for the last 48 h.
const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(0); }
const H = { authorization: `Bearer ${token}` };
const qs = (p) => `${p}${p.includes("?") ? "&" : "?"}${team ? `teamId=${team}` : ""}`;
const get = async (p) => {
  const r = await fetch(`https://api.vercel.com${qs(p)}`, { headers: H, signal: AbortSignal.timeout(60000) });
  return { status: r.status, text: await r.text() };
};

const day = (d) => d.toISOString().slice(0, 10);
const now = new Date();
const from = "2026-12-13";
const to = day(new Date(now.getTime() + 86400000));
const WATCH = ["dexcompare", "mtgcompare", "tcgprices", "riftcompare", "opcompare", "brickcompare", "compareempiretake2"];
const b = await get(`/v1/billing/charges?from=${from}T00:00:00Z&to=${to}T00:00:00Z`);
console.log(`billing ${b.status}`);
const cells = new Map();
const totals = new Map();
for (const line of b.text.split("\n")) {
  if (!line.trim()) continue;
  let r;
  try { r = JSON.parse(line); } catch { continue; }
  const p = String(r.Tags?.ProjectName ?? "(unassigned)");
  const d = String(r.ChargePeriodStart ?? "").slice(0, 10);
  const c = Number(r.EffectiveCost ?? r.BilledCost ?? 0);
  totals.set(d, (totals.get(d) ?? 0) + c);
  if (!WATCH.includes(p)) continue;
  const k = `${p} | ${r.ServiceName}`;
  if (!cells.has(k)) cells.set(k, new Map());
  const m = cells.get(k);
  const prev = m.get(d) ?? { c: 0, q: 0 };
  m.set(d, { c: prev.c + c, q: prev.q + Number(r.ConsumedQuantity ?? 0) });
}
const days = [...totals.keys()].sort();
{
  const byProj = new Map();
  for (const line of b.text.split("\n")) {
    let r; try { r = JSON.parse(line); } catch { continue; }
    const p = String(r.Tags?.ProjectName ?? "(unassigned)");
    const d = String(r.ChargePeriodStart ?? "").slice(0, 10);
    const k = `${p}|${r.ServiceName}`;
    if (!byProj.has(k)) byProj.set(k, new Map());
    byProj.get(k).set(d, (byProj.get(k).get(d) ?? 0) + Number(r.EffectiveCost ?? r.BilledCost ?? 0));
  }
  const rows = [...byProj.entries()].map(([k, m]) => {
    const before = ["2026-12-15", "2026-12-16", "2026-12-17"].reduce((a, d) => a + (m.get(d) ?? 0), 0) / 3;
    const after = ["2026-12-18", "2026-12-19"].reduce((a, d) => a + (m.get(d) ?? 0), 0) / 2;
    return { k, before, after, delta: after - before };
  }).sort((a, b) => b.delta - a.delta);
  console.log("biggest rises, avg 15-17 Dec -> avg 18-19 Dec (project|service):");
  for (const r of rows.slice(0, 25)) console.log(`  RISE ${r.k}: $${r.before.toFixed(2)} -> $${r.after.toFixed(2)} (${r.delta >= 0 ? "+" : ""}${r.delta.toFixed(2)})`);
  for (const r of rows.slice(-8)) console.log(`  FALL ${r.k}: $${r.before.toFixed(2)} -> $${r.after.toFixed(2)} (${r.delta.toFixed(2)})`);
}
console.log(`team total by day: ${days.map((d) => `${d} $${totals.get(d).toFixed(2)}`).join(" | ")}`);
for (const k of [...cells.keys()].sort()) {
  if (!/CPU|Invocations|Analytics|Origin Transfer|CDN Requests$|Edge Requests|Firewall|Bot/i.test(k)) continue;
  const m = cells.get(k);
  const row = days.map((d) => {
    const v = m.get(d);
    return v ? `${d.slice(5)} $${v.c.toFixed(2)} q${Math.round(v.q)}` : `${d.slice(5)} -`;
  });
  console.log(`${k}: ${row.join(" | ")}`);
}

const projects = JSON.parse((await get("/v9/projects?limit=100")).text).projects ?? [];
const since = now.getTime() - 48 * 3600000;
const end = now.getTime();
for (const name of ["dexcompare", "mtgcompare", "tcgprices"]) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log(`${name}: not found`); continue; }
  const cfg = JSON.parse((await get(`/v1/security/firewall/config/active?projectId=${p.id}`)).text);
  const rules = (cfg.rules ?? []).map((r) => `${r.name}:${r.active}:${r.action?.mitigate?.action}/${r.action?.mitigate?.rateLimit?.action ?? ""}`);
  console.log(`\n== ${name}: managed=${JSON.stringify(cfg.managedRules ?? {})} rules=${rules.join(", ")}`);
  const tries = [
    `/v1/security/firewall/events?projectId=${p.id}&startTimestamp=${since}&endTimestamp=${end}`,
    `/v1/security/firewall/attack-status?projectId=${p.id}`,
    `/v1/security/firewall/analytics?projectId=${p.id}&from=${since}&to=${end}`,
    `/v1/security/firewall/logs?projectId=${p.id}&since=${since}`,
    `/v1/security/firewall/actions?projectId=${p.id}&startTimestamp=${since}&endTimestamp=${end}`,
  ];
  for (const t of tries) {
    const r = await get(t);
    console.log(`  ${r.status} ${t.split("?")[0]} :: ${r.text.slice(0, 1500).replace(/\s+/g, " ")}`);
  }
}
