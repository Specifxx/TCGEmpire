/**
 * The Premium A/B lines (pab*) from the stored A/B read (lib/earnings/experiments.ts, kept by the earnings-refresh cron), printed
 * for the Premium team's Monday call. Read-only, counts per arm only. Added 2026-12-28: the Monday report email that used to
 * carry these lines is off (owner, 2026-12-27: no emails), so premium-origins.yml prints them instead.
 */
import { experimentLines, loadExperiments } from "../src/lib/earnings/experiments";

async function main() {
  const data = await loadExperiments();
  const today = new Date().toISOString().slice(0, 10);
  const age = data?.fetchedAt ? `${Math.round((Date.now() - data.fetchedAt) / 3_600_000)}h old` : "missing";
  const lines = experimentLines(data, today).filter((l) => / pab\d+ \(/.test(l));
  const out = [`Premium A/B (stored read ${age}, status ${data?.status ?? "none"})`, ...(lines.length ? lines : ["no Premium test shown today"])];
  for (const l of out) console.log(l);
  console.log(`::notice title=premium-ab::${out.join(" || ").slice(0, 3800)}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(0);
  },
);
