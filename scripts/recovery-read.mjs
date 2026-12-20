// RECOVERY READ (read-only, 20 Dec 2026, owner's recovery brief): per Vercel project and complete UTC day, visitors (all and
// mobile), buy_click events and visitors (all and mobile), and buy_click by a few event keys. Prints tables only; writes nothing.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const ONLY = new RegExp(process.env.ONLY || "^(riftcompare|mtgcompare|brickcompare|tcgprices|opcompare)$");
const KEYS = (process.env.KEYS || "").split(",").filter(Boolean);
const DAYS = Number(process.env.DAYS || 28);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, teamId, tries = 6) {
  const r = await fetch(`https://api.vercel.com${path}&teamId=${teamId}`, { headers: { authorization: `Bearer ${token}` } });
  if ((r.status === 429 || r.status >= 500) && tries > 0) { const ra = Number(r.headers.get("retry-after")) || 20; await sleep(Math.min(ra, 60) * 1000); return get(path, teamId, tries - 1); }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z").getTime(); // exclude today's partial day
const start = new Date(today - DAYS * 86400e3), end = new Date(today);
const days = Array.from({ length: DAYS }, (_, i) => new Date(start.getTime() + i * 86400e3).toISOString().slice(0, 10));
const teams = [team];
try { const t = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json()); for (const x of t.teams ?? []) if (!teams.includes(x.id)) teams.push(x.id); } catch {}
const projects = [];
for (const id of teams) { try { for (const p of (await get("/v9/projects?limit=100", id)).projects ?? []) projects.push({ ...p, teamId: id }); } catch {} }
async function series(p, kind, filter, field) {
  const j = await get(`/v1/query/web-analytics/${kind}/aggregate?projectId=${p.id}&environment=production&since=${start.toISOString()}&until=${end.toISOString()}&by=day&limit=100${filter ? `&filter=${encodeURIComponent(filter)}` : ""}`, p.teamId);
  const m = Object.fromEntries(days.map((d) => [d, 0]));
  for (const r of j.data ?? []) { const k = String(r.day ?? r.date ?? r.timestamp ?? r.key ?? "").slice(0, 10); if (k in m) m[k] += Number(r[field] ?? 0) || 0; }
  return m;
}
const line = (label, m) => console.log(`${label.padEnd(16)}${days.map((d) => String(m[d]).padStart(6)).join("")}  | wk-2 ${sum(m, -14, -7)} wk-1 ${sum(m, -7)}`);
const sum = (m, a, b) => days.slice(a, b).reduce((s, d) => s + m[d], 0);
for (const p of projects.filter((x) => ONLY.test(x.name))) {
  console.log(`\n######## ${p.name}   ${days[0]} .. ${days.at(-1)} (UTC, complete days)`);
  console.log(`${"day".padEnd(16)}${days.map((d) => d.slice(5).padStart(6)).join("")}`);
  try {
    line("visitors", await series(p, "visits", "", "visitors")); await sleep(200);
    line("pageviews", await series(p, "visits", "", "total")); await sleep(200);
    line("m.visitors", await series(p, "visits", "deviceType eq 'mobile'", "visitors")); await sleep(200);
    line("buy events", await series(p, "events", "eventName eq 'buy_click'", "count")); await sleep(200);
    line("buy visitors", await series(p, "events", "eventName eq 'buy_click'", "visitors")); await sleep(200);
    line("m.buy events", await series(p, "events", "eventName eq 'buy_click' and deviceType eq 'mobile'", "count")); await sleep(200);
    line("m.buy visitors", await series(p, "events", "eventName eq 'buy_click' and deviceType eq 'mobile'", "visitors")); await sleep(200);
    line("qv_open m.vis", await series(p, "events", "eventName eq 'quickview_open' and deviceType eq 'mobile'", "visitors")); await sleep(200);
  } catch (e) { console.log(`failed ${String(e.message).slice(0, 160)}`); }
  for (const k of KEYS) {
    try {
      const table = new Map();
      for (const [i, d] of days.slice(-14).entries()) {
        const since = `${d}T00:00:00.000Z`, until = new Date(Date.parse(since) + 86400e3).toISOString();
        const j = await get(`/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent(`eventData/${k}`)}&limit=100&filter=${encodeURIComponent("eventName eq 'buy_click'")}`, p.teamId);
        for (const r of j.data ?? []) { const v = String(Object.entries(r).find(([x]) => !["count", "devices", "visitors"].includes(x))?.[1] ?? "?"); if (!table.has(v)) table.set(v, Array(14).fill(0)); table.get(v)[i] += Number(r.count) || 0; }
        await sleep(150);
      }
      console.log(`-- buy_click by ${k} (last 14 days)`);
      for (const [v, a] of [...table].sort((x, y) => y[1].reduce((s, n) => s + n, 0) - x[1].reduce((s, n) => s + n, 0)).slice(0, 25)) console.log(`${v.slice(0, 30).padEnd(30)}${a.map((n) => String(n).padStart(5)).join("")}`);
    } catch (e) { console.log(`by ${k} failed ${String(e.message).slice(0, 120)}`); }
  }
}
