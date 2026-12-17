// MARKET INSIGHTS (owner, 2026-12-17: "projections … like what actual real-life traders do"): signals about where a card's or sealed
// product's cheapest STORE price is likely to go next, each shown beside its own back-test, and a log of every call scored later.
// Ported from MTG Compare (Specifxx/mtgcompare src/lib/insights.ts, PR 514); the rules are the same, the input is this site's
// store-only day files (lib/store-history.ts) turned into the same change-point shape by toHistory(). Pure: no I/O.
//
// THE EVIDENCE (strategy/market-insights-2026-12-17 in the project files, and backtest() below, recomputed by
// scripts/build-insights.ts every import):
//  - "Under its 28-day level" (dip): 7-day median cheapest store price 10%+ under the same median 28 days earlier.
//  - "Stock thinning" (thin): 30%+ fewer stores in stock than 14 days earlier (at least 2 lost, from 3+).
//  - "Ran up in 28 days" (spike): up 15%+ in 28 days. Shown as a caution, never a pick.
// Weak signals on two months of data. So: every signal carries its back-tested rate and range, every call is logged and scored, the
// page says "not financial advice", and nothing here ever says a product WILL rise. Inputs are store-only: never eBay or TCGplayer.
import type { StoreDayFile } from "./store-history";

/** [day number (UTC days since 1970), cents or null when no store had it in stock, stores in stock]. */
export type Point = [number, number | null, number];
export interface PriceHistory {
  since: number;
  through: number;
  series: Record<string, Record<string, Point[]>>;
}

const dayNum = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

/** The store day files (oldest first) as one change-point history per market. A product missing from a day had no store in stock. */
export function toHistory(days: readonly StoreDayFile[]): PriceHistory | null {
  if (!days.length) return null;
  const series: Record<string, Record<string, Point[]>> = {};
  const last = new Map<string, string | null>();
  for (const f of days) {
    const d = dayNum(f.day);
    const seen = new Set<string>();
    for (const [id, byMarket] of Object.entries(f.prices)) {
      for (const [m, [cents, stores]] of Object.entries(byMarket)) {
        const key = `${m}\u0000${id}`;
        seen.add(key);
        const v = `${cents}|${stores}`;
        if (last.get(key) === v) continue;
        last.set(key, v);
        ((series[m] ??= {})[id] ??= []).push([d, cents, stores]);
      }
    }
    for (const [key, v] of last) {
      if (v == null || seen.has(key)) continue;
      last.set(key, null);
      const [m, id] = key.split("\u0000");
      series[m][id].push([d, null, 0]);
    }
  }
  return { since: dayNum(days[0].day), through: dayNum(days[days.length - 1].day), series };
}

export const SMOOTH_DAYS = 7;
export const LOOKBACK = 28;
export const THIN_DAYS = 14;
export const HORIZON = 7;
export const RISE = 0.1;
/** Cheapest price floor for a product to be read at all: cards and sealed differ (setMinCents). */
export let MIN_CENTS = 1000;
export function setMinCents(c: number): void {
  MIN_CENTS = c;
}
export const DIP_AT = -0.1;
export const SPIKE_AT = 0.15;
export const THIN_KEEP = 0.7;
export const THIN_MIN_LOST = 2;
/** A 3x move either way in 28 days (or over the horizon) is a mismatched listing, not a market move: left out. */
const GLITCH = Math.log(3);

export type SignalKind = "dip" | "thin" | "spike";
export const SIGNAL_KINDS: readonly SignalKind[] = ["dip", "thin", "spike"];

export interface Signal {
  slug: string;
  kind: SignalKind;
  /** 7-day median of the cheapest store price, today and LOOKBACK days ago (cents). */
  now: number;
  before: number;
  /** now / before - 1, rounded to whole percent. */
  pct: number;
  stores: number;
  storesBefore: number;
}

/** One series as day-indexed arrays from h.since to h.through (cents null when no store had it in stock). */
export function expand(pts: readonly Point[], since: number, through: number): { cents: (number | null)[]; stores: number[] } {
  const n = through - since + 1;
  const cents: (number | null)[] = new Array(n).fill(null);
  const stores: number[] = new Array(n).fill(0);
  let have = false;
  for (let i = 0, d = since; d <= through; d++) {
    while (i < pts.length && pts[i][0] <= d) {
      i++;
      have = true;
    }
    if (!have) continue;
    const p = pts[i - 1];
    cents[d - since] = p[1];
    stores[d - since] = p[2];
  }
  return { cents, stores };
}

