// ACQUISITION READ (read-only, 20 Dec 2026, owner's recovery brief): visitors by referrer, country and path, and buy_click visitors
// by path, for the 7 complete UTC days ending yesterday against the 7 before. Prints tables only; writes nothing.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const ONLY = new RegExp(process.env.ONLY || "^(brickcompare|tcgprices|mtgcompare|opcompare)$");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path, teamId, tries = 4) {
  const r = await fetch(`https://api.vercel.com${path}&teamId=${teamId}`, { headers: { authorization: `Bearer ${token}` } });
  if ((r.status === 429 || r.status >= 500) && tries > 0) { const ra = Number(r.headers.get("retry-after")) || 15; await sleep(Math.min(ra, 30) * 1000); return get(path, teamId, tries - 1); }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z").getTime();
const W = [[today - 14 * 864e5, today - 7 * 864e5], [today - 7 * 864e5, today]].map(([a, b]) => [new Date(a).toISOString(), new Date(b).toISOString()]);
const teams = [team];
try { const t = await fetch("https://api.vercel.com/v2/teams?limit=50", { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json()); for (const x of t.teams ?? []) if (!teams.includes(x.id)) teams.push(x.id); } catch {}
const projects = [];
for (const id of teams) { try { for (const p of (await get("/v9/projects?limit=100", id)).projects ?? []) projects.push({ ...p, teamId: id }); } catch {} }
async function by(p, kind, dim, filter, field, w) {
  const j = await get(`/v1/query/web-analytics/${kind}/aggregate?projectId=${p.id}&environment=production&since=${w[0]}&until=${w[1]}&by=${encodeURIComponent(dim)}&limit=40${filter ? `&filter=${encodeURIComponent(filter)}` : ""}`, p.teamId);
  const m = new Map();
  for (const r of j.data ?? []) { const k = String(r[dim] ?? r.key ?? r.value ?? Object.values(r).find((v) => typeof v === "string") ?? ""); m.set(k, (m.get(k) ?? 0) + (Number(r[field] ?? 0) || 0)); }
  return m;
}
async function table(p, label, kind, dim, filter, field) {
  try {
    const [a, b] = [await by(p, kind, dim, filter, field, W[0]), await by(p, kind, dim, filter, field, W[1])];
    const keys = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => Math.max(a.get(y) ?? 0, b.get(y) ?? 0) - Math.max(a.get(x) ?? 0, b.get(x) ?? 0)).slice(0, 14);
    console.log(`-- ${label} (wk-2 -> wk-1)`);
    for (const k of keys) console.log(`  ${String(k || "(none)").slice(0, 60).padEnd(60)} ${String(a.get(k) ?? 0).padStart(7)} -> ${String(b.get(k) ?? 0).padStart(7)}`);
  } catch (e) { console.log(`-- ${label}: failed ${String(e.message).slice(0, 140)}`); }
  await sleep(250);
}
for (const p of projects.filter((x) => ONLY.test(x.name))) {
  console.log(`\n######## ${p.name}  ${W[0][0].slice(0, 10)}..${W[1][1].slice(0, 10)}`);
  await table(p, "visitors by referrer", "visits", "referrer", "", "visitors");
  await table(p, "phone visitors by referrer", "visits", "referrer", "deviceType eq 'mobile'", "visitors");
  await table(p, "visitors by country", "visits", "country", "", "visitors");
  await table(p, "visitors by path", "visits", "requestPath", "", "visitors");
  await table(p, "buy_click visitors by path", "events", "requestPath", "eventName eq 'buy_click'", "visitors");
  await table(p, "buy_click visitors by device", "events", "deviceType", "eventName eq 'buy_click'", "visitors");
}
