// Price-history helpers: per-card time series for the charts, the weekly
// "movers" used by the homepage Price Watch, and the homepage's "recently
// updated" feed. The history records ONE lowest-price point per card per
// Sydney day (see price-import.ts's snapshot write) — the cheapest price
// found in ANY tracked market that day, stored as USD cents (the "GLOBAL"
// series, GLOBAL_HISTORY_COUNTRY below). Since 2026-10-03 it lives in day
// files in this repository (lib/price-history-store.ts), not in the Neon
// history project, and is written daily again rather than weekly. Every function
// here still takes a `country` and returns it priced in THAT market's own
// currency; historySource() is the one place that knows the stored series is
// USD/GLOBAL, not the caller's own market — nothing below is AU-only despite
// this file's history.
import { unstable_cache } from "next/cache";
import { staticGenerationAsyncStorage } from "next/dist/client/components/static-generation-async-storage.external";
import { prisma } from "./db";
import { cardHistoryRows, cardHistoryVersion, tcgMarketHistory } from "./price-history-store";
import { cardTileSelect, withStoreCounts } from "./cards";
import { DEFAULT_COUNTRY, currencyOf, type Country } from "./country";
import { convertCents } from "./fx";
import type { CardTileData } from "@/components/CardTile";
import { HISTORY_TAG } from "./revalidate-content";
import { dropBreakWindow, recentMethodologyBreak } from "./methodology-breaks";
import { belowRecentHigh, weeklyMove } from "./weekly-move";

// The one PriceHistory.country value every snapshot is written under since
// 2026-09-05 (see price-import.ts's snapshot write) — the day's lowest price
// across every tracked market, converted to USD cents. A literal string
// constant, not a Country: PriceHistory.country is a plain text column and
// this value must never be looked up in COUNTRIES/currencyOf like a real
// market code (see rise-predictor.ts's own guard against exactly that, for
// the retired "NZ" market code left behind by an earlier removal).
export const GLOBAL_HISTORY_COUNTRY = "GLOBAL";

// No market gets its own PriceHistory rows any more — 2026-09-02 stopped
// writing CA/EU as pure currency-converted duplicates of US/UK; 2026-09-05
// finished the idea for AU/US/UK/SG too, once it was clear the four
// "independently tracked" markets were really the same handful of stores
// undercutting each other, not four separate price stories. Resolves a
// market to the ONE series that should actually be queried on its behalf
// (always GLOBAL now) plus the conversion to apply to every price read from
// it to get back to `country`'s own currency. Every real PriceHistory reader
// in the codebase goes through this — see its call sites — so the single
// shared series behaves exactly like a real per-market one to every caller
// except this file and price-import.ts, which are the only two that need to
// know it's a shared USD series at all.
export function historySource(country: Country): { source: typeof GLOBAL_HISTORY_COUNTRY; convert: (usdCents: number) => number } {
  const to = currencyOf(country);
  return { source: GLOBAL_HISTORY_COUNTRY, convert: (usdCents) => convertCents(usdCents, "USD", to) };
}

// One week plus a day of slack. The cache keys below carry cardHistoryVersion(),
// which changes with every release that brings new history, so the TTL is only
// the fallback for a release that brings none.
const HISTORY_CACHE_TTL = 8 * 86400;

