import { NextResponse } from "next/server";
import { runGiveawayDraws } from "@/lib/giveaway-run";
import { syncEbayBonus } from "@/lib/ebay-bonus-server";
import { scrubSecrets } from "@/lib/earnings/sources";
import { liveRoute } from "@/lib/public-data/live-route";

// The giveaway draws (lib/giveaway-run.ts), called every six hours by .github/workflows/giveaway-draw.yml with
// Authorization: Bearer <CRON_SECRET>. First reads eBay's report for the purchase bonus (lib/ebay-bonus-server.ts), so a draw sees
// today's purchases; if that read fails the draws still run and the answer is a 502, which turns the job (and the ops monitor)
// red. ?dry=1 decides and answers but writes and sends nothing.
export const dynamic = "force-dynamic";
export const maxDuration = 180;

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const dryRun = new URL(req.url).searchParams.get("dry") === "1";
  try {
    const ebay = await syncEbayBonus({ dryRun }).catch((e: unknown) => ({ error: scrubSecrets(e instanceof Error ? e.message : "failed").slice(0, 160) }));
    const lines = await runGiveawayDraws({ dryRun });
    const ok = !("error" in ebay);
    return NextResponse.json({ ok, dryRun, ebay, lines }, { status: ok ? 200 : 502 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "draw failed" }, { status: 500 });
  }
}

export const GET = liveRoute(handle);
export const POST = liveRoute(handle);
