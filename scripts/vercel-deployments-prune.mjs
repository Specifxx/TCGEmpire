// One-off (A48 cut 4): list, and with --delete remove, OLD deployments of named Vercel projects to cut Deployment/Function
// Storage. Never touches a deployment that holds an alias (the live site), the newest KEEP production ones, or anything under
// MIN_AGE_DAYS old. Never pauses or deletes a project. Env: VERCEL_API_TOKEN, VERCEL_TEAM_ID.
const token = process.env.VERCEL_API_TOKEN, teamId = process.env.VERCEL_TEAM_ID;
if (!token || !teamId) { console.error("token/team missing"); process.exit(2); }
const args = process.argv.slice(2);
const del = args.includes("--delete");
const projects = (args.find((a) => a.startsWith("--projects="))?.slice(11) ?? "").split(",").filter(Boolean);
const MIN_AGE_DAYS = 2, KEEP = 3, MAX_DELETE = 400;
const api = async (path, init) => {
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${teamId}`, { ...init, headers: { Authorization: `Bearer ${token}` } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${path} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : {};
};
for (const name of projects) {
  const all = [];
  let until = "";
  for (let i = 0; i < 60; i++) {
    const j = await api(`/v6/deployments?projectId=${name}&limit=100${until}`);
    all.push(...j.deployments);
    if (!j.pagination?.next) break;
    until = `&until=${j.pagination.next}`;
  }
  const now = Date.now();
  const prod = all.filter((d) => d.target === "production").sort((a, b) => b.created - a.created);
  const keepIds = new Set(prod.slice(0, KEEP).map((d) => d.uid));
  const old = all.filter((d) => !keepIds.has(d.uid) && now - d.created > MIN_AGE_DAYS * 864e5);
  console.log(`${name}: ${all.length} deployments, ${prod.length} production, ${old.length} older than ${MIN_AGE_DAYS} days beyond the newest ${KEEP} production`);
  if (all.length) console.log(`  oldest ${new Date(Math.min(...all.map((d) => d.created))).toISOString().slice(0, 10)}`);
  if (!del) continue;
  let n = 0, skipped = 0;
  for (const d of old) {
    if (n >= MAX_DELETE) break;
    try {
      const full = await api(`/v13/deployments/${d.uid}`);
      if ((full.alias ?? []).length || (full.aliasAssigned && d.target === "production" && d.state === "READY" && keepIds.has(d.uid))) { skipped++; continue; }
      await api(`/v13/deployments/${d.uid}`, { method: "DELETE" });
      n++;
    } catch (e) { console.log(`  skip ${d.uid}: ${e.message}`); skipped++; if (skipped > 25) break; }
  }
  console.log(`  deleted ${n}, skipped ${skipped}`);
}
