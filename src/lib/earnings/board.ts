import { RANGES, SOURCE_LABELS, addDays, linearTrend, rangeStart, seriesFor, tagGroup, toDisplay, type EarningsSourceKey, type RangeKey, type SourceResult } from "./core";
import type { CostLine } from "./costs";
import { LAG_DAYS, daysBetween, pctChange, sourceLines, sumDays } from "./overview";
import { SHARED, SOURCE_SITE, siteLabel, splitByTag } from "./sites";

// THE OVERVIEW'S FIGURES FOR EVERY RANGE, IN ONE GO (/admin/earnings, 2026-12-22, owner: "takes way too long to load
// stuff … I want to see the split by site"). DECISIONS.md, "The earnings dashboard switches in the browser". The page
// already holds every day of every source, so the five ranges are worked out once here and sent together: picking a range
// or a split is then a redraw in the browser, not another trip to the server. Pure, and every amount is in `display`.

/** Cents by site or source key. */
export type Split = Record<string, number>;

export interface BoardBucket {
  /** A day; the first day of a week in the 90-day range; a month ("2026-12") in the all-time one. */
  label: string;
  cents: number;
  /** The networks are still filling it. */
  filling: boolean;
  source: Split;
  site: Split;
}

export interface BoardSource {
  key: EarningsSourceKey;
  label: string;
  off: boolean;
  failed: boolean;
  cents: number;
  pendingCents: number;
  native: [string, number][];
  week: { current: number; previous: number; change: number | null };
  latest: { day: string; cents: number } | null;
  spark: number[];
  ranges: { key: RangeKey; label: string; cents: number }[];
}

export interface BoardRange {
  earned: number;
  spent: number;
  buckets: BoardBucket[];
  trend: { start: number; end: number } | null;
  sources: BoardSource[];
  costs: { key: string; label: string; cents: number }[];
  /** Costs with nothing in this range: counted, not listed. */
  costsQuiet: number;
}

export interface Board {
  ranges: Record<RangeKey, BoardRange>;
  siteLabels: Record<string, string>;
  /** The last day the networks have finished with. */
  settled: string;
}

const add = (into: Split, key: string, cents: number) => {
  if (cents) into[key] = (into[key] ?? 0) + cents;
};

/**
 * Earned per day and site. The tags split a tagged source; what its total has beyond them is "No tag" (key ""). That
 * remainder keeps its sign, so a day's sites always add up to the day.
 */
export function sitesByDay(sources: readonly SourceResult[], display: string): Map<string, Split> {
  const out = new Map<string, Split>();
  const day = (d: string) => out.get(d) ?? out.set(d, {}).get(d)!;
  for (const s of sources) {
    const tagged = splitByTag(s);
    const home = tagged ? "" : SOURCE_SITE[s.key] ?? SHARED;
    for (const d of s.days) add(day(d.day), home, toDisplay(d.cents, d.currency, display));
    for (const t of tagged ? s.tags! : []) {
      const cents = toDisplay(t.cents, t.currency, display);
      add(day(t.day), tagGroup(t.tag).key, cents);
      add(day(t.day), "", -cents);
    }
  }
  return out;
}

/** The column a day is drawn in: the day, the first day of its week (90 days) or its month (all time). */
export function columnsOf(range: RangeKey, today: string): { from: string; of: (day: string) => string } {
  const from = rangeStart(range, today) ?? "";
  // Ninety stacked days are confetti on a phone, so that range is thirteen weeks, the last one ending today.
  const weekOf = (d: string) => {
    const start = addDays(today, -7 * Math.floor(daysBetween(d, today) / 7) - 6);
    return start < from ? from : start;
  };
  return { from, of: (d) => (range === "all" ? d.slice(0, 7) : range === "90d" ? weekOf(d) : d) };
}

export function earningsBoard(p: { sources: readonly SourceResult[]; live: readonly SourceResult[]; costs: readonly CostLine[]; today: string; display: string }): Board {
  const { sources, live, costs, today, display } = p;
  const settled = addDays(today, -LAG_DAYS);
  const byDay = sitesByDay(live, display);
  const siteLabels: Record<string, string> = {};
  const build = (range: RangeKey): BoardRange => {
    const { from, of: labelOf } = columnsOf(range, today);
    const lastFilling = labelOf(addDays(settled, 1));
    const sites = new Map<string, Split>();
    for (const [d, split] of byDay) {
      if (d < from || d > today) continue;
      const label = labelOf(d);
      const into = sites.get(label) ?? sites.set(label, {}).get(label)!;
      for (const [k, c] of Object.entries(split)) {
        add(into, k, c);
        siteLabels[k] ??= siteLabel(k);
      }
    }
    const merged = new Map<string, { cents: number; source: Split }>();
    for (const b of seriesFor(live, range, today, display)) {
      const label = range === "90d" ? labelOf(b.label) : b.label;
      const into = merged.get(label) ?? merged.set(label, { cents: 0, source: {} }).get(label)!;
      into.cents += b.cents;
      for (const [k, c] of Object.entries(b.bySource)) add(into.source, k, c);
    }
    const buckets = [...merged].map(([label, b]) => ({ label, ...b, filling: label >= lastFilling, site: sites.get(label) ?? {} }));
    const trend = linearTrend(buckets.filter((b) => !b.filling).map((b) => b.cents));
    const spentOn = costs.map((c) => ({ key: c.key, label: c.label, cents: sumDays([c], range, today, display) })).sort((a, b) => b.cents - a.cents);
    return {
      earned: sumDays(live, range, today, display),
      spent: sumDays(costs, range, today, display),
      buckets,
      trend: trend && { start: Math.round(Math.max(0, trend.start)), end: Math.round(Math.max(0, trend.end)) },
      sources: sourceLines(sources, range, today, display).map((l) => ({ ...l, week: { ...l.week, change: pctChange(l.week.current, l.week.previous) } })),
      costs: spentOn.filter((c) => c.cents),
      costsQuiet: spentOn.filter((c) => !c.cents).length,
    };
  };
  return { ranges: Object.fromEntries(RANGES.map((r) => [r.key, build(r.key)])) as Record<RangeKey, BoardRange>, siteLabels, settled };
}
