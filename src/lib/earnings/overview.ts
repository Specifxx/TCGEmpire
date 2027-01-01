import { AMAZON_PORTALS, type AmazonStoreKey } from "./amazon";
import { RANGES, SOURCE_LABELS, addDays, latestDayFigure, toDisplay, totalFor, weeklyComparison, type DayAmount, type EarningsSourceKey, type RangeKey, type SourceResult } from "./core";
import type { CostLine } from "./costs";
import { STORED_OVERDUE_MS } from "./stored";

// THE EARNINGS OVERVIEW (/admin/earnings, 2026-12-22, owner: "tidy up our earnings dashboard and make it better
// especially one phone"). DECISIONS.md, "The earnings dashboard opens on one phone-sized overview". Pure: the page
// passes in what it already loaded.

/** The dashboard's views. Each loads only what it shows. */
export const VIEWS = [
  { key: "overview", label: "Overview" },
  { key: "profit", label: "Daily profit" },
  { key: "sites", label: "Sites" },
  { key: "selling", label: "Selling" },
  { key: "clicks", label: "Clicks" },
  { key: "visitors", label: "Visitors" },
  { key: "setup", label: "Setup" },
] as const;
export type ViewKey = (typeof VIEWS)[number]["key"];
export const isViewKey = (v: unknown): v is ViewKey => VIEWS.some((x) => x.key === v);

/** Days the networks are still filling: today and the two before (weeklyComparison leaves them out too). */
export const LAG_DAYS = 3;
/** An Amazon store whose newest saved day is older than this is flagged. The Chrome read runs every evening. */
export const AMAZON_LATE_DAYS = 3;

export const sumDays = (rows: readonly { days: readonly DayAmount[] }[], range: RangeKey, today: string, display: string): number =>
  rows.reduce((n, r) => n + totalFor(r.days, range, today, display).cents, 0);

export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export { pctChange } from "./change";
import { pctChange } from "./change";

export interface HeadlineTile {
  range: RangeKey;
  label: string;
  cents: number;
  /** Against the same stretch before it, both ending on a settled day; null for today. */
  change: number | null;
}

/** Today, 7 and 30 days. The change compares settled days only, so a filling day never reads as a fall. */
export function headline(sources: readonly SourceResult[], today: string, display: string): HeadlineTile[] {
  const end = addDays(today, -LAG_DAYS);
  return (["1d", "7d", "30d"] as const).map((range) => {
    const r = RANGES.find((x) => x.key === range)!;
    const cents = sumDays(sources, range, today, display);
    if (range === "1d") return { range, label: r.label, cents, change: null };
    return { range, label: r.label, cents, change: pctChange(sumDays(sources, range, end, display), sumDays(sources, range, addDays(end, -r.days!), display)) };
  });
}

/** Today and yesterday read near zero until eBay's sales arrive, up to 48 hours late. The days still waiting for them and eBay's newest day with
 *  money, or null once yesterday has some (or eBay is not read at all: that is a flag of its own). */
export function ebayWaiting(sources: readonly SourceResult[], today: string, display: string): { days: string[]; newest: { day: string; cents: number } } | null {
  const ebay = sources.find((s) => s.key === "ebay" && s.status === "ok");
  if (!ebay) return null;
  const yesterday = addDays(today, -1);
  const on = (day: string) => totalFor(ebay.days, "1d", day, display).cents;
  if (on(yesterday)) return null;
  const newest = ebay.days.filter((d) => d.day < yesterday && d.cents).map((d) => d.day).sort().pop();
  if (!newest) return null;
  return { days: [yesterday, today].filter((d) => !on(d)), newest: { day: newest, cents: on(newest) } };
}

// ── Checkpoints ─────────────────────────────────────────────────────────────
// The owner's targets are amounts, and this repository is public, so they live in one private OpsSnapshot row
// (`earnings:targets`), set through /api/admin/earnings/targets, never in the source.
export const TARGETS_KEY = "targets";
export const TARGET_CURRENCY = "AUD";
export interface EarningsTarget {
  /** The day the 30 days end on. */
  day: string;
  /** Earned in those 30 days, in TARGET_CURRENCY. */
  cents: number;
}

/** "2030-01-31 1200" a line, or [{ day, cents }]. Null when a line cannot be read: nothing is half saved. */
export function parseTargets(input: unknown): EarningsTarget[] | null {
  const rows: EarningsTarget[] = [];
  if (typeof input === "string") {
    for (const line of input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
      const m = /^(\d{4}-\d{2}-\d{2})\s+(?:A?\$)?([\d,]+(?:\.\d{1,2})?)$/.exec(line);
      if (!m) return null;
      rows.push({ day: m[1], cents: Math.round(Number(m[2].replace(/,/g, "")) * 100) });
    }
  } else if (Array.isArray(input)) {
    for (const r of input as Partial<EarningsTarget>[]) rows.push({ day: String(r?.day ?? ""), cents: Number(r?.cents) });
  } else return null;
  const ok = rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day) && !Number.isNaN(Date.parse(`${r.day}T00:00:00Z`)) && Number.isInteger(r.cents) && r.cents > 0);
  if (!ok || rows.length > 24) return null;
  return [...new Map(rows.map((r) => [r.day, r])).values()].sort((a, b) => a.day.localeCompare(b.day));
}

export interface CheckpointView {
  next: { day: string; cents: number; daysLeft: number };
  /** The last target, when it is a later one than `next`. */
  goal: { day: string; cents: number } | null;
  last30: number;
  /** The settled week scaled to 30 days: what 30 days come to at today's rate. */
  pace: number;
  /** Share of the target the pace reaches, in percent. */
  pct: number;
  /** Pace less target. */
  gap: number;
}

