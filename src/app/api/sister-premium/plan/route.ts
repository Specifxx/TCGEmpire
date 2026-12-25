import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { stripeEnabled } from "@/lib/stripe";
import { getPremiumSubscriptionDetails, premiumAnnualEnabled } from "@/lib/premium";
import { switchCustomerToAnnual } from "@/lib/premium-switch-annual";
import { downgradeCustomerToSilver, keepCustomerPlan, upgradeCustomerToGold } from "@/lib/plan-upgrade";
import { newPlanOfPrice, planLevel } from "@/lib/plan-level";
import { premiumCors, premiumSiteForOrigin, verifyPremiumSession } from "@/lib/sister-premium";

export const dynamic = "force-dynamic";

// A SISTER-SITE MEMBER'S OWN PLAN (owner, 2026-12-17: "we should still have the prices and page home despite saying you're
// premium so people have the option to change plans"). The sister's /premium plan card asks which plan the member pays
// (monthly or annual, so the card can mark it), and a monthly subscriber can move to annual IN PLACE (the same Stripe step as
// Rift's own button, lib/premium-switch-annual.ts): never a checkout, so never a second subscription. Read only on /premium,
// by a signed-in member; the Stripe read is the same one Rift's own /premium makes.
//   { token }                        -> { ok, level, canUpgradeGold, canGoSilver, canKeep, plan: "monthly" | "annual" | null, trialing, cancelling, canSwitchAnnual }
//   { token, action: "switch-annual" | "upgrade-gold" | "downgrade-silver" | "resume" } -> { ok } | { ok, already } | { error }
export function OPTIONS(req: Request) {
  const origin = req.headers.get("origin");
  return new NextResponse(null, { status: premiumSiteForOrigin(origin) ? 204 : 403, headers: premiumCors(origin) });
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const headers = { ...premiumCors(origin), "Cache-Control": "no-store" };
  const site = premiumSiteForOrigin(origin);
  if (!site) return NextResponse.json({ error: "Not allowed" }, { status: 403, headers });
  const body = (await req.json().catch(() => null)) as { token?: unknown; action?: unknown } | null;
  // One step each, all on the subscription they already have.
  const STEPS = {
    "switch-annual": switchCustomerToAnnual,
    "upgrade-gold": upgradeCustomerToGold,
    "downgrade-silver": downgradeCustomerToSilver,
    resume: (id: string) => keepCustomerPlan(id, "sister"),
  } as const;
  const step = typeof body?.action === "string" && Object.hasOwn(STEPS, body.action) ? STEPS[body.action as keyof typeof STEPS] : null;
  const switching = !!step;
  if (!rateLimit(`sister-premium-plan:${switching ? "switch:" : ""}${clientIp(req)}`, switching ? 5 : 20, 10 * 60_000).ok) {
    return NextResponse.json({ error: "Too many tries." }, { status: 429, headers });
  }
  const email = await verifyPremiumSession(body?.token, site);
  if (!email) return NextResponse.json({ error: "Sign in again" }, { status: 401, headers });
  const user = await prisma.user.findUnique({ where: { email }, select: { stripeCustomerId: true, premiumUntil: true, premiumTier: true, isAdmin: true } });
  const level = planLevel(user);
  if (!user?.stripeCustomerId || !stripeEnabled()) {
    if (switching) return NextResponse.json({ error: "No subscription on this account." }, { status: 400, headers });
    return NextResponse.json({ ok: true, level, plan: null, trialing: false, cancelling: false, canSwitchAnnual: false }, { headers });
  }
  if (step) {
    const r = await step(user.stripeCustomerId);
    return NextResponse.json(r.body, { status: r.status, headers });
  }
  const d = await getPremiumSubscriptionDetails(user.stripeCustomerId);
  const plan = d?.interval === "year" ? "annual" : d?.interval === "month" ? "monthly" : null;
  const trialing = d?.status === "trialing";
  const cancelling = !!d?.cancelAtPeriodEnd;
  return NextResponse.json(
    {
      ok: true,
      level,
      canUpgradeGold: level === "silver" && !!d && d.status === "active" && !cancelling,
      canGoSilver: d?.status === "active" && !cancelling && newPlanOfPrice(d.priceId) === "gold",
      canKeep: cancelling,
      plan,
      trialing,
      cancelling,
      canSwitchAnnual: plan === "monthly" && d?.status === "active" && !cancelling && level !== "diamond" && d?.tier === "premium" && premiumAnnualEnabled(),
    },
    { headers },
  );
}
