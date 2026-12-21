// One-off (21 Dec 2026, owner's card "Challenge bots, drop the log rule", cmsg_011AYd2hoQtZFjimJcnW7myJ5yjZQuqzdyCrK5KCmVFPCJ):
// Vercel managed Bot Protection log -> challenge on dexcompare, mtgcompare, tcgprices, and remove the LOG-only
// "Rate limit (log): card pages" rule. Verified bots (Google, Bing, AI assistants) are never challenged by Bot Protection.
// Roll back: managedRules.update bot_protection {active:true, action:"log"}. Deleted after it runs.
const token = process.env.VERCEL_API_TOKEN, team = process.env.VERCEL_TEAM_ID;
const api = async (method, path, body) => { const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${team}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const projects = (await api("GET", "/v9/projects?limit=100")).body.projects ?? [];
let bad = 0;
for (const name of ["dexcompare", "mtgcompare", "tcgprices"]) {
  const p = projects.find((x) => x.name === name);
  const cfg = (await api("GET", `/v1/security/firewall/config/active?projectId=${p.id}`)).body;
  const ups = [{ action: "managedRules.update", id: "bot_protection", value: { active: true, action: "challenge" } }];
  for (const r of (cfg.rules ?? []).filter((x) => x.name === "Rate limit (log): card pages")) ups.push({ action: "rules.remove", id: r.id, value: null });
  for (const u of ups) { const res = await api("PATCH", `/v1/security/firewall/config?projectId=${p.id}`, u); console.log(`${name}: ${u.action} -> ${res.status} ${JSON.stringify(res.body).slice(0, 160)}`); }
  const after = (await api("GET", `/v1/security/firewall/config/active?projectId=${p.id}`)).body;
  const bp = after.managedRules?.bot_protection ?? {}; const left = (after.rules ?? []).filter((r) => r.name === "Rate limit (log): card pages").length;
  if (bp.action !== "challenge" || left) bad++;
  console.log(`${name} after: bot_protection=${JSON.stringify(bp)} logRule=${left} rules=${(after.rules ?? []).map((r) => r.name).join(" ; ")}`);
}
if (bad) process.exit(1);
