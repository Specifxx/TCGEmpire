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
  process.exit(0);
}
