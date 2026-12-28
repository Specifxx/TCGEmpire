// Names and project links only. No values.
const { VERCEL_API_TOKEN: vt, VERCEL_TEAM_ID: team } = process.env;
const v = async (p) => { const r = await fetch(`https://api.vercel.com${p}${p.includes("?") ? "&" : "?"}teamId=${team}`, { headers: { Authorization: `Bearer ${vt}` } }); return { status: r.status, j: await r.json() }; };
const { j: { projects } } = await v("/v9/projects?limit=100");
const by = new Map(projects.map((p) => [p.id, p.name]));
const s = await v("/v1/env?limit=100");
console.log("NAMES shared HTTP", s.status, Object.keys(s.j).join(), JSON.stringify(s.j.pagination ?? null));
for (const e of s.j.data ?? []) console.log("NAMES shared", e.key, e.type, JSON.stringify(e.target), (e.projectId ?? []).map((i) => by.get(i) ?? i).join(" "));
for (const n of ["scentcompare", "mtgcompare", "riftcompare"]) {
  const { j } = await v(`/v9/projects/${n}/env`);
  console.log("NAMES", n, "hidden", j.hiddenProductionEnvCount, j.envs.map((e) => e.key).filter((k) => /REPORT|GITHUB/.test(k)).join());
}
