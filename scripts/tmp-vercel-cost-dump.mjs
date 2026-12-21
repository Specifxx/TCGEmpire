// One-off (21 Dec 2026): read each project's deployment retention and deployment count. Read-only. Deleted after.
const token = process.env.VERCEL_API_TOKEN, teamId = process.env.VERCEL_TEAM_ID;
const H = { Authorization: `Bearer ${token}` };
const j = async (u) => { const r = await fetch(`https://api.vercel.com${u}${u.includes("?") ? "&" : "?"}teamId=${teamId}`, { headers: H }); return [r.status, await r.json().catch(() => null)]; };
const [, list] = await j("/v9/projects?limit=100");
for (const p of list.projects ?? []) {
  const [, full] = await j(`/v9/projects/${p.id}`);
  let n = 0, prod = 0, until; const since = Date.now() - 31 * 864e5;
  for (let page = 0; page < 10; page++) {
    const [, d] = await j(`/v6/deployments?projectId=${p.id}&limit=100&since=${since}${until ? `&until=${until}` : ""}`);
    const ds = d?.deployments ?? []; n += ds.length; prod += ds.filter((x) => x.target === "production").length;
    if (!d?.pagination?.next || ds.length < 100) break; until = d.pagination.next;
  }
  console.log([p.name, p.id, JSON.stringify(full?.deploymentExpiration ?? null), `deploys31d=${n}`, `prod=${prod}`, `paused=${!!full?.paused}`].join("\t"));
}
