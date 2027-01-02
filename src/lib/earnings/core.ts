import { convertCents } from "../fx";
import { stripBonusMark } from "../ebay-bonus";

// The admin earnings dashboard's pure half (2026-10-24, owner: "a centralized
// page within the admin dashboard where I can see my earnings from … Stripe
// subscription, TCG player, eBay partner network, and like my ads network,
// whether it's AdSense or Mediavine … the 1 day view, the 1 week view, the 30
// day view, and the 90 day view, the total earns view … the individual earnings,
// but also … the combined ones"). DECISIONS.md, "One earnings dashboard".
//
// Every source is reduced to the same shape — money per calendar day, in the
// currency the source reported it — and everything else (the ranges, the
// combined total, the conversion into one display currency) is computed here,
// so tests/earnings.test.ts can hold it without a network. The parsers for each
// source's API response live here too, for the same reason; the fetching is in
// lib/earnings/sources.ts.

export type EarningsSourceKey = "stripe" | "tcgplayer" | "ebay" | "amazon" | "adsense" | "mediavine" | "goaffpro" | "fetchtcg";

export const SOURCE_LABELS: Record<EarningsSourceKey, string> = {
  stripe: "Stripe (Premium + Stores)",
  tcgplayer: "TCGplayer (Impact)",
  ebay: "eBay Partner Network",
  amazon: "Amazon Associates",
  adsense: "Google AdSense",
  mediavine: "Mediavine",
  goaffpro: "Cardboard Hero (GoAffPro)",
  fetchtcg: "Fetch TCG (referrals)",
};

/** Money one source earned on one calendar day, in one currency. */
export interface DayAmount {
  day: string; // YYYY-MM-DD
  currency: string; // ISO 4217, upper case
  cents: number; // earned (net of refunds and fees where the source reports them)
  pendingCents?: number; // the part not yet approved/locked (affiliate networks)
  site?: string; // hand-entered costs only: the site key the entry's label names (lib/earnings/sites.ts siteForLabel)
}

export type SourceStatus = "ok" | "not-configured" | "error";

export interface SourceResult {
  key: EarningsSourceKey;
  status: SourceStatus;
  /** What went wrong, or what to set up. Never a secret. */
  detail?: string;
  days: DayAmount[];
  /** Earnings split by the tracking tag each sale carried (eBay's customid), per day. */
  tags?: TagDay[];
  /** The pieces behind the total, in the network's own currency, so it can be
   *  matched line by line against the network's dashboard (e.g. Earnings vs Other
   *  earnings, approved vs pending). Informational: `days` is what is counted. */
  checks?: { label: string; counted: boolean; days: DayAmount[] }[];
  /** The newest day the source's report covers, in its own time zone, even a day
   *  it earned nothing. Set only for eBay, whose report lags Sydney's today; it
   *  marks the source as lagging (see latestDayFigure). */
  reportedThrough?: string;
  /** Amazon only: the last day each country's uploads cover, by store label. */
  throughBy?: Record<string, string>;
  /** What sold, item by item, for the last ITEM_DAYS days (eBay's transaction report, Impact's SKU report).
   *  Sales, not clicks: lib/earnings/top-items.ts ranks them. */
  items?: ItemSale[];
  /** When this source's data was fetched (ms). */
  fetchedAt: number;
}

/** How far back item rows are kept in a source's stored copy (it stays small). */
export const ITEM_DAYS = 90;

/** One sold item (or one line of an order), as the network reported it. */
export interface ItemSale {
  network: "ebay" | "tcgplayer" | "amazon";
  day: string;
  /** For a range total (Amazon's report has no day per item): the first day it covers; `day` is the last. */
  from?: string;
  tag: string;
  name: string;
  itemId?: string;
  category?: string;
  qty: number;
  /** What the buyer paid for it (0 when the report does not say), in `currency`. */
  saleCents: number;
  /** Our commission on it, in `currency`. */
  cents: number;
  currency: string;
  /** Orders this row stands for (1 for a sale; Amazon's range rows carry their item count). */
  orders: number;
}

// ── Days and ranges ───────────────────────────────────────────────────────────
// Days are calendar days in Sydney, the owner's clock, for the sources that give
// timestamps (Stripe, Impact). EPN and AdSense report whole days in their own
// account time zone and are taken as they come.
export const EARNINGS_TIME_ZONE = "Australia/Sydney";

export function dayIn(ts: Date | number, timeZone = EARNINGS_TIME_ZONE): string {
  const d = typeof ts === "number" ? new Date(ts) : ts;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDays(day: string, n: number): string {
  const t = Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

export type RangeKey = "1d" | "7d" | "30d" | "90d" | "all";
export const RANGES: { key: RangeKey; label: string; days: number | null }[] = [
  { key: "1d", label: "Today", days: 1 },
  { key: "7d", label: "7 days", days: 7 },
  { key: "30d", label: "30 days", days: 30 },
  { key: "90d", label: "90 days", days: 90 },
  { key: "all", label: "All time", days: null },
];

export function isRangeKey(v: unknown): v is RangeKey {
  return RANGES.some((r) => r.key === v);
}

/** First day (inclusive) of a range ending `today`, or null for all time. */
export function rangeStart(range: RangeKey, today: string): string | null {
  const days = RANGES.find((r) => r.key === range)?.days ?? null;
  return days == null ? null : addDays(today, -(days - 1));
}

export function inRange(day: string, range: RangeKey, today: string): boolean {
  const start = rangeStart(range, today);
  return day <= today && (start == null || day >= start);
}

/** Cents of `from` in `to`, via the site's reference rates (lib/fx.ts). */
export function toDisplay(cents: number, from: string, to: string): number {
  return convertCents(cents, from.toUpperCase(), to.toUpperCase());
}

export interface RangeTotal {
  /** In the display currency. */
  cents: number;
  pendingCents: number;
  /** As reported, per currency, before conversion. */
  native: Record<string, number>;
}

export function totalFor(days: readonly DayAmount[], range: RangeKey, today: string, display: string): RangeTotal {
  const out: RangeTotal = { cents: 0, pendingCents: 0, native: {} };
  for (const d of days) {
    if (!inRange(d.day, range, today)) continue;
    out.cents += toDisplay(d.cents, d.currency, display);
    out.pendingCents += toDisplay(d.pendingCents ?? 0, d.currency, display);
    out.native[d.currency] = (out.native[d.currency] ?? 0) + d.cents;
  }
  return out;
}

// EBAY'S "TODAY" WAS ALWAYS 0 (2026-10-28, owner). Today is Sydney's day, but
// EPN reports whole days in its own (US) time zone, ~17 hours behind, and adds a
// day's sales up to 48 hours late: Sydney's date had not started in eBay's report
// for most of the day, and once it had, nothing was in it yet. Same-day data does
// not exist, so a lagging source (one that sets reportedThrough) shows, under
// Today, its newest day with earnings, labelled with that date, instead of a
// false 0. Totals and Combined still count only what is dated today.
/** For a lagging source with nothing dated today: its newest earning day before today and that day's total. */
export function latestDayFigure(s: Pick<SourceResult, "days" | "reportedThrough">, today: string, display: string): { day: string; total: RangeTotal } | null {
  if (s.reportedThrough === undefined || s.days.some((d) => d.day === today)) return null;
  let day = "";
  for (const d of s.days) if (d.day < today && d.day > day && (d.cents || d.pendingCents)) day = d.day;
  if (!day) return null;
  return { day, total: totalFor(s.days.filter((d) => d.day === day), "1d", day, display) };
}

/** Combined earnings per day (or per month for all time), in the display currency, oldest first. */
export function seriesFor(
  sources: readonly SourceResult[],
  range: RangeKey,
  today: string,
  display: string,
): { label: string; cents: number; bySource: Partial<Record<EarningsSourceKey, number>> }[] {
  const monthly = range === "all";
  const buckets = new Map<string, { cents: number; bySource: Partial<Record<EarningsSourceKey, number>> }>();
  const start = rangeStart(range, today);
  if (start) for (let d = start; d <= today; d = addDays(d, 1)) buckets.set(d, { cents: 0, bySource: {} });
  for (const s of sources) {
    for (const d of s.days) {
      if (!inRange(d.day, range, today)) continue;
      const k = monthly ? d.day.slice(0, 7) : d.day;
      const b = buckets.get(k) ?? { cents: 0, bySource: {} };
      const c = toDisplay(d.cents, d.currency, display);
      b.cents += c;
      b.bySource[s.key] = (b.bySource[s.key] ?? 0) + c;
      buckets.set(k, b);
    }
  }
  return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, v]) => ({ label, ...v }));
}

