// Prints, per Vercel project, whether production has a REPORTS_GITHUB_TOKEN. No values.
const { VERCEL_API_TOKEN: vt, VERCEL_TEAM_ID: team } = process.env;
const v = async (p) => (await fetch(`https://api.vercel.com${p}${p.includes("?") ? "&" : "?"}teamId=${team}`, { headers: { Authorization: `Bearer ${vt}` } })).json();
const { projects } = await v("/v9/projects?limit=100");
await Promise.all(projects.map(async (p) => { const { envs = [] } = await v(`/v9/projects/${p.id}/env`); console.log(`NAMES ${p.name}: ${envs.some((e) => e.key === "REPORTS_GITHUB_TOKEN" && e.target?.includes("production"))} of ${envs.length}`); }));
