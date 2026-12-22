import type { SiteSeries } from "@/lib/analytics/series";
import { columnsOf, type Split } from "./board";
import { RANGES, addDays, type RangeKey } from "./core";
import type { ClickDay } from "./network-clicks";

// VISITORS AND CLICKS FOR EVERY RANGE, IN ONE GO (/admin/earnings, 2026-12-22, owner: "when I click on the clicks tab, I
// want to see a graph there … fold the analytics into the earnings dashboard"). DECISIONS.md, "Clicks and visitors are
// graphs on the earnings dashboard". The same columns as the earnings chart (lib/earnings/board.ts), worked out from the
// stored copies, so a range is a redraw in the browser. Pure: no analytics query is ever made from here.

export type VisitMetric = "visitors" | "pageviews" | "clicks";
export const VISIT_METRICS: readonly VisitMetric[] = ["visitors", "pageviews", "clicks"];

export interface CountColumn<M extends string> {
  /** A day, the first day of a week, or a month, as in BoardBucket. */
  label: string;
  /** The count for its last day is not finished. */
  filling: boolean;
  n: Record<M, Split>;
}
export type CountBoard<M extends string> = Record<RangeKey, CountColumn<M>[]>;

interface CountRow<M extends string> {
  day: string;
  key: string;
  n: Partial<Record<M, number>>;
}

/** Rows as a range's columns. Every column from the first counted one on is there, so a day with nothing is a gap and not missing. */
export function countColumns<M extends string>(rows: readonly CountRow<M>[], metrics: readonly M[], range: RangeKey, today: string, fillingFrom: string): CountColumn<M>[] {
  const { from, of } = columnsOf(range, today);
  const inRange = rows.filter((r) => r.day >= from && r.day <= today && metrics.some((m) => r.n[m]));
  if (!inRange.length) return [];
  const out = new Map<string, CountColumn<M>>();
  const lastFilling = of(fillingFrom);
  for (let d = inRange.reduce((a, r) => (r.day < a ? r.day : a), today); d <= today; d = addDays(d, 1)) {
    const label = of(d);
    if (!out.has(label)) out.set(label, { label, filling: label >= lastFilling, n: Object.fromEntries(metrics.map((m) => [m, {}])) as Record<M, Split> });
  }
  for (const r of inRange) {
    const { n } = out.get(of(r.day))!;
    for (const m of metrics) {
      const into: Split = n[m];
      if (r.n[m]) into[r.key] = (into[r.key] ?? 0) + r.n[m]!;
    }
  }
  return [...out.values()];
}

const everyRange = <T>(f: (range: RangeKey) => T) => Object.fromEntries(RANGES.map((r) => [r.key, f(r.key)])) as Record<RangeKey, T>;

/**
 * Each site's counts. "All" is the last 12 months, from the weekly counts (Vercel's daily ones are kept 90 days); a week
 * belongs to the month it starts in. `readDay` is the UTC day of the read: that day was not over yet.
 */
export function visitsBoard<M extends VisitMetric>(sites: readonly SiteSeries[], metrics: readonly M[], today: string, readDay: string): CountBoard<M> {
  const rows = (pick: "daily" | "weekly") => sites.flatMap((s) => s[pick].map((p) => ({ day: p.t, key: s.key, n: p })));
  const daily = rows("daily");
  const weekly = rows("weekly");
  return everyRange((range) => countColumns<M>(range === "all" ? weekly : daily, metrics, range, today, readDay));
}

/** The clicks each network counted. eBay and Impact are up to 48 hours behind, so the newest three days are still filling. */
export function networkBoard(days: readonly ClickDay[], today: string): CountBoard<"clicks"> {
  const rows = days.map((d) => ({ day: d.day, key: d.network, n: { clicks: d.clicks } }));
  return everyRange((range) => countColumns(rows, ["clicks"], range, today, addDays(today, -2)));
}

export interface Compared {
  now: Record<VisitMetric, Split>;
  before: Record<VisitMetric, Split>;
}

/** Finished days only, against as many just before: today's half a day never reads as a fall. 7 and 30 days; the daily counts reach no further back. */
export function compareVisits(sites: readonly SiteSeries[], range: RangeKey, readDay: string): Compared | null {
  if (range !== "7d" && range !== "30d") return null;
  const days = RANGES.find((r) => r.key === range)!.days!;
  const end = addDays(readDay, -1);
  const start = addDays(end, 1 - days);
  const span = (from: string, to: string) => {
    const out: Record<VisitMetric, Split> = { visitors: {}, pageviews: {}, clicks: {} };
    for (const s of sites) for (const p of s.daily) if (p.t >= from && p.t <= to) for (const m of VISIT_METRICS) out[m][s.key] = (out[m][s.key] ?? 0) + p[m];
    return out;
  };
  return { now: span(start, end), before: span(addDays(start, -days), addDays(start, -1)) };
}
