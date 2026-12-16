import type { Holding } from "@/lib/premium";

// "Movers in your binder" (Premium, /portfolio): the member's own cards that moved most over the last 7 days, by the
// card's own d7 move (Holding.d7pct, the same like-for-like step as the headline 7-day chip). Value over time and the
// whole-binder 7/30-day change stay free; this per-card view is a Premium addition (premium backlog #8, after
// PriceCharting's paid "sort by price change" in its collection tracker). Pure: the page passes the holdings it has.

export interface Mover {
  holding: Holding;
  pct: number;
  /** What this row's value moved by over the window, in the market's cents (rounded). */
  moveCents: number;
}

export interface Movers {
  up: Mover[];
  down: Mover[];
}

/** The `n` biggest risers and fallers among priced holdings with a 7-day move. Flat cards are in neither list. */
export function portfolioMovers(holdings: Holding[], n = 3): Movers {
  const moved: Mover[] = [];
  for (const h of holdings) {
    const pct = h.d7pct;
    if (pct == null || !Number.isFinite(pct) || pct === 0 || h.valueCents <= 0 || pct <= -100) continue;
    const before = h.valueCents / (1 + pct / 100);
    moved.push({ holding: h, pct, moveCents: Math.round(h.valueCents - before) });
  }
  // Rank by money moved first (a 40% move on a 10c card is not news), then by percent.
  const byMove = (a: Mover, b: Mover) => Math.abs(b.moveCents) - Math.abs(a.moveCents) || Math.abs(b.pct) - Math.abs(a.pct);
  return {
    up: moved.filter((m) => m.pct > 0).sort(byMove).slice(0, n),
    down: moved.filter((m) => m.pct < 0).sort(byMove).slice(0, n),
  };
}
