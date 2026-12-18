import { NextResponse } from "next/server";
import { loadEarnings } from "@/lib/earnings/sources";
import { loadCosts } from "@/lib/earnings/costs";
import { storeAmazonClicks } from "@/lib/earnings/amazon-clicks";
import { storeSearchTest } from "@/lib/earnings/search-test";
import { storeAbTest } from "@/lib/earnings/ab-test";
import { storeExperiments } from "@/lib/earnings/experiments";
import { storePlacements } from "@/lib/earnings/placements";
import { storeReportedClicks } from "@/lib/earnings/network-clicks";
import { storeTopClicks } from "@/lib/earnings/top-clicks";
import { storeProductClicks } from "@/lib/earnings/product-clicks";
import { liveRoute } from "@/lib/public-data/live-route";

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
  const [sources, costs, clicks, search, ab, topClicks, productClicks, netClicks, xp, place] = await Promise.all([
    loadEarnings(true),
    loadCosts(true),
    storeAmazonClicks(),
    storeSearchTest(),
    storeAbTest(),
    storeTopClicks().catch(() => ({ status: "error" as const })),
    storeProductClicks().catch(() => ({ status: "error" as const })),
    storeReportedClicks().catch(() => ({ status: "error" as const })),
    storeExperiments().catch(() => ({ status: "error" as const })),
    // The placement table (lib/earnings/placements.ts, boxes and cases plan W1): at most once in 20 hours.
    storePlacements().catch(() => ({ status: "error" as const })),
  ]);
  const status = [...sources.map((s) => ({ key: s.key, status: s.status })), ...costs.filter((c) => !c.entry).map((c) => ({ key: c.key, status: c.status })), { key: "amazon-clicks", status: clicks.status }, { key: "search-test", status: search.status }, { key: "ab-test", status: ab.status }, { key: "top-clicks", status: topClicks.status }, { key: "product-clicks", status: productClicks.status }, { key: "network-clicks", status: netClicks.status }, { key: "experiments", status: xp.status }, { key: "placements", status: place.status }];
  return NextResponse.json({ ok: status.every((s) => s.status !== "error"), seconds: Math.round((Date.now() - started) / 1000), status });
}

// Every cron route is wrapped (tests/public-data.test.ts); this one reads no public data.
export const GET = liveRoute(handleGET);