// THE GROWTH LINE (2026-10-28, owner: the stacked columns stay, "a line graph
// would also be good … it shows the linear relationship of the growth"). Same
// buckets as the columns, drawn per day or as a running total, with a straight
// least-squares trend through the combined line.
type Bucket = ReturnType<typeof seriesFor>[number];
/** Each bucket's amounts added to every bucket before it. */
export function runningTotal(series: readonly Bucket[]): Bucket[] {
  const bySource: Partial<Record<EarningsSourceKey, number>> = {};
  let cents = 0;
  return series.map((b) => {
    cents += b.cents;
    for (const [k, v] of Object.entries(b.bySource) as [EarningsSourceKey, number][]) bySource[k] = (bySource[k] ?? 0) + v;
    return { label: b.label, cents, bySource: { ...bySource } };
  });
}

/** The least-squares straight line through `values` (x = 0, 1, 2…): its first and last y. Null under three points. */
export function linearTrend(values: readonly number[]): { start: number; end: number; slope: number } | null {
  const n = values.length;
  if (n < 3) return null;
  const mx = (n - 1) / 2;
  const my = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((y, x) => {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  });
  const slope = den ? num / den : 0;
  return { start: my - slope * mx, end: my + slope * (n - 1 - mx), slope };
}

// FORECAST (2026-10-28, owner: "projected forecasts … by the end of this year,
// quarter 1 next year, quarter 2, quarter 3, quarter 4 … easy to visualize
// where we're heading"). Not a straight line (owner, 2026-10-29): growth
// compounds and follows the hobby's calendar.
//
// SCENARIOS, NOT A FITTED CURVE (owner, 2026-11-01: "the growth is a bit too
// ambitious … if I do 250K next year, that's … 5 million dollars in sales").
// The 2026-10-29 model fitted a compounding rate to ~6 weeks of a young
// business doubling, hit the +10%/week clamp and projected ~13× in a year.
// Now every number comes from plainly stated assumptions:
//  1. RUN RATE: the last FORECAST_RUN_DAYS complete days per source, each day
//     divided by its month's SEASON (so a December peak isn't read as growth).
//     AdSense is left out of it and added as an assumed amount a day, because
//     it was switched on and off (back on 2026-11-01) and has no steady history.
//  2. GROWTH: a fixed, capped monthly rate per scenario (SCENARIOS), compounding.
//     The observed change (last 28 days vs the 28 before) is shown beside it,
//     never extrapolated: a few weeks of pre-order spikes are not a trend.
//  3. SEASON: each projected day times its month's multiplier.
//  4. IMPLIED SALES: affiliate earnings (eBay + TCGplayer) ÷ ASSUMED_COMMISSION,
//     the store sales those earnings would take, so a forecast that needs an
//     absurd sales volume is visible at a glance.
// The last FORECAST_LAG_DAYS are projected, not counted, because eBay adds a
// day's sales up to 48 hours late. A projection, never a figure anywhere else.
// HISTORY NEVER DROPS OFF (owner, 2027-01-01: "We need to include all our historical
// data idc if the year changed"): periods, months and years open at the first earning,
// not at today's quarter or year.
export const FORECAST_RUN_DAYS = 28;
export const FORECAST_LAG_DAYS = 2;
/** No scenario may assume more than this compounding growth a month (~2.5× a year). */
export const FORECAST_MAX_MONTHLY = 0.08;
/** Blended affiliate commission on store sales (eBay EPN and TCGplayer, ~4–5%). */
export const ASSUMED_COMMISSION = 0.045;
/** Earnings that come from a commission on a store sale. */
export const AFFILIATE_SOURCES: readonly EarningsSourceKey[] = ["ebay", "tcgplayer"];
/** Month multipliers (Jan … Dec), mean 1: hobby gifting peak, January lull.
 *  Assumed from the hobby calendar until a year of our own data replaces it. */
export const SEASON = [0.85, 0.9, 1, 1, 0.95, 0.95, 1, 1, 1, 1.05, 1.1, 1.2] as const;

export type ScenarioKey = "conservative" | "base" | "optimistic";
export interface Scenario {
  key: ScenarioKey;
  label: string;
  /** Compounding growth a month, seasonally adjusted. */
  monthly: number;
  /** AdSense assumed per day at today's traffic, AUD cents (grows with the scenario). */
  adsenseAudCentsPerDay: number;
  why: string;
}
export const SCENARIOS: readonly Scenario[] = [
  {
    key: "conservative",
    label: "Conservative",
    monthly: -0.04,
    adsenseAudCentsPerDay: 100,
    why: "Google traffic keeps sliding after the Radiance release, as Search Console shows now, and nothing new replaces it",
  },
  {
    key: "base",
    label: "Base",
    monthly: 0.02,
    adsenseAudCentsPerDay: 150,
    why: "slow, steady SEO and sister-site growth; Legacy pre-orders roughly replace the lost Radiance ones",
  },
  {
    key: "optimistic",
    label: "Optimistic",
    monthly: 0.06,
    adsenseAudCentsPerDay: 250,
    why: "the SEO fixes land and Legacy sells like Radiance did",
  },
];

export interface ScenarioValue {
  /** Earned so far + projected. */
  cents: number;
  /** Store sales the affiliate part implies (earned and projected), ÷ ASSUMED_COMMISSION. */
  salesCents: number;
}

export interface ForecastPeriod {
  label: string;
  from: string;
  to: string;
  /** Already earned (days before the projection starts). */
  actualCents: number;
  /** Store sales the affiliate part of actualCents implies. */
  actualSalesCents: number;
  /** One per SCENARIOS key. */
  scenarios: Record<ScenarioKey, ScenarioValue>;
}

export interface Forecast {
  /** First projected day; days before it are actual. */
  from: string;
  runFrom: string;
  runTo: string;
  /** Run rate a day, seasonally adjusted, AdSense excluded (display cents). */
  perDayNow: number;
  /** The affiliate (commission) part of perDayNow. */
  affiliatePerDayNow: number;
  /** The last 28 days against the 28 before, seasonally adjusted, %; null without both. */
  observedPct28: number | null;
  scenarios: readonly Scenario[];
  /** Every quarter from the first earning to this one, and the four after it. */
  periods: ForecastPeriod[];
  /** Every month from the first earning to the end of the last quarter, for the curve. */
  months: ForecastPeriod[];
  /** Every calendar year from the first earning to next year, whole. */
  years: ForecastPeriod[];
}

const seasonOf = (day: string) => SEASON[Number(day.slice(5, 7)) - 1];
const quarterOf = (day: string) => ({ y: Number(day.slice(0, 4)), q: Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1 });
const quarterBounds = (y: number, q: number) => {
  const from = `${y}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`;
  const next = q === 4 ? `${y + 1}-01-01` : `${y}-${String(q * 3 + 1).padStart(2, "0")}-01`;
  return { from, to: addDays(next, -1) };
};

/** Combined earnings per day, every day any source earned, in the display currency. */
export function dailyTotals(sources: readonly Pick<SourceResult, "days">[], today: string, display: string): { label: string; cents: number }[] {
  const m = new Map<string, number>();
  for (const s of sources) for (const d of s.days) if (d.day <= today) m.set(d.day, (m.get(d.day) ?? 0) + toDisplay(d.cents, d.currency, display));
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, cents]) => ({ label, cents }));
}

/** Compounding growth factor `k` days into a projection at `monthly` a month. */
export function growthFactor(monthly: number, k: number): number {
  return Math.pow(1 + Math.max(-0.5, Math.min(FORECAST_MAX_MONTHLY, monthly)), k / 30);
}

/** Every quarter since the first earning as earned, then the quarter `today` is in
 *  and the four after it projected under each of SCENARIOS. `sources` are the live sources (key + days). Null with under
 *  FORECAST_RUN_DAYS days since the first earning. */
