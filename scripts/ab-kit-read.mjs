// A/B KIT READ (read-only). ONE query: the `xp` counts per arm of v1 (TCG Prices) over its run. Counts only. Never retries a 429
// (Vercel's hourly Web Analytics budget is shared with the dashboards). Branch only, never merged.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(0); }
const get = async (path) => {
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { headers: { authorization: `Bearer ${token}` } });
  return r.ok ? r.json() : { err: r.status };
};
const p = ((await get("/v9/projects?limit=100")).projects ?? []).find((x) => x.name === "tcgprices");
const r = await get(`/v1/query/web-analytics/events/aggregate?projectId=${p.id}&since=2026-12-18T00:00:00Z&until=2027-01-01T00:00:00Z&by=${encodeURIComponent("eventData/k")}&limit=100&filter=${encodeURIComponent("eventName eq 'xp' and startswith(eventData/k,'v1:')")}`);
const o = {}; for (const x of r.data || []) o[x["eventData/k"] ?? ""] = [x.visitors, x.count];
console.log("READ " + JSON.stringify(r.err ? r : o));
