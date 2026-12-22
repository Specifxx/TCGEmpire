import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { computeAlertPrices } from "@/lib/alert-price";
import { applyBulkTargets } from "@/lib/target-bulk";

export const dynamic = "force-dynamic";

// POST { pct } — a target `pct` under today's price on every watch that has none (Premium).
// POST { undo: ids } — clear the ones that tap set. Rules: lib/target-bulk.ts.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });

  const rl = rateLimit(`alerts:targets:${user.id}`, 10, 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const result = await applyBulkTargets(prisma, user, await req.json().catch(() => null), (pairs) =>
    computeAlertPrices(prisma, pairs, new Date(), { slim: true }),
  );
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