export function forecastQuarters(
  sources: readonly Pick<SourceResult, "key" | "days">[],
  today: string,
  display: string,
  scenarios: readonly Scenario[] = SCENARIOS,
): Forecast | null {
  const start = addDays(today, -FORECAST_LAG_DAYS); // first projected day
  const runTo = addDays(start, -1);
  const runFrom = addDays(runTo, -(FORECAST_RUN_DAYS - 1));
  const total = new Map<string, number>();
  const affiliate = new Map<string, number>();
  const counted = new Map<string, number>(); // the run rate's sources: all but AdSense
  for (const s of sources)
    for (const d of s.days) {
      if (d.day > today) continue;
      const c = toDisplay(d.cents, d.currency, display);
      total.set(d.day, (total.get(d.day) ?? 0) + c);
      if (AFFILIATE_SOURCES.includes(s.key)) affiliate.set(d.day, (affiliate.get(d.day) ?? 0) + c);
      if (s.key !== "adsense") counted.set(d.day, (counted.get(d.day) ?? 0) + c);
    }
  const firstDay = [...total.entries()].filter(([, c]) => c > 0).map(([d]) => d).sort()[0];
  if (!firstDay || firstDay > runFrom) return null;
  const deseason = (m: Map<string, number>, from: string, to: string) => {
    let sum = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) sum += (m.get(d) ?? 0) / seasonOf(d);
    return sum / FORECAST_RUN_DAYS;
  };
  const level = deseason(counted, runFrom, runTo);
  const affLevel = deseason(affiliate, runFrom, runTo);
  const priorTo = addDays(runFrom, -1);
  const priorFrom = addDays(priorTo, -(FORECAST_RUN_DAYS - 1));
  const prior = firstDay <= priorFrom ? deseason(counted, priorFrom, priorTo) : 0;
  const observedPct28 = prior > 0 ? Math.round((level / prior - 1) * 1000) / 10 : null;

  const period = (label: string, from: string, to: string): ForecastPeriod => {
    let actualCents = 0;
    let actualAff = 0;
    const proj = Object.fromEntries(scenarios.map((s) => [s.key, { cents: 0, aff: 0 }])) as Record<ScenarioKey, { cents: number; aff: number }>;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (d < start) {
        actualCents += total.get(d) ?? 0;
        actualAff += affiliate.get(d) ?? 0;
        continue;
      }
      const k = Math.round((Date.parse(d) - Date.parse(runTo)) / 86_400_000);
      for (const s of scenarios) {
        const f = growthFactor(s.monthly, k) * seasonOf(d);
        proj[s.key].cents += (level + toDisplay(s.adsenseAudCentsPerDay, "AUD", display)) * f;
        proj[s.key].aff += affLevel * f;
      }
    }
    const out = Object.fromEntries(
      scenarios.map((s) => [
        s.key,
        { cents: Math.round(actualCents + proj[s.key].cents), salesCents: Math.round((actualAff + proj[s.key].aff) / ASSUMED_COMMISSION) },
      ]),
    ) as Record<ScenarioKey, ScenarioValue>;
    return { label, from, to, actualCents: Math.round(actualCents), actualSalesCents: Math.round(actualAff / ASSUMED_COMMISSION), scenarios: out };
  };
  const { y, q } = quarterOf(today);
  const first = quarterOf(firstDay);
  const quarters = (y - first.y) * 4 + (q - first.q) + 5; // the past ones, this one, four ahead
  const periods: ForecastPeriod[] = [];
  for (let i = 0; i < quarters; i++) {
    const qq = ((first.q - 1 + i) % 4) + 1;
    const yy = first.y + Math.floor((first.q - 1 + i) / 4);
    const { from, to } = quarterBounds(yy, qq);
    periods.push(period(`Q${qq} ${yy}`, from, to));
  }
  const months: ForecastPeriod[] = [];
  for (let m = `${firstDay.slice(0, 7)}-01`; m <= periods[periods.length - 1].to; ) {
    const next = Number(m.slice(5, 7)) === 12 ? `${Number(m.slice(0, 4)) + 1}-01-01` : `${m.slice(0, 5)}${String(Number(m.slice(5, 7)) + 1).padStart(2, "0")}-01`;
    months.push(period(m.slice(0, 7), m, addDays(next, -1)));
    m = next;
  }
  const years = Array.from({ length: y + 2 - first.y }, (_, i) => first.y + i).map((yy) => period(String(yy), `${yy}-01-01`, `${yy}-12-31`));
  return {
    from: start,
    runFrom,
    runTo,
    perDayNow: Math.round(level),
    affiliatePerDayNow: Math.round(affLevel),
    observedPct28,
    scenarios,
    periods,
    months,
    years,
  };
}

/** Merge rows into one per (day, currency). */
export function mergeDays(rows: readonly DayAmount[]): DayAmount[] {
  const m = new Map<string, DayAmount>();
  for (const r of rows) {
    if (!r.cents && !r.pendingCents) continue;
    const k = `${r.day}|${r.currency}`;
    const p = m.get(k);
    if (p) {
      p.cents += r.cents;
      p.pendingCents = (p.pendingCents ?? 0) + (r.pendingCents ?? 0);
    } else m.set(k, { ...r, pendingCents: r.pendingCents ?? 0 });
  }
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day));
}

const toCents = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

// ── Stripe: balance transactions ─────────────────────────────────────────────
// What landed in (or left) the Stripe balance: charges and payments net of
// Stripe's fee, minus refunds, disputes and Stripe's own billing fees. Moving
// money out (payouts, transfers, top-ups) is not earning and is left out.
const STRIPE_NOT_EARNINGS = new Set([
  "payout",
  "payout_cancel",
  "payout_failure",
  "payout_minimum_balance_hold",
  "payout_minimum_balance_release",
  "transfer",
  "transfer_cancel",
  "transfer_failure",
  "transfer_refund",
  "topup",
  "topup_reversal",
  "reserve_transaction",
  "reserved_funds",
]);

export interface StripeTxn {
  type: string;
  net: number; // minor units
  currency: string;
  created: number; // unix seconds
}

export function stripeDays(txns: readonly StripeTxn[]): DayAmount[] {
  return mergeDays(
    txns
      .filter((t) => !STRIPE_NOT_EARNINGS.has(t.type))
      .map((t) => ({ day: dayIn(t.created * 1000), currency: t.currency.toUpperCase(), cents: t.net })),
  );
}

// ── TCGplayer via Impact: the partner Actions API ───────────────────────────
// One action per conversion: Payout (string, major units, in the action's
// Currency), EventDate (ISO), State PENDING | APPROVED | REVERSED. Reversed
// actions pay nothing. The same action can arrive twice when the windows that
// fetch it overlap, so actions are folded by Id first (impactActions).
export interface ImpactAction {
  id: string | null;
  day: string;
  state: string;
  currency: string;
  cents: number;
  /** The order's sale amount, in `currency` (Impact's Amount), 0 when absent. */
  saleCents?: number;
  /** The click's sharedid (every site's TCGplayer links carry `<site>-<market>-<placement>`), "" when none. */
  tag?: string;
}

export function impactActions(json: unknown): ImpactAction[] {
  const actions = (json as { Actions?: unknown[] } | null)?.Actions ?? [];
  const out: ImpactAction[] = [];
  for (const a of actions as Record<string, unknown>[]) {
    const t = Date.parse(String(a.EventDate ?? a.ActionDate ?? ""));
    if (!Number.isFinite(t)) continue;
    out.push({
      id: a.Id != null && String(a.Id) ? String(a.Id) : null,
      day: dayIn(t),
      state: String(a.State ?? "").toUpperCase(),
      currency: String(a.Currency ?? "USD").toUpperCase(),
      cents: toCents(a.Payout),
      saleCents: toCents(a.Amount ?? a.IntendedAmount),
      // First NON-EMPTY of the two: the API returns both keys on every action,
      // and the engine sites (Gundam, Lorcana, YGO) tagged only subId1 before
      // 2026-10-28, so SharedId alone read as "No tag" for their sales.
      tag: [pick(a, "SharedId"), pick(a, "SubId1")].map((v) => String(v ?? "").trim()).find(Boolean) ?? "",
    });
  }
  return out;
}

/** One entry per action Id (the last one seen wins); actions without an Id stand alone. */
export function uniqueActions(actions: readonly ImpactAction[]): ImpactAction[] {
  const byId = new Map<string, ImpactAction>();
  const loose: ImpactAction[] = [];
  for (const a of actions) (a.id ? byId.set(a.id, a) : loose.push(a));
  return [...byId.values(), ...loose];
}

export function impactActionDays(actions: readonly ImpactAction[], states: readonly string[] = ["APPROVED", "PENDING"]): DayAmount[] {
  return mergeDays(
    actions
      .filter((a) => states.includes(a.state) || (states.includes("PENDING") && !["APPROVED", "PENDING", "REVERSED"].includes(a.state)))
      .map((a) => ({ day: a.day, currency: a.currency, cents: a.cents, pendingCents: a.state === "APPROVED" ? 0 : a.cents })),
  );
}

/** TCGplayer by tag (2026-10-26): the same breakdown as eBay's, from each action's sharedid. Reversed actions pay nothing. */
export function impactTagDays(actions: readonly ImpactAction[]): TagDay[] {
  return tagDays(
    actions
      .filter((a) => a.state !== "REVERSED")
      .map((a) => ({ day: a.day, tag: a.tag ?? "", pending: a.state !== "APPROVED", currency: a.currency, cents: a.cents })),
  );
}

export function impactDays(json: unknown): DayAmount[] {
  return impactActionDays(uniqueActions(impactActions(json)));
}

// ── Impact performance bonuses (owner, 2026-11-23: "are we factoring TCGplayer's
// bonus earnings?") ─────────────────────────────────────────────────────────
// A performance bonus (TCGplayer's tier: 4% at US$10k a month, 4.5% at 50k) is
// NOT an Action: Impact works it out monthly once the month's actions lock and
// puts it on the partner's invoice as a LineItem whose Description is "BONUS"
// ("MEDIA_PAYOUT is a standard commission payout; BONUS is for meeting program
// requirements", partner API v16, GET /Mediapartners/{SID}/Invoices). So the
// Actions list alone never shows it. Each bonus line is dated to the last day of
// its EventMonthYear (the month it rewards; the invoice's own day when that
// cannot be read, never after today), in the invoice's currency, pending until
// the line's Status is PAID.
export interface ImpactBonus {
  key: string;
  day: string;
  currency: string;
  cents: number;
  paid: boolean;
  campaign: string;
}

