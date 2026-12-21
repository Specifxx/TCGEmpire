// READ-ONLY: which pages AI assistants send people to (ai_referral event, `page` and `assistant`), per flagship project,
// last 7 days (to yesterday) and the 7 before. Aggregate counts and public paths only. Changes nothing.
const token = process.env.VERCEL_ANALYTICS_TOKEN || process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no token"); process.exit(0); }
const H = { authorization: `Bearer ${token}` };
const get = async (p, q) => {
  const u = new URL(`https://api.vercel.com${p}`);
  for (const [k, v] of Object.entries({ ...(team ? { teamId: team } : {}), ...q })) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: H, signal: AbortSignal.timeout(60000) });
  const t = await r.text();
  try { return { status: r.status, json: JSON.parse(t) }; } catch { return { status: r.status, json: null, text: t.slice(0, 300) }; }
};
const day = (o) => new Date(Date.now() + o * 86400000).toISOString().slice(0, 10);
const WINDOWS = [["this", day(-7), day(0)], ["prev", day(-14), day(-7)]];
const WANT = /^(dexcompare|dex-compare|mtgcompare|tcg-empire|riftcompare|opcompare|op-compare|tcgcompare|tcgprices|scentcompare|compareempiretake2|kaeyoung)/i;
const pr = await get("/v9/projects", { limit: "100" });
const projects = (pr.json?.projects ?? []).filter((p) => WANT.test(p.name));
console.log(`projects ${pr.status}: ${projects.map((p) => p.name).join(", ")}`);
const out = [];
for (const p of projects) {
  for (const [label, since, until] of WINDOWS) {
    for (const by of ["eventData/page", "eventData/assistant"]) {
      const r = await get("/v1/query/web-analytics/events/aggregate", { projectId: p.id, since, until, limit: "100", by, filter: "eventName eq 'ai_referral'" });
      const rows = Array.isArray(r.json?.data) ? r.json.data : [];
      const pairs = rows.map((row) => [Object.entries(row).find(([k]) => k.toLowerCase().startsWith("eventdata"))?.[1] ?? "?", Number(row.count ?? row.visitors) || 0])
        .sort((a, b) => b[1] - a[1]);
      const total = pairs.reduce((a, [, n]) => a + n, 0);
      out.push(`\n## ${p.name} ${label} (${since}..${until}) by ${by}: ${r.status} total ${total}${r.status !== 200 ? " " + JSON.stringify(r.json ?? r.text).slice(0, 200) : ""}`);
      for (const [k, n] of pairs.slice(0, 25)) out.push(`  ${n}\t${k}`);
    }
  }
}
const text = out.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) (await import("node:fs")).appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n");
