// READ-ONLY, ONE-OFF (22 Dec 2026): what each marketing source and campaign brought, per flagship, in three eras
// around the move to TCG Prices. Counts and public campaign names only. At most ~55 queries, stops at the first 429,
// never retries (DECISIONS.md 2026-12-20, "Web Analytics API: one hourly budget"). Deleted after the read.
const token = process.env.VERCEL_ANALYTICS_TOKEN || process.env.VERCEL_API_TOKEN;
const team = process.env.VERCEL_TEAM_ID;
if (!token) { console.log("no token"); process.exit(0); }
let sent = 0, stop = false;
const get = async (p, q) => {
  if (stop || sent >= 58) return { status: 0, json: null, text: "skipped" };
  sent++;
  const u = new URL(`https://api.vercel.com${p}`);
  for (const [k, v] of Object.entries({ ...(team ? { teamId: team } : {}), ...q })) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60000) }).catch((e) => ({ status: -1, text: async () => String(e) }));
  const t = await r.text();
  if (r.status === 429) stop = true;
  try { return { status: r.status, json: JSON.parse(t) }; } catch { return { status: r.status, json: null, text: t.slice(0, 300) }; }
};
const WINDOWS = [["before", "2026-10-01", "2026-11-14"], ["launch", "2026-11-14", "2026-11-28"], ["after", "2026-11-28", "2026-12-22"]];
const WANT = /^(dexcompare|dex-compare|mtgcompare|tcg-empire|riftcompare|opcompare|op-compare|tcgcompare|tcgprices)$/i;
const pr = await get("/v9/projects", { limit: "100" });
const all = pr.json?.projects ?? [];
console.log(`projects ${pr.status}: ${all.map((p) => p.name).join(", ")}`);
const projects = all.filter((p) => WANT.test(p.name));
console.log(`reading: ${projects.map((p) => p.name).join(", ")}`);
const VISITS = "/v1/query/web-analytics/visits/aggregate", EVENTS = "/v1/query/web-analytics/events/aggregate";
const names = { ref: ["referrerHostname", "referrer_hostname", "referrerHost", "referrer"], utm: ["utmCampaign", "utm_campaign", "utmcampaign"] };
const good = {};
const out = [];
const show = (title, r, n = 40) => {
  const rows = Array.isArray(r.json?.data) ? r.json.data : [];
  out.push(`\n## ${title}: ${r.status} rows ${rows.length}${r.status !== 200 ? " " + JSON.stringify(r.json ?? r.text).slice(0, 220) : ""}`);
  if (rows[0]) out.push(`  keys ${Object.keys(rows[0]).join(",")}`);
  const val = (row) => Number(row.visitors ?? row.count ?? row.total ?? 0) || 0;
  const key = (row) => Object.entries(row).filter(([k]) => !/^(visitors|pageviews|count|total|bounceRate|events)$/i.test(k)).map(([, v]) => (typeof v === "object" ? JSON.stringify(v) : String(v))).join("|");
  for (const row of [...rows].sort((a, b) => val(b) - val(a)).slice(0, n)) out.push(`  ${val(row)}\t${Number(row.pageviews ?? 0) || ""}\t${key(row)}`);
};
const grouped = async (path, kind, base) => {
  for (const name of good[kind] ? [good[kind]] : names[kind]) {
    const r = await get(path, { ...base, by: name, limit: "100" });
    if (r.status === 200) { good[kind] = name; return r; }
    if (r.status === 429 || r.status === 0) return r;
    out.push(`  (${name} refused ${r.status} ${JSON.stringify(r.json ?? r.text).slice(0, 160)})`);
  }
  return { status: 400, json: null, text: "no name worked" };
};
for (const p of projects) {
  for (const [label, since, until] of WINDOWS) {
    const base = { projectId: p.id, since, until };
    show(`${p.name} ${label} ${since}..${until} VISITS by referrer`, await grouped(VISITS, "ref", base), 30);
    show(`${p.name} ${label} VISITS by campaign`, await grouped(VISITS, "utm", base), 45);
    show(`${p.name} ${label} BUY CLICKS by referrer`, await grouped(EVENTS, "ref", { ...base, filter: "eventName eq 'buy_click'" }), 15);
  }
}
out.push(`\nqueries sent ${sent}${stop ? " (stopped at a 429)" : ""}`);
console.log(out.join("\n"));
