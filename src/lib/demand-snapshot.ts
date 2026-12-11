import { prisma } from "./db";

// Demand history. Card.searchCount / Card.viewCount are cumulative running totals
// (no per-event log), so the ONLY way to measure demand VELOCITY — the leading
// indicator of a near-future price move — is to snapshot those totals daily and diff
// them. This mirrors PriceHistory: written once per Australia/Sydney day by the
// importer, a same-day re-run replaces the day's rows.
//
// THE READERS THROW (2026-09-25): getDemandVelocityOrThrow,
// getDemandWindowOrThrow, demandSnapshotDaysOrThrow. They used to be guarded —
// return an empty Map / 0 / empty window on any error — which is a trap for a
// caller running INSIDE an unstable_cache callback, and both real callers do:
// unstable_cache stores whatever the callback returns, so one database blip was
// cached for the rest of the day as "no demand". Rising Cards silently lost its
// velocity component (and /admin/rising said "warming up — 0 days"), and the
// /movers "Most searched this week" strip vanished. computeRiseInputs
// (lib/rise-predictor.ts) and computeTopDemand (lib/demand.ts) now let the
// error reject their cache callback and catch OUTSIDE it;
// tests/demand-snapshot-errors.test.ts pins both. The one reader with a caller
// that only DISPLAYS demand (the /admin/demand leaderboard, uncached) keeps a
// guarded form, getDemandWindow.

// Calendar day (date-only) in Australia/Sydney — same bucketing as PriceHistory.
function sydneyDay(d = new Date()): Date {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d);
  return new Date(`${ymd}T00:00:00.000Z`);
}

// Record today's cumulative demand totals for every card. Called by the daily price
// import (co-located with the PriceHistory write). Best-effort: never throws.
export async function snapshotDemand(): Promise<number> {
  try {
    const day = sydneyDay();
    const cards = await prisma.card.findMany({ select: { id: true, searchCount: true, viewCount: true } });
    if (!cards.length) return 0;
    // One row per card per day: clear today's rows, then bulk insert (a same-day
    // re-run — e.g. the twice-daily cron — refreshes the snapshot to the latest total).
    await prisma.demandSnapshot.deleteMany({ where: { day } });
    await prisma.demandSnapshot.createMany({
      data: cards.map((c) => ({ cardId: c.id, day, searchCount: c.searchCount, viewCount: c.viewCount })),
    });
    return cards.length;
  } catch (e) {
    console.warn("snapshotDemand skipped:", (e as Error).message);
    return 0;
  }
}

export interface DemandVelocity {
  // Extra searches/views per day over the window (the cumulative totals' slope).
  searchPerDay: number;
  viewPerDay: number;
  // Total growth over the window as a % of the starting level (attention acceleration).
  searchGrowthPct: number | null;
  spanDays: number; // days between the first and last snapshot used
  points: number; // snapshots available for this card
}

// Per-card demand velocity from the last `days` of snapshots. A card needs ≥2
// snapshots spanning ≥1 day. `spanDays` is the span the card actually has, up
// to `days` — quote it with any growth figure rather than assuming the window.
// Throws on a failed read (see the header).
export async function getDemandVelocityOrThrow(cardIds: string[], days = 21): Promise<Map<string, DemandVelocity>> {
  const out = new Map<string, DemandVelocity>();
  if (!cardIds.length) return out;
  const cutoff = sydneyDay(new Date(Date.now() - days * 86400_000));
  const all = await velocityForAllCards(cutoff);
  for (const id of cardIds) {
    const v = all.get(id);
    if (v) out.set(id, v);
  }
  return out;
}

// NEON TRANSFER (2026-12-11). This used to be a findMany of every snapshot row
// in the window for the asked cards (~21 rows a card, with the row id Prisma
// adds): ~8,700 rows a call, and Rising Cards' seven scopes asked it ~230 times
// a day, the largest single line of RM6's transfer (6.3M rows in three days,
// with the daily export). Now the database returns ONE row per card (first and
// last snapshot in the window and how many, exactly what velocityBetween uses,
// as getDemandAsOfOrThrow does), for the whole catalogue at once, and the
// process keeps that answer for VELOCITY_MEMO_MS so the seven scopes share one
// read. The numbers are identical: snapshots are daily, so a 30-minute memo
// can only miss a same-day re-snapshot by the import, which the cache above
// (CONTENT_TAG, day key) already tolerates. A failed read is never kept.
const VELOCITY_MEMO_MS = 30 * 60_000;
const velocityMemo = new Map<string, { at: number; value: Promise<Map<string, DemandVelocity>> }>();

