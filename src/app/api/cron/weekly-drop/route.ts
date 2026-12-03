import { NextResponse } from "next/server";
import { runWeeklyDrop, type WeeklyDropMode } from "@/lib/weekly-drop-server";
import { liveRoute } from "@/lib/public-data/live-route";

// The weekly price-drop email (lib/weekly-drop.ts), run by weekly-drop.yml. CRON_SECRET only, fails closed.
// ?mode=dry (default: counts only) | preview (the email for ?region=, no address) | test (one real copy to the owner, chosen on
// the server) | send (one batch, ?limit=) | report (opens, clicks and unsubscribes of ?edition=). Never returns an address.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MODES = new Set<WeeklyDropMode>(["dry", "preview", "test", "send", "report", "reset"]);

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const p = new URL(req.url).searchParams;
  const mode = (p.get("mode") ?? "dry") as WeeklyDropMode;
  if (!MODES.has(mode)) return NextResponse.json({ error: "unknown mode" }, { status: 400 });
  const limitRaw = Number(p.get("limit"));
  const result = await runWeeklyDrop({
    mode,
    limit: Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined,
    region: p.get("region") ?? undefined,
    edition: p.get("edition") ?? undefined,
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}

export const POST = liveRoute(handle);
