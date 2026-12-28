// Never prints a value: only variable names, HTTP codes and yes/no.
const { VERCEL_API_TOKEN: vt, VERCEL_TEAM_ID: team, REPORTS_GITHUB_TOKEN: raw } = process.env;
const token = (raw || "").trim();
if (!vt || !token) throw new Error(`missing secret: ${!vt ? "VERCEL_API_TOKEN " : ""}${!token ? "REPORTS_GITHUB_TOKEN" : ""}`);
const KEY = "REPORTS_GITHUB_TOKEN";
const SITES = [["tcgprices", "https://tcgprices.app"], ["fabcompare", "https://fabcompare.app"], ["swucompare", "https://swucompare.com"]];

// The token must be able to write to the repo these three file on.
const g = await fetch("https://api.github.com/repos/Specifxx/TCGEmpire", { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" } });
console.log(`GitHub token: HTTP ${g.status}, push=${(await g.json()).permissions?.push}, expires ${g.headers.get("github-authentication-token-expiration") ?? "never"}`);
if (!g.ok) throw new Error("the token does not work");

const v = (path, init = {}) => fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { ...init, headers: { Authorization: `Bearer ${vt}`, "Content-Type": "application/json" } });
const { projects } = await (await v("/v9/projects?limit=100")).json();
const names = async (id) => (await (await v(`/v9/projects/${id}/env`)).json()).envs.filter((e) => e.target?.includes("production")).map((e) => e.key);

let bad = 0;
for (const [name, url] of SITES) {
  // Before: a one-tap vote, which files nothing anyone must act on. 503 = the fault.
  const before = await fetch(`${url}/api/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "feedback", vote: "up", page: "/feedback" }) }).then(async (r) => `HTTP ${r.status} ${(await r.text()).slice(0, 120)}`, (e) => e.message);
  console.log(`${name}: form before: ${before}`);
  const p = projects.find((x) => x.name === name);
  if (!p) { bad++; console.log(`${name}: no such project`); continue; }
  if ((await names(p.id)).includes(KEY)) { console.log(`${name}: ${KEY} already set, left alone`); continue; }
  const r = await v(`/v10/projects/${p.id}/env`, { method: "POST", body: JSON.stringify({ key: KEY, value: token, type: "sensitive", target: ["production"] }) });
  const ok = r.ok && (await names(p.id)).includes(KEY);
  if (!ok) bad++;
  console.log(`${name}: ${KEY} ${ok ? "set" : "NOT set"} (HTTP ${r.status})`);
}
if (bad) process.exit(1);