function velocityForAllCards(cutoff: Date): Promise<Map<string, DemandVelocity>> {
  const key = cutoff.toISOString().slice(0, 10);
  const hit = velocityMemo.get(key);
  if (hit && Date.now() - hit.at < VELOCITY_MEMO_MS) return hit.value;
  const value = readVelocityForAllCards(cutoff);
  velocityMemo.set(key, { at: Date.now(), value });
  // A rejected read must not be served to the next caller.
  value.then(undefined, () => {
    if (velocityMemo.get(key)?.value === value) velocityMemo.delete(key);
  });
  return value;
}

async function readVelocityForAllCards(cutoff: Date): Promise<Map<string, DemandVelocity>> {
  const rows = await prisma.$queryRaw<
    { cardId: string; points: bigint; firstDay: Date; lastDay: Date; firstS: number; firstV: number; lastS: number; lastV: number }[]
  >`
    SELECT "cardId",
           COUNT(*) AS "points",
           MIN("day") AS "firstDay",
           MAX("day") AS "lastDay",
           (ARRAY_AGG("searchCount" ORDER BY "day" ASC))[1] AS "firstS",
           (ARRAY_AGG("viewCount" ORDER BY "day" ASC))[1] AS "firstV",
           (ARRAY_AGG("searchCount" ORDER BY "day" DESC))[1] AS "lastS",
           (ARRAY_AGG("viewCount" ORDER BY "day" DESC))[1] AS "lastV"
    FROM "DemandSnapshot"
    WHERE "day" >= ${cutoff}::date
    GROUP BY "cardId"
    HAVING COUNT(*) >= 2
  `;
  const out = new Map<string, DemandVelocity>();
  for (const r of rows) {
    const first = { t: new Date(r.firstDay).getTime(), s: r.firstS, v: r.firstV };
    const last = { t: new Date(r.lastDay).getTime(), s: r.lastS, v: r.lastV };
    const v = velocityBetween(first, last, Number(r.points));
    if (v) out.set(r.cardId, v);
  }
  return out;
}

/**
 * Velocity from a card's first and last snapshot in a window: the arithmetic
 * behind getDemandVelocityOrThrow, shared with getDemandAsOfOrThrow so a week-
 * ago ranking measures velocity exactly as today's does. Null below 2 points
 * or a day of span.
 */
export function velocityBetween(
  first: { t: number; s: number; v: number },
  last: { t: number; s: number; v: number },
  points: number,
): DemandVelocity | null {
  if (points < 2) return null;
  const spanDays = (last.t - first.t) / 86400_000;
  if (spanDays < 1) return null;
  const searchGrowthPct = first.s > 0 ? Math.round(((last.s - first.s) / first.s) * 1000) / 10 : null;
  return {
    searchPerDay: Math.round(((last.s - first.s) / spanDays) * 100) / 100,
    viewPerDay: Math.round(((last.v - first.v) / spanDays) * 100) / 100,
    searchGrowthPct,
    spanDays: Math.round(spanDays),
    points,
  };
}

/** One card's demand as it stood on a past day. Plain JSON (it is cached). */
export interface DemandAsOfCard {
  searchCount: number; // the running totals on its last snapshot on or before that day
  viewCount: number;
  velocity: DemandVelocity | null; // over the `windowDays` before that day, as getDemandVelocityOrThrow measures it
}

/**
 * Every card's demand AS OF a past Sydney day (2026-09-28, Rising Cards'
 * week-ago ranking): its running totals on its last snapshot on or before
 * `asOfDay`, and its velocity over the `windowDays` before it.
 *
 * Aggregated IN THE DATABASE, one row per card (first and last snapshot in the
 * window, and how many), not the ~22 daily rows per card the velocity needs:
 * ~1,400 narrow rows for the whole catalogue. Throws on a failed read (see the
 * header): the caller caches it.
 */
