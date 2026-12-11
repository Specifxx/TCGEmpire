import { NextResponse } from "next/server";
import { runWatchStarter } from "@/lib/watch-starter-server";
import { MAX_BATCH } from "@/lib/watch-starter";
import { liveRoute } from "@/lib/public-data/live-route";

// The one-off "Pick one to watch" email (lib/watch-starter.ts), run by watch-starter-send.yml. CRON_SECRET only,
// fails closed. mode=dry (default) counts and shows the picks; mode=test sends one to an admin's own address
// (?to=); mode=send sends a batch (?limit=, at most MAX_BATCH; ?site= one site).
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
  const m = p.get("mode");
  const mode = m === "send" || m === "test" ? m : "dry";
  const limitRaw = Number(p.get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), MAX_BATCH) : undefined;
  const result = await runWatchStarter({ mode, limit, site: p.get("site") || undefined, testTo: p.get("to") || undefined });
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}

export const POST = liveRoute(handle);
