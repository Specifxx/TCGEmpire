import type Stripe from "stripe";
import { prisma } from "./db";
import { tierFromPriceId } from "./premium";
import { newPlanOfPrice } from "./plan-level";
import { priceIdFromSubscription } from "./stripe-entitlement";
import { STORE_PLAN_PRICE_ID, isStorePlanSubscription } from "./store-plan";

/** What User.premiumTier should say for a paid subscription: "plus", "premium" (Silver), "gold" or "diamond". */
export type StoredTier = "plus" | "premium" | "gold" | "diamond";

export function storedTierOf(sub: Stripe.Subscription): StoredTier {
  const priceId = priceIdFromSubscription(sub);
  if (isStorePlanSubscription(sub, STORE_PLAN_PRICE_ID, priceId)) return "diamond";
  return newPlanOfPrice(priceId) ?? tierFromPriceId(priceId);
}

/**
 * The tier to store for this account after an event on `sub`. An account can hold a Stores plan AND an older Premium
 * subscription; a renewal of the smaller one must not take Diamond away while the store plan is paid.
 */
export async function storedTierFor(userId: string, sub: Stripe.Subscription): Promise<StoredTier> {
  const tier = storedTierOf(sub);
  if (tier === "diamond") return tier;
  const store = await prisma.storePlanSubscription
    .findFirst({ where: { userId, activeUntil: { gt: new Date() } }, select: { id: true } })
    .catch(() => null);
  return store ? "diamond" : tier;
}
