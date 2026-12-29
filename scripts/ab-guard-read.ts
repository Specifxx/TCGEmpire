// A/B CUT-RULE READ (read-only, branch only). Reads the STORED copy of the A/B counts (the earnings refresh's last good read,
// one small database row) and prints each line and the cut rule's verdicts. Never asks Vercel (one hourly budget, CLAUDE.md).
import { EXPERIMENTS, experimentCuts, experimentLines, loadExperiments, readExperiment } from "../src/lib/earnings/experiments";

async function main() {
  const today = process.env.AB_DAY || new Date().toISOString().slice(0, 10);
  const data = await loadExperiments();
  console.log(`STORED ${data ? `${data.status} fetched ${new Date(data.fetchedAt).toISOString()}` : "none"}`);
  for (const l of experimentLines(data, today)) console.log(`LINE ${l}`);
  for (const x of EXPERIMENTS.filter((t) => today >= t.from && today <= t.to && t.sites.length > 1 && !t.endedByOwner))
    for (const s of x.sites) {
      const v = readExperiment(x, data, today, [s]).verdict;
      if (v.kind === "stop") console.log(`SITE-CUT ${x.id} ${s}: ${v.line}`);
    }
  for (const c of experimentCuts(data, today)) console.log(`CUT ${c}`);
  // Raw counts for the uneven-arm check (s1, wt1, and a balanced reference), per site.
  for (const [key, m] of Object.entries(data?.counts ?? {}))
    for (const [k, n] of Object.entries(m)) if (/^[a-z0-9-]+:/.test(k)) console.log(`RAW ${key} ${k} ${n}`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
// rerun 2026-12-29T22:00:51Z