// unstable_cache requires Next.js's request-scoped incremental cache, which doesn't
// exist when this module is imported by a plain tsx script (e.g. scripts/weekly-promo.ts)
// run outside the Next.js runtime — it throws "Invariant: incrementalCache missing"
// rather than caching. There, caching buys nothing anyway (a one-shot process never
// reuses it), so fall back to calling the function directly instead of failing the
// whole script. Any OTHER unstable_cache error still throws as normal.
//
// ── NEVER NEST THIS INSIDE ANOTHER unstable_cache CALLBACK ──────────────────
// Next.js 14.2 runs an unstable_cache callback under a store with
// `fetchCache: "force-no-store"` and `isUnstableCacheCallback: true`, and the
// cache READ is gated on `store.fetchCache !== "force-no-store"` (see
// node_modules/next/dist/server/web/spec-extension/unstable-cache.js, the
// "when we are nested inside of other unstable_cache's we should bypass cache"
// branch). So a self-cached loader called from inside another cached callback
// RECOMPUTES on every outer miss — its own key, TTL and tag are ignored — and
// the outer entry's freshness becomes the inner read's real cadence.
//
// That is how the first egress audit of the history project (2026-09-11) found
// its whole-market reads running 86 and 36 times in twenty minutes with no
// build and no import in the window: getPriceMovers, getRisingCards,
// getUndervalued and the arbitrage row pulls were all being invoked from inside
// getCachedTopDeals' hour-long entry, and /games and /tools/value-finder had
// wrapped already-cached loaders in a second unstable_cache of their own.
//
// Two defences below, both cheap:
//   1. A nested call is detected from the store and logged as
//      [egress-guard:nested-cache], so the Vercel function logs name the caller
//      the moment someone reintroduces the pattern (tests/nested-cache.test.ts
//      pins the known sites statically as well).
//   2. Every real compute is logged as [egress-guard:cache-miss] with its key
//      and duration, so "which loader is actually running, and how often" is a
//      log search rather than a theory.
// RULE 2 — the one egress rule with no automated guard at all (2026-09-14,
// DECISIONS.md "Find the fifth burn before RM10 dies"). unstable_cache stores
// `JSON.stringify(result)` and then stringifies the WHOLE entry again on the
// way into the incremental cache, so the real ceiling is well under the 2 MB
// hard check — budget ~1.2 MB raw (see the header of src/lib/db.ts). Past
// that, Next.js silently DECLINES to cache the entry: no error, just a
// console.warn in production and every subsequent request recomputing it. A
// static audit found two cache entries sitting in that dead zone — big enough
// to matter, too small to trip src/lib/db.ts's own per-QUERY guard (which
// gates on ≥1 MB of a single Prisma call, not the assembled cache payload) —
// and a genuine, if slow-growing, per-user cliff in a third. This checks the
// actual thing that matters: the size of what is ABOUT to go into the cache.
const CACHE_ENTRY_WARN_BYTES = 1_200_000;

export async function cachedOrDirect<T>(fn: () => Promise<T>, keys: string[], opts: { revalidate: number; tags: string[] }): Promise<T> {
  const label = keys.join(",");
  if (isNestedInUnstableCache()) {
    console.warn(
      `[egress-guard:nested-cache] ${label} was called inside another unstable_cache callback — ` +
        `Next.js bypasses the inner cache there, so this loader recomputes on every outer miss. ` +
        `Hoist the call out of the outer cache (see the note on cachedOrDirect in lib/price-history.ts).`,
    );
  }
  const compute = async () => {
    const started = Date.now();
    const result = await fn();
    console.log(`[egress-guard:cache-miss] ${label} computed in ${Date.now() - started} ms`);
    try {
      const bytes = JSON.stringify(result).length;
      if (bytes >= CACHE_ENTRY_WARN_BYTES) {
        console.warn(
          `[egress-guard:oversize] ${label} is ~${(bytes / 1e6).toFixed(2)} MB going into unstable_cache — ` +
            `past ~1.2 MB raw, Next.js may silently DECLINE to cache this entry, and every request would ` +
            `then recompute it instead of one pull per key. Narrow the select, take a cap, or split the ` +
            `payload — see egress rule 2 in src/lib/db.ts.`,
        );
      }
    } catch {
      /* sizing is best-effort — never break the cache on account of measuring it */
    }
    return result;
  };
  try {
    return await unstable_cache(compute, keys, opts)();
  } catch (e) {
    if (e instanceof Error && e.message.includes("incrementalCache missing")) return fn();
    throw e;
  }
}

// True while Next is rendering or serving a request (the render store exists);
// false in scripts and in node --test, which have no data cache to protect.
// lib/arbitrage.ts's `coalesced` read-sharing uses it so a test that stubs the
// database twice in a minute gets two reads, not the first stub's rows.
export function inNextRequest(): boolean {
  try {
    return staticGenerationAsyncStorage.getStore() != null;
  } catch {
    return false;
  }
}

// Reads the flag Next sets on the render store while an unstable_cache callback
// is executing. Internal module, but it is the very one unstable_cache itself
// imports, and this repo pins next to a 14.2.x range; if the import ever breaks
// the guard degrades to "never nested" rather than failing the render.
function isNestedInUnstableCache(): boolean {
  try {
    return staticGenerationAsyncStorage.getStore()?.isUnstableCacheCallback === true;
  } catch {
    return false;
  }
}

