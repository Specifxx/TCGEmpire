import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { goldPriceId, newPlanOfPrice } from "@/lib/plan-level";
import { premiumAnnualEnabled, plusAnnualEnabled, tierFromPriceId, priceIdFor, introDiscountsForPriceChange } from "@/lib/premium";

// The one "move my monthly plan to annual" step, shared by Rift's own button (api/premium/switch-to-annual) and the sister
// sites' plan card (api/sister-premium/plan, owner 2026-12-17: members keep seeing the plans and can change them). It edits the
// LIVE subscription in place, so it can never start a second one. See the route's header for the proration choice.
export type SwitchAnnualResult = { status: number; body: { ok: true; already?: true } | { error: string } };

export async function switchCustomerToAnnual(stripeCustomerId: string): Promise<SwitchAnnualResult> {
  if (!premiumAnnualEnabled() && !plusAnnualEnabled()) return { status: 503, body: { error: "Annual billing isn't configured" } };
  try {
    const subs = await stripe().subscriptions.list({
      customer: stripeCustomerId,
      status: "active",
      limit: 1,
      expand: ["data.items.data.price"],
    });
    const sub = subs.data[0];
    if (!sub) return { status: 400, body: { error: "No active subscription to switch" } };

    const item = sub.items.data[0];
    const price = item?.price as Stripe.Price | undefined;
    if (!item || !price) return { status: 400, body: { error: "Subscription has no line item to update" } };

    const tier = tierFromPriceId(price.id);
    const annualEnabled = tier === "plus" ? plusAnnualEnabled() : premiumAnnualEnabled();
    if (!annualEnabled) return { status: 503, body: { error: "Annual billing isn't configured for this plan" } };
    // A Gold member moves to Gold's own yearly Price, never down to Silver's. Diamond is a store's plan: changed by hand.
    const newPlan = newPlanOfPrice(price.id);
    if (newPlan === "diamond") return { status: 400, body: { error: "Get in touch and we'll move your store plan to yearly." } };
    const targetPriceId = newPlan === "gold" ? goldPriceId("annual") : priceIdFor(tier, "annual");

    // Idempotency guard is on the PRICE, not the interval — an interval-only
    // check would let a Plus-monthly → Premium-monthly upgrade slip through
    // (same interval, different tier) and double-charge nothing while also
    // never actually switching them to annual.
    //
    // Also "already" on ANY yearly price (2026-09-26): after the price cut an
    // annual subscriber can still be on a RETIRED yearly Price, which is not
    // targetPriceId — without this a replayed or hand-made request would
    // re-bill them onto the new annual Price with always_invoice proration.
    // Moving them is the owner's job at their renewal, not this route's.
    if (price.id === targetPriceId || price.recurring?.interval === "year") {
      // Already annual on this tier — nothing to do, and definitely don't double-charge.
      return { status: 200, body: { ok: true, already: true } };
    }

    const introDiscounts = await introDiscountsForPriceChange(sub, tier, targetPriceId);
    await stripe().subscriptions.update(sub.id, {
      items: [{ id: item.id, price: targetPriceId }],
      // Annual has no intro price: clear a half-price coupon so it cannot
      // take $5 off the yearly charge (lib/premium.ts introDiscountsForPriceChange).
      ...(introDiscounts !== undefined ? { discounts: introDiscounts } : {}),
      // Bill the annual now (crediting the unused part of the current month) and
      // start the yearly term today, rather than deferring the charge.
      proration_behavior: "always_invoice",
    });
    return { status: 200, body: { ok: true } };
  } catch (e) {
    console.error("switch-to-annual failed:", e);
    return {
      status: 500,
      body: { error: "Couldn't switch your plan — you can also change it from the billing portal, or contact us." },
    };
  }
}
