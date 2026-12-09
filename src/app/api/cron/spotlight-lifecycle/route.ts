import { NextResponse } from "next/server";
import { runSpotlightLifecycle } from "@/lib/sister-ads/server";
import { liveRoute } from "@/lib/public-data/live-route";

// The daily Store spotlight job (lib/sister-ads/server.ts runSpotlightLifecycle): a spotlight ending within four days with nothing
// after it gets its views and clicks and an offer of the next four weeks by email. Never a charge. Called by
// .github/workflows/spotlight-lifecycle.yml with Authorization: Bearer <CRON_SECRET>; ?dry=1 decides and sends nothing.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const dryRun = new URL(req.url).searchParams.get("dry") === "1";
  try {
    const r = await runSpotlightLifecycle({ dryRun });
    return NextResponse.json({ ok: r.failed.length === 0, ...r }, { status: r.failed.length ? 500 : 200 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "spotlight lifecycle failed" }, { status: 500 });
  }
}

export const GET = liveRoute(handle);
export const POST = liveRoute(handle);
