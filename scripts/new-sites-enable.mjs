// Enable Web Analytics on swucompare (owner asked 19 Dec 2026). Prints status only.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const call = async (m, path, body) => {
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { method: m, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return r.status + " " + (await r.text()).slice(0, 300);
};
const projects = (await (await fetch(`https://api.vercel.com/v9/projects?limit=100&teamId=${team}`, { headers: { authorization: `Bearer ${token}` } })).json()).projects;
for (const n of ["swucompare", "fabcompare"]) {
  const p = projects.find((x) => x.name === n);
  console.log("WA " + n + " " + JSON.stringify(p.webAnalytics ?? null));
}
const p = projects.find((x) => x.name === "swucompare");
if (!p.webAnalytics?.enabledAt || p.webAnalytics?.disabledAt) {
  console.log("TRY1 " + await call("PATCH", `/v9/projects/${p.id}`, { webAnalytics: { enabledAt: Date.now() } }));
  console.log("TRY2 " + await call("POST", `/v1/web-analytics/projects/${p.id}/enable`, {}));
}
const p2 = (await (await fetch(`https://api.vercel.com/v9/projects/${p.id}?teamId=${team}`, { headers: { authorization: `Bearer ${token}` } })).json());
console.log("AFTER " + JSON.stringify(p2.webAnalytics ?? null));
