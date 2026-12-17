import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { premiumAnnualEnabled, plusAnnualEnabled } from "@/lib/premium";
import { switchCustomerToAnnual } from "@/lib/premium-switch-annual";
import { APP_NO_PURCHASE, isAppUserAgent } from "@/lib/app-auth";

export const dynamic = "force-dynamic";

// One-click "switch my monthly Premium to annual". Annual up-front is the single
// biggest churn lever on a small-ticket consumer sub — it defers the cancel
// decision 12 months — so this makes taking it frictionless.
//
// Upgrades the live subscription's price to the yearly one with
// proration_behavior:"always_invoice": Stripe bills the annual amount now, CREDITS
// the unused part of the current month, and renews a year out. Entitlement then
// re-stamps itself the usual way — the resulting invoice.paid hits the webhook,
// which sets premiumUntil to the new (yearly) period end. Nothing to hand-sync.
export async function POST(req: Request) {
  // Google Play does not allow a digital subscription to be sold in the Android app outside Play billing (owner, 2026-11-19:
  // "hide buying in the app for now"). Members keep everything they have there.
  if (isAppUserAgent(req.headers.get("user-agent"))) return NextResponse.json({ error: APP_NO_PURCHASE }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  // Which tier's annual price to check for isn't known until the live
  // subscription is read below (Plus and Premium each need their own annual
  // price configured) — the general "is Premium checkout even live" gate
  // stays here; the per-tier annual gate moves after the subscription read.
  if (!premiumAnnualEnabled() && !plusAnnualEnabled()) {
    return NextResponse.json({ error: "Annual billing isn't configured" }, { status: 503 });
  }

  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { stripeCustomerId: true } });
  if (!dbUser?.stripeCustomerId) {
    return NextResponse.json({ error: "No subscription found on this account" }, { status: 400 });
  }
  // The Stripe step lives in lib/premium-switch-annual.ts, shared with the sister sites' plan card (2026-12-17).
  const r = await switchCustomerToAnnual(dbUser.stripeCustomerId);
  return NextResponse.json(r.body, { status: r.status });
}
