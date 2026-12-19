// A/B KIT READ (read-only). Counts of the `xp` and `qv_hero` events per arm for the kit tests k1 (Dex + MTG) and v1 (TCG Prices)
// since their start. Counts only: no paths, no ids, no money. Never writes anything.
const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(0); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (path, tries = 0) => {
  await sleep(200);
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { headers: { authorization: `Bearer ${token}` } });
  if (r.status === 429 && tries < 5) { await sleep(20000); return get(path, tries + 1); }
  return r.ok ? r.json() : { err: r.status, msg: (await r.text()).slice(0, 160) };
};
const projects = (await get("/v9/projects?limit=100")).projects ?? [];
const since = "2026-12-18T00:00:00Z", until = new Date().toISOString();
const agg = async (pid, filter) => {
  const r = await get(`/v1/query/web-analytics/events/aggregate?projectId=${pid}&since=${since}&until=${until}&by=${encodeURIComponent("eventData/k")}&limit=100&filter=${encodeURIComponent(filter)}`);
  if (r.err) return r;
  const o = {}; for (const x of r.data || []) o[x["eventData/k"] ?? ""] = [x.visitors, x.count]; return o;
};
for (const [name, test] of [["dexcompare", "k1"], ["mtgcompare", "k1"], ["tcgprices", "v1"]]) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log("MISSING " + name); continue; }
  const all = await agg(p.id, "eventName eq 'xp'");
  const mine = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(test + ":") || k === "err" || k === "msg"));
  const exact = await agg(p.id, `eventName eq 'xp' and startswith(eventData/k,'${test}:')`);
  const hero = test === "k1" ? await agg(p.id, "eventName eq 'qv_hero'") : null;
  console.log("READ " + JSON.stringify({ site: name, test, keysInTop100: Object.keys(all).length, fromTop100: mine, startswith: exact, hero }));
}