// Calendar day in Australia/Sydney. Price history changes once a day, so
// history-derived reads are cached with this in the key (recompute daily, not per
// request). This is the canonical home for the helper; screener.ts and
// market-index.ts import it from here (avoids an import cycle with market-index).
// One formatter per shape, built once: constructing an Intl.DateTimeFormat costs
// tens of microseconds, and these run per row in the bucketing below.
const SYDNEY_YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" });
const SYDNEY_YMD_WEEKDAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Sydney",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
});

export function sydneyDayKey(): string {
  return SYDNEY_YMD.format(new Date());
}

// Calendar day (date-only) in Australia/Sydney, as an actual Date rather than
// sydneyDayKey's string — the price-history x-axis bucket, so there's exactly
// one snapshot per constituent per local day. The canonical home for the same
// reason as sydneyDayKey above: BOTH price-import.ts and sealed-import.ts
// write snapshots and need this, and price-import.ts already imports FROM
// sealed-import.ts (importSealed), so putting it in either writer would risk
// a real import cycle — this module is the neutral ground both sit above.
export function sydneyDay(d = new Date()): Date {
  const ymd = SYDNEY_YMD.format(d);
  return new Date(`${ymd}T00:00:00.000Z`);
}

// DAILY SNAPSHOTS AGAIN (2026-10-03). From 2026-08-31 both snapshot writers
// (cards, sealed) wrote at most once a week: that was the Neon history
// database's cost control, since every windowed read was "all cards over N
// days". The history now lives in day files bundled with each release
// (lib/price-history-store.ts), where a read costs no transfer at all, so every
// import writes (or, later the same Sydney day, replaces) the day's file. The
// weekly-era points stay as they were recorded; readers that need one point a
// week (the rise predictor) still bucket with collapseToWeekly below.

// The Monday (Sydney) of the ISO week `d` falls in — collapseToWeekly's bucket
// key. Sydney, matching sydneyDayKey and sydneyDay above: the snapshot boundary
// is Sydney midnight, so the week boundary has to agree or a point could land a
// week early or late. (It was also every history cache key's week component
// until those moved to cardHistoryVersion(); `d` still defaults to now for the
// day-keyed callers outside this file.)
export function sydneyWeekKey(d = new Date()): string {
  const parts = SYDNEY_YMD_WEEKDAY.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const monday = new Date(`${get("year")}-${get("month")}-${get("day")}T00:00:00Z`);
  // Shift back to Monday. getUTCDay(): 0 = Sunday, so Sunday counts as 6 days in.
  const back = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - back);
  return monday.toISOString().slice(0, 10);
}

export type PricePoint = { t: number; v: number };

// ── METHODOLOGY BREAKS ────────────────────────────────────────────────────────
// The list and the helpers live in lib/methodology-breaks.ts, a module with no
// imports, and are re-exported here: price-history is where every PriceHistory
// reader already imports from, but it pulls in Prisma, and a comparing reader
// that is also reachable from a client bundle (lib/content/card-narrative.ts,
// via lib/box-ev.ts → BoxEvCalculator) must be able to import dropBreakWindow
// without dragging the database client into the browser. One list either way.
export {
  METHODOLOGY_BREAKS,
  dropBreakWindow,
  recentMethodologyBreak,
  currentBasisStart,
  type MethodologyBreak,
} from "./methodology-breaks";

// The GLOBAL series' own rule, applied to a card's LIVE prices: the cheapest of
// its AU, US, UK and SG lows, each converted to USD cents. price-import.ts writes
// exactly this figure (from the same real-listing lows it stores on Card) as the
// weekly PriceHistory point, so a live point built here sits on the same basis
// as the history it is appended to. CA and EU are left out for the same reason
// the writer leaves them out. null when the card has no price in any of the four.
//
// price-import.ts keeps its own copy of the loop on purpose: editing an importer
// file starts a full price import through refresh-prices.yml's push trigger
// (docs/CURRENT-STATE.md, "Left alone on purpose"). tests/methodology-breaks.test.ts
// pins the two to the same four markets.
export const GLOBAL_LOW_MARKETS: readonly Country[] = ["AU", "US", "UK", "SG"];
export function globalLowUsd(card: {
  lowestPriceCents: number | null;
  lowestPriceCentsUs?: number | null;
  lowestPriceCentsUk?: number | null;
  lowestPriceCentsSg?: number | null;
}): number | null {
  const candidates: number[] = [];
  const byMarket: Record<string, number | null | undefined> = {
    AU: card.lowestPriceCents,
    US: card.lowestPriceCentsUs,
    UK: card.lowestPriceCentsUk,
    SG: card.lowestPriceCentsSg,
  };
  for (const market of GLOBAL_LOW_MARKETS) {
    const cents = byMarket[market];
    if (cents != null) candidates.push(convertCents(cents, currencyOf(market), "USD"));
  }
  return candidates.length ? Math.min(...candidates) : null;
}

