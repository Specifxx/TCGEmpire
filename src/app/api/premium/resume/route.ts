import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { keepCustomerPlan } from "@/lib/plan-upgrade";

export const dynamic = "force-dynamic";

// "Keep Premium" — turn renewal back ON for a subscription that is set to end.
// DECISIONS.md, "Trial cancellations: keep, remind, tell the truth", 2026-09-24.
//
// Most trial cancels were renewal switched off in the first hour "to be safe"
// ("I prefer to manually renew"), and the app had no way back: nothing in src
// ever set cancel_at_period_end:false. This clears the cancellation and
// nothing else. The trial end and the next charge date are unchanged, and
// nothing is charged now.
//
// POST only, from the signed-in owner, on their own Stripe customer. A GET does
// nothing (405 by omission): mail scanners prefetch links, and the trial email
// links to /premium?keep=1, where this is one deliberate click.
// The Stripe step is lib/plan-upgrade.ts keepCustomerPlan, shared with the sister sites (2026-12-25).
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { stripeCustomerId: true } });
  if (!dbUser?.stripeCustomerId) {
    return NextResponse.json({ error: "No subscription found on this account" }, { status: 400 });
  }
  const body = await req.json().catch(() => null);
  const keptFrom = body?.from === "email" ? "email" : "card";

  const r = await keepCustomerPlan(dbUser.stripeCustomerId, keptFrom);
  return NextResponse.json(r.body, { status: r.status });
}
