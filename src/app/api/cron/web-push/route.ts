import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { runWebPush, webPushHasFailure } from "@/lib/web-push/run";
import { liveRoute } from "@/lib/public-data/live-route";

// The twice-daily web push send (lib/web-push/run.ts), called by .github/workflows/web-push.yml with Authorization: Bearer <CRON_SECRET>.
// ?dry=1 decides and counts but sends and writes nothing. The answer carries the subscriber counts per topic (the opt-in count).
export const dynamic = "force-dynamic";
export const maxDuration = 120;

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const dryRun = new URL(req.url).searchParams.get("dry") === "1";
  try {
    const summary = await runWebPush({ db: prisma, dryRun });
    const failed = webPushHasFailure(summary);
    return NextResponse.json({ ok: !failed, ...summary }, { status: failed ? 500 : 200 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "web push run failed" }, { status: 500 });
  }
}

// Private tables only; liveRoute keeps any public read on Neon, like every cron.
export const GET = liveRoute(handle);
export const POST = liveRoute(handle);