export async function getDemandAsOfOrThrow(asOfDay: Date, windowDays = 21): Promise<Record<string, DemandAsOfCard>> {
  const from = new Date(asOfDay.getTime() - windowDays * 86400_000);
  const rows = await prisma.$queryRaw<
    { cardId: string; points: bigint; firstDay: Date; lastDay: Date; firstS: number; firstV: number; lastS: number; lastV: number }[]
  >`
    SELECT "cardId",
           COUNT(*) AS "points",
           MIN("day") AS "firstDay",
           MAX("day") AS "lastDay",
           (ARRAY_AGG("searchCount" ORDER BY "day" ASC))[1] AS "firstS",
           (ARRAY_AGG("viewCount" ORDER BY "day" ASC))[1] AS "firstV",
           (ARRAY_AGG("searchCount" ORDER BY "day" DESC))[1] AS "lastS",
           (ARRAY_AGG("viewCount" ORDER BY "day" DESC))[1] AS "lastV"
    FROM "DemandSnapshot"
    WHERE "day" >= ${from}::date AND "day" <= ${asOfDay}::date
    GROUP BY "cardId"
  `;
  const out: Record<string, DemandAsOfCard> = {};
  for (const r of rows) {
    const first = { t: new Date(r.firstDay).getTime(), s: r.firstS, v: r.firstV };
    const last = { t: new Date(r.lastDay).getTime(), s: r.lastS, v: r.lastV };
    out[r.cardId] = { searchCount: r.lastS, viewCount: r.lastV, velocity: velocityBetween(first, last, Number(r.points)) };
  }
  return out;
}

export interface DemandWindowRow {
  cardId: string;
  searches: number; // searches accrued INSIDE the window
  views: number;
}

export interface DemandWindowResult {
  rows: DemandWindowRow[]; // every card with >0 activity in the window, unsorted
  baselineDay: Date | null; // snapshot day used as the window's start (null = none old enough)
  coveredDays: number | null; // real days from baseline to now — may be < requested
  totalDays: number; // distinct snapshot days on record at all
  // The equal-length period just BEFORE the window, for chart movement on
  // /admin/demand (lib/demand-movement.ts). Only when asked for; null when no
  // snapshot reaches back that far.
  previous?: DemandPreviousWindow | null;
}

export interface DemandPreviousWindow {
  rows: DemandWindowRow[]; // activity between startDay's and endDay's snapshots
  startDay: Date;
  endDay: Date; // = the current window's baselineDay
  coveredDays: number; // may be < requested, like the window itself
}

// Demand accrued WITHIN a time window, for the admin demand leaderboard.
//
// Card.searchCount/viewCount are cumulative running totals, so "searches in the
// last 7 days" is not a column we can filter — it's a SUBTRACTION: today's total
// minus the total as of the snapshot taken 7 days ago. That makes the answer only
// as good as the snapshot coverage, which is why this returns baselineDay /
// coveredDays / totalDays alongside the numbers: the caller must be able to say
// "these are really the last 5 days, not the 7 you asked for" rather than quietly
// presenting a shorter (or all-time) window under the requested label.
//
// Ranking is exact, not a top-N approximation: both sides are id + two integers,
// so diffing EVERY card costs a few hundred KB and avoids the trap of ranking a
// window by cumulative totals (a card huge all-time but flat this week would
// otherwise crowd out a genuinely spiking one).
//
// Throws on a failed read; getDemandWindow below is the guarded form (the
// admin leaderboard uses it).
export async function getDemandWindowOrThrow(days: number, opts: { previous?: boolean } = {}): Promise<DemandWindowResult> {
  const empty: DemandWindowResult = { rows: [], baselineDay: null, coveredDays: null, totalDays: 0 };
  const totalDays = await demandSnapshotDaysOrThrow();
  if (totalDays === 0) return empty;

  // The most recent snapshot at or before the window's start. Snapshots are
  // daily, so a 24h window resolves to "since yesterday's snapshot" — daily is
  // the finest resolution this data supports, by construction.
  const cutoff = sydneyDay(new Date(Date.now() - days * 86400_000));
  const baseline = await prisma.demandSnapshot.findFirst({
    where: { day: { lte: cutoff } },
    orderBy: { day: "desc" },
    select: { day: true },
  });
  // No snapshot that old — the requested window predates our history entirely.
  if (!baseline) return { ...empty, totalDays };

  const [baseRows, live] = await Promise.all([
    prisma.demandSnapshot.findMany({
      where: { day: baseline.day },
      select: { cardId: true, searchCount: true, viewCount: true },
    }),
    prisma.card.findMany({
      where: { OR: [{ searchCount: { gt: 0 } }, { viewCount: { gt: 0 } }] },
      select: { id: true, searchCount: true, viewCount: true },
    }),
  ]);

  const base = new Map(baseRows.map((r) => [r.cardId, r]));
  const rows: DemandWindowRow[] = [];
  for (const c of live) {
    const b = base.get(c.id);
    // A card with no baseline row is NEW since the window opened, so all of its
    // current total accrued inside the window. Math.max guards the theoretical
    // case of a counter being reset backwards.
    const searches = Math.max(0, c.searchCount - (b?.searchCount ?? 0));
    const views = Math.max(0, c.viewCount - (b?.viewCount ?? 0));
    if (searches > 0 || views > 0) rows.push({ cardId: c.id, searches, views });
  }

  const coveredDays = Math.max(
    0,
    Math.round((Date.now() - baseline.day.getTime()) / 86400_000)
  );
  const previous = opts.previous ? await previousWindowOrThrow(days, baseline.day, baseRows) : undefined;
  return { rows, baselineDay: baseline.day, coveredDays, totalDays, ...(opts.previous ? { previous } : {}) };
}