// Circuit breaker on the per-card history read — a single card's own point
// count within 2 years is cheap regardless (at most ~730 even with a point
// every day), so this isn't a real limit today; it just keeps the read
// bounded years from now instead of trusting that to stay true forever. Its
// own constant, not shared with market-index.ts/sealed-index.ts's identical
// 730 — those are basket-wide reads across a whole catalogue and deliberately
// independent of this file's single-card one.
const MAX_LOOKBACK_DAYS = 730;

// Collapses same-ISO-week rows into one, for the readers whose maths is built
// on one point a week (the rise predictor's MIN_POINTS and velocity windows).
// The card chart used it too while snapshots were weekly (2026-08-31 →
// 2026-10-03), to stop a small `take` being spent on the dense daily rows from
// before that; with daily snapshots again the chart plots every recorded day.
//
// The bucket's value is the REAL lowest price recorded that week, kept with
// the REAL day it happened — not an average, and not the week's Monday.
// Every PriceHistory row is already "the lowest price that day" by
// construction (see price-import.ts's snapshot write), so taking the lowest
// of those across a week is the same rule applied one level up, not a
// different one — and it keeps this codebase's one consistent promise for a
// plotted point: a price someone could genuinely have paid, on the day the
// tooltip says.
export function collapseToWeekly<T extends { day: Date; lowestPriceCents: number }>(rows: T[]): T[] {
  const byWeek = new Map<string, T>();
  for (const r of rows) {
    const key = weekKeyOfDay(r.day);
    const cur = byWeek.get(key);
    if (!cur || r.lowestPriceCents < cur.lowestPriceCents) byWeek.set(key, r);
  }
  return [...byWeek.values()].sort((a, b) => a.day.getTime() - b.day.getTime());
}

// The week bucket for a history point. A point's `day` is date-only — UTC
// midnight of its Sydney calendar day (the store's files, and Postgres @db.Date
// before them) — and at UTC midnight Sydney (UTC+10/+11) is on the same date, so
// the week's Monday is plain date arithmetic, identical to sydneyWeekKey's
// answer. That matters at volume: formatting every row through Intl took 5–10 s
// for the rise predictor's ~55k daily points (2026-10-03 build log). A value
// that is not a UTC midnight takes the full timezone path.
const DAY_MS = 86_400_000;
function weekKeyOfDay(d: Date): string {
  const t = d.getTime();
  if (t % DAY_MS !== 0) return sydneyWeekKey(d);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(t - back * DAY_MS).toISOString().slice(0, 10);
}

// Every recorded point for one card in one market (oldest → newest), in that
// market's OWN currency, the newest `take` of them: daily where the snapshots
// were daily, weekly for 2026-08-31 → 2026-10-03 when they were not. Every
// market reads the one GLOBAL series through historySource(), converted back
// to its own currency. Resilient: returns [] on any read error so a page never
// crashes over the chart.
async function computePriceHistory(cardId: string, country: Country, take: number): Promise<PricePoint[]> {
  try {
    const { convert } = historySource(country);
    const cutoff = new Date(Date.now() - MAX_LOOKBACK_DAYS * 86400_000);
    const rows = cardHistoryRows({ cardIds: [cardId], since: cutoff }).slice(-take);
    return rows.map((r) => ({ t: r.day.getTime(), v: convert(r.lowestPriceCents) }));
  } catch {
    return [];
  }
}

// Cached per (card, market, data version): cardHistoryVersion() changes only
// when a release brings new history, so a card's chart is built once per
// release that touches it, not once per request.
//
// `take` 400 is over a year of daily points (the game is about a year old), and
// at ~25 bytes a point still a small entry for the most-requested history read
// on the site, one per card page. The weekly era's `take` was 60.
/**
 * TCGplayer's US market price for one card per Sydney day, in `country`'s currency at the same reference rate as the
 * card's own series (historySource): the dashed gold line of the card page's and the quick view's chart (owner,
 * 2026-11-19). Read from the bundled files (data/price-history/tcg-market), no database. Display only: never a price
 * row, a best price, a deal, an alert, a sort or structured data.
 */
