import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { goldPriceId, newPlanOfPrice } from "@/lib/plan-level";
import { priceIdFromSubscription } from "@/lib/stripe-entitlement";
import { subscriptionIsCancelling } from "@/lib/premium";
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