/** The last day of the month an EventMonthYear names ("2026-11", "11/2026", "2026-11-01", "November 2026"), or null. */
export function monthEndOf(v: unknown): string | null {
  const s = String(v ?? "").trim();
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  let y = 0;
  let m = 0;
  let r: RegExpMatchArray | null;
  if ((r = s.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?(?:T.*)?$/))) [y, m] = [+r[1], +r[2]];
  else if ((r = s.match(/^(\d{1,2})[-/](\d{4})$/))) [y, m] = [+r[2], +r[1]];
  else if ((r = s.match(/^([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})$/))) [y, m] = [+r[2], MONTHS.indexOf(r[1].toLowerCase()) + 1];
  // Impact's own example is "42021" (month then year, no separator): April 2021.
  else if ((r = s.match(/^(\d{1,2})(\d{4})$/))) [y, m] = [+r[2], +r[1]];
  if (!y || m < 1 || m > 12) return null;
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export function impactBonuses(json: unknown, today: string): ImpactBonus[] {
  const invoices = (json as { Invoices?: unknown[] } | null)?.Invoices ?? [];
  const out: ImpactBonus[] = [];
  for (const inv of invoices as Record<string, unknown>[]) {
    const lines = Array.isArray(inv.LineItems) ? (inv.LineItems as Record<string, unknown>[]) : [];
    const created = Date.parse(String(inv.CreatedDate ?? ""));
    lines.forEach((l, i) => {
      if (String(l.Description ?? "").trim().toUpperCase() !== "BONUS") return;
      const cents = toCents(l.NetItemAmount ?? l.TotalItemAmount);
      if (!cents) return;
      let day = monthEndOf(l.EventMonthYear) ?? (Number.isFinite(created) ? dayIn(created) : today);
      if (day > today) day = today;
      out.push({
        key: `${String(inv.Id ?? inv.Uri ?? "")}|${i}|${String(l.CampaignId ?? "")}|${String(l.EventMonthYear ?? "")}`,
        day,
        currency: String(inv.Currency ?? "USD").toUpperCase(),
        cents,
        paid: String(l.Status ?? "").toUpperCase() === "PAID",
        campaign: String(l.CampaignName ?? ""),
      });
    });
  }
  return out;
}

/** Bonus lines as earnings days, each bonus once (an invoice seen in two windows counts once). */
export function impactBonusDays(bonuses: readonly ImpactBonus[]): DayAmount[] {
  const once = new Map(bonuses.map((b) => [b.key, b]));
  return mergeDays([...once.values()].map((b) => ({ day: b.day, currency: b.currency, cents: b.cents, pendingCents: b.paid ? 0 : b.cents })));
}

// Bonuses never drop off (owner, 2026-12-19: "why did the performance bonus earnings disappear ... it shouldn't be
// disappearing"). A bonus is one fact per month, so every month ever seen is kept in a ledger: a month the latest read
// shows takes that read's figure (it can move from pending to paid), and a month it no longer shows keeps its last figure.
// KNOWN_IMPACT_BONUSES seeds the ledger with the two bonuses read off Impact's Finance > Other Earnings on 17 Dec 2026.
export const KNOWN_IMPACT_BONUSES: readonly DayAmount[] = [
  { day: "2026-10-31", currency: "USD", cents: 12572, pendingCents: 0 },
  { day: "2026-11-30", currency: "USD", cents: 31955, pendingCents: 31955 },
];

export function keepBonusMonths(fresh: readonly DayAmount[], known: readonly DayAmount[]): DayAmount[] {
  const freshMonths = new Set(fresh.filter((d) => d.cents).map((d) => `${d.day.slice(0, 7)}|${d.currency}`));
  const kept = known.filter((d) => d.cents && !freshMonths.has(`${d.day.slice(0, 7)}|${d.currency}`));
  return mergeDays([...fresh, ...kept].map((d) => ({ day: d.day, currency: d.currency, cents: d.cents, pendingCents: d.pendingCents ?? 0 })));
}

// Impact's "Other Earnings" report (handle other_earnings; owner, 2026-12-17: "is there a way for our api to get the figures"):
// "a list of Other Earnings such as Partner Funds Transfer, Performance Bonus given by the brands". Our API key reads
// Reports (the SKU report proves it) but is refused on /Invoices, so this report is how bonuses arrive automatically.
// One row per bonus, dated the first of the month AFTER the month it rewards (TCGplayer's October bonus US$125.72 is
// dated 2026-11-01, November's US$319.55 2026-12-01, seen in the portal 17 Dec), with an expected payment date. Each
// bonus is dated to the last day of the month it rewards, pending until that payment date has passed. Only rows whose
// type says "bonus" count (a funds transfer is not earnings); column names are matched loosely (pick()).
export function otherEarningsBonuses(json: unknown, today: string, fallbackCurrency = "USD"): ImpactBonus[] {
  const out: ImpactBonus[] = [];
  for (const r of recordsOf(json)) {
    const type = String(pick(r, "Type", "Other_Earning_Type", "OtherEarningType", "Earning_Type", "Description") ?? "");
    if (!/bonus/i.test(type)) continue;
    const cents = toCents(pick(r, "Amount", "Earnings", "Payout", "Other_Earnings", "Total"));
    if (!cents) continue;
    const dated = reportDay(pick(r, "Date", "Event_Date", "Created_Date", "Earning_Date", "Action_Date"));
    if (!dated) continue;
    const rewarded = dated.slice(8) <= "03" ? addDays(`${dated.slice(0, 8)}01`, -1) : dated;
    const pay = reportDay(pick(r, "Expected_Payment_Date", "Scheduled_Clearing_Date", "Payment_Date", "Expected_Pay_Date", "Paid_Date"));
    const brand = String(pick(r, "Brand", "Advertiser", "Brand_Name", "Campaign", "Campaign_Name", "Program") ?? "");
    out.push({
      key: `oe|${dated}|${brand}|${cents}`,
      day: rewarded > today ? today : rewarded,
      currency: String(pick(r, "Currency", "CurrencyCode") ?? fallbackCurrency).trim().toUpperCase() || fallbackCurrency,
      cents,
      paid: !!pay && pay < today,
      campaign: brand,
    });
  }
  return out;
}

// Impact bonuses typed in by hand (owner, 2026-12-17: "are our bonus earnings from impact on our earnings dashboard?").
// The API key Impact gave us is refused on /Invoices (403 Access Denied), so a bonus read off Impact's Finance pages
// can be entered on /admin/earnings. A month the invoices already show a bonus for keeps the invoice's figure and
// the hand entry for that month is left out, so a bonus is never counted twice.
export function manualBonusDays(manual: readonly DayAmount[], invoiceDays: readonly DayAmount[]): DayAmount[] {
  const covered = new Set(invoiceDays.filter((d) => d.cents).map((d) => d.day.slice(0, 7)));
  return mergeDays(manual.filter((d) => !covered.has(d.day.slice(0, 7))).map((d) => ({ day: d.day, currency: d.currency, cents: d.cents })));
}

// The bonus on the dashboard's first screen (owner, 2027-01-02: "add the tcgplayer bonus into the dashboard"). The bonus was
// counted inside TCGplayer but named nowhere there, and a busy report at Impact put up "bonuses can't be read automatically"
// although every month was already held in the ledger.
export interface BonusLine {
  /** The month the bonus rewards, "2026-12". */
  month: string;
  native: Record<string, number>;
  cents: number;
  pending: boolean;
}

