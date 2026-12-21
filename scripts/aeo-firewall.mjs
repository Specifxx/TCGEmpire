// AEO audit, part 2: which Vercel projects refuse crawlers at the firewall (read-only).
// Lists every project's active firewall config: the managed "AI bots" and "bot protection" rulesets and any custom
// rule that matches a user agent. Needs VERCEL_API_TOKEN (+ VERCEL_TEAM_ID); a no-op without them.
import { mkdirSync, writeFileSync } from "node:fs";
const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
mkdirSync("aeo-report", { recursive: true });
if (!token) { console.log("no VERCEL_API_TOKEN: skipped"); process.exit(0); }
const q = team ? `teamId=${team}` : "";
const api = async (path) => {
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}${q}`, { headers: { authorization: `Bearer ${token}` } });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const projects = [];
let next = "";
for (let i = 0; i < 10; i++) {
  const r = await api(`/v9/projects?limit=100${next ? `&until=${next}` : ""}`);
  projects.push(...(r.body.projects ?? []));
  next = r.body.pagination?.next;
  if (!next) break;
}
const out = [];
for (const p of projects) {
  const fw = await api(`/v1/security/firewall/config/active?projectId=${p.id}`);
  const m = fw.body.managedRules ?? {};
  const uaRules = (fw.body.rules ?? []).filter((r) => JSON.stringify(r.conditionGroup ?? []).includes("user_agent") && r.active !== false)
    .map((r) => ({ name: r.name, action: r.action?.mitigate?.action, conditions: JSON.stringify(r.conditionGroup).slice(0, 300) }));
  const doms = await api(`/v9/projects/${p.id}/domains?limit=50`);
  const dep = await api(`/v6/deployments?projectId=${p.id}&target=production&limit=1&state=READY`);
  const d0 = dep.body.deployments?.[0];
  const row = {
    domains: (doms.body.domains ?? []).map((d) => `${d.name}${d.redirect ? `->${d.redirect}` : ""}`),
    lastProd: d0 ? `${new Date(d0.created).toISOString()} ${d0.meta?.githubCommitSha?.slice(0, 7) ?? ""} ${d0.meta?.githubCommitMessage?.split("\n")[0]?.slice(0, 60) ?? ""}` : null,
    project: p.name, id: p.id, firewallStatus: fw.status, enabled: fw.body.firewallEnabled,
    aiBots: m.ai_bots ? `${m.ai_bots.active ? "on" : "off"}:${m.ai_bots.action ?? ""}` : "-",
    botProtection: m.bot_protection ? `${m.bot_protection.active ? "on" : "off"}:${m.bot_protection.action ?? ""}` : "-",
    botFilter: m.bot_filter ? `${m.bot_filter.active ? "on" : "off"}:${m.bot_filter.action ?? ""}` : "-",
    attackMode: p.security?.attackModeEnabled ?? false, uaRules,
  };
  out.push(row);
  console.log(`${row.project}: fw=${row.firewallStatus} aiBots=${row.aiBots} botProtection=${row.botProtection} botFilter=${row.botFilter} attack=${row.attackMode} domains=${row.domains.join(",")} lastProd=${row.lastProd} uaRules=${uaRules.map((r) => r.name).join("|")}`);
}
writeFileSync("aeo-report/firewall.json", JSON.stringify(out, null, 2));
