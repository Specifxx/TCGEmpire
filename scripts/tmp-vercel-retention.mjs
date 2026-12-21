// One-off (21 Dec 2026, Bill's card "Yes, keep 7 days"): deployment retention 30 -> 7 days on every team project.
// Vercel always keeps the last 20 Ready production deployments and the aliased one. Deleted after it runs.
const token = process.env.VERCEL_API_TOKEN, teamId = process.env.VERCEL_TEAM_ID;
const H = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
const api = async (m, u, b, q = "") => { const r = await fetch(`https://api.vercel.com${u}?teamId=${teamId}${q}`, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); return [r.status, await r.text()]; };
const [, l] = await api("GET", "/v9/projects", null, "&limit=100"); const list = JSON.parse(l).projects ?? [];
const body = { expiration: "1w", expirationProduction: "1w", expirationCanceled: "1w", expirationErrored: "1w" };
let bad = 0;
for (const p of list) {
  let [s, t] = await api("PATCH", `/v9/projects/${p.id}/deployment-expiration`, body);
  if (s >= 400) [s, t] = await api("PATCH", `/v1/projects/${p.id}/deployment-expiration`, body);
  const [, f] = await api("GET", `/v9/projects/${p.id}`);
  const e = JSON.parse(f).deploymentExpiration ?? {};
  const ok = e.expirationDaysProduction === 7 && e.expirationDays === 7;
  if (!ok) bad++;
  console.log(`${p.name}\tpatch=${s}\t${ok ? "OK" : "NOT SET " + t.slice(0, 160)}\t${JSON.stringify(e)}`);
}
if (bad) process.exit(1);
