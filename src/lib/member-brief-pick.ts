// "Found for you" on a Premium member's dashboard: the pure half (lib/member-brief.ts reads, this picks).

/** A watched card is "cheaper than when you started" from this much down: the alert run's own material-drop percent. */
export const BRIEF_MIN_DROP_PCT = 5;
export const BRIEF_ROWS = 3;

export interface WatchPrice {
  cardId: string;
  startCents: number | null;
  nowCents: number | null;
}
export interface WatchDrop {
  cardId: string;
  startCents: number;
  nowCents: number;
  pct: number;
}

/** The watched cards now cheapest against the price they were first watched at, most money saved first. */
export function watchDrops(rows: readonly WatchPrice[], n = BRIEF_ROWS): WatchDrop[] {
  const out: WatchDrop[] = [];
  for (const r of rows) {
    if (r.startCents == null || r.nowCents == null || r.startCents <= 0) continue;
    const pct = Math.floor(((r.startCents - r.nowCents) / r.startCents) * 100);
    if (pct >= BRIEF_MIN_DROP_PCT) out.push({ cardId: r.cardId, startCents: r.startCents, nowCents: r.nowCents, pct });
  }
  return out.sort((a, b) => b.startCents - b.nowCents - (a.startCents - a.nowCents) || b.pct - a.pct).slice(0, n);
}
