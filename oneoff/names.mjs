// Link the team's shared REPORTS_GITHUB_TOKEN to the three projects, then drop the copies this job made earlier today,
// so one renewal reaches every site. Prints names only.
const { VERCEL_API_TOKEN: vt, VERCEL_TEAM_ID: team } = process.env;
const v = async (p, init = {}) => { const r = await fetch(`https://api.vercel.com${p}${p.includes("?") ? "&" : "?"}teamId=${team}`, { ...init, headers: { Authorization: `Bearer ${vt}`, "Content-Type": "application/json" } }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const KEY = "REPORTS_GITHUB_TOKEN", NAMES = ["tcgprices", "fabcompare", "swucompare"];
const { j: { projects } } = await v("/v9/projects?limit=100");
const ids = NAMES.map((n) => projects.find((p) => p.name === n).id);
const shared = async () => (await v("/v1/env?limit=100")).j.data.find((e) => e.key === KEY);
const before = await shared();
const r = await v("/v1/env", { method: "PATCH", body: JSON.stringify({ updates: { [before.id]: { projectIdUpdates: { link: ids.filter((i) => !before.projectId.includes(i)) } } } }) });
const after = await shared();
const kept = before.projectId.every((i) => after.projectId.includes(i)), linked = ids.every((i) => after.projectId.includes(i));
console.log(`NAMES link HTTP ${r.status} ${r.j.error?.code ?? ""}; ${before.projectId.length} -> ${after.projectId.length} projects; old links kept ${kept}; three linked ${linked}; targets ${after.target}`);
if (!kept || !linked) process.exit(1);
for (const [i, id] of ids.entries()) {
  const own = (await v(`/v9/projects/${id}/env`)).j.envs.filter((e) => e.key === KEY);
  for (const e of own) console.log(`NAMES ${NAMES[i]}: own copy removed, HTTP ${(await v(`/v9/projects/${id}/env/${e.id}`, { method: "DELETE" })).status}`);
}
console.log(`NAMES still linked to ${(await shared()).projectId.length} projects`);