/** Each month's TCGplayer bonus, newest first, from the source's counted bonus checks. */
export function bonusLines(source: Pick<SourceResult, "checks"> | undefined, display: string): BonusLine[] {
  const months = new Map<string, BonusLine>();
  for (const c of source?.checks ?? []) {
    if (!c.counted || !/bonus/i.test(c.label)) continue;
    for (const d of c.days) {
      if (!d.cents) continue;
      const month = d.day.slice(0, 7);
      const line = months.get(month) ?? { month, native: {}, cents: 0, pending: false };
      line.native[d.currency] = (line.native[d.currency] ?? 0) + d.cents;
      line.cents += toDisplay(d.cents, d.currency, display);
      line.pending ||= (d.pendingCents ?? 0) > 0;
      months.set(month, line);
    }
  }
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** True only when the bonus read failed AND last month's bonus is not held: Impact posts it on the 1st, so from the 4th. */
export function bonusNeedsTyping(source: Pick<SourceResult, "checks" | "detail"> | undefined, today: string): boolean {
  if (!/Bonus invoices could not be read|refuses invoice reads/.test(source?.detail ?? "")) return false;
  if (today.slice(8) < "04") return false;
  const lastMonth = addDays(`${today.slice(0, 8)}01`, -1).slice(0, 7);
  return !bonusLines(source, "USD").some((b) => b.month === lastMonth);
}

/** Why the invoice read failed, in words for the dashboard (never the key). */
export function invoiceFailureNote(message: string): string {
  if (/^40[13]\b/.test(message))
    return " Impact refuses invoice reads for this API key (" + message.slice(0, 3) + " Access Denied), so bonuses can't be read automatically: type each month's TCGplayer bonus from Impact's Finance pages into \"TCGplayer bonuses (Impact)\" below.";
  return ` Bonus invoices could not be read this time (${message.slice(0, 80)}).`;
}

// ── eBay Partner Network: the Performance by Day report ─────────────────────
// GET …/Reports/ebay_partner_perf_by_day_v2.json (EPN_DAILY_REPORT) — one row per day and checkout
// site, with Earnings (and OtherEarnings) in that site's currency. The JSON is
// Impact-style ({ Records: [...] }); the parser also accepts a bare array and
// lower-case keys, so a format change shows as a zero, not a crash.
export function reportRecords(json: unknown): Record<string, unknown>[] {
  return recordsOf(json);
}

function recordsOf(json: unknown): Record<string, unknown>[] {
  if (Array.isArray(json)) return json as Record<string, unknown>[];
  const o = (json ?? {}) as Record<string, unknown>;
  for (const k of ["Records", "records", "Data", "data", "Rows", "rows"]) if (Array.isArray(o[k])) return o[k] as Record<string, unknown>[];
  return [];
}

// Column names compared without case, spaces or underscores ("Event Date",
// "event_date" and "EventDate" are one column), so a renamed v2 column still reads.
const colKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const pick = (r: Record<string, unknown>, ...names: string[]) => {
  for (const n of names) for (const k of Object.keys(r)) if (colKey(k) === colKey(n)) return r[k];
  return undefined;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ymd = (y: number, m: number, d: number) =>
  m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;

/** A report's date cell as YYYY-MM-DD: ISO ("2026-10-24", "2026-10-24T…"), US
 *  ("10/24/2026", EPN's own CSV style) or written out ("Oct 24, 2026"). */
export function reportDay(v: unknown): string | null {
  const s = String(v ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return ymd(+m[3], +m[1], +m[2]);
  m = /^([a-z]{3})[a-z]*\.?[ -](\d{1,2}),?[ -](\d{4})/i.exec(s);
  if (m && MONTHS.includes(m[1].toLowerCase())) return ymd(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
  // "01-Dec-2026", "1 Dec 2026" (day first).
  m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*\.?[ -](\d{4})/i.exec(s);
  if (m && MONTHS.includes(m[2].toLowerCase())) return ymd(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  // "2026/12/01", "20261201".
  m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  return null;
}

/** How many rows a report response holds and their column names (never values),
 *  so an unreadable eBay report can say what it got instead of showing $0. */
export function reportShape(json: unknown): { rows: number; columns: string[] } {
  const recs = recordsOf(json);
  return { rows: recs.length, columns: recs.length ? Object.keys(recs[0]).slice(0, 20) : [] };
}

// ONE CURRENCY PER ACCOUNT (2026-10-25). EPN reports every earning in the
// currency the partner chose at sign-up, whatever eBay site the sale was on. The
// first version labelled each row with its checkout site's currency (US → USD,
// UK → GBP), so an AUD account's US sales were converted up a second time: the
// owner saw ~2,500 all-time against ~1,500 on eBay's own dashboard. A currency
// column wins if eBay ever sends one; otherwise the account currency
// (EPN_CURRENCY, AUD by default) applies to every row.
export function epnDays(json: unknown, accountCurrency = "AUD"): DayAmount[] {
  const { earnings, other } = epnDailyParts(reportRecords(json), accountCurrency);
  return mergeDays([...earnings, ...other]);
}

/** The daily report's two money columns kept apart: Earnings and OtherEarnings. */
export function epnDailyParts(records: readonly Record<string, unknown>[], accountCurrency = "AUD"): { earnings: DayAmount[]; other: DayAmount[] } {
  const earnings: DayAmount[] = [];
  const other: DayAmount[] = [];
  for (const r of records) {
    const day = reportDay(pick(r, "Date", "EventDate", "Day", "ReportDate", "TransactionDate"));
    if (!day) continue;
    const currency = String(pick(r, "Currency", "CurrencyCode", "EarningsCurrency") ?? accountCurrency).toUpperCase();
    earnings.push({ day, currency, cents: toCents(pick(r, "Earnings", "TotalEarnings", "Commission")) });
    other.push({ day, currency, cents: toCents(pick(r, "OtherEarnings")) });
  }
  return { earnings: mergeDays(earnings), other: mergeDays(other) };
}

/** The newest date any report row carries (zero-earning rows too), or "" when none. */
export function latestReportDay(records: readonly Record<string, unknown>[], ...columns: string[]): string {
  let max = "";
  for (const r of records) {
    const day = reportDay(pick(r, ...columns));
    if (day && day > max) max = day;
  }
  return max;
}

/** Exact-duplicate report rows (same values in every column) counted once: a row
 *  that comes back twice, from an overlapping window or a repeated page, is the
 *  same row, never a second day of earnings. */
export function uniqueRecords(records: readonly Record<string, unknown>[]): Record<string, unknown>[] {
  const seen = new Set<string>();
  const out: Record<string, unknown>[] = [];
  for (const r of records) {
    const k = JSON.stringify(Object.keys(r).sort().map((key) => [key, r[key]]));
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

// ── TCGplayer's items: Impact's Action Listing by SKU report ───────────────
// The Actions API says what an order paid us, not what was in it. Impact's
// partner report "Action Listing (SKU)" (handle mp_action_listing_sku_fast, the
// same report engine as eBay's) lists every order's lines: SKU, name, quantity
// and amount. Each line is joined to its action by the action id, so a line
// takes its order's tag and its share of the order's payout and sale amount in
// the action's own currency (a report may show amounts converted). A report
// without an action id column stands alone on its own amounts.
const SKU_ACTION_COLUMNS = ["ActionId", "Action Id", "ActionID", "Oid", "OrderId", "Id"];
const SKU_NAME_COLUMNS = ["ItemName", "Item Name", "ProductName", "Product Name", "Name", "Product", "ItemDescription", "Description", "Item"];
const SKU_ID_COLUMNS = ["Sku", "SKU", "ItemSku", "ProductSku", "ProductId", "ItemId"];
const SKU_CATEGORY_COLUMNS = ["Category", "ItemCategory", "ProductCategory", "Subcategory"];
const SKU_QTY_COLUMNS = ["Quantity", "Qty", "ItemQuantity", "Units"];
const SKU_AMOUNT_COLUMNS = ["SaleAmount", "Sale Amount", "ItemAmount", "Amount", "Revenue", "ItemSubtotal", "Subtotal", "Price"];
const SKU_EARNING_COLUMNS = ["Earnings", "Payout", "Commission", "ItemPayout"];
const SKU_DATE_COLUMNS = ["EventDate", "ActionDate", "Date", "ReferringDate", "LockingDate"];

export interface SkuLine {
  actionId: string;
  day: string | null;
  name: string;
  sku: string;
  category: string;
  qty: number;
  amountCents: number;
  earningCents: number;
  currency: string;
}

export function impactSkuLines(json: unknown): SkuLine[] {
  const out: SkuLine[] = [];
  for (const r of recordsOf(json)) {
    const name = String(pick(r, ...SKU_NAME_COLUMNS) ?? "").trim().slice(0, 160);
    const sku = String(pick(r, ...SKU_ID_COLUMNS) ?? "").trim().slice(0, 60);
    if (!name && !sku) continue;
    const qty = Math.round(Number(String(pick(r, ...SKU_QTY_COLUMNS) ?? "1").replace(/[^0-9.\-]/g, "")));
    out.push({
      actionId: String(pick(r, ...SKU_ACTION_COLUMNS) ?? "").trim(),
      day: reportDay(pick(r, ...SKU_DATE_COLUMNS)),
      name,
      sku,
      category: String(pick(r, ...SKU_CATEGORY_COLUMNS) ?? "").trim().slice(0, 60),
      qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
      amountCents: toCents(pick(r, ...SKU_AMOUNT_COLUMNS)),
      earningCents: toCents(pick(r, ...SKU_EARNING_COLUMNS)),
      currency: String(pick(r, "Currency", "CurrencyCode", "ConvCurrency") ?? "").trim().toUpperCase(),
    });
  }
  return out;
}

/** SKU lines as item rows: joined to their action (tag, day, share of payout) when the ids meet; reversed orders left out. */
export function impactItemSales(lines: readonly SkuLine[], actions: readonly ImpactAction[], today: string, fallbackCurrency = "USD"): ItemSale[] {
  const from = addDays(today, -(ITEM_DAYS - 1));
  const byId = new Map(actions.filter((a) => a.id).map((a) => [a.id!, a]));
  const perAction = new Map<string, SkuLine[]>();
  for (const l of lines) if (l.actionId && byId.has(l.actionId)) perAction.set(l.actionId, [...(perAction.get(l.actionId) ?? []), l]);
  const out: ItemSale[] = [];
  const seen = new Set<string>();
  for (const l of lines) {
    const a = l.actionId ? byId.get(l.actionId) : undefined;
    const key = `${l.actionId}|${l.sku}|${l.name}|${l.qty}|${l.amountCents}`;
    if (seen.has(key)) continue; // overlapping report windows
    seen.add(key);
    if (a) {
      if (a.state === "REVERSED") continue;
      const siblings = perAction.get(a.id!) ?? [l];
      const total = siblings.reduce((n, x) => n + Math.max(0, x.amountCents), 0);
      const share = total > 0 ? Math.max(0, l.amountCents) / total : 1 / siblings.length;
      out.push({
        network: "tcgplayer",
        day: a.day,
        tag: a.tag ?? "",
        name: l.name || `TCGplayer SKU ${l.sku}`,
        ...(l.sku ? { itemId: l.sku } : {}),
        ...(l.category ? { category: l.category } : {}),
        qty: l.qty,
        saleCents: Math.round((a.saleCents || 0) * share) || 0,
        cents: Math.round(a.cents * share),
        currency: a.currency,
        orders: 1,
      });
    } else if (l.day) {
      out.push({
        network: "tcgplayer",
        day: l.day,
        tag: "",
        name: l.name || `TCGplayer SKU ${l.sku}`,
        ...(l.sku ? { itemId: l.sku } : {}),
        ...(l.category ? { category: l.category } : {}),
        qty: l.qty,
        saleCents: l.amountCents,
        cents: l.earningCents,
        currency: l.currency || fallbackCurrency,
        orders: 1,
      });
    }
  }
  return out.filter((x) => x.day >= from && x.day <= today);
}

// ── eBay Transaction Detail report: one sale, many records ──────────────────
// eBay's glossary: an adjusted sale gets an UPDATED RECORD whose Earnings is the
// sale's new final value (DeltaEarnings is the change). Summing every record
// counts an adjusted sale twice, so records are folded to the latest per
// EpnTransactionId (by UpdateDate) before anything is added up.
export interface EpnTxn {
  id: string | null;
  day: string;
  tag: string; // the click's customid, "" when none
  /** For an untagged sale, what the report says about it (category, eBay site, link tool, traffic), so the
   *  dashboard can tell which site's links lost their customid. "" when tagged. */
  hint?: string;
  pending: boolean;
  currency: string;
  cents: number;
  updated: string;
  /** The item sold, when the report names it (Transaction Detail carries the listing's title and id). */
  item?: { name: string; itemId: string; category: string; qty: number; saleCents: number };
}

export function epnTransactions(json: unknown, accountCurrency = "AUD"): EpnTxn[] {
  const out: EpnTxn[] = [];
  for (const r of recordsOf(json)) {
    const day = reportDay(pick(r, "EventDate", "Date", "TransactionDate"));
    if (!day) continue;
    const id = String(pick(r, "EpnTransactionId", "EbayCheckoutTransactionId", "TransactionId") ?? "").trim() || null;
    // The eBay purchase bonus's account mark is dropped here, so no report of ours lists sales by member (lib/ebay-bonus.ts).
    const tag = stripBonusMark(String(pick(r, "CustomId", "CustomID", "SubId") ?? "").trim());
    out.push({
      id,
      day,
      tag,
      hint: tag ? "" : untaggedHint(r),
      pending: /pending/i.test(String(pick(r, "Status") ?? "")),
      currency: String(pick(r, "Currency", "CurrencyCode", "EarningsCurrency") ?? accountCurrency).toUpperCase(),
      cents: toCents(pick(r, "Earnings", "TotalEarnings", "Commission")),
      updated: String(pick(r, "UpdateDate", "EventDate") ?? ""),
      item: epnItem(r),
    });
  }
  return out;
}

// WHAT SOLD (2026-11-25, owner: "the earnings dashboard also doesn't show the top
// products or sets that are selling … so we know what's in demand"). eBay's
// Transaction Detail report names the listing of every sale; whichever of these
// columns it carries is read, and a sale with neither a title nor an item id has
// no item (it still counts in every total).
const ITEM_NAME_COLUMNS = ["ItemName", "ItemTitle", "Title", "ListingTitle", "ProductName", "ItemDescription"];
const ITEM_ID_COLUMNS = ["ItemId", "ItemID", "EbayItemId", "ListingId", "LegacyItemId"];
const ITEM_CATEGORY_COLUMNS = ["LeafCategoryName", "LeafCategory", "CategoryName", "MetaCategoryName", "MetaCategory", "ItemCategory"];
const ITEM_QTY_COLUMNS = ["Quantity", "Qty", "QuantitySold", "ItemQuantity", "Units"];
const ITEM_SALE_COLUMNS = ["Sales", "SalesGmv", "SalesGMV", "Gmv", "SaleAmount", "SalesAmount", "TotalSaleAmount", "ItemPrice"];
export function epnItem(r: Record<string, unknown>): EpnTxn["item"] {
  const name = String(pick(r, ...ITEM_NAME_COLUMNS) ?? "").trim().slice(0, 160);
  const itemId = String(pick(r, ...ITEM_ID_COLUMNS) ?? "").trim().slice(0, 40);
  if (!name && !itemId) return undefined;
  const qty = Math.round(Number(String(pick(r, ...ITEM_QTY_COLUMNS) ?? "1").replace(/[^0-9.\-]/g, "")));
  return {
    name,
    itemId,
    category: String(pick(r, ...ITEM_CATEGORY_COLUMNS) ?? "").trim().slice(0, 60),
    qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
    saleCents: toCents(pick(r, ...ITEM_SALE_COLUMNS)),
  };
}

/** The sales of the last ITEM_DAYS days that name their item, as item rows. */
export function epnItemSales(sales: readonly EpnTxn[], today: string): ItemSale[] {
  const from = addDays(today, -(ITEM_DAYS - 1));
  return sales
    .filter((t) => t.item && t.day >= from && t.day <= today)
    .map((t) => ({
      network: "ebay" as const,
      day: t.day,
      tag: t.tag,
      name: t.item!.name || `eBay item ${t.item!.itemId}`,
      ...(t.item!.itemId ? { itemId: t.item!.itemId } : {}),
      ...(t.item!.category ? { category: t.item!.category } : {}),
      qty: t.item!.qty,
      saleCents: t.item!.saleCents,
      cents: t.cents,
      currency: t.currency,
      orders: 1,
    }));
}

// UNTAGGED SALES, EXPLAINED (2026-10-26). A third of eBay's 30-day earnings came
// with no customid, so no site could claim them. Every site tags its own links,
// so the report's other columns are the only way to tell where they came from:
// the item's category (cards vs cameras vs phones), the eBay site, the link tool
// and the traffic type. Whatever of those the report carries, in that order.
// Names compared like every other column; a value is cut to 40 characters.
const HINT_COLUMNS: string[][] = [
  ["MetaCategoryName", "MetaCategory", "CategoryName", "LeafCategoryName", "ItemCategory"],
  ["CheckoutSite", "CheckoutSiteName", "ItemSite", "ItemSiteName", "EbaySite", "SiteName"],
  ["ToolId", "ToolID", "ToolName"],
  ["TrafficType", "Device", "DeviceType", "Platform"],
];
export function untaggedHint(r: Record<string, unknown>): string {
  const parts = HINT_COLUMNS.map((names) => String(pick(r, ...names) ?? "").trim().slice(0, 40)).filter(Boolean);
  return parts.join(" · ") || "no detail in the report";
}

/** The latest record of each sale (a record without an id stands alone). */
export function latestPerSale(txns: readonly EpnTxn[]): EpnTxn[] {
  const byId = new Map<string, EpnTxn>();
  const loose: EpnTxn[] = [];
  for (const t of txns) {
    if (!t.id) loose.push(t);
    else {
      const prev = byId.get(t.id);
      if (!prev || Date.parse(t.updated) >= Date.parse(prev.updated) || !Number.isFinite(Date.parse(prev.updated))) byId.set(t.id, t);
    }
  }
  return [...byId.values(), ...loose];
}

export function txnDays(txns: readonly EpnTxn[]): DayAmount[] {
  return mergeDays(txns.map((t) => ({ day: t.day, currency: t.currency, cents: t.cents, pendingCents: t.pending ? t.cents : 0 })));
}

// ── Earnings by tracking tag (2026-10-25, owner: "drill down into the eBay
// earnings by the first two letters, first three letters of the tag … OP, then
// it's One Piece. If it's Dex, then it's Pokemon") ──────────────────────────
// One EPN account serves every site, each tagging its links' customid with its
// own prefix (RiftCompare: `rc-<market>-<placement>`, lib/affiliate.ts).
export interface TagDay {
  day: string;
  tag: string;
  /** Untagged sales only: see untaggedHint. */
  hint?: string;
  currency: string;
  cents: number;
  pendingCents: number;
  sales: number;
}

export function tagDays(txns: readonly Pick<EpnTxn, "day" | "tag" | "hint" | "pending" | "currency" | "cents">[]): TagDay[] {
  const m = new Map<string, TagDay>();
  for (const t of txns) {
    const k = `${t.day}|${t.tag}|${t.hint ?? ""}|${t.currency}`;
    const row = m.get(k) ?? { day: t.day, tag: t.tag, ...(t.hint ? { hint: t.hint } : {}), currency: t.currency, cents: 0, pendingCents: 0, sales: 0 };
    row.cents += t.cents;
    if (t.pending) row.pendingCents += t.cents;
    row.sales += 1;
    m.set(k, row);
  }
  return [...m.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.tag.localeCompare(b.tag)));
}

// GROUPED BY PREFIX, NOT BY A LIST (2026-10-25, owner: "as I add more sites …
// MTG … Gundam … Lorcana … just take the first couple of letters and use that
// as a split"). Every site starts its tags with its own short prefix and a
// separator (`rc-au-ebay`, `op-…`, `dex-…`), so the group is the letters before
// the first separator, and a new site's tags appear as their own group with no
// code change. A tag with no separator groups by its first three characters.
// TAG_NAMES only adds a friendly name next to a prefix; it never decides a group.
export const TAG_NAMES: Record<string, string> = {
  rc: "RiftCompare (Riftbound)",
  pkmn: "Pokémon on RiftCompare",
  dex: "DexCompare (Pokémon)",
  op: "One Piece",
  oc: "OP Compare (One Piece)",
  gundam: "Gundam Compare",
  lorcana: "Lorcana Compare",
  ygo: "YGO Compare (Yu-Gi-Oh!)",
  cc: "CamCompare",
  wax: "SportsCardCompare",
  motor: "MotorCompare",
  tcgprices: "TCG Prices",
  brick: "BrickCompare (LEGO)",
  tcgsdb: "TCG Singles DB",
  rbs: "RiftboundStocks",
  // Amazon tracking IDs several sites share (lib/earnings/amazon.ts).
  amazon: "Amazon, shared ID (several sites)",
};

// RiftCompare's own TCGplayer sub-ids start with the network, not the site
// (`tcgplayer-card-…`, `tcgplayer-preorders-radiance`; lib/affiliate.ts), so they
// formed a "TCGPLAYER" group of their own and RiftCompare's row missed its
// TCGplayer money (2026-11-03, weekly growth review). Every sister site prefixes
// its own key (oc-, dex-, mtg-, ygo- …), so only RiftCompare sends these.
// MTG Compare's old singles site (before 2026-10-21) tagged its links `mc-…`;
// late TCGplayer sales from those clicks are MTG Compare's money, not a site
// called "MC" (2026-11-03, thread "Turn around underperforming sites").
// RiftCompare's TCGplayer AD placements start `tcg_` (`tcg_phone-…` phone strip, `tcg_strip-…` picks strip,
// `tcg_inline…` inline block, `tcg_<where>…` phone dock; lib/affiliate.ts callers), so they formed a "TCG"
// site of their own: the growth report's "tcg · TCGplayer" row was Rift money, and the ad test watch's Rift
// control missed it (2026-12-13, thread "Check Rift TCGplayer earnings drop"). No sister sends `tcg-`/`tcg_`
// (TCG Prices is `tcgprices-`, TCG Singles DB `tcgsdb-`).
export const TAG_ALIASES: Record<string, string> = { tcgplayer: "rc", tcg: "rc", mc: "mtg" };

export function tagGroup(tag: string): { key: string; label: string } {
  const t = tag.trim().toLowerCase();
  if (!t) return { key: "", label: "No tag" };
  const m = /^([a-z0-9]+)[-_.\s/:|]/.exec(t);
  const raw = m ? m[1] : t.slice(0, 3);
  const key = TAG_ALIASES[raw] ?? raw;
  return { key, label: TAG_NAMES[key] ?? key.toUpperCase() };
}

export interface TagGroupTotal {
  key: string;
  label: string;
  cents: number;
  pendingCents: number;
  sales: number;
  native: Record<string, number>;
  tags: { tag: string; cents: number; pendingCents: number; sales: number }[];
}

/** Tag groups for a range, biggest first, each with its full tags (in `display`). */
export function tagBreakdown(rows: readonly TagDay[], range: RangeKey, today: string, display: string): TagGroupTotal[] {
  const groups = new Map<string, TagGroupTotal>();
  const tagMaps = new Map<string, Map<string, { tag: string; cents: number; pendingCents: number; sales: number }>>();
  for (const r of rows) {
    if (!inRange(r.day, range, today)) continue;
    const g = tagGroup(r.tag);
    const grp = groups.get(g.key) ?? { ...g, cents: 0, pendingCents: 0, sales: 0, native: {}, tags: [] };
    const cents = toDisplay(r.cents, r.currency, display);
    const pend = toDisplay(r.pendingCents, r.currency, display);
    grp.cents += cents;
    grp.pendingCents += pend;
    grp.sales += r.sales;
    grp.native[r.currency] = (grp.native[r.currency] ?? 0) + r.cents;
    groups.set(g.key, grp);
    const tm = tagMaps.get(g.key) ?? new Map();
    // An untagged sale is listed by what the report says about it (untaggedHint).
    const line = r.tag || (r.hint ? `(none) ${r.hint}` : "(none)");
    const t = tm.get(line) ?? { tag: line, cents: 0, pendingCents: 0, sales: 0 };
    t.cents += cents;
    t.pendingCents += pend;
    t.sales += r.sales;
    tm.set(line, t);
    tagMaps.set(g.key, tm);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, tags: [...(tagMaps.get(g.key)?.values() ?? [])].sort((a, b) => b.cents - a.cents) }))
    .sort((a, b) => b.cents - a.cents);
}

// ── AdSense Management API v2: reports:generate ─────────────────────────────
// headers [{name:"DATE"}, {name:"ESTIMATED_EARNINGS", currencyCode}], rows of
// cells [{value:"2026-10-01"}, {value:"1.23"}]. Estimated, as AdSense says.
export function adsenseDays(json: unknown): DayAmount[] {
  const j = (json ?? {}) as { headers?: { name?: string; currencyCode?: string }[]; rows?: { cells?: { value?: string }[] }[] };
  const headers = j.headers ?? [];
  const di = headers.findIndex((h) => h.name === "DATE");
  const ei = headers.findIndex((h) => h.name === "ESTIMATED_EARNINGS");
  if (di < 0 || ei < 0) return [];
  const currency = (headers[ei].currencyCode ?? "USD").toUpperCase();
  return mergeDays(
    (j.rows ?? []).map((r) => ({ day: String(r.cells?.[di]?.value ?? ""), currency, cents: toCents(r.cells?.[ei]?.value) })).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day)),
  );
}

/** Split [from, to] into windows of at most `maxDays` days (inclusive ends). */
export function windows(from: string, to: string, maxDays: number): [string, string][] {
  const out: [string, string][] = [];
  for (let s = from; s <= to; s = addDays(s, maxDays)) {
    const e = addDays(s, maxDays - 1);
    out.push([s, e < to ? e : to]);
  }
  return out;
}

// ── Costs (2026-10-25, owner: "add costs … Vercel Premium plan … Anthropic plan …
// an ability to add costs manually … Reddit ads or Meta ads … one-off") ──────
// A cost is either automatic (Anthropic API usage, from the Admin API's Cost
// report) or an entry on the dashboard: once, or repeating monthly/yearly from a
// start date until an optional end date. Repeating entries are expanded into
// one charge per period up to today, so ranges and profit work the same way as
// earnings.
export type CostRecurrence = "once" | "monthly" | "yearly";
export const COST_CATEGORIES = ["Hosting", "AI", "Ads", "Giveaways", "Software", "Other"] as const;

export interface CostEntry {
  id: string;
  label: string;
  category: string;
  amountCents: number;
  currency: string;
  startDay: string; // YYYY-MM-DD
  recurrence: CostRecurrence;
  endDay: string | null; // last day it still charges (inclusive), or null while running
}

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 1-12

/** One charge per period from startDay to min(endDay, today), on the start's day of month (clamped). */
export function expandCost(c: CostEntry, today: string): DayAmount[] {
  const stop = c.endDay && c.endDay < today ? c.endDay : today;
  if (c.startDay > stop) return [];
  if (c.recurrence === "once") return [{ day: c.startDay, currency: c.currency, cents: c.amountCents }];
  const [y0, m0, d0] = c.startDay.split("-").map(Number);
  const step = c.recurrence === "yearly" ? 12 : 1;
  const out: DayAmount[] = [];
  for (let k = 0; k < 1200; k += step) {
    const y = y0 + Math.floor((m0 - 1 + k) / 12);
    const m = ((m0 - 1 + k) % 12) + 1;
    const day = `${y}-${String(m).padStart(2, "0")}-${String(Math.min(d0, daysInMonth(y, m))).padStart(2, "0")}`;
    if (day > stop) break;
    out.push({ day, currency: c.currency, cents: c.amountCents });
  }
  return out;
}

// ── Anthropic: Admin API cost report (API usage only) ───────────────────────
// GET /v1/organizations/cost_report → data[] of daily buckets
// { starting_at, ending_at, results: [{ amount: "123.45" (USD cents, decimal string), currency }] }.
// It covers API (Console) usage only: a claude.ai Pro/Max subscription is not in
// any API and is entered on the dashboard as a monthly cost instead.
export function anthropicCostDays(json: unknown): DayAmount[] {
  const data = ((json ?? {}) as { data?: { starting_at?: string; results?: { amount?: string | number; currency?: string }[] }[] }).data ?? [];
  const rows: DayAmount[] = [];
  for (const b of data) {
    const day = String(b.starting_at ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    for (const r of b.results ?? []) {
      const cents = Math.round(Number(r.amount ?? 0));
      if (Number.isFinite(cents) && cents) rows.push({ day, currency: String(r.currency ?? "USD").toUpperCase(), cents });
    }
  }
  return mergeDays(rows);
}

/**
 * Run `fn` over `items` with at most `limit` in flight, results in input order
 * (2026-11-06: the dashboard's date windows were fetched one after another, which
 * made a cold load take minutes). Order is kept so folding duplicates across
 * windows (uniqueActions, uniqueRecords, latestPerSale) gives the same result as
 * the sequential walk did.
 */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}

// ── Cardboard Hero via GoAffPro (owner, 2026-11-23) ─────────────────────────
// One referral code (apthvqnu, lib/awin.ts DIRECT_REFERRALS) serves every site and
// GoAffPro shows affiliates no sub-id, so its sales carry no site. A sale counts on
// the Sydney day of its order. It is PENDING until the store ships it: most of the
// first sales are pre-orders, which can still be cancelled. Rejected, cancelled and
// refunded sales are not counted.
export interface GoaffproSale {
  order_id?: number | string;
  order_date?: string;
  affiliate_commission?: number | string;
  order_currency?: string;
  status?: string;
  fulfillment_status?: string | null;
}

export type GoaffproState = "paid" | "pending" | "rejected";

export function goaffproState(s: GoaffproSale): GoaffproState {
  const st = String(s.status ?? "").toLowerCase();
  if (/reject|cancel|refund|declin|void/.test(st)) return "rejected";
  if (st !== "approved" && st !== "paid") return "pending";
  return String(s.fulfillment_status ?? "").toLowerCase() === "fulfilled" ? "paid" : "pending";
}

/** Commission per day; `only` limits it to one state (the dashboard's checks). */
export function goaffproDays(sales: readonly GoaffproSale[], only?: GoaffproState): DayAmount[] {
  const rows: DayAmount[] = [];
  for (const s of sales) {
    const t = Date.parse(String(s.order_date ?? ""));
    const cents = toCents(s.affiliate_commission);
    if (!Number.isFinite(t) || !cents) continue;
    const state = goaffproState(s);
    if (only ? state !== only : state === "rejected") continue;
    rows.push({ day: dayIn(t), currency: String(s.order_currency || "CAD").toUpperCase(), cents, pendingCents: state === "pending" ? cents : 0 });
  }
  return mergeDays(rows);
}

/** One sale per order id (pages may overlap). */
// Cardboard Hero's portal, read once a day in the owner's Chrome (owner, 2026-12-18: the API token is a sign-in session that
// expires, and the account signs in with Google only, so the dashboard cannot sign in itself). The scheduled read sends only
// each order's number, time and commission: never the customer's name or email, which the portal shows beside them.
export interface GoaffproPortalRow {
  order: string;
  /** ISO time of the order (the browser converts the portal's local time). */
  at: string;
  commission: number;
}

/** Portal rows as sales: counted when placed (the portal shows no shipping status). Bad rows are dropped. */
export function goaffproPortalSales(rows: readonly unknown[]): GoaffproSale[] {
  const out: GoaffproSale[] = [];
  for (const r of rows.slice(0, 2000)) {
    const o = (r ?? {}) as Record<string, unknown>;
    const order = String(o.order ?? "").replace(/^#/, "").trim();
    const at = String(o.at ?? "");
    const commission = Number(o.commission);
    if (!/^\d{1,12}$/.test(order) || !Number.isFinite(Date.parse(at)) || !Number.isFinite(commission) || commission < 0 || commission > 10_000) continue;
    out.push({ order_id: order, order_date: new Date(Date.parse(at)).toISOString(), affiliate_commission: commission.toFixed(2), order_currency: "CAD", status: "approved", fulfillment_status: "fulfilled" });
  }
  return uniqueGoaffpro(out);
}

export function uniqueGoaffpro(sales: readonly GoaffproSale[]): GoaffproSale[] {
  const m = new Map<string, GoaffproSale>();
  for (const s of sales) m.set(String(s.order_id ?? `${s.order_date}|${s.affiliate_commission}`), s);
  return [...m.values()];
}

/** Most stored orders one portal read may remove: two, or a tenth of what is stored. More looks like a broken read. */
export const goaffproDropLimit = (stored: number) => Math.max(2, Math.floor(stored / 10));

/**
 * A portal read merged into the stored orders. Stored orders the portal no longer lists (cancelled or refunded) go, but only
 * when the read proves itself whole: it says which day its totals start (`from`), and its rows match the portal's own order
 * count and earnings. Orders before `from` always stay. Any doubt keeps everything, and `why` says so.
 */
export function mergeGoaffproRead(
  before: readonly GoaffproSale[],
  fresh: readonly GoaffproSale[],
  read: { from?: unknown; orders: number | null; earnings: number | null },
): { sales: GoaffproSale[]; dropped: string[]; why: string | null } {
  const merged = uniqueGoaffpro([...before, ...fresh]);
  const keep = (why: string) => ({ sales: merged, dropped: [], why });
  const from = typeof read.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(read.from) ? Date.parse(`${read.from}T00:00:00Z`) : NaN;
  if (!Number.isFinite(from)) return keep("the read did not say which day its totals start");
  const listed = new Set(fresh.map((s) => String(s.order_id)));
  const since = (s: GoaffproSale) => Date.parse(String(s.order_date ?? "")) >= from;
  const inRange = fresh.filter(since);
  if (!inRange.length || read.orders !== inRange.length) return keep(`the read has ${inRange.length} orders, the portal says ${read.orders ?? "nothing"}`);
  // The portal adds unrounded commissions, so its total drifts up to half a cent an order from the rows.
  const sum = inRange.reduce((a, s) => a + Number(s.affiliate_commission ?? 0), 0);
  if (read.earnings == null || Math.abs(sum - read.earnings) > 0.01 + inRange.length * 0.005) return keep("the read's commissions do not add up to the portal's earnings");
  const gone = merged.filter((s) => since(s) && !listed.has(String(s.order_id)));
  if (gone.length > goaffproDropLimit(before.length)) return keep(`${gone.length} orders missing at once is too many to trust`);
  return { sales: merged.filter((s) => !gone.includes(s)), dropped: gone.map((s) => String(s.order_id)), why: null };
}

// Allow two full days for late network transactions, in addition to today.
export function weeklyComparison(sources: readonly Pick<SourceResult, "key" | "days">[], today: string, display: string) {
  const end = addDays(today, -3);
  const previousEnd = addDays(end, -7);
  const rows = sources.map(({ key, days }) => {
    const current = totalFor(days, "7d", end, display).cents;
    const previous = totalFor(days, "7d", previousEnd, display).cents;
    return { key, current, previous, change: current - previous };
  }).sort((a, b) => a.change - b.change);
  const current = rows.reduce((sum, row) => sum + row.current, 0);
  const previous = rows.reduce((sum, row) => sum + row.previous, 0);
  return { rows, end, previousEnd, current, previous, change: current - previous };
}

// A successful empty invoice response supersedes old bonuses. Only a failed
// read can reuse the bonus component, never old action commissions.
export function invoiceBonusDays(fresh: DayAmount[] | null, previous?: SourceResult): DayAmount[] {
  return fresh ?? previous?.checks?.find(c => c.counted && c.label.startsWith("Performance bonus ("))?.days ?? [];
}