export function getTcgMarketHistory(cardId: string, country: Country = DEFAULT_COUNTRY, take = 400): PricePoint[] {
  const { convert } = historySource(country);
  return tcgMarketHistory(cardId)
    .slice(-take)
    .map((p) => ({ t: p.t, v: convert(p.usdCents) }));
}

export function getPriceHistory(cardId: string, country: Country = DEFAULT_COUNTRY, take = 400): Promise<PricePoint[]> {
  return cachedOrDirect(
    () => computePriceHistory(cardId, country, take),
    ["rc-card-history-v2", cardId, country, String(take), cardHistoryVersion()],
    { revalidate: HISTORY_CACHE_TTL, tags: [HISTORY_TAG] },
  );
}

export type Mover = {
  card: CardTileData;
  points: PricePoint[]; // sparkline series (AU)
  nowCents: number;
  refCents: number; // the comparison baseline (a week ago, or recent high for value: lib/weekly-move.ts)
  pct: number; // signed % change vs refCents
};

export type PriceMovers = {
  spiking: Mover[];
  plummeting: Mover[];
  value: Mover[];
  /** "pre-switch" while no card has a week to compare on the current price
   *  basis yet: the lists are then the last week BEFORE the latest methodology
   *  break, compared only with each other (owner, 2026-09-27: "leverage the old
   *  strategy right up until the data has collected for the new strategy").
   *  Absent means the current basis. */
  basis?: "current" | "pre-switch";
  /** The day (ms) the lists are measured to: the newest price among the cards they name. */
  asOf?: number;
};

// REMOVED 2026-09-17: MoverSummary / PulseMovers / toPulseMovers existed only
// to trim this shape at the server/client boundary for the homepage's Market
// Pulse marquee, which was removed from the homepage in the same pass (owner's
// instruction — see DECISIONS.md). With no client component consuming a
// trimmed mover list, the trim had nothing left to trim for, so it went with
// it rather than sitting here as a helper with no callers.
//
// getPriceMovers()'s real callers (/movers, /games, the newsletter digest) are
// untouched and still get the full PriceMovers shape, sparkline points and all.

// Only consider cards worth caring about, to keep the lists signal-rich (a $0.50
// common doubling to $1 isn't interesting).
const MIN_CENTS = 300; // $3
// 21 (was 35, cut when the history was a database billed by the byte read). The
// files cost nothing to read, but 21 days still covers the 7-day-back reference
// with room to spare, and "recent high" keeps meaning the last three weeks.
const WINDOW_DAYS = 21;
const LIST_SIZE = 5;

// The import's price-history snapshot write is best-effort (see price-import.ts's
// try/catch around writeCardHistoryDay) — it has failed silently for days at a
// time before (an FK mismatch after a catalogue rebuild, the history project
// being unreachable, back when it was a database) while the rest of the import
// kept succeeding, since Card.lowestPriceCents itself updates via a separate
// path. A failed publish step or missed releases would do the same now. When
// that happens, the LATEST point can be many
// days old, and "now" vs "~7 days ago" stops meaning what a visitor would read
// it as — a stale $6.00 shown as today's price next to a wild swing against an
// equally stale reference reads as "this data is wrong", not "the site hasn't
// updated in a while". Refuse to serve movers/recently-updated at all once the
// freshest snapshot is older than this, so the section just doesn't render
// (both callers already treat an empty result as "hide this") instead of
// presenting stale numbers as today's market.
// MUST EXCEED THE SNAPSHOT INTERVAL, or the feature switches itself off.
//
// History: 3 days while snapshots were daily, then 10 (a weekly cycle plus three
// days of grace) for the weekly snapshots of 2026-08-31 → 2026-10-03. Snapshots
// are daily again, but this stays 10 days, deliberately:
//   • the price guide and price-table's sevenDayChange read the rise predictor's
//     WEEK-collapsed series (one point per week, kept on the week's cheapest
//     day), whose newest point can be six days old on a perfectly healthy site;
//   • the site reads the files the last RELEASE bundled — a Sydney day's file is
//     written by the 19:00 UTC import and shipped by the next 08:00 UTC release,
//     so even the daily series' freshest point is up to ~1.75 days old.
// A genuinely broken pipeline (no new day for a week and a half) is still caught.
export const STALE_HISTORY_MS = 10 * 86400_000;

