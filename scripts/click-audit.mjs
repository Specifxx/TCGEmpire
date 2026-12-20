// CLICK AUDIT (read-only, 20 Dec 2026, "Find and fix eBay click drop"): per Vercel project, per UTC day for the last
// DAYS days, visitors, all buy_click events, and buy_clicks that name eBay / TCGplayer / Amazon under any of the keys the
// sites use. Prints a table and writes /tmp/click-audit.json. Writes nothing anywhere else.
import { writeFileSync } from "node:fs";

const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
const DAYS = Number(process.env.DAYS || 28);
const KEYS = ["retailer", "retailer_key", "host", "placement", "surface", "source", "link_url", "network", "store"];
const NETS = { ebay: ["ebay", "eBay", "EBAY"], tcgplayer: ["tcgplayer", "TCGplayer", "TCGPlayer"], amazon: ["amazon", "Amazon"] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, teamId, tries = 5) {
  const u = `https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${teamId}`;
  const r = await fetch(u, { headers: { authorization: `Bearer ${token}` } });
  if ((r.status === 429 || r.status >= 500) && tries > 0) {
    await sleep(r.status === 429 ? 20000 : 5000);
    return get(path, teamId, tries - 1);
  }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

const end = new Date(Date.now() + 3600e3); // include today's partial day
const start = new Date(new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z").getTime() - (DAYS - 1) * 86400e3);
const dayKeys = [];
for (let i = 0; i < DAYS; i++) dayKeys.push(new Date(start.getTime() + i * 86400e3).toISOString().slice(0, 10));
const key = (r) => String(r.day ?? r.date ?? r.timestamp ?? r.key ?? "").slice(0, 10);

async function series(kind, projectId, teamId, filter) {
  const q = `/v1/query/web-analytics/${kind}/aggregate?projectId=${projectId}&environment=production&since=${start.toISOString()}&until=${end.toISOString()}&by=day&limit=100${filter ? `&filter=${encodeURIComponent(filter)}` : ""}`;
  const j = await get(q, teamId);
  const m = Object.fromEntries(dayKeys.map((d) => [d, 0]));
  for (const r of j.data ?? []) {
    const k = key(r);
    if (k in m) m[k] += Number(kind === "visits" ? r.visitors ?? r.devices ?? 0 : r.count ?? r.total ?? 0) || 0;
  }
  return m;
}

async function grouped(projectId, teamId, k) {
  const q = `/v1/query/web-analytics/events/aggregate?projectId=${projectId}&environment=production&since=${start.toISOString()}&until=${end.toISOString()}&by=${encodeURIComponent(`eventData/${k}`)}&limit=100&filter=${encodeURIComponent("eventName eq 'buy_click'")}`;
  const j = await get(q, teamId).catch(() => ({ data: [] }));
  return (j.data ?? []).map((r) => [String(Object.entries(r).find(([x]) => x.toLowerCase().startsWith("eventdata"))?.[1] ?? ""), Number(r.count) || 0]);
}

async function main() {
  if (!token || !team) return console.log("no token");
  const teams = [team];
  try {
    const t = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json());
    for (const x of t.teams ?? []) if (x.id && !teams.includes(x.id)) teams.push(x.id);
  } catch {}
  const projects = [];
  for (const id of teams) {
    try {
      for (const p of (await get("/v9/projects?limit=100", id)).projects ?? []) projects.push({ id: p.id, name: p.name, teamId: id });
    } catch (e) { console.log(`team not readable ${String(e.message).slice(0, 80)}`); }
  }
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const out = { start: dayKeys[0], days: dayKeys, projects: {} };
  for (const p of projects) {
    if (only && !only.test(p.name)) continue;
    try {
      const visits = await series("visits", p.id, p.teamId);
      if (!Object.values(visits).some((v) => v > 0)) { console.log(`${p.name}: no analytics`); continue; }
      const clicks = await series("events", p.id, p.teamId, "eventName eq 'buy_click'");
      // Which key names each network, and with which values (top 100 per key over the window).
      const byKey = {};
      const values = {};
      for (const k of KEYS) {
        const rows = await grouped(p.id, p.teamId, k);
        for (const [n, terms] of Object.entries(NETS)) {
          const hit = rows.filter(([v]) => terms.some((t) => v.toLowerCase().includes(t.toLowerCase())));
          const sum = hit.reduce((a, [, c]) => a + c, 0);
          if (sum > (byKey[n]?.sum ?? 0)) { byKey[n] = { key: k, sum }; values[n] = hit.slice(0, 25); }
        }
        await sleep(150);
      }
      const nets = {};
      for (const n of Object.keys(NETS)) {
        const k = byKey[n]?.key;
        if (!k) { nets[n] = null; continue; }
        // Daily series per network: sum of exact-value filters for its distinct values (contains() is not relied on).
        const m = Object.fromEntries(dayKeys.map((d) => [d, 0]));
        const vals = [...new Set(values[n].map(([v]) => v))];
        for (const v of vals) {
          const s = await series("events", p.id, p.teamId, `eventName eq 'buy_click' and eventData/${k} eq '${v.replace(/'/g, "''")}'`).catch(() => null);
          if (s) for (const d of dayKeys) m[d] += s[d];
          await sleep(120);
        }
        nets[n] = { key: k, values: values[n], daily: m };
      }
      out.projects[p.name] = { visits, clicks, nets };
      const row = (m) => dayKeys.map((d) => String(m?.[d] ?? "-").padStart(4)).join("");
      console.log(`\n## ${p.name}`);
      console.log(`days      ${dayKeys.map((d) => d.slice(8).padStart(4)).join("")}`);
      console.log(`visitors  ${row(visits)}`);
      console.log(`buy_click ${row(clicks)}`);
      for (const n of Object.keys(NETS)) console.log(`${n.padEnd(10)}${nets[n] ? row(nets[n].daily) : "  (none)"}${nets[n] ? `  [${nets[n].key}]` : ""}`);
      if (nets.ebay) console.log(`ebay values: ${nets.ebay.values.map(([v, c]) => `${v}=${c}`).join(", ").slice(0, 900)}`);
    } catch (e) {
      console.log(`${p.name}: failed ${String(e.message).slice(0, 160)}`);
    }
  }
  // Network totals per day across projects.
  const tot = {};
  for (const n of ["visitors", "buy_click", ...Object.keys(NETS)]) tot[n] = Object.fromEntries(dayKeys.map((d) => [d, 0]));
  for (const p of Object.values(out.projects)) for (const d of dayKeys) {
    tot.visitors[d] += p.visits[d]; tot.buy_click[d] += p.clicks[d];
    for (const n of Object.keys(NETS)) tot[n][d] += p.nets[n]?.daily[d] ?? 0;
  }
  console.log(`\n## ALL SITES`);
  console.log(`days      ${dayKeys.map((d) => d.slice(8).padStart(6)).join("")}`);
  for (const [n, m] of Object.entries(tot)) console.log(`${n.padEnd(10)}${dayKeys.map((d) => String(m[d]).padStart(6)).join("")}`);
  out.totals = tot;
  writeFileSync("/tmp/click-audit.json", JSON.stringify(out));
}
main().catch((e) => { console.error(e); process.exit(1); });
