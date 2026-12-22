// QUICK VIEW READ (read-only, branch only). Prints what quick views carry on Rift, Dex, MTG and TCG Prices: stored placement
// clicks/views, stored earnings by tag, stored k1 counts, stored site visitors, plus a handful of Vercel calls (Rift
// quickview_open, product-page views). Changes nothing.
import { loadPlacements } from "../src/lib/earnings/placements";
import { loadEarnings } from "../src/lib/earnings/sources";
import { loadExperiments } from "../src/lib/earnings/experiments";
import { loadAnalytics, credentials, get, listProjects } from "../src/lib/analytics/vercel";
import { siteForProject } from "../src/lib/earnings/sites";
import { toDisplay } from "../src/lib/earnings/core";

const SITES = ["rc", "dex", "mtg", "tcgprices"];
const today = new Date().toISOString().slice(0, 10);
const back = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

async function main() {
  if (!process.env.SKIP_STORED) {
  const pl = await loadPlacements();
  console.log(`PLACEMENTS ${pl?.status} ${pl?.since}..${pl?.until}`);
  for (const s of SITES) {
    const v = pl?.views[s] ?? {}, c = pl?.clicks[s] ?? {};
    for (const k of new Set([...Object.keys(v), ...Object.keys(c)])) console.log(`PL ${s} ${k} views=${v[k] ?? 0} clicks=${c[k] ?? 0}`);
  }
  const an = await loadAnalytics();
  for (const s of an.sites.filter((x) => SITES.includes(x.key))) {
    const pts = (s as unknown as { daily?: { t: string; visitors: number; pageviews: number; clicks: number }[] }).daily ?? [];
    const last = pts.filter((p) => p.t >= back(14) && p.t < today);
    const sum = (k: "visitors" | "pageviews" | "clicks") => last.reduce((a, p) => a + p[k], 0);
    console.log(`AN ${s.key} days=${last.length} visitorsDaySum=${sum("visitors")} pageviews=${sum("pageviews")} buyclicks=${sum("clicks")} keys=${Object.keys(s).join(",")}`);
  }
  const ex = await loadExperiments();
  for (const [key, m] of Object.entries(ex?.counts ?? {})) for (const [k, n] of Object.entries(m)) if (/^k1:/.test(k)) console.log(`K1 ${key} ${k} ${n}`);
  const src = await loadEarnings();
  for (const r of src.filter((x) => x.key === "ebay" || x.key === "tcgplayer")) {
    const m = new Map<string, { a: number; n: number }>();
    for (const t of r.tags ?? []) {
      if (t.day < back(30)) continue;
      const e = m.get(t.tag) ?? { a: 0, n: 0 };
      e.a += toDisplay(t.cents + (t.pendingCents ?? 0), t.currency, "AUD");
      e.n += t.sales;
      m.set(t.tag, e);
    }
    const tot = [...m.values()].reduce((a, e) => a + e.a, 0);
    console.log(`EARN ${r.key} status=${r.status} total30=${(tot / 100).toFixed(2)}`);
    for (const [tag, e] of [...m].sort((a, b) => b[1].a - a[1].a)) if (e.a >= 100) console.log(`TAG ${r.key} ${tag} A$${(e.a / 100).toFixed(2)} sales=${e.n}`);
  }
  }
  const cred = credentials();
  if (!cred) return console.log("NO VERCEL");
  const projects = (await listProjects(cred.token, cred.team)).map((p) => ({ ...p, site: siteForProject(p.name) })).filter((p) => SITES.includes(p.site));
  const since = back(14);
  for (const p of projects) {
    const q = (path: string, extra: Record<string, string>) => get(path, { teamId: cred.team, projectId: p.id, since, until: today, limit: "100", ...extra }, cred.token).catch((e) => ({ err: String(e).slice(0, 200) }));
    console.log(`PROJ ${p.site} ${p.name}`);
    if (p.site === "rc") {
      for (const ev of ["quickview_open", "buy_click"]) {
        const r = await q("/v1/query/web-analytics/events/aggregate", { by: "eventData/page_type", filter: `eventName eq '${ev}'` });
        console.log(`RCPT ${ev} ${JSON.stringify(r).slice(0, 1500)}`);
      }
    }
    const ev = await q("/v1/query/web-analytics/events/aggregate", { by: "eventName" });
    console.log(`EVENTS ${p.site} ${JSON.stringify(ev).slice(0, 3000)}`);
    const tot = await q("/v1/query/web-analytics/visits/aggregate", { by: "deviceType" });
    const bc = await q("/v1/query/web-analytics/events/aggregate", { by: "deviceType", filter: "eventName eq 'buy_click'" });
    console.log(`BUYDEV ${p.site} ${JSON.stringify(bc).slice(0, 800)}`);
    console.log(`VISITS ${p.site} ${JSON.stringify(tot).slice(0, 800)}`);
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