// Compute this-week's biggest gainers, biggest fallers, and best-value buys (the
// largest discounts off a card's recent high). Reads the whole market's history
// window, so it's day-cached below — the raw compute runs once per (market, limit)
// per day regardless of how many pages (home, /movers, /games, Discord) ask for it.
async function computePriceMovers(country: Country, limit: number): Promise<PriceMovers> {
 const empty: PriceMovers = { spiking: [], plummeting: [], value: [] };
 try {
  const { convert } = historySource(country);
  const cutoff = new Date(Date.now() - WINDOW_DAYS * 86400_000);
  const rows = cardHistoryRows({ since: cutoff });
  if (!rows.length) return empty;
  const latestRowDay = rows.reduce((max, r) => (r.day > max ? r.day : max), rows[0].day).getTime();
  if (Date.now() - latestRowDay > STALE_HISTORY_MS) return empty;

  // Group into per-card series.
  const series = new Map<string, PricePoint[]>();
  for (const r of rows) {
    const arr = series.get(r.cardId) ?? [];
    arr.push({ t: r.day.getTime(), v: convert(r.lowestPriceCents) });
    series.set(r.cardId, arr);
  }

  // What each card's week amounts to is lib/weekly-move.ts's call (2026-12-22): a change that is one copy selling out or
  // turning up is no move, and until then such changes headed the lists.
  type Stat = { cardId: string; points: PricePoint[]; now: number; ref7: number; high: number; pct7: number; discount: number };
  const statsFrom = (pick: (raw: PricePoint[]) => PricePoint[]): Stat[] => {
    const kept = [...series].map(([cardId, raw]) => ({ cardId, pts: pick(raw) })).filter((c) => c.pts.length >= 2);
    const newest = kept.reduce((max, c) => Math.max(max, c.pts[c.pts.length - 1].t), 0);
    const out: Stat[] = [];
    for (const { cardId, pts } of kept) {
      const last = pts[pts.length - 1];
      // No shop had the card on the newest day: it has no price today to call a rise, a drop or a bargain.
      if (last.t !== newest || last.v < MIN_CENTS) continue;
      const market = tcgMarketHistory(cardId).map((p) => ({ t: p.t, v: convert(p.usdCents) }));
      const move = weeklyMove(pts, market);
      const high = belowRecentHigh(pts, market);
      out.push({
        cardId,
        points: pts,
        now: last.v,
        ref7: move?.refCents ?? last.v,
        pct7: move?.pct ?? 0,
        high: high?.highCents ?? last.v,
        discount: high?.pct ?? 0,
      });
    }
    return out;
  };

  // Outlier guard: a ≥80% one-week swing (or ≥80% off the recent high) is almost
  // always a data-quality artifact — a mismatched listing or a one-off junk price —
  // not a real market move, so we drop it rather than headline an absurd %. An
  // equally-absurd spike (≥300%) is the same bug in the other direction.
  const OUTLIER_DROP = 80;
  const OUTLIER_SPIKE = 300;
  const rank = (stats: Stat[]) => ({
    spikingStats: stats.filter((s) => s.pct7 > 1 && s.pct7 < OUTLIER_SPIKE).sort((a, b) => b.pct7 - a.pct7).slice(0, limit),
    plummetStats: stats.filter((s) => s.pct7 < -1 && s.pct7 > -OUTLIER_DROP).sort((a, b) => a.pct7 - b.pct7).slice(0, limit),
    // Best value = biggest discount off the recent high (and actually down, not flat).
    valueStats: stats.filter((s) => s.discount > 5 && s.discount < OUTLIER_DROP && s.now < s.high).sort((a, b) => b.discount - a.discount).slice(0, limit),
  });

  // Never compare across a methodology break (see dropBreakWindow): the
  // 2026-09-23 TCGplayer re-basing printed as a market-wide crash here, and
  // as "best value" for three weeks, since the recent high came from before
  // it. A card with fewer than two points on the current basis sits out.
  let basis: "current" | "pre-switch" = "current";
  let ranked = rank(statsFrom((raw) => dropBreakWindow(raw)));
  // Until ANY card has two points on the current basis (a day or two after a
  // switch with daily snapshots; it was a week with weekly ones), the lists
  // would all be empty and /movers blank. For
  // that stretch — and only inside the break's grace window, so old data can
  // never linger — rank the last week BEFORE the switch instead: every point
  // compared is on the old basis, so nothing measures the switch itself. The
  // lists carry that basis and date; only /movers opts in to showing them
  // (getPriceMovers' preSwitch), labelled, because the others present a
  // mover's price as today's.
  const brk = recentMethodologyBreak();
  if (brk && !ranked.spikingStats.length && !ranked.plummetStats.length && !ranked.valueStats.length) {
    const before = (raw: PricePoint[]) => raw.filter((p) => p.t < brk.from);
    const pre = rank(statsFrom(before));
    const used = [...pre.spikingStats, ...pre.plummetStats, ...pre.valueStats];
    if (used.length) {
      ranked = pre;
      basis = "pre-switch";
    }
  }
  const { spikingStats, plummetStats, valueStats } = ranked;

  // Hydrate tile data for every card we'll show (in the requested market's currency).
  const named = [...spikingStats, ...plummetStats, ...valueStats];
  const ids = Array.from(new Set(named.map((s) => s.cardId)));
  if (!ids.length) return empty;
  const asOf = Math.max(...named.map((s) => s.points[s.points.length - 1].t));
  // withStoreCounts: this feed is hydrated for ONE market and rendered on the
  // ISR-cached homepage, where CardTile re-prices to the visitor's market on the
  // client — so the tile needs every market's in-stock count, not just this
  // one's, or it shows one market's price beside another's store count.
  const cards = await withStoreCounts(
    await prisma.card.findMany({ where: { id: { in: ids } }, select: cardTileSelect(country) })
  );
  const byId = new Map(cards.map((c) => [c.id, c as unknown as CardTileData]));

  const toMover = (s: Stat, ref: number, pct: number): Mover | null => {
    const card = byId.get(s.cardId);
    if (!card) return null;
    return { card, points: s.points, nowCents: s.now, refCents: ref, pct: Math.round(pct * 10) / 10 };
  };
  const clean = (arr: (Mover | null)[]) => arr.filter((m): m is Mover => m !== null);

  return {
    spiking: clean(spikingStats.map((s) => toMover(s, s.ref7, s.pct7))),
    plummeting: clean(plummetStats.map((s) => toMover(s, s.ref7, s.pct7))),
    value: clean(valueStats.map((s) => toMover(s, s.high, -s.discount))),
    basis,
    asOf,
  };
 } catch {
  return empty;
 }
}

