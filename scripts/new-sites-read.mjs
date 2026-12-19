// NEW SITES READ (read-only, counts only): visitors, buy_click by retailer, referrers, per Sydney-ish day. Never writes.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(0); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (path) => {
  await sleep(200);
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { headers: { authorization: `Bearer ${token}` } });
  if (r.status === 429) { await sleep(20000); return get(path); }
  return r.ok ? r.json() : { err: r.status, msg: (await r.text()).slice(0, 160) };
};
const projects = (await get("/v9/projects?limit=100")).projects ?? [];
console.log("PROJECTS " + JSON.stringify(projects.map((p) => [p.name, p.analytics ? "an" : "no-an-flag"])));
const now = new Date().toISOString();
const START = "2026-12-18T00:00:00.000Z";
const agg = async (pid, by, filter, since, until) => {
  const r = await get(`/v1/query/web-analytics/events/aggregate?projectId=${pid}&since=${since}&until=${until}&by=${by}&limit=40${filter ? "&filter=" + encodeURIComponent(filter) : ""}`);
  if (r.err) return { err: r.err, msg: r.msg };
  const o = {}; for (const x of r.data || []) o[x[by] ?? ""] = [x.visitors, x.count]; return o;
};
for (const name of (process.env.SITES || "").split(",")) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log("MISSING " + name); continue; }
  const q = `projectId=${p.id}&environment=production&from=${START}&to=${now}`;
  console.log("TOTAL " + name + " " + JSON.stringify(await get(`/web-analytics/v2/overview?${q}&withBounceRate=true`)));
  console.log("REF " + name + " " + JSON.stringify(await get(`/web-analytics/v2/stats?${q}&type=referrer&limit=15`)));
  console.log("COUNTRY " + name + " " + JSON.stringify(await get(`/web-analytics/v2/stats?${q}&type=country&limit=6`)));
  console.log("EVENTS " + name + " " + JSON.stringify(await agg(p.id, "eventName", "", START, now)));
  console.log("BUY_RETAILER " + name + " " + JSON.stringify(await agg(p.id, "eventData/retailer", "eventName eq 'buy_click'", START, now)));
  console.log("BUY_PAGE " + name + " " + JSON.stringify(await agg(p.id, "eventData/page", "eventName eq 'buy_click'", START, now)));
  for (let t = Date.parse("2026-12-18T00:00:00Z"); t < Date.now(); t += 86400e3) {
    const a = new Date(t).toISOString(), b = new Date(Math.min(t + 86400e3, Date.now())).toISOString();
    const q2 = `projectId=${p.id}&environment=production&from=${a}&to=${b}`;
    const ov = await get(`/web-analytics/v2/overview?${q2}`);
    const ev = await agg(p.id, "eventName", "eventName eq 'buy_click'", a, b);
    console.log("DAY " + name + " " + a.slice(0, 10) + " " + JSON.stringify({ v: ov.devices, pv: ov.total, buy: ev.buy_click ?? null }));
  }
}
