// READ-ONLY: the boxes-and-cases home read (owner, 18 Dec; read 25 Dec). Per card-site project: home-page pageviews,
// visitors, buy_click and buy_click by retailer on the home paths, for the days after each site's release vs the same
// number of days before; plus the hb1 (home_box) and op-hb1 (op_hb1) events by k. Aggregate counts and public paths only.
const token = process.env.VERCEL_ANALYTICS_TOKEN || process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no token"); process.exit(0); }
const get = async (p, q) => {
  const u = new URL(`https://api.vercel.com${p}`);
  for (const [k, v] of Object.entries({ ...(team ? { teamId: team } : {}), ...q })) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60000) });
  const t = await r.text();
  try { return { status: r.status, json: JSON.parse(t) }; } catch { return { status: r.status, json: null, text: t.slice(0, 300) }; }
};
// [project name regex, after-window start, after-window end (exclusive)]; the before-window is the same length just before the
// after-window start minus one buffer day (the release day itself is left out of both, except Rift, released 18 Dec ~01:20Z).
const SITES = [
  ["rift", /^(tcg-empire|riftcompare)/i, "2026-12-18", "2026-12-24", "2026-12-12"],
  ["op", /^(opcompare|op-compare)/i, "2026-12-22", "2026-12-24", "2026-12-15"],
  ["mtg", /^mtgcompare/i, "2026-12-19", "2026-12-24", "2026-12-13"],
  ["tcgp", /^(tcgcompare|tcgprices)/i, "2026-12-19", "2026-12-24", "2026-12-13"],
  ["lorcana", /^lorcana/i, "2026-12-19", "2026-12-24", "2026-12-13"],
  ["cyberpunk", /^cyberpunk/i, "2026-12-19", "2026-12-24", "2026-12-13"],
  ["gundam", /^gundam/i, "2026-12-19", "2026-12-24", "2026-12-13"],
];
const HOME = /^\/((au|uk|ca|eu|sg|us|nz)\/?)?$/;
const addDays = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const rowsOf = (r) => (Array.isArray(r.json?.data) ? r.json.data : []);
const keyOf = (row, pref) => Object.entries(row).find(([k]) => k.toLowerCase().startsWith(pref.toLowerCase()))?.[1];
const pr = await get("/v9/projects", { limit: "100" });
const all = pr.json?.projects ?? [];
console.log(`projects ${pr.status}: ${all.map((p) => p.name).join(", ")}`);
const out = [];
for (const [site, re, aFrom, aTo, bFrom] of SITES) {
  const proj = all.filter((p) => re.test(p.name));
  if (!proj.length) { out.push(`\n## ${site}: no project`); continue; }
  const n = daysBetween(aFrom, aTo);
  const wins = [["before", bFrom, addDays(bFrom, n)], ["after", aFrom, aTo]];
  for (const p of proj) {
    out.push(`\n## ${site} (${p.name}), ${n} days per window`);
    for (const [label, since, until] of wins) {
      const v = await get("/v1/query/web-analytics/visits/aggregate", { projectId: p.id, since, until, by: "requestPath", limit: "100" });
      const vr = rowsOf(v).filter((r) => HOME.test(String(keyOf(r, "requestPath") ?? "")));
      const pv = vr.reduce((a, r) => a + (Number(r.pageviews) || 0), 0);
      const vis = vr.reduce((a, r) => a + (Number(r.visitors) || 0), 0);
      const e = await get("/v1/query/web-analytics/events/aggregate", { projectId: p.id, since, until, by: "requestPath", limit: "100", filter: "eventName eq 'buy_click'" });
      const er = rowsOf(e).filter((r) => HOME.test(String(keyOf(r, "requestPath") ?? "")));
      const clicks = er.reduce((a, r) => a + (Number(r.count ?? r.visitors) || 0), 0);
      // Paid split: buy_click on each home path by retailer.
      const paths = er.map((r) => String(keyOf(r, "requestPath")));
      const ret = {};
      for (const path of paths) {
        const x = await get("/v1/query/web-analytics/events/aggregate", { projectId: p.id, since, until, by: "eventData/retailer", limit: "100", filter: `eventName eq 'buy_click' and requestPath eq '${path}'` });
        for (const r of rowsOf(x)) { const k = String(keyOf(r, "eventData") ?? "?").toLowerCase(); ret[k] = (ret[k] || 0) + (Number(r.count ?? r.visitors) || 0); }
      }
      const paid = Object.entries(ret).filter(([k]) => /tcgplayer|ebay|amazon|impact/.test(k)).reduce((a, [, c]) => a + c, 0);
      const per100 = (x) => (vis ? ((100 * x) / vis).toFixed(1) : "-");
      out.push(`  ${label} ${since}..${until}: status v${v.status}/e${e.status}${v.status !== 200 ? " " + JSON.stringify(v.json ?? v.text).slice(0, 200) : ""} home pageviews ${pv}, visitors ${vis}, buy ${clicks} (${per100(clicks)}/100 visitors), paid ${paid} (${per100(paid)}/100); paths ${vr.map((r) => keyOf(r, "requestPath") + ":" + r.visitors).join(" ")}; retailers ${JSON.stringify(ret)}`);
    }
    const ev = site === "rift" ? "home_box" : site === "op" ? "op_hb1" : null;
    if (ev) {
      const k = await get("/v1/query/web-analytics/events/aggregate", { projectId: p.id, since: "2026-12-18", until: "2026-12-24", by: "eventData/k", limit: "100", filter: `eventName eq '${ev}'` });
      out.push(`  ${ev} by k 18..24 Dec (${k.status}): ${rowsOf(k).map((r) => `${keyOf(r, "eventData")}=${r.count ?? r.visitors}`).join(" ")}`);
    }
  }
}
const text = out.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) (await import("node:fs")).appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n");
