// AEO thread, 18 Dec 2026. Owner's card press "Unblock with page limits" (decision cmsg_011AYd2hoQtZFjimJcnW7myJSAz5Zth21TRqeg6vXM9P6s).
// The flagships' hand-made Vercel firewall rules denied GPTBot and Amazonbot everywhere, and "Block scrapers" denied
// meta-externalagent although robots.txt invites Meta's crawler (13 Dec). This narrows both to the heavy paths only:
// those three crawlers stay denied on single-card pages, /api/ and image optimisation, and may read everything else.
// Idempotent: it sets the rules to the same shape every run. Read-only without APPLY=1.
// Roll back: in each project's Vercel Firewall, set the rule's path condition off (or re-add the names to "Block scrapers").
const token = process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
const APPLY = process.env.APPLY === "1";
if (!token) { console.log("no VERCEL_API_TOKEN"); process.exit(0); }
const HEAVY = {
  riftcompare: "^/(card/|api/|_next/image)",
  opcompare: "^/(card/|api/|_next/image)",
  mtgcompare: "^/(card-prices/[^/]+/[^/]+|api/|_next/image)",
  dexcompare: "^/(api/|_next/image)",
  // Owner's second card 18 Dec ("Allow it, card pages excluded", cmsg_011AYd2hoQtZFjimJcnW7myJMmkkz3MtKsUg8CMGtcpbo4): the smaller
  // sites (sealed only or static; on the sealed sites /card/<slug> IS the sealed product page, so only /api/ and images are denied) let Meta's crawler in too; /api/ and image optimisation stay denied.
  "lorcana-compare": "^/(api/|_next/image)",
  cyberpunkcompare: "^/(api/|_next/image)",
  "gundam-compare": "^/(api/|_next/image)",
  ygocompare: "^/(api/|_next/image)",
  wargamecompare: "^/(api/|_next/image)",
  kaeyoung: "^/(api/|_next/image)",
  compareempiretake2: "^/(api/|_next/image)",
};
const api = async (method, path, body) => {
  const r = await fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}${team ? `teamId=${team}` : ""}`, {
    method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const projects = (await api("GET", "/v9/projects?limit=100")).body.projects ?? [];
let failed = false;
for (const [name, heavy] of Object.entries(HEAVY)) {
  const p = projects.find((x) => x.name === name);
  if (!p) { console.log(`${name}: project not found`); continue; }
  const cfg = (await api("GET", `/v1/security/firewall/config/active?projectId=${p.id}`)).body;
  const rules = cfg.rules ?? [];
  const updates = [];
  const ai = rules.find((r) => r.name === "Block GPTBot + Amazonbot" || r.name === "AI crawlers: heavy paths only");
  const bots = ["GPTBot", "Amazonbot", "meta-externalagent", "Meta-ExternalAgent"];
  const aiValue = {
    name: "AI crawlers: heavy paths only",
    description: "AEO 2026-12-18 (owner's card): GPTBot, Amazonbot and Meta's crawler may read pages; denied only on single-card pages, /api/ and image optimisation (cost).",
    active: true,
    conditionGroup: bots.map((b) => ({ conditions: [{ type: "user_agent", op: "sub", value: b }, { type: "path", op: "re", value: heavy }] })),
    action: { mitigate: { action: "deny", rateLimit: null, redirect: null, actionDuration: null } },
  };
  updates.push(ai ? { action: "rules.update", id: ai.id, value: aiValue } : { action: "rules.insert", id: null, value: aiValue });
  const scr = rules.find((r) => r.name === "Block scrapers");
  if (scr) {
    const cg = JSON.parse(JSON.stringify(scr.conditionGroup));
    let changed = false;
    for (const g of cg) for (const c of g.conditions) {
      if (c.type === "user_agent" && typeof c.value === "string" && /meta-externalagent/i.test(c.value)) {
        c.value = c.value.replace(/\|?(meta-externalagent|Meta-ExternalAgent)/g, "").replace(/\(\|/, "(");
        changed = true;
      }
    }
    if (changed) updates.push({ action: "rules.update", id: scr.id, value: { name: scr.name, description: scr.description ?? "", active: scr.active !== false, conditionGroup: cg, action: scr.action } });
  }
  for (const u of updates) {
    console.log(`${name}: ${u.action} ${u.value.name} -> ${JSON.stringify(u.value.conditionGroup).slice(0, 400)}`);
    if (!APPLY) continue;
    const r = await api("PATCH", `/v1/security/firewall/config?projectId=${p.id}`, u);
    console.log(`  ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
    if (r.status >= 300) failed = true;
  }
}
process.exit(failed ? 1 : 0);