// The period before the window: the window's own baseline snapshot (already
// read, passed in) minus the snapshot `days` before it. One extra day of
// snapshot rows — id + two integers per card, the same size as the baseline
// read above — and only for the uncached admin leaderboard, which asks for it.
async function previousWindowOrThrow(
  days: number,
  endDay: Date,
  endRows: { cardId: string; searchCount: number; viewCount: number }[]
): Promise<DemandPreviousWindow | null> {
  const start = await prisma.demandSnapshot.findFirst({
    where: { day: { lte: new Date(endDay.getTime() - days * 86400_000) } },
    orderBy: { day: "desc" },
    select: { day: true },
  });
  if (!start) return null;
  const startRows = await prisma.demandSnapshot.findMany({
    where: { day: start.day },
    select: { cardId: true, searchCount: true, viewCount: true },
  });
  const base = new Map(startRows.map((r) => [r.cardId, r]));
  const rows: DemandWindowRow[] = [];
  for (const e of endRows) {
    const b = base.get(e.cardId);
    // Same conventions as the window: no start row means the card is new since.
    const searches = Math.max(0, e.searchCount - (b?.searchCount ?? 0));
    const views = Math.max(0, e.viewCount - (b?.viewCount ?? 0));
    if (searches > 0 || views > 0) rows.push({ cardId: e.cardId, searches, views });
  }
  return {
    rows,
    startDay: start.day,
    endDay,
    coveredDays: Math.round((endDay.getTime() - start.day.getTime()) / 86400_000),
  };
}

/** Guarded getDemandWindowOrThrow: an empty window on error. Never call it inside a cache callback. */
export async function getDemandWindow(days: number, opts: { previous?: boolean } = {}): Promise<DemandWindowResult> {
  try {
    return await getDemandWindowOrThrow(days, opts);
  } catch (e) {
    console.warn("getDemandWindow skipped:", (e as Error).message);
    return { rows: [], baselineDay: null, coveredDays: null, totalDays: 0 };
  }
}

// How many distinct snapshot days exist at all (drives the "velocity active" status
// in the admin tool). Throws on a failed read (see the header).
//
// COUNT(DISTINCT day) IS DELIBERATE — THIS FUNCTION RETURNS ONE INTEGER AND MUST
// COST ONE INTEGER.
//
// It was `findMany({ distinct: ["day"], select: { day: true }, take: 400 })`,
// which reads as "at most 400 days". It is not: Prisma applies `distinct` IN
// THE CLIENT for findMany, so it selects id+day for EVERY ROW, ships the lot to
// Node, dedupes there, and only then slices. `take` bounds the deduped result,
// not the query.
//
// Measured on RM8, 2026-08-22 (scripts/audit-egress.ts, pg_stat_statements):
//
//   SELECT "DemandSnapshot"."id", "DemandSnapshot"."day" FROM "DemandSnapshot"
//   222 calls · 3,621,086 rows · 16,311 rows/call
//
// DemandSnapshot held 17,148 rows, so each call dragged back the whole table —
// ~1.8 MB over the wire, 222 times, to produce a number under 400. It was the
// single largest row-returning statement on the database. And it GROWS: the
// importer writes one row per card per day forever, so the same call costs
// ~4.7 MB after a month and keeps climbing.
//
// Rising Cards (computeRiseInputs) awaits this on every miss, and that runs behind /tools/rising
// (force-dynamic), /admin/rising and getTopDeals() — i.e. the homepage and every
// region home.
//
// This is the SAME BUG that getEmptyCardIds() carried in lib/card-price-state.ts,
// found and fixed on 2026-08-21 after three straight Neon transfer-allowance
// rotations. That fix pushed the counting into Postgres with a HAVING clause;
// this one does the same with COUNT(DISTINCT). If you need "the days themselves"
// rather than how many, write GROUP BY day — never client-side distinct over a
// table that grows daily.
export async function demandSnapshotDaysOrThrow(): Promise<number> {
  const [row] = await prisma.$queryRaw<{ days: bigint }[]>`
    SELECT COUNT(DISTINCT day) AS days FROM "DemandSnapshot"
  `;
  return Number(row?.days ?? 0);
}

