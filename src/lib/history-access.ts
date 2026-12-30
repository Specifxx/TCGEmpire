// How much price history each tier sees. Since 2026-12-30 (owner: "for non-premium accounts, they can only see like a 1-day change and
// a 7-day change. Whereas for premium users, they get the full price history data. So the site should default to a 7-day change"):
// every price chart opens on 7 days; 1D and 7D are free; 30D, 3M and All carry a small padlock, and a press opens a quiet Premium line
// in place (components/GatedPriceChart.tsx). It was 90 days free from 2026-10-26, 30 before.
//
// This is a convenience gate, not a secret: the series is public data, published day by day in data/price-history/ and through the
// documented open API (/api/v1/card/[id]/history.json, left as it is). Members buy the full chart and the CSV.
import type { PricePoint } from "./price-history";

export const FREE_HISTORY_DAYS = 7;
const DAY_MS = 86_400_000;

export const HISTORY_RANGES = [
  { key: "1D", days: 1, aria: "1 day" },
  { key: "7D", days: 7, aria: "7 days" },
  { key: "30D", days: 30, aria: "30 days" },
  { key: "3M", days: 91, aria: "3 months" },
  { key: "All", days: Infinity, aria: "All recorded days" },
] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number]["key"];
export const DEFAULT_RANGE: HistoryRange = "7D";
export const isFreeRange = (key: HistoryRange): boolean => HISTORY_RANGES.find((r) => r.key === key)!.days <= FREE_HISTORY_DAYS;

/** The first moment of a window: a 7-day change runs from the price 7 days before today, whatever the hour. */
const cutoff = (days: number, now: number) => (days === Infinity ? -Infinity : Math.floor(now / DAY_MS) * DAY_MS - days * DAY_MS);

/** The ranges worth a button: a longer one only when the record reaches past the one before it. `older`: when the part past the free week starts, null for none. */
export function rangesFor(older: number | null, now: number = Date.now()): { key: HistoryRange; aria: string }[] {
  const had = older == null ? 0 : Math.floor(now / DAY_MS) - Math.floor(older / DAY_MS);
  return HISTORY_RANGES.filter((r) => isFreeRange(r.key) || (r.key === "All" ? older != null : had > r.days));
}

/** The points of one range. */
export function rangePoints(points: PricePoint[], key: HistoryRange, now: number = Date.now()): PricePoint[] {
  const from = cutoff(HISTORY_RANGES.find((r) => r.key === key)!.days, now);
  return points.filter((p) => p.t >= from);
}

/** The free window: the last FREE_HISTORY_DAYS days. */
export function recentWindow(points: PricePoint[], now: number = Date.now()): PricePoint[] {
  return points.filter((p) => p.t >= cutoff(FREE_HISTORY_DAYS, now));
}

/** When the hidden, older part of the series starts, or null if there is none. */
export function olderFrom(points: PricePoint[], now: number = Date.now()): number | null {
  return points.length && points[0].t < cutoff(FREE_HISTORY_DAYS, now) ? points[0].t : null;
}

/** The CSV a member downloads: one row per day, the price in major units. */
export function historyCsv(points: PricePoint[], opts: { card: string; market: string; currency: string }): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = ["date,card,market,currency,lowest_price"];
  for (const p of points) {
    lines.push([new Date(p.t).toISOString().slice(0, 10), esc(opts.card), opts.market, opts.currency, (p.v / 100).toFixed(2)].join(","));
  }
  return lines.join("\n") + "\n";
}
