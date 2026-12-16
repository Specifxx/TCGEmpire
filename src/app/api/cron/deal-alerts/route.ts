import { NextResponse } from "next/server";
import { runDealAlerts } from "@/lib/deal-alerts-run";
import { liveRoute } from "@/lib/public-data/live-route";

// The Premium deal-alert run (lib/deal-alerts.ts). Called by .github/workflows/refresh-prices.yml after each
// scheduled price import, with Authorization: Bearer <CRON_SECRET>. ?dry=1 counts without sending or writing;
// before DEAL_ALERT_SENDS_FROM (27 Dec 2026) every run is dry.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

async function handleGET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runDealAlerts({ dryRun: new URL(req.url).searchParams.get("dry") === "1" });
    return NextResponse.json({ ok: true, ...summary });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "deal alert run failed" }, { status: 500 });
  }
}

// Reads the latest import, not the last release (lib/public-data/live-route.ts), like the other alert runs.
export const GET = liveRoute(handleGET);
