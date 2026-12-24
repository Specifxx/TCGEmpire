// One-off, branch only, read-only: do the visit signals arrive? Reads stored copies (never Vercel); prints counts, no search words.
import { findings, loadSignals, signalProblems, SIGNAL_SITES } from "../src/lib/analytics/signals";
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
  process.exit(0);
}
main().catch((e) => { console.error(e instanceof Error ? e.name : "failed"); process.exit(1); });
