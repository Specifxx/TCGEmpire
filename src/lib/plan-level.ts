// THE FOUR PLANS (owner, 2026-12-25: "Bronze is free tier. Bronze, silver, gold, and then diamond"). DECISIONS.md, 2026-12-25.
//
//   bronze   free, no subscription
//   silver   what Premium was: same Stripe Prices, same features, every existing member
//   gold     Silver plus the Gold market tools
//   diamond  the Stores plan (lib/store-plan.ts): Gold plus the store tools
//
// Gold and Diamond are stored as their own words in User.premiumTier. Every older gate reads that column through
// normalizeTier(), where anything but "plus" is "premium", so a Gold or Diamond member passes every Premium gate without
// one of them being edited. Only the new tools ask for a level (hasLevel). PURE: no database, no Stripe client.

export type PlanLevel = "silver" | "gold" | "diamond";
export const LEVEL_RANK: Record<PlanLevel, number> = { silver: 1, gold: 2, diamond: 3 };

// Live Stripe Prices, made on 2026-12-25 (public ids, like PREMIUM_RISE_PRICE_ID). Never re-point one at another plan.
export const GOLD_PRICE_ID = "price_1UqVe1Iw3OkCigu55006NlS7";
export const GOLD_ANNUAL_PRICE_ID = "price_1UqVe1Iw3OkCigu5RI3cVfNO";
export const DIAMOND_PRICE_ID = "price_1UqVe1Iw3OkCigu5BphF5vTo";
export const DIAMOND_ANNUAL_PRICE_ID = "price_1UqVe1Iw3OkCigu5BYigblvN";

/** What each page shows for the two new plans, in US dollars. The Prices above bill exactly this. */
export const GOLD_AMOUNT = "$9.99";
export const GOLD_ANNUAL_AMOUNT = "$79.99";
export const DIAMOND_AMOUNT = "$79.99";
export const DIAMOND_ANNUAL_AMOUNT = "$799.99";

export function goldPriceId(plan: "monthly" | "annual"): string {
  return plan === "annual" ? GOLD_ANNUAL_PRICE_ID : GOLD_PRICE_ID;
}
export function diamondPriceId(plan: "monthly" | "annual"): string {
  return plan === "annual" ? DIAMOND_ANNUAL_PRICE_ID : DIAMOND_PRICE_ID;
}

/** The new plan a Stripe Price belongs to, or null for a Silver (or older) Price. */
export function newPlanOfPrice(priceId: string | null | undefined): "gold" | "diamond" | null {
  if (priceId === GOLD_PRICE_ID || priceId === GOLD_ANNUAL_PRICE_ID) return "gold";
  if (priceId === DIAMOND_PRICE_ID || priceId === DIAMOND_ANNUAL_PRICE_ID) return "diamond";
  return null;
}

/** The plan an account is on right now, or null on Bronze. Admins read as Diamond, as they pass every older gate. */
export function planLevel(
  user: { premiumUntil: Date | null; isAdmin?: boolean; premiumTier?: string | null } | null | undefined,
  now = Date.now(),
): PlanLevel | null {
  if (!user) return null;
  if (user.isAdmin) return "diamond";
  if (!user.premiumUntil || user.premiumUntil.getTime() <= now) return null;
  return user.premiumTier === "gold" || user.premiumTier === "diamond" ? user.premiumTier : "silver";
}

export function levelAtLeast(level: PlanLevel | null | undefined, min: PlanLevel): boolean {
  return !!level && LEVEL_RANK[level] >= LEVEL_RANK[min];
}
