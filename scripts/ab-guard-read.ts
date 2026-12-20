// A/B CUT-RULE READ (read-only, branch only). Asks Vercel for every shown test's counts, as the earnings refresh does, and prints
// each line, each site's line, and the cut rule's verdicts. Counts and rates only: no paths, no money. Writes nothing.
import { EXPERIMENTS, experimentCuts, experimentLines, readExperiment, refreshExperiments } from "../src/lib/earnings/experiments";

async function main() {
  const today = process.env.AB_DAY || new Date().toISOString().slice(0, 10);
  const data = await refreshExperiments(today);
  console.log(`STATUS ${data.status} ${data.detail ?? ""}`);
  for (const l of experimentLines(data, today)) console.log(`LINE ${l}`);
  for (const x of EXPERIMENTS.filter((t) => today >= t.from && today <= t.to && t.sites.length > 1))
    for (const s of x.sites) {
      const v = readExperiment(x, data, today, [s]).verdict;
      if (v.kind === "stop") console.log(`SITE-CUT ${x.id} ${s}: ${v.line}`);
    }
  for (const c of experimentCuts(data, today)) console.log(`CUT ${c}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
