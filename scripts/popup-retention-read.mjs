// POP-UP RETENTION READ (read-only). Owner, 19 Dec 2026: "are the pop-up ads actually doing anything ... will people come back".
// Reads Vercel Web Analytics counts (visitors, page views, bounce, devices, buy clickers, return_visit, takeover events) per site
// per Sydney day and prints them as JSON lines. Counts only: no paths, no ids, no money. Never writes anything.
const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(0); }
const NAMES = (process.env.SITES || "").split(",").filter(Boolean);
const DAYS = []; for (let t = Date.parse(process.env.FROM || "2026-12-01"); t <= Date.parse(process.env.TO || "2026-12-19"); t += 86400e3) DAYS.push(new Date(t).toISOString().slice(0, 10));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0;
const get = async (path) => {
  calls++; await sleep(150);
  const u = `https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`;
  const r = await fetch(u, { headers: { authorization: `Bearer ${token}` } });
  if (r.status === 429) { await sleep(20000); return get(path); }
  return r.ok ? r.json() : { err: r.status, msg: (await r.text()).slice(0, 160) };
};
const win = (d) => { const e = new Date(d + "T13:00:00.000Z"); const s = new Date(e.getTime() - 86400e3); return [s.toISOString(), new Date(Math.min(e.getTime(), Date.now())).toISOString()]; };
const projects = (await get("/v9/projects?limit=100")).projects ?? [];
console.log("PROJECTS " + JSON.stringify(projects.map((p) => [p.name, p.id])));
const MODE = process.env.MODE || "probe";
const pick = (names) => names.map((n) => projects.find((p) => p.name === n)).filter(Boolean);
if (MODE === "probe") {
  const p = projects.find((x) => x.name === (NAMES[0] || "dexcompare"));
  const [from, to] = win("2026-12-15");
  const q = `projectId=${p.id}&environment=production&from=${from}&to=${to}`;
  for (const path of [`/web-analytics/v2/overview?${q}&withBounceRate=true`, `/v1/web-analytics/overview?${q}`,
    `/v1/query/web-analytics/events/aggregate?projectId=${p.id}&since=${from}&until=${to}&by=eventName&limit=20`,
    `/v1/query/web-analytics/events/aggregate?projectId=${p.id}&since=${from}&until=${to}&by=eventName&limit=20&filter=${encodeURIComponent("deviceType eq 'mobile'")}`,
    `/web-analytics/v2/stats?${q}&type=device_type&limit=5`]) {
    console.log("PROBE " + path.split("?")[0] + " " + JSON.stringify(await get(path)).slice(0, 600));
  }
  for (const f of ['{"deviceType":{"values":["mobile"]}}', '{"device_type":{"values":["mobile"]}}']) {
    console.log("PROBE2 " + f + " " + JSON.stringify(await get(`/web-analytics/v2/overview?${q}&withBounceRate=true&filter=${encodeURIComponent(f)}`)).slice(0, 160));
  }
  process.exit(0);
}
// FULL: per site per Sydney day, then per period splits.
const agg = async (pid, by, filter, since, until) => {
  const r = await get(`/v1/query/web-analytics/events/aggregate?projectId=${pid}&since=${since}&until=${until}&by=${by}&limit=60${filter ? "&filter=" + encodeURIComponent(filter) : ""}`);
  if (r.err) return { err: r.err };
  const o = {}; for (const x of r.data || []) o[x[by] ?? ""] = [x.visitors, x.count]; return o;
};
const MOB = "deviceType eq 'mobile'";
const PERIODS = { A: ["2026-11-30T13:00:00Z", "2026-12-10T13:00:00Z"], B: ["2026-12-10T13:00:00Z", "2026-12-15T13:00:00Z"],
  C: ["2026-12-15T13:00:00Z", "2026-12-18T13:00:00Z"], D: ["2026-12-18T13:00:00Z", new Date().toISOString()] };
for (const p of pick(NAMES)) {
  for (const d of DAYS) {
    const [from, to] = win(d);
    if (Date.parse(from) > Date.now()) continue;
    const q = `projectId=${p.id}&environment=production&from=${from}&to=${to}`;
    const ov = await get(`/web-analytics/v2/overview?${q}&withBounceRate=true`);
    const ovm = await get(`/web-analytics/v2/overview?${q}&withBounceRate=true&filter=${encodeURIComponent('{"deviceType":{"values":["mobile"]}}')}`);
    const dev = await get(`/web-analytics/v2/stats?${q}&type=device_type&limit=5`);
    const ev = await agg(p.id, "eventName", MOB, from, to);
    const devices = {}; for (const x of dev.data || []) devices[x.key] = [x.devices, x.total];
    console.log("DAY " + JSON.stringify({ s: p.name, d, v: ov.devices, pv: ov.total, b: ov.bounceRate, mv: ovm.devices, mpv: ovm.total, mb: ovm.bounceRate, dev: devices,
      ev: Object.fromEntries(["buy_click", "return_visit", "takeover", "ebay_pop", "hold", "buy_product"].filter((k) => ev[k]).map((k) => [k, ev[k]])), err: ov.err || dev.err || ev.err || null }));
  }
  for (const [name, [since, until]] of Object.entries(PERIODS)) {
    const age = await agg(p.id, "eventData/age", "eventName eq 'return_visit' and " + MOB, since, until);
    const k = await agg(p.id, "eventData/k", "eventName eq 'return_visit' and " + MOB, since, until);
    const gap = {}; for (const [key, v] of Object.entries(k)) { if (key === "err") continue; const g = key.split(":")[0]; gap[g] = (gap[g] || 0) + v[0]; }
    const via = await agg(p.id, "eventData/via", "eventName eq 'return_visit' and " + MOB, since, until);
    const tk = await agg(p.id, "eventData/k", "eventName eq 'takeover'", since, until);
    console.log("PER " + JSON.stringify({ s: p.name, per: name, age, gap, via, tk }));
  }
  if (["riftcompare", "mtgcompare", "dexcompare", "opcompare", "lorcana-compare", "gundam-compare", "cyberpunkcompare"].includes(p.name)) {
    const W0 = "2026-12-16T00:00:00Z", now = new Date().toISOString();
    const arm = await agg(p.id, "eventData/v", "eventName eq 'takeover' and eventData/k eq 'arm'", W0, now);
    const hold = await agg(p.id, "eventData/v", "eventName eq 'takeover' and eventData/k eq 'hold'", W0, now);
    const holdEv = await agg(p.id, "eventName", "eventName eq 'hold'", W0, now);
    const buyArm = await agg(p.id, "eventData/tko_arm", "eventName eq 'buy_click'", W0, now);
    const buyArmM = await agg(p.id, "eventData/tko_arm", "eventName eq 'buy_click' and " + MOB, W0, now);
    console.log("ARM " + JSON.stringify({ s: p.name, arm, hold, holdEv, buyArm, buyArmM }));
  }
}
console.log("CALLS " + calls);
