import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { computeAlertPrices } from "@/lib/alert-price";
import { applyBulkTargets, applyOneTarget } from "@/lib/target-bulk";

export const dynamic = "force-dynamic";

// POST { pct } — a target `pct` under today's price on every watch that has none (Premium).
// POST { cardId, market, pct } — the same for one watched card (any account, inside its own target limit).
// POST { undo: ids } — clear the ones that tap set. Rules: lib/target-bulk.ts.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });

  const rl = rateLimit(`alerts:targets:${user.id}`, 10, 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const body = await req.json().catch(() => null);
  const pricesFor = (pairs: { cardId: string; market: string }[]) => computeAlertPrices(prisma, pairs, new Date(), { slim: true });
  const one = body != null && typeof body === "object" && "cardId" in body;
  const result = await (one ? applyOneTarget : applyBulkTargets)(prisma, user, body, pricesFor);
  return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
