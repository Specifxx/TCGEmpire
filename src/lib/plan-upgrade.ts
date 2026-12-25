import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { goldPriceId, newPlanOfPrice } from "@/lib/plan-level";
import { priceIdFromSubscription } from "@/lib/stripe-entitlement";
import { ensureIntroCoupon, hasEverPaid, priceIdFor, subscriptionIsCancelling, tierFromPriceId } from "@/lib/premium";
import { introOfferEnabled } from "@/lib/site";
import { STORE_PLAN_PRICE_ID, isStorePlanSubscription } from "@/lib/store-plan";

// SILVER TO GOLD, IN PLACE (owner, 2026-12-25). One step shared by Rift's plan page (api/premium/upgrade {to:"gold"}) and the
// sister sites' (api/sister-premium/plan {action:"upgrade-gold"}). It edits the live subscription, so it can never start a
// second one: same billing interval, the unused part of the current period credited, the difference charged now.
// `pending_if_incomplete`: if the card is refused the plan stays exactly as it was. The webhook writes the new level.
export type UpgradeGoldResult = { status: number; body: { ok: true; already?: true } | { error: string } };

export async function upgradeCustomerToGold(stripeCustomerId: string): Promise<UpgradeGoldResult> {
  try {
    const subs = await stripe().subscriptions.list({ customer: stripeCustomerId, status: "active", limit: 10, expand: ["data.items.data.price"] });
    // Only the member's own Premium subscription: never a Stores plan, never a TCG Prices Data plan (metadata.kind says so).
    const sub = subs.data.find((s) => !isStorePlanSubscription(s, STORE_PLAN_PRICE_ID, priceIdFromSubscription(s)) && newPlanOfPrice(priceIdFromSubscription(s)) !== "diamond" && !s.metadata?.kind);
    if (!sub) return { status: 400, body: { error: "No active subscription to upgrade" } };
    const item = sub.items.data[0];
    const price = item?.price as Stripe.Price | undefined;
    if (!item || !price) return { status: 400, body: { error: "Subscription has no line item to update" } };
    if (newPlanOfPrice(price.id) === "gold") return { status: 200, body: { ok: true, already: true } };
    // Someone who turned renewal off has said they are leaving: ask them to turn it back on first, never charge past that.
    if (subscriptionIsCancelling(sub)) return { status: 400, body: { error: "Your plan is set to end. Turn renewal back on in Manage billing, then upgrade." } };
    const updated = await stripe().subscriptions.update(sub.id, {
      items: [{ id: item.id, price: goldPriceId(price.recurring?.interval === "year" ? "annual" : "monthly") }],
      proration_behavior: "always_invoice",
      payment_behavior: "pending_if_incomplete",
    });
    if (updated.pending_update) return { status: 402, body: { error: "Your card didn't go through, so nothing changed. Update it in Manage billing and try again." } };
    return { status: 200, body: { ok: true } };
  } catch (e) {
    console.error("gold upgrade failed:", e);
    if ((e as { type?: string }).type === "StripeCardError") return { status: 402, body: { error: "Your card didn't go through, so nothing changed. Update it in Manage billing and try again." } };
    return { status: 500, body: { error: "Couldn't upgrade. Try again, or contact us and we'll do it." } };
  }
}

// GOLD TO SILVER, IN PLACE (owner, 2026-12-25: "within the dashboard, they have the option to change the plan"). Same interval, on
// today's Silver Price. The unused part of Gold is a credit on the next bill: nothing is charged now, no cash goes back. Takes
// effect now, through the webhook, like every other change.
export async function downgradeCustomerToSilver(stripeCustomerId: string): Promise<UpgradeGoldResult> {
  try {
    const subs = await stripe().subscriptions.list({ customer: stripeCustomerId, status: "active", limit: 10, expand: ["data.items.data.price"] });
    // Only a subscription that really pays for Gold: a Silver, Diamond, Stores or Data plan is never touched here.
    const sub = subs.data.find((s) => newPlanOfPrice(priceIdFromSubscription(s)) === "gold" && !s.metadata?.kind);
    if (!sub) return { status: 400, body: { error: "No Gold plan to change on this account" } };
    if (subscriptionIsCancelling(sub)) return { status: 400, body: { error: "Your plan is set to end. Keep it first, then change it." } };
    const item = sub.items.data[0];
    const price = item?.price as Stripe.Price | undefined;
    if (!item || !price) return { status: 400, body: { error: "Subscription has no line item to update" } };
    await stripe().subscriptions.update(sub.id, {
      items: [{ id: item.id, price: priceIdFor("premium", price.recurring?.interval === "year" ? "annual" : "monthly") }],
      proration_behavior: "create_prorations",
    });
    return { status: 200, body: { ok: true } };
  } catch (e) {
    console.error("move to silver failed:", e);
    return { status: 500, body: { error: "Couldn't change your plan. Try again, or contact us and we'll do it." } };
  }
}

// KEEP A PLAN THAT IS SET TO END: clears the cancellation and nothing else (DECISIONS.md, "Trial cancellations: keep, remind, tell
// the truth"). Shared by api/premium/resume and the sister sites' dashboard. The next charge date is unchanged; nothing is charged now.
//
// Intro offer: keeping must never be worse than letting the trial lapse and buying again at half price, so a monthly subscription
// with no discount on a never-paid account gets the intro coupon in the SAME update, checkout's rule exactly (lib/site.ts).
export async function keepCustomerPlan(stripeCustomerId: string, keptFrom: "email" | "card" | "sister"): Promise<UpgradeGoldResult> {
  try {
    const subs = await stripe().subscriptions.list({ customer: stripeCustomerId, status: "all", limit: 10, expand: ["data.items.data.price"] });
    const live = subs.data.filter((s) => s.status === "trialing" || s.status === "active" || s.status === "past_due");
    const sub = live.find((s) => subscriptionIsCancelling(s));
    if (!sub) {
      if (live.length) return { status: 200, body: { ok: true, already: true } };
      return { status: 400, body: { error: "This subscription has already ended — start a new one from /premium." } };
    }
    const price = sub.items.data[0]?.price as Stripe.Price | undefined;
    const params: Stripe.SubscriptionUpdateParams = {
      cancel_at_period_end: false,
      ...(sub.cancel_at != null ? { cancel_at: "" } : {}),
      metadata: { keptAt: new Date().toISOString(), keptVia: "resume", keptFrom },
    };
    if (introOfferEnabled() && price?.id && price.recurring?.interval === "month" && !newPlanOfPrice(price.id) && !sub.discount && !(await hasEverPaid(stripeCustomerId))) {
      const coupon = await ensureIntroCoupon(tierFromPriceId(price.id), price.id).catch((e) => {
        console.error("resume: intro coupon unavailable — keeping at the full price:", e);
        return null;
      });
      if (coupon) params.discounts = [{ coupon }];
    }
    await stripe().subscriptions.update(sub.id, params);
    return { status: 200, body: { ok: true } };
  } catch (e) {
    console.error("premium resume failed:", e);
    return { status: 500, body: { error: "Couldn't keep your subscription — you can also turn renewal back on from the billing portal." } };
  }
}