export type RecentUpdate = {
  card: CardTileData;
  prevCents: number;
  nowCents: number;
  pct: number; // signed % change vs the previous recorded point
};

// Only look back far enough to find each card's PRIOR point. This function only
// ever needs "the snapshot before vs the latest", not a trend. 21 days (widened
// from 7 for the weekly snapshots of 2026-08-31 → 2026-10-03, which a 7-day
// window often held only one of) is generous with daily snapshots, and lets a
// card that was out of stock for a while still show the move it made.
const RECENT_WINDOW_DAYS = 21;
const RECENT_MAX = 80; // upper bound requested for the homepage feed

// Cards whose price genuinely changed in the MOST RECENT snapshot — "just
// moved", not "moved sometime this week" (that's what /movers already covers
// with a curated top-5-per-category view over a 21-day window). This is
// deliberately a wider, rawer list: every real change from the latest import,
// for a homepage feed that exists to (a) give crawlers dozens of fresh internal
// links every day and (b) give a returning visitor a reason to look again.
// Never fabricated — a card only appears here because two consecutive
// recorded points for it genuinely differ.
async function computeRecentlyUpdated(country: Country, limit: number): Promise<RecentUpdate[]> {
  try {
    const { convert } = historySource(country);
    const cutoff = new Date(Date.now() - RECENT_WINDOW_DAYS * 86400_000);
    const rows = cardHistoryRows({ since: cutoff });
    if (!rows.length) return [];

    const latestDay = rows.reduce((max, r) => (r.day > max ? r.day : max), rows[0].day).getTime();
    if (Date.now() - latestDay > STALE_HISTORY_MS) return [];

    const series = new Map<string, { day: number; v: number }[]>();
    for (const r of rows) {
      const arr = series.get(r.cardId) ?? [];
      arr.push({ day: r.day.getTime(), v: convert(r.lowestPriceCents) });
      series.set(r.cardId, arr);
    }

    // Same outlier guard as computePriceMovers: a ≥80% one-step swing is almost
    // always a mismatched listing or a one-off junk price, not a real move.
    const OUTLIER_DROP = 80;
    const OUTLIER_SPIKE = 300;
    type Stat = { cardId: string; prev: number; now: number; pct: number };
    const stats: Stat[] = [];
    for (const [cardId, raw] of series) {
      // Same rule as computePriceMovers: the previous point must be on the same
      // pricing basis as the latest, or the "move" is the methodology change.
      const pts = dropBreakWindow(raw.map((p) => ({ t: p.day, v: p.v }))).map((p) => ({ day: p.t, v: p.v }));
      if (pts.length < 2) continue;
      const last = pts[pts.length - 1];
      // Only cards actually touched in the LATEST snapshot qualify — a card whose
      // newest point is from 3 days ago didn't "just move".
      if (last.day !== latestDay) continue;
      const prev = pts[pts.length - 2];
      if (prev.v === last.v) continue; // present in both snapshots but unchanged
      const pct = prev.v > 0 ? ((last.v - prev.v) / prev.v) * 100 : 0;
      if (pct >= OUTLIER_SPIKE || pct <= -OUTLIER_DROP) continue;
      stats.push({ cardId, prev: prev.v, now: last.v, pct });
    }
    if (!stats.length) return [];

    // Biggest genuine moves first, capped to the requested/RECENT_MAX limit —
    // "no silent truncation": this is a deliberate cap on an already-bounded
    // real dataset, not a partial view presented as complete.
    stats.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
    const top = stats.slice(0, Math.min(limit, RECENT_MAX));

    // Every market's in-stock count, for the same reason as computePriceMovers
    // above: this renders on the ISR-cached homepage and re-prices client-side.
    const cards = await withStoreCounts(
      await prisma.card.findMany({
        where: { id: { in: top.map((s) => s.cardId) } },
        select: cardTileSelect(country),
      })
    );
    const byId = new Map(cards.map((c) => [c.id, c as unknown as CardTileData]));

    const out: RecentUpdate[] = [];
    for (const s of top) {
      const card = byId.get(s.cardId);
      if (!card) continue;
      out.push({ card, prevCents: s.prev, nowCents: s.now, pct: Math.round(s.pct * 10) / 10 });
    }
    return out;
  } catch {
    return [];
  }
}

