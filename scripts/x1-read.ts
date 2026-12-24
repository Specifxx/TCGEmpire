// x1 READ (read-only, branch only): the stored A/B lines for x1 plus a few Vercel event counts for the split card.
import { credentials, get, listProjects } from "../src/lib/analytics/vercel";
import { experimentLines, loadExperiments } from "../src/lib/earnings/experiments";
import { siteForProject } from "../src/lib/earnings/sites";
import { valueCounts } from "../src/lib/earnings/search-test";

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const data = await loadExperiments().catch((e) => { console.log("STORED error", String(e).slice(0, 120)); return null; });
  console.log(`STORED ${data ? `${data.status} fetched ${new Date(data.fetchedAt).toISOString()}` : "none"}`);
  for (const l of experimentLines(data, today)) if (/x1 \(|^\s+(Dex|MTG):/.test(l) || l.includes("x1")) console.log(`LINE ${l}`);
  for (const [key, m] of Object.entries(data?.counts ?? {})) for (const [k, n] of Object.entries(m)) if (k.startsWith("x1:")) console.log(`RAW ${key} ${k} ${n}`);
  const cred = credentials();
  if (!cred) { console.log("VERCEL not configured"); return; }
  const projects = (await listProjects(cred.token, cred.team)).map((p) => ({ ...p, site: siteForProject(p.name) })).filter((p) => p.site === "dex" || p.site === "mtg");
  const since = "2026-12-17", until = today;
  const qs: [string, string, string][] = [
    ["split", "eventData/k", "eventName eq 'split'"],
    ["share", "eventData/kind", "eventName eq 'share'"],
    ["share_visit", "eventData/medium", "eventName eq 'share_visit'"],
  ];
  for (const p of projects)
    for (const [ev, by, filter] of qs) {
      try {
        const m = valueCounts(await get("/v1/query/web-analytics/events/aggregate", { teamId: cred.team, projectId: p.id, since, until, by, limit: "50", filter }, cred.token));
        console.log(`EV ${p.site} ${p.name} ${ev} ${JSON.stringify(Object.fromEntries(m))}`);
      } catch (e) { console.log(`EV ${p.site} ${ev} error ${String(e).slice(0, 120)}`); }
    }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