/** Median of the known values in the SMOOTH_DAYS ending at t; null unless at least 4 of them are known. */
export function med7(cents: readonly (number | null)[], t: number): number | null {
  if (t < 0 || t >= cents.length) return null;
  const v: number[] = [];
  for (let i = Math.max(0, t - SMOOTH_DAYS + 1); i <= t; i++) if (cents[i] != null) v.push(cents[i] as number);
  if (v.length < 4) return null;
  v.sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

interface Row {
  slug: string;
  now: number;
  before: number;
  r: number;
  stores: number;
  thinFrom: number;
}

const expanded = new WeakMap<PriceHistory, Map<string, [string, { cents: (number | null)[]; stores: number[] }][]>>();
/** Every series of a market, expanded once per history object. */
function seriesOf(h: PriceHistory, market: string): [string, { cents: (number | null)[]; stores: number[] }][] {
  let byMarket = expanded.get(h);
  if (!byMarket) expanded.set(h, (byMarket = new Map()));
  let s = byMarket.get(market);
  if (!s) byMarket.set(market, (s = Object.entries(h.series[market] ?? {}).map(([slug, pts]) => [slug, expand(pts, h.since, h.through)])));
  return s;
}

/** Every product eligible at day index t (priced, MIN_CENTS+, LOOKBACK days of history, no glitch). */
function eligible(h: PriceHistory, market: string, t: number): Row[] {
  const out: Row[] = [];
  for (const [slug, { cents, stores }] of seriesOf(h, market)) {
    const now = med7(cents, t);
    const before = med7(cents, t - LOOKBACK);
    if (now == null || before == null || now < MIN_CENTS || stores[t] < 1) continue;
    const r = Math.log(now / before);
    if (Math.abs(r) > GLITCH) continue;
    out.push({ slug, now, before, r, stores: stores[t], thinFrom: t - THIN_DAYS >= 0 ? stores[t - THIN_DAYS] : 0 });
  }
  return out;
}

function classify(x: Row): SignalKind[] {
  const k: SignalKind[] = [];
  const pct = Math.exp(x.r) - 1;
  if (pct <= DIP_AT && x.stores >= 2) k.push("dip");
  if (x.thinFrom >= 3 && x.stores <= x.thinFrom * THIN_KEEP && x.thinFrom - x.stores >= THIN_MIN_LOST) k.push("thin");
  if (pct >= SPIKE_AT) k.push("spike");
  return k;
}

/** The signals on day index t (default: the last day), strongest first within each kind. */
export function signalsAt(h: PriceHistory | null, market: string, t?: number): Signal[] {
  if (!h) return [];
  const at = t ?? h.through - h.since;
  const out: Signal[] = [];
  for (const x of eligible(h, market, at))
    for (const kind of classify(x)) out.push({ slug: x.slug, kind, now: x.now, before: x.before, pct: Math.round((x.now / x.before - 1) * 100), stores: x.stores, storesBefore: x.thinFrom });
  const strength = (s: Signal) => (s.kind === "thin" ? (s.storesBefore - s.stores) / Math.max(1, s.storesBefore) : Math.abs(s.pct));
  return out.sort((a, b) => strength(b) - strength(a));
}

export interface Tally {
  n: number;
  rose: number;
  fell: number;
}
export interface Backtest {
  horizon: number;
  /** Non-overlapping origin days tested. */
  periods: number;
  /** Every eligible product on the same origin days: the baseline a signal must beat. */
  all: Tally;
  by: Record<SignalKind, Tally>;
}

const tally = (): Tally => ({ n: 0, rose: 0, fell: 0 });

/**
 * Walk-forward check of the live rules on the history itself: on origin days every `horizon` days back from the last day that has an
 * outcome, take the signals as they stood that day (only data up to it) and see what the 7-day median cheapest price did `horizon`
 * days later. Rose / fell = moved 10%+ either way. Moves over 3x are left out (mismatched listings).
 */
export function backtest(h: PriceHistory | null, market: string, horizon = HORIZON): Backtest {
  const res: Backtest = { horizon, periods: 0, all: tally(), by: { dip: tally(), thin: tally(), spike: tally() } };
  if (!h) return res;
  const last = h.through - h.since;
  const cents = new Map(seriesOf(h, market).map(([slug, x]) => [slug, x.cents]));
  for (let t = last - horizon; t - LOOKBACK - SMOOTH_DAYS + 1 >= 0; t -= horizon) {
    const rows = eligible(h, market, t);
    if (rows.length < 20) continue;
    res.periods++;
    for (const x of rows) {
      const later = med7(cents.get(x.slug) ?? [], t + horizon);
      if (later == null) continue;
      const y = Math.log(later / x.now);
      if (Math.abs(y) > GLITCH) continue;
      const add = (s: Tally) => {
        s.n++;
        if (y >= Math.log(1 + RISE)) s.rose++;
        if (y <= -Math.log(1 + RISE)) s.fell++;
      };
      add(res.all);
      for (const k of classify(x)) add(res.by[k]);
    }
  }
  return res;
}

/** 95% Wilson interval for k of n, as whole percents. */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, Math.round(((c - w) / d) * 100)), Math.min(100, Math.round(((c + w) / d) * 100))];
}

