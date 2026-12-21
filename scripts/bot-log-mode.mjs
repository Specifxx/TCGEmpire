// Bot traffic measurement, LOG ONLY. Owner, 18 Dec 2026 (cmsg_011AYd2hoQtZFjimJcnW7myJK9RbCGMofNU1qi37asKAta): "follow the same
// principle that TCGPlayer uses - like their type of bot protection". Dex 14 h, MTG 9 h, TCG Prices 9 h of Fluid CPU on 15-18 Dec.
// Turns on Vercel's managed Bot Protection in LOG mode and a per-IP rate limit in LOG mode on card pages. Log mode blocks
// nothing and adds no challenge: real visitors and verified bots see no change. Switching either to CHALLENGE/DENY needs the
// owner's own card press (his rule: never friction real humans).
// Idempotent. Read-only without APPLY=1. Roll back: set the managed rule inactive and delete "Rate limit (log): card pages".
const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
const APPLY = process.env.APPLY === "1";
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(0); }
const PROJECTS = ["dexcompare", "mtgcompare", "tcgprices"];
const CARD_PATHS = "^/(card-prices/|singles/|card/)";
const api = async (method, path, body) => {
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}${team ? `teamId=${team}` : ""}`, {
    method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const projects = (await api("GET", "/v9/projects?limit=100")).body.projects ?? [];
for (const name of PROJECTS) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log(`${name}: project not found`); continue; }
  const cfg = (await api("GET", `/v1/security/firewall/config/active?projectId=${p.id}`)).body;
  console.log(`${name}: firewallEnabled=${cfg.firewallEnabled} managed=${JSON.stringify(cfg.managedRules ?? {})}`);
  const rules = cfg.rules ?? [];
  const updates = [];
  if (cfg.firewallEnabled === false) updates.push({ action: "firewallEnabled", id: null, value: true });
  updates.push({ action: "managedRules.update", id: "bot_protection", value: { active: true, action: "log" } });
  const rl = rules.find((r) => r.name === "Rate limit (log): card pages");
  const rlValue = {
    name: "Rate limit (log): card pages",
    description: "LOG ONLY, 18 Dec 2026: counts IPs over 60 card-page requests a minute. Never challenge or deny without the owner's card.",
    active: true,
    conditionGroup: [{ conditions: [{ type: "path", op: "re", value: CARD_PATHS }] }],
    action: { mitigate: { action: "rate_limit", rateLimit: { algo: "fixed_window", window: 60, limit: 60, keys: ["ip"], action: "log" }, redirect: null, actionDuration: null } },
  };
  updates.push(rl ? { action: "rules.update", id: rl.id, value: rlValue } : { action: "rules.insert", id: null, value: rlValue });
  for (const u of updates) {
    console.log(`  ${u.action} ${JSON.stringify(u.value).slice(0, 200)}`);
    if (!APPLY) continue;
    const r = await api("PATCH", `/v1/security/firewall/config?projectId=${p.id}`, u);
    console.log(`    ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  }
  const after = (await api("GET", `/v1/security/firewall/config/active?projectId=${p.id}`)).body;
  console.log(`  after: managed=${JSON.stringify(after.managedRules ?? {})} rules=${(after.rules ?? []).map((r) => `${r.name}:${r.action?.mitigate?.action}/${r.action?.mitigate?.rateLimit?.action ?? ""}`).join(", ")}`);
}
