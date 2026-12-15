import { NextResponse } from "next/server";
import { runXmasLastWeek } from "@/lib/xmas-last-week-email";
import { liveRoute } from "@/lib/public-data/live-route";

// The one-off "Last week to order card gifts for Christmas" email (lib/xmas-last-week-email.ts), run by
// xmas-last-week-email.yml. CRON_SECRET only, fails closed. A dry run unless ?dry=0.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = new URL(req.url).searchParams;
  const dryRun = p.get("dry") !== "0";
  const limitRaw = Number(p.get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 300) : undefined;
  const result = await runXmasLastWeek({ dryRun, limit });
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}

export const POST = liveRoute(handle);
