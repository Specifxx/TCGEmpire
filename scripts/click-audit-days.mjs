// Read-only (20 Dec 2026 eBay click drop): per project and UTC day, buy_click grouped by a few keys, and all events by name.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const ONLY = new RegExp(process.env.ONLY || "^(dexcompare|scentcompare|riftcompare|mtgcompare)$");
const KEYS = (process.env.KEYS || "placement,retailer,source,surface").split(",");
const DAYS = Number(process.env.DAYS || 9);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, teamId, tries = 5) {
  const r = await fetch(`https://api.vercel.com${path}&teamId=${teamId}`, { headers: { authorization: `Bearer ${token}` } });
  if ((r.status === 429 || r.status >= 500) && tries > 0) { await sleep(r.status === 429 ? 20000 : 4000); return get(path, teamId, tries - 1); }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z").getTime();
const days = Array.from({ length: DAYS }, (_, i) => new Date(today - (DAYS - 1 - i) * 86400e3));
const teams = [team];
try { const t = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json()); for (const x of t.teams ?? []) if (!teams.includes(x.id)) teams.push(x.id); } catch {}
const projects = [];
for (const id of teams) { try { for (const p of (await get("/v9/projects?limit=100", id)).projects ?? []) projects.push({ ...p, teamId: id }); } catch {} }
for (const p of projects.filter((x) => ONLY.test(x.name))) {
  console.log(`\n######## ${p.name}`);
  for (const by of [...(process.env.NONAMES ? [] : ["eventName"]), ...KEYS.map((k) => `eventData/${k}`)]) {
    const table = new Map();
    for (const d of days) {
      const since = d.toISOString(), until = new Date(d.getTime() + 86400e3).toISOString();
      const filter = by === "eventName" ? "" : `&filter=${encodeURIComponent(`eventName eq '${process.env.EVENT || "buy_click"}'`)}`;
      const j = await get(`/v1/query/web-analytics/events/aggregate?projectId=${p.id}&environment=production&since=${since}&until=${until}&by=${encodeURIComponent(by)}&limit=100${filter}`, p.teamId).catch((e) => ({ data: [], err: e.message }));
      for (const r of j.data ?? []) {
        const v = String(Object.entries(r).find(([k]) => k !== "count" && k !== "devices" && k !== "visitors")?.[1] ?? "?");
        if (!table.has(v)) table.set(v, Array(DAYS).fill(0));
        table.get(v)[days.indexOf(d)] += Number(r.count) || 0;
      }
      await sleep(100);
    }
    console.log(`-- by ${by}   days ${days.map((d) => d.toISOString().slice(8, 10).padStart(5)).join("")}`);
    const rows = [...table.entries()].sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0)).slice(0, 40);
    for (const [v, a] of rows) console.log(`${v.slice(0, 34).padEnd(34)}${a.map((n) => String(n).padStart(5)).join("")}`);
  }
}