/** The first target on or after today against the last 30 days and the current pace; null with no target ahead. */
export function checkpointView(targets: readonly EarningsTarget[] | null, sources: readonly SourceResult[], today: string, display: string): CheckpointView | null {
  const ahead = (targets ?? []).filter((t) => t.day >= today);
  if (!ahead.length) return null;
  const show = (t: EarningsTarget) => ({ day: t.day, cents: toDisplay(t.cents, TARGET_CURRENCY, display) });
  const next = show(ahead[0]);
  const pace = Math.round((weeklyComparison(sources, today, display).current * 30) / 7);
  return {
    next: { ...next, daysLeft: daysBetween(today, next.day) },
    goal: ahead.length > 1 ? show(ahead[ahead.length - 1]) : null,
    last30: sumDays(sources, "30d", today, display),
    pace,
    pct: Math.max(0, Math.round((pace / next.cents) * 100)),
    gap: pace - next.cents,
  };
}

// ── By source ───────────────────────────────────────────────────────────────
export interface SourceLine {
  key: EarningsSourceKey;
  label: string;
  /** Nothing to show: not set up, or failing with nothing kept. A dash, never a zero. */
  off: boolean;
  failed: boolean;
  cents: number;
  pendingCents: number;
  native: [string, number][];
  /** The settled week against the week before it. */
  week: { current: number; previous: number };
  /** The newest day with earnings, for a source whose report lags; null when it has today's. */
  latest: { day: string; cents: number } | null;
  /** 28 settled days, oldest first. */
  spark: number[];
  ranges: { key: RangeKey; label: string; cents: number }[];
}

/** One line per source for the picked range, largest first; the ones with nothing at all go last. */
export function sourceLines(sources: readonly SourceResult[], range: RangeKey, today: string, display: string): SourceLine[] {
  const week = new Map(weeklyComparison(sources, today, display).rows.map((r) => [r.key, r]));
  const end = addDays(today, -LAG_DAYS);
  return sources
    .map((s) => {
      const t = totalFor(s.days, range, today, display);
      const latest = latestDayFigure(s, today, display);
      const byDay = new Map<string, number>();
      for (const d of s.days) byDay.set(d.day, (byDay.get(d.day) ?? 0) + toDisplay(d.cents, d.currency, display));
      const w = week.get(s.key)!;
      return {
        key: s.key,
        label: SOURCE_LABELS[s.key],
        off: s.status !== "ok" && !s.days.length,
        failed: s.status === "error",
        cents: t.cents,
        pendingCents: t.pendingCents,
        native: Object.entries(t.native).filter(([c, v]) => c !== display && v),
        week: { current: w.current, previous: w.previous },
        latest: latest ? { day: latest.day, cents: latest.total.cents } : null,
        spark: Array.from({ length: 28 }, (_, i) => Math.max(0, byDay.get(addDays(end, i - 27)) ?? 0)),
        ranges: RANGES.map((r) => ({ key: r.key, label: r.label, cents: totalFor(s.days, r.key, today, display).cents })),
      };
    })
    .sort((a, b) => Number(a.off) - Number(b.off) || b.cents - a.cents || b.ranges[4].cents - a.ranges[4].cents || a.label.localeCompare(b.label));
}

// ── What needs a look ───────────────────────────────────────────────────────
export interface Flag {
  id: string;
  level: "error" | "late";
  text: string;
  /** Pages that fix it (the Associates stores to sign in to). */
  links: { label: string; href: string }[];
}

/** Late or failing reads, worst first: a low figure with a flag beside it is a missing read, not a bad day. */
export function earningsFlags(p: {
  sources: readonly SourceResult[];
  costs: readonly Pick<CostLine, "key" | "label" | "status" | "entry">[];
  amazon: readonly { key: string; label: string; to: string | null }[];
  stored: readonly EarningsSourceKey[];
  today: string;
  now: number;
  shortDay: (day: string) => string;
}): Flag[] {
  const out: Flag[] = [];
  for (const s of p.sources) {
    const label = SOURCE_LABELS[s.key];
    if (s.status === "error") out.push({ id: s.key, level: "error", text: `${label} could not be read. ${s.days.length ? "Showing the last saved figures." : "No figures to show."}`, links: [] });
    else if (s.status === "ok" && p.stored.includes(s.key) && p.now - s.fetchedAt > STORED_OVERDUE_MS)
      out.push({ id: s.key, level: "late", text: `${label} was last read ${Math.round((p.now - s.fetchedAt) / 3600_000)} hours ago (it should be every 3).`, links: [] });
  }
  for (const c of p.costs) if (!c.entry && c.status === "error") out.push({ id: `cost:${c.key}`, level: "error", text: `${c.label} costs could not be read, so profit may read high.`, links: [] });
  // Stores that stopped on the same day are one line.
  const late = new Map<string, typeof p.amazon[number][]>();
  for (const a of p.amazon) if (a.to && daysBetween(a.to, p.today) > AMAZON_LATE_DAYS) late.set(a.to, [...(late.get(a.to) ?? []), a]);
  for (const [to, stores] of [...late].sort(([a], [b]) => a.localeCompare(b)))
    out.push({
      id: `amazon:${to}`,
      level: "late",
      text: `${stores.map((s) => s.label).join(", ")}: figures stop at ${p.shortDay(to)}, so Amazon reads low. Usually Chrome is signed out of Associates there.`,
      links: stores.map((s) => ({ label: s.label, href: AMAZON_PORTALS[s.key as AmazonStoreKey] })),
    });
  return out.sort((a, b) => Number(a.level === "late") - Number(b.level === "late"));
}