/** A signal kind earns a "has beaten the baseline" mark only with 20+ calls over 2+ periods and a rise rate 1.5x the baseline's. */
export function beatsBaseline(b: Backtest, kind: SignalKind): boolean {
  const s = b.by[kind];
  if (b.periods < 2 || s.n < 20 || !b.all.n) return false;
  const base = b.all.rose / b.all.n;
  return kind === "spike" ? s.rose / s.n <= base : s.rose / s.n >= 1.5 * Math.max(base, 0.01);
}

/** The market's typical move: per day, the median 28-day change of every eligible product with 2+ stores (percent, 1 decimal). */
export function marketIndex(h: PriceHistory | null, market: string, days = 42): { day: number; pct: number; n: number }[] {
  if (!h) return [];
  const last = h.through - h.since;
  const out: { day: number; pct: number; n: number }[] = [];
  for (let t = Math.max(LOOKBACK + SMOOTH_DAYS - 1, last - days + 1); t <= last; t++) {
    const r = eligible(h, market, t)
      .filter((x) => x.stores >= 2)
      .map((x) => x.r)
      .sort((a, b) => a - b);
    if (r.length < 20) continue;
    const m = r.length >> 1;
    const med = r.length % 2 ? r[m] : (r[m - 1] + r[m]) / 2;
    out.push({ day: h.since + t, pct: Math.round((Math.exp(med) - 1) * 1000) / 10, n: r.length });
  }
  return out;
}

// THE CALL LOG (data/price-history/insights/calls-<kind>.json): every dip / thin / spike call the page showed, written once on the day it was made and
// never edited, so the scoreboard is out-of-sample by construction (the back-test above can be re-tuned; this cannot).
export const CALLS_PER_KIND = 25;
export const CALL_GAP_DAYS = 14;
export const CALLS_KEEP_DAYS = 180;
export interface Call {
  /** UTC day the call was made, market, product slug, kind, 7-day median cheapest store price that day. */
  d: number;
  m: string;
  s: string;
  k: SignalKind;
  c: number;
}
export interface CallLog {
  v: 1;
  calls: Call[];
}

export function isCallLog(x: unknown): x is CallLog {
  return !!x && typeof x === "object" && (x as CallLog).v === 1 && Array.isArray((x as CallLog).calls);
}

/** Today's calls added to the log (top CALLS_PER_KIND per kind per market; a product is not called again for the same kind within CALL_GAP_DAYS). */
export function recordCalls(prev: CallLog | null, h: PriceHistory | null, markets: readonly string[]): CallLog {
  const calls = (prev?.calls ?? []).filter((c) => !h || c.d > h.through - CALLS_KEEP_DAYS);
  if (!h) return { v: 1, calls };
  const day = h.through;
  const recent = new Set(calls.filter((c) => c.d > day - CALL_GAP_DAYS).map((c) => `${c.m}|${c.s}|${c.k}`));
  const kept = calls.filter((c) => c.d !== day);
  for (const m of markets) {
    const sigs = signalsAt(h, m);
    for (const k of SIGNAL_KINDS)
      for (const s of sigs.filter((x) => x.kind === k).slice(0, CALLS_PER_KIND)) {
        const key = `${m}|${s.slug}|${k}`;
        if (recent.has(key) && !calls.some((c) => c.d === day && `${c.m}|${c.s}|${c.k}` === key)) continue;
        kept.push({ d: day, m, s: s.slug, k, c: s.now });
      }
  }
  return { v: 1, calls: kept.sort((a, b) => a.d - b.d || (a.m < b.m ? -1 : a.m > b.m ? 1 : a.s < b.s ? -1 : 1)) };
}

/** The log scored: calls whose horizon has passed, against the 7-day median cheapest store price `horizon` days after the call. */
export function scoreCalls(log: CallLog | null, h: PriceHistory | null, market: string, horizon = HORIZON): { open: number; by: Record<SignalKind, Tally> } {
  const by: Record<SignalKind, Tally> = { dip: tally(), thin: tally(), spike: tally() };
  let open = 0;
  if (!log || !h) return { open, by };
  for (const c of log.calls) {
    if (c.m !== market) continue;
    if (c.d + horizon > h.through) {
      open++;
      continue;
    }
    const pts = h.series[market]?.[c.s];
    if (!pts) continue;
    const later = med7(expand(pts, h.since, h.through).cents, c.d + horizon - h.since);
    if (later == null) continue;
    const y = Math.log(later / c.c);
    const s = by[c.k];
    s.n++;
    if (y >= Math.log(1 + RISE)) s.rose++;
    if (y <= -Math.log(1 + RISE)) s.fell++;
  }
  return { open, by };
}
