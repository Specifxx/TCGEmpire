// VISITS AND BUY CLICKS FOR EVERY SITE (2026-11-01, owner: "an analytics page in
// the admin … the line graph that compares the last seven days, 30 days, 90 days,
// 12 months of all of the websites on that one graph … a line to show the
// cumulative total … also focus on buy_click events and compare that").
// DECISIONS.md, "Admin analytics page from Vercel's Web Analytics API".
//
// PURE and client-safe: lib/analytics/vercel.ts fetches, this parses the API's
// rows and shapes them for the chart. Nothing here reads the environment.

/** One time bucket (a day, or a week for the 12-month view) of one site. */
export interface Point {
  t: string; // YYYY-MM-DD, the bucket's first day (UTC)
  visitors: number;
  pageviews: number;
  clicks: number;
}

export interface SiteSeries {
  key: string;
  label: string;
  projects: string[];
  daily: Point[]; // last 90 days
  weekly: Point[]; // last 12 months
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Rows of `visits/aggregate` or `events/aggregate` grouped by a time unit, as
 * one row per bucket: visits give pageviews and visitors, events give count
 * and visitors. A row without a usable timestamp is skipped.
 */
export function parseTimeRows(json: unknown): { t: string; pageviews: number; visitors: number; count: number }[] {
  const data = (json && typeof json === "object" ? (json as { data?: unknown }).data : null) ?? [];
  if (!Array.isArray(data)) return [];
  const out: { t: string; pageviews: number; visitors: number; count: number }[] = [];
  for (const r of data) {
    if (!r || typeof r !== "object") continue;
    const row = r as Record<string, unknown>;
    const t = String(row.timestamp ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) continue;
    out.push({ t, pageviews: num(row.pageviews), visitors: num(row.visitors), count: num(row.count) });
  }
  return out;
}

/** Visits rows and buy_click rows for the same buckets, joined and summed by bucket (several projects can be one site). */
export function joinPoints(
  visits: readonly { t: string; pageviews: number; visitors: number }[],
  clicks: readonly { t: string; count: number }[],
): Point[] {
  const m = new Map<string, Point>();
  const at = (t: string) => {
    const p = m.get(t) ?? { t, visitors: 0, pageviews: 0, clicks: 0 };
    m.set(t, p);
    return p;
  };
  for (const v of visits) {
    const p = at(v.t);
    p.visitors += v.visitors;
    p.pageviews += v.pageviews;
  }
  for (const c of clicks) at(c.t).clicks += c.count;
  return [...m.values()].sort((a, b) => a.t.localeCompare(b.t));
}

export const addDays = (day: string, n: number): string => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * The API caps one query's span by granularity (2026-11-02, live: "Can only query
 * up to 62 days" by day, "up to 26 weeks" by week), so a range is read in windows:
 * consecutive, non-overlapping [since, until] pairs of at most `maxDays` days,
 * oldest first. Weekly windows stay well under 26 weeks because the API widens
 * each end to a whole week.
 */
export function queryWindows(from: string, to: string, maxDays: number): [string, string][] {
  const out: [string, string][] = [];
  for (let a = from; a <= to; a = addDays(a, maxDays)) {
    const b = addDays(a, maxDays - 1);
    out.push([a, b < to ? b : to]);
  }
  return out;
}

/**
 * Rows from several windows of ONE project, one per bucket. Two weekly windows
 * can both return the week they meet in (each widened to a whole week), so a
 * repeated bucket keeps its larger figures instead of being counted twice.
 */
export function dedupeRows<T extends { t: string; pageviews: number; visitors: number; count: number }>(rows: readonly T[]): T[] {
  const m = new Map<string, T>();
  for (const r of rows) {
    const p = m.get(r.t);
    m.set(r.t, p ? { ...r, pageviews: Math.max(p.pageviews, r.pageviews), visitors: Math.max(p.visitors, r.visitors), count: Math.max(p.count, r.count) } : r);
  }
  return [...m.values()].sort((a, b) => a.t.localeCompare(b.t));
}
