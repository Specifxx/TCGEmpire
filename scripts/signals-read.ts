// One-off, branch only, read-only: do the visit signals arrive? Reads stored copies (never Vercel); prints counts, no search words.
import { findings, loadSignals, signalProblems, SIGNAL_SITES } from "../src/lib/analytics/signals";
import { credentials, get, listProjects } from "../src/lib/analytics/vercel";
import { siteForProject } from "../src/lib/earnings/sites";
import { valueCounts } from "../src/lib/earnings/search-test";
import { prisma } from "../src/lib/db";
import { readStored } from "../src/lib/earnings/stored";
import { PLACEMENTS_KEY, type PlacementsData } from "../src/lib/earnings/placements";

const sum = (o: Record<string, number> = {}) => Object.values(o).reduce((a, n) => a + n, 0);
async function main() {
  const d = await loadSignals();
  console.log(`SIGNALS ${d ? `${d.status} fetched ${new Date(d.fetchedAt).toISOString()} ${d.since}..${d.until} weeks=${d.weeks.length}` : "none"}`);
  for (const site of Object.keys(SIGNAL_SITES)) {
    const s = d?.sites[site];
    if (!s) { console.log(`SITE ${site} absent`); continue; }
    const by: Record<string, number> = {};
    for (const [k, v] of Object.entries(s.steps)) by[k.split(":")[2]] = (by[k.split(":")[2]] ?? 0) + v;
    console.log(`SITE ${site} steps=${JSON.stringify(by)} lcp=${sum(s.lcp)} inp=${sum(s.inp)} cls=${sum(s.cls)} missWords=${Object.keys(s.misses).length} misses=${sum(s.misses)}`);
    console.log(`CELLS ${site} ${JSON.stringify(s.steps)}`);
  }
  if (d) for (const f of findings(d.sites)) console.log(`FIND ${f.site} ${f.kind} ${f.kind === "search" ? `size ${f.size}` : f.says}`);
  // What the ops check would say once every site is due (it stays quiet for three days after a site's first release).
  console.log(`PROBLEMS 28 Dec view: ${JSON.stringify(signalProblems(d, Date.parse("2026-12-28T00:00:00Z")))}`);
  const p = (await readStored<PlacementsData>([PLACEMENTS_KEY])).get(PLACEMENTS_KEY);
  console.log(`PLACEMENTS ${p ? `${p.status} ${new Date(p.fetchedAt).toISOString()} ${p.since}..${p.until}` : "none"}; cam views=${JSON.stringify(p?.views.cc ?? null)} clicks=${JSON.stringify(p?.clicks.cc ?? null)}`);
  // Why a refresh did or did not happen: the readers' last runs, the breaker, and the queries counted per hour.
  const st = await readStored<Record<string, unknown>>(["vercel-wa-state", "wa-cron-last"]);
  console.log(`STATE ${JSON.stringify({ ...st.get("vercel-wa-state"), lastDetail: undefined })}`);
  console.log(`LAST ${JSON.stringify(Object.fromEntries(Object.entries(st.get("wa-cron-last") ?? {}).map(([k, v]) => [k, new Date(Number(v)).toISOString()])))}`);
  const hours = await prisma.counter.findMany({ where: { key: { startsWith: "vercel-wa:" } }, select: { key: true, value: true }, orderBy: { key: "asc" } });
  console.log(`HOURS ${hours.map((h) => `${h.key.slice(-4)}=${h.value}`).join(" ")}`);
  // Six queries, once, through the shared budget: does `until` cover its own day, and did 22 Dec have any visit steps?
  const cred = credentials();
  const project = cred && (await listProjects(cred.token, cred.team)).find((x) => siteForProject(x.name) === "mtg");
  if (cred && project) {
    const ask = (event: string, by: string, since: string, until: string) =>
      get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: project.id, since, until, by, limit: "100", ...(event ? { filter: `eventName eq '${event}'` } : {}) }, cred.token);
    const total = async (event: string, since: string, until: string) => [...valueCounts(await ask(event, event === "visit_step" ? "eventData/k" : "eventData/retailer", since, until)).values()].reduce((a, n) => a + n, 0);
    console.log(`UNTIL buy_click 21..21 ${await total("buy_click", "2026-12-21", "2026-12-21")}; 21..22 ${await total("buy_click", "2026-12-21", "2026-12-22")}; 21..21T23:59 ${await total("buy_click", "2026-12-21", "2026-12-21T23:59:59Z")}`);
    console.log(`STEPS 22..22 ${await total("visit_step", "2026-12-22", "2026-12-22")}; 22..23T23:59 ${await total("visit_step", "2026-12-22", "2026-12-23T23:59:59Z")}`);
    console.log(`NAMES ${JSON.stringify(await ask("", "eventName", "2026-12-22", "2026-12-24")).slice(0, 1800)}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error(e instanceof Error ? e.name : "failed"); process.exit(1); });
