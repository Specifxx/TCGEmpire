import { NextResponse } from "next/server";
import { loadEarnings } from "@/lib/earnings/sources";
import { loadCosts } from "@/lib/earnings/costs";
import { loadDomains } from "@/lib/earnings/domains";
import { storeAmazonClicks } from "@/lib/earnings/amazon-clicks";
import { storeSearchTest } from "@/lib/earnings/search-test";
import { storeAbTest } from "@/lib/earnings/ab-test";
import { storeExperiments } from "@/lib/earnings/experiments";
import { storePlacements } from "@/lib/earnings/placements";
import { storeSignals } from "@/lib/analytics/signals";
import { storeReportedClicks } from "@/lib/earnings/network-clicks";
import { storeTopClicks } from "@/lib/earnings/top-clicks";
import { storeProductClicks } from "@/lib/earnings/product-clicks";
import { liveRoute } from "@/lib/public-data/live-route";
import { storeAnalytics } from "@/lib/analytics/vercel";
import { readStored, writeStored } from "@/lib/earnings/stored";

// VERCEL'S WEB ANALYTICS LIMIT (2026-12-20; lib/analytics/vercel-budget.ts). The Amazon-clicks read alone was about 340
// queries every three hours (every project, five keys, two windows), the A/B reader about 55, the search test more: with
// the dashboards they spent Vercel's ~400 an hour and every page showed 429s. The readers that query Web Analytics now run
// only when their interval has passed (`earnings:wa-cron-last`), in this order, and each stops at the shared hourly budget.
const WA_EVERY_H: Record<string, number> = { analytics: 6, amazonClicks: 12, searchTest: 12, experiments: 6 };
const LAST_KEY = "wa-cron-last";

// Refreshes the earnings dashboard's stored copy (lib/earnings/stored.ts; DECISIONS.md
// "The earnings dashboard reads a stored copy", 2026-11-06): every reporting API is
// asked once, in parallel, and its answer kept, so /admin/earnings, Empire HQ and the
// owner's emails read figures at most three hours old without waiting on any API.
// Every three hours from vercel.json; the ops monitor's earnings check turns RED when
// a stored copy is over 12 hours old. Answers with status only, never an amount.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function handleGET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  // storeAbTest: the quick view's A/B tests on DexCompare and MTG Compare (lib/earnings/ab-test.ts); idle outside their dates.
  // storeExperiments: the A/B programme (lib/earnings/experiments.ts): every test's counts per arm; idle when none is shown.
  // storeTopClicks: every site's most-clicked items for the dashboard's "What's selling" (lib/earnings/top-clicks.ts), at most once in 20 hours.
  // storeProductClicks: DexCompare's and MTG Compare's buy clicks by product page and network for /admin/earnings/products (lib/earnings/product-clicks.ts), at most once in 20 hours.
  // storeReportedClicks: the networks' own click counts, eBay and Impact (lib/earnings/network-clicks.ts).
  const last = (await readStored<Record<string, number>>([LAST_KEY])).get(LAST_KEY) ?? {};
  const due = (k: string) => Date.now() - (last[k] ?? 0) >= WA_EVERY_H[k] * 3600_000 - 10 * 60_000;
  const idle = { status: "idle" as const };
  const ran = (k: string, r: { status: string }) => {
    if (r.status === "ok") last[k] = Date.now();
    return r;
  };
  // The API-key readers (Stripe, Impact, EPN…) in parallel as before; the Web Analytics readers one after another so
  // the hourly budget is shared out in order (the owner's analytics page first) instead of raced for.
  const apis = Promise.all([loadEarnings(true), loadCosts(true), loadDomains(true)]);
  // The visit signals (lib/analytics/signals.ts) go first: 25 queries, at most once in 20 hours. Behind the big readers they found
  // the hour's budget spent (23 Dec 18:40 and 21:40 UTC) and their day was not read.
  const signals = await storeSignals().catch(() => ({ status: "error" as const }));
  const analyticsRun = due("analytics") ? ran("analytics", await storeAnalytics().catch(() => ({ status: "error" as const }))) : idle;
  const clicks = due("amazonClicks") ? ran("amazonClicks", await storeAmazonClicks()) : idle;
  const search = due("searchTest") ? ran("searchTest", await storeSearchTest()) : idle;
  const xpRun = due("experiments") ? ran("experiments", await storeExperiments().catch(() => ({ status: "error" as const }))) : idle;
  await writeStored(LAST_KEY, last);
  const [[sources, costs, domains], ab, topClicks, productClicks, netClicks, place] = await Promise.all([
    apis,
    storeAbTest(),
    storeTopClicks().catch(() => ({ status: "error" as const })),
    storeProductClicks().catch(() => ({ status: "error" as const })),
    storeReportedClicks().catch(() => ({ status: "error" as const })),
    // The placement table (lib/earnings/placements.ts, boxes and cases plan W1): at most once in 20 hours.
    storePlacements().catch(() => ({ status: "error" as const })),
  ]);
  const status = [...sources.map((s) => ({ key: s.key, status: s.status })), ...costs.filter((c) => !c.entry).map((c) => ({ key: c.key, status: c.status })), { key: "domains", status: domains.status }, { key: "amazon-clicks", status: clicks.status }, { key: "search-test", status: search.status }, { key: "ab-test", status: ab.status }, { key: "top-clicks", status: topClicks.status }, { key: "product-clicks", status: productClicks.status }, { key: "network-clicks", status: netClicks.status }, { key: "experiments", status: xpRun.status }, { key: "web-analytics", status: analyticsRun.status }, { key: "placements", status: place.status }, { key: "signals", status: signals.status }];
  return NextResponse.json({ ok: status.every((s) => s.status !== "error"), seconds: Math.round((Date.now() - started) / 1000), status });
}

// Every cron route is wrapped (tests/public-data.test.ts); this one reads no public data.
export const GET = liveRoute(handleGET);
