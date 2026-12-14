// BUY CLICKS PER 100 VISITORS AND EARNED PER 100 BUY CLICKS (2026-12-14, Action A12 of the Revenue and Affiliates
// SteerCo: "buy clickers per 100 visitors, and A$ earned per 100 buy clickers", per site and overall).
//
// Visitors and buy clicks come from Vercel Web Analytics (lib/analytics/vercel.ts loadBuyClickCounts: daily visitors
// and buy_click events). Earned comes from the earnings ledger in the same window. The ratio is a count, not a
// revenue figure, so it is never rounded into a claim: no clicks, no ratio.
//
// PURE. Both pages (/admin/earnings and the weekly report) call these so the numbers cannot drift apart.

/** part / whole × 100, or null when there is nothing to divide by. */
export function per100(part: number, whole: number): number | null {
  return whole > 0 ? (part / whole) * 100 : null;
}

export interface ClickerRatios {
  /** Buy clicks per 100 visitors. */
  clicksPer100Visitors: number | null;
  /** Earned (display currency cents) per 100 buy clicks. */
  earnedPer100Clicks: number | null;
}

export function clickerRatios(earnedCents: number, visitors: number, clicks: number): ClickerRatios {
  return {
    clicksPer100Visitors: per100(clicks, visitors),
    earnedPer100Clicks: per100(earnedCents, clicks),
  };
}

/** "3.1" or "–" for a per-100 count. */
export const fmtPer100 = (v: number | null): string => (v == null ? "–" : v.toFixed(1));
