// The percentages the one-tap target offers, and the target one gives. No
// imports: shared by the buttons (components/BulkTargets.tsx) and the route's
// lib/target-bulk.ts, so what the button says is what is saved.
export const BULK_TARGET_PCTS = [5, 10, 15, 20] as const;
export type BulkTargetPct = (typeof BULK_TARGET_PCTS)[number];
export const BULK_TARGET_DEFAULT: BulkTargetPct = 10;

/** `pct` under today's price, in whole cents, always at least one cent under it; null when nothing is under it. */
export function targetUnder(priceCents: number, pct: number): number | null {
  if (!(priceCents > 1)) return null;
  return Math.max(1, Math.min(priceCents - 1, Math.round(priceCents * (1 - pct / 100))));
}