// Cached per (market, data version): ONE whole-market compute per market per
// release that brings new history, shared across the homepage and anything else
// that asks. Keyed on market + version only (not limit), so a bigger caller
// can't trigger a second compute.
export async function getRecentlyUpdated(country: Country = DEFAULT_COUNTRY, limit = 60): Promise<RecentUpdate[]> {
  const full = await cachedOrDirect(
    () => computeRecentlyUpdated(country, RECENT_MAX),
    ["rc-recently-updated", country, cardHistoryVersion()],
    { revalidate: HISTORY_CACHE_TTL, tags: [HISTORY_TAG] },
  );
  return full.slice(0, limit);
}

// Cached per (market, data version): ONE whole-market compute per market per
// release that brings new history, shared across the homepage, /movers, /games
// and the Discord bot. The raw read is identical for any list size, so we compute
// at a generous cap (keyed by market + version only, NOT limit) and slice to the
// caller's limit — so a bigger /movers list can't trigger a second compute.
const MOVERS_MAX = 50;
// `preSwitch`: accept the last week before a methodology break when no card has
// a week on the current basis yet (see computePriceMovers). Only /movers passes
// it, and labels the lists with their date; every other caller (homepage deals,
// digests, Discord, /games) shows a mover's price as today's, so it gets empty
// lists instead, exactly as before (2026-09-27).
export async function getPriceMovers(
  country: Country = DEFAULT_COUNTRY,
  limit = LIST_SIZE,
  opts: { preSwitch?: boolean } = {},
): Promise<PriceMovers> {
  const full = await cachedOrDirect(
    () => computePriceMovers(country, MOVERS_MAX),
    // v2: the cached value gained basis/asOf (2026-09-27).
    // v3: which changes count as moves (lib/weekly-move.ts, 2026-12-22).
    // v4: asOf on the current basis too (2026-12-23).
    ["rc-price-movers-v4", country, cardHistoryVersion()],
    { revalidate: HISTORY_CACHE_TTL, tags: [HISTORY_TAG] },
  );
  if (full.basis === "pre-switch" && !opts.preSwitch) return { spiking: [], plummeting: [], value: [] };
  return {
    spiking: full.spiking.slice(0, limit),
    plummeting: full.plummeting.slice(0, limit),
    value: full.value.slice(0, limit),
    ...(full.basis ? { basis: full.basis } : {}),
    ...(full.asOf != null ? { asOf: full.asOf } : {}),
  };
}
