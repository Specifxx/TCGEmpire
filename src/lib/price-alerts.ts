import { prisma } from "./db";
import { COUNTRIES, currencyOf, pickPrice, type Country } from "./country";
import { cardHref } from "./card-url";
import {
  ALERT_KIND_PRIORITY,
  renderedAlertItems,
  sendPriceDropEmail as sendPriceDropEmailImpl,
  sortAlertItems,
  type AlertKind,
  type AlertStore,
  type PriceDropItem,
} from "./email";
import { alertActionLinks } from "./alert-actions";
import { pausedAddresses } from "./alert-mute";
import { SITE_URL } from "./site";
import { notify } from "./notifications";
import { isPremium, premiumTierOf, type EntitlementUser } from "./premium";
import { targetAlertLimit } from "./alert-limits";
import { scoreVsTcg, tcgMarketFor, type TcgMarketRef } from "./arbitrage";
import { isPreorderSetCode, setByCode } from "./constants";
import { honouredTargetIds } from "./target-price";
import { affiliateUrl } from "./affiliate";
import { ADMIN_EMAILS, isAdminEmail } from "./admin-emails";
import { alertPairKey, computeAlertPrices, type AlertOffer, type AlertPrice } from "./alert-price";
import { RETAILERS } from "./retailers";
import { shippingFor } from "./shipping";
import { formatMoney } from "./format";
import { DROP_MIN_CENTS, DROP_MIN_PCT } from "./alert-thresholds";
import { recentlyEmailedAddresses } from "./alert-budget";
import { findCheaper, shouldEmailCheaper, type CheaperFind } from "./cheaper-watch";

// ─────────────────────────────────────────────────────────────────────────────
// PRICE ALERTS — what fires, and when (rules as of 2026-09-25, DECISIONS.md
// "Price alerts fire on the price you would pay").
// ─────────────────────────────────────────────────────────────────────────────
// Every trigger reads the ALERT PRICE (lib/alert-price.ts): the cheapest
// in-stock Near-Mint (or unstated) copy at a real store, CardTrader or a real
// TCGplayer US listing, seen within 36h — never eBay, never a reference or
// cloned row. Card.lowestPriceCents* (every source, every condition) is read
// only to count `ebayOnly` pairs.
//
// FREE (anonymous and free accounts) — the "all" run, straight after the
// 07:00 UTC import:
//   • NEW LOW    a drop since the last price that is MATERIAL (isMaterialDrop:
//                ≥5% and ≥50 minor units) against the reference — the price we
//                last emailed while that is under WATERMARK_TTL_MS (30 days)
//                old, else the DROP ANCHOR: the price before the current slide
//                (dropAnchorCents; it rises with the price and resets to what
//                we email), so a slow decline in sub-5% steps still fires.
//   • RESTOCK    sold out (soldOutAt) for RESTOCK_MIN_SOLDOUT_MS or more and
//                seen sold out by two runs (soldOutRuns), now priced again.
//   • LISTED     never priced when watched, priced now — labelled PRE-ORDER
//                while the card's set has not released (isPreorderSetCode).
//   • CHEAPER    an eBay or TCGplayer copy at least 15% (and 2.00) under the
//                cheapest shop (lib/cheaper-watch.ts; owner, 2026-12-28). Sent
//                only when nothing above fired for the card, once per card per
//                30 days unless it falls a further 10%. Never a baseline: it
//                moves no price, anchor or watermark.
//   At most one digest per address per week; no reminders.
// PLUS (targets up to PLUS_TARGET_ALERT_LIMIT) / PREMIUM (unlimited) — every
// run, i.e. after both imports, with no weekly cap:
//   • TARGET     at or under the member's price and armed; once fired it
//                re-fires only a further 10% down, and re-arms when a run sees
//                the price above the target or sold out.
//   • BELOW MKT  the alert price ≥15% under TCGplayer market (read directly,
//                scoreVsTcg) and material against the reference.
//   • RESTOCK    as above.
//   Each with a per-card cooldown (PAID_COOLDOWN_MS, 20h — under the 24h
//   between same-slot runs, so import-duration jitter never decides it).
// EVERY price trigger: a new low more than 40% under the last price is held
// for one run (pendingLowCents) and fires only if the price is still within
// ±5% of it; a lower figure is held again.
// EVERY run shares ALERT_DAILY_BUDGET distinct addresses per rolling
// ALERT_BUDGET_WINDOW_MS (20h; the free run at most ALL_RUN_SHARE of them),
// opened in priority order. A digest renders at most ALERT_EMAIL_FULL_ROWS +
// ALERT_EMAIL_COMPACT_ROWS items; the rest are held for the next one.
// A push re-import runs `baselineOnly`: baselines move, nothing is sent.

export interface AlertRunSummary {
  alerts: number; // rows examined
  drops: number; // watches whose alert price fell since the last run (emailed, deferred or suppressed)
  listed: number; // watches that got their FIRST alert price in their market (pre-orders included)
  preorders: number; // …of which the card's set has not released yet
  restocks: number; // watches back in stock after being sold out for RESTOCK_MIN_SOLDOUT_MS
  targets: number; // honoured targets (paid, or a free account's one) at or below, worth telling (sent or deferred)
  belowMarket: number; // entitled watches ≥ BELOW_MARKET_MIN_PCT under TCGplayer market, material vs the reference
  cheaper: number; // watches with an eBay or TCGplayer copy well under the shops, worth telling (sent or deferred)
  suppressed: number; // drops NOT emailed: not material against the reference — anti-spam
  outlierHeld: number; // new lows > OUTLIER_DROP_PCT under the last price, held for one run
  cooldown: number; // paid triggers skipped inside their PAID_COOLDOWN_MS per-card cooldown (baseline held)
  snoozed: number; // triggers not emailed because the watch is snoozed (baselines still advance)
  paused: number; // triggers not emailed because the ADDRESS paused alert emails (AlertMute; baselines still advance)
  deferred: number; // worth sending, held for the weekly cap, a per-run cap or the daily budget
  budgetDeferred: number; // …of which by ALERT_DAILY_BUDGET
  soldOut: number; // watches that went sold out this run (soldOutAt set)
  unknown: number; // watches whose price a failing feed leaves undecidable (lib/alert-price.ts "unknown") — nothing decided
  ebayOnly: number; // sold out on the alert price but priced on the Card (eBay, played or stale copies only)
  legacyMarket: number; // rows whose market is not a supported one (legacy NZ) — skipped
  emails: number; // recipients emailed
  updated: number; // rows written
  held: number; // rows whose baseline was deliberately NOT moved (deferred, cooldown, failed send, digest overflow)
  overflow: number; // items past what one digest renders, held for the next email
  legacyReset: number; // rows seeded from the Card price (eBay-inclusive) reset to "no price" instead of stamped sold out
}

// Which rows one run looks at.
//   • "all"  — every watch, anonymous included: the daily free run, which
//              refresh-prices.yml fires straight after the 07:00 UTC import.
//   • "paid" — only watches owned by an entitled account (Plus, Premium,
//              admin): the runs after each of the two daily imports, so a
//              target is checked after every price update. Free and anonymous
//              rows are never touched by a paid run.
export type AlertScope = "paid" | "all";

// ── Thresholds (named so DECISIONS.md can quote and tune them) ───────────────

// DROP_MIN_PCT (5) and DROP_MIN_CENTS (50 minor units) live in
// lib/alert-thresholds.ts so the confirmation email can quote them.
export { DROP_MIN_CENTS, DROP_MIN_PCT };
/** The "price we last emailed you" watermark counts for this long after the email. */
export const WATERMARK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** A new low more than this % under the last price is held one run. */
export const OUTLIER_DROP_PCT = 40;
/** On the next run a held low fires only if the price is still within this % of it. */
export const OUTLIER_CONFIRM_PCT = 5;
/** After a target fires, it fires again only this % further down. */
export const TARGET_REFIRE_STEP_PCT = 10;
/**
 * Paid triggers (target, below-market, restock) email one card at most once
 * per this window. 20h, not 24h (review, 2026-09-25): the runs are 12h and 24h
 * apart, so a window EQUAL to the run period made the outcome hinge on a few
 * minutes of import-duration jitter — a trigger due at the next 07:xx run was
 * held to 19:xx whenever that run started a little earlier than yesterday's.
 */
export const PAID_COOLDOWN_MS = 20 * 60 * 60 * 1000;
/** Below-market fires only this far under TCGplayer market. */
export const BELOW_MARKET_MIN_PCT = 15;
/** A sell-out shorter than this (one missed scrape, a quick restock) is not news. */
export const RESTOCK_MIN_SOLDOUT_MS = 20 * 60 * 60 * 1000;
/**
 * …and it must have been SEEN sold out by at least this many runs. Free rows
 * are evaluated once a day, so a single out-of-stock read was always ≥24h old
 * by the next run and cleared the 20h guard on its own (review, 2026-09-25).
 */
export const RESTOCK_MIN_SOLDOUT_RUNS = 2;

// AT MOST ONE FREE DIGEST PER ADDRESS PER WEEK (owner call, 2026-09-21: "can we
// make price drop emails less frequent? like once every week"). A SECOND,
// independent gate: isMaterialDrop() & co. decide whether something is worth
// telling someone AT ALL, per card; this decides how often that person may be
// told anything, per address. The paid triggers are exempt. A held item keeps
// its baseline and re-detects next run — but a low that has recovered by the
// time the window opens is NOT reported (the /alerts FAQ says so).
export const MIN_DIGEST_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000; // 1 week

// THE SHARED ALERT BUDGET (ten times wider since 2 January 2027: the owner moved Resend to its paid
// plan, 50,000 a month and no daily limit; it was 50 under the free 100 a day). It is now a guard against
// a bug mailing everyone, not a ration: every alert run together may
// email at most this many DISTINCT addresses per ALERT_BUDGET_WINDOW_MS — counted from
// PriceAlert.lastNotifiedAt with one small query, because a paid run cannot
// see the free run's rows. Override with the ALERT_DAILY_BUDGET env var (lower
// it for release week). The free run may use at most ALL_RUN_SHARE, so the
// paid triggers always keep room.
export const ALERT_DAILY_BUDGET = 500;
export const ALL_RUN_SHARE = 400;
// The budget's window: 20h, not 24h, for the same reason as PAID_COOLDOWN_MS —
// yesterday's same-slot run must never fall a minute inside or outside it by
// jitter (it swung the free run's share between 35 and 15). Every run still
// sees the other slot's recipients (12h apart), so any UTC day's two slots
// share one budget.
export const ALERT_BUDGET_WINDOW_MS = 20 * 60 * 60 * 1000;
export function alertDailyBudget(env: Record<string, string | undefined> = process.env): number {
  const v = Number.parseInt(env.ALERT_DAILY_BUDGET ?? "", 10);
  return Number.isFinite(v) && v >= 0 ? v : ALERT_DAILY_BUDGET;
}

// Most NEW digests first-price (and free restock) notices may open in one
// run. Release day lists a whole set at once; the overflow is deferred with
// its baseline held and re-detects next run. Joining a digest already going to
// that address costs no extra email and is not counted.
export const FIRST_PRICE_SEND_CAP = 200;

// Most NEW digests the paid triggers may open in one run, beside the budget —
// a bug must not be able to spend the day's quota on one run.
export const PAID_SEND_CAP = 300;

/** Digests a "cheaper on eBay / TCGplayer" item may open per run: it trickles out, it never floods. */
export const CHEAPER_SEND_CAP = 60;

// Most NEW drop digests one run may open to an address we have NEVER emailed
// (review, 2026-09-25). /api/alerts/subscribe enrols any posted address with no
// double opt-in, so a burst of those must be spread over days instead of
// starving transactional mail. Keyed on "never emailed", not on userId
// (tests/watchlist.test.ts: rows are never filtered by account).
export const FIRST_CONTACT_SEND_CAP = 100;

// Digests open in this order when a cap or the budget binds (defined beside
// the email, which orders its rows and picks its subject by the same rule).
export { ALERT_KIND_PRIORITY };

// ── The pure rules ───────────────────────────────────────────────────────────

/** A drop worth an email: ≥ DROP_MIN_PCT of the reference AND ≥ DROP_MIN_CENTS. */
export function isMaterialDrop(refCents: number, currentCents: number): boolean {
  return refCents - currentCents >= Math.max(Math.ceil((refCents * DROP_MIN_PCT) / 100), DROP_MIN_CENTS);
}

/** The emailed-price watermark while it is live (under WATERMARK_TTL_MS old), else null. */
export function liveWatermark(opts: { lowestEmailedCents: number | null; lastNotifiedAt: Date | null; now: Date }): number | null {
  const { lowestEmailedCents, lastNotifiedAt, now } = opts;
  if (lowestEmailedCents == null || lastNotifiedAt == null) return null;
  return now.getTime() - lastNotifiedAt.getTime() < WATERMARK_TTL_MS ? lowestEmailedCents : null;
}

/**
 * What a move is measured from — and what an email's "what changed" line
 * quotes: the price we last emailed while that is live, else the DROP ANCHOR
 * (the price before the current slide, dropAnchorCents) when it is above the
 * last price, else the last price.
 *
 * Why an anchor (review, 2026-09-25): measured from the last price, every
 * sub-5% step of a steady decline was "not material" and the baseline still
 * advanced, so a card could lose half its price in small daily steps without
 * one email. The anchor only rises with the price and resets to what we email.
 */
export function alertReference(opts: {
  prev: number | null;
  lowestEmailedCents: number | null;
  lastNotifiedAt: Date | null;
  now: Date;
  anchorCents?: number | null;
}): { cents: number | null; basis: "emailed" | "anchor" | "last" | null } {
  const live = liveWatermark(opts);
  if (live != null) return { cents: live, basis: "emailed" };
  if (opts.prev == null) return { cents: null, basis: null };
  if (opts.anchorCents != null && opts.anchorCents > opts.prev) return { cents: opts.anchorCents, basis: "anchor" };
  return { cents: opts.prev, basis: "last" };
}

/**
 * The drop anchor after a run that saw `current` and sent nothing about it:
 * it starts from the last price, follows the price UP (a recovery ends the
 * slide) and otherwise holds. The run resets it to the emailed price on a send.
 */
export function nextDropAnchor(opts: { anchorCents: number | null; prev: number | null; current: number }): number {
  const start = opts.anchorCents ?? opts.prev ?? opts.current;
  return Math.max(start, opts.current);
}

/** Is this ADDRESS inside its weekly quiet window? */
export function addressInCooldown(opts: { lastEmailedAt: Date | null; now: Date }): boolean {
  const { lastEmailedAt, now } = opts;
  if (lastEmailedAt == null) return false; // never emailed: a first alert arrives at once
  return now.getTime() - lastEmailedAt.getTime() < MIN_DIGEST_INTERVAL_MS;
}

/** Was this CARD emailed inside the paid triggers' 24h cooldown? */
export function inPaidCooldown(lastNotifiedAt: Date | null, now: Date): boolean {
  return lastNotifiedAt != null && now.getTime() - lastNotifiedAt.getTime() < PAID_COOLDOWN_MS;
}

/** Never priced when the watch was created (or when it was last reset), priced now. */
export function isFirstPrice(prev: number | null, current: number | null): boolean {
  return prev == null && current != null;
}

/**
 * The free new-low rule: a drop since the last price, material against the
 * reference (see alertReference). A price sawtoothing back to a figure we
 * already sent stays quiet; a one-cent "new low" never sends; a slow slide
 * fires once it adds up to a material fall from its anchor.
 */
export function shouldEmailDrop(opts: {
  current: number;
  prev: number | null;
  lowestEmailedCents: number | null;
  lastNotifiedAt: Date | null;
  now: Date;
  anchorCents?: number | null;
}): boolean {
  const { current, prev } = opts;
  if (prev == null || current >= prev) return false;
  const ref = alertReference(opts).cents ?? prev;
  return isMaterialDrop(ref, current);
}

/**
 * THE TARGET-PRICE TRIGGER (Plus and Premium, and a free account's one since
 * 2026-10-23 — honouredTargetIds with FREE_TARGET_ALERT_LIMIT). Fires when the alert price is at
 * or under the member's target and the target is ARMED (targetEmailedCents
 * null: never fired, or re-armed because a run saw the price above the target
 * or sold out, or the member changed it). Once fired it fires again only at a
 * further TARGET_REFIRE_STEP_PCT down from the price it last sent. The 24h
 * per-card cooldown is applied by the run (inPaidCooldown).
 */
export function shouldEmailTarget(opts: { current: number; targetCents: number | null; targetEmailedCents: number | null }): boolean {
  const { current, targetCents, targetEmailedCents } = opts;
  if (targetCents == null || current > targetCents) return false;
  if (targetEmailedCents == null) return true;
  return current <= Math.floor((targetEmailedCents * (100 - TARGET_REFIRE_STEP_PCT)) / 100);
}

/** Should a run seeing this price re-arm the target? */
export function shouldRearmTarget(opts: { current: number | null; targetCents: number | null; targetEmailedCents: number | null }): boolean {
  if (opts.targetEmailedCents == null) return false;
  if (opts.current == null) return true; // sold out
  return opts.targetCents != null && opts.current > opts.targetCents;
}

/**
 * THE BELOW-MARKET TRIGGER (Plus and Premium): the alert price scored against
 * TCGplayer market with Deal Finder's own predicate (scoreVsTcg), at least
 * BELOW_MARKET_MIN_PCT under it, and news — its first price, or a material
 * move against the reference. Returns the gap for the email, or null.
 */
export function belowMarketSignal(opts: {
  country: Country;
  current: number;
  prev: number | null;
  lowestEmailedCents: number | null;
  lastNotifiedAt: Date | null;
  now: Date;
  anchorCents?: number | null;
  tcg: TcgMarketRef | null | undefined;
}): { marketCents: number; marketUsdCents: number; belowCents: number; belowPct: number } | null {
  const { country, current, tcg } = opts;
  if (!tcg) return null;
  const score = scoreVsTcg(country, current, tcg.marketCents, tcg.lowUsdCents);
  if (!score || score.belowPct < BELOW_MARKET_MIN_PCT) return null;
  const ref = alertReference(opts).cents;
  if (ref != null && !isMaterialDrop(ref, current)) return null;
  return { marketCents: tcg.marketCents, marketUsdCents: tcg.marketUsdCents, belowCents: score.belowCents, belowPct: score.belowPct };
}

/** A new low implausibly far under the last price — held one run before anything sends. */
export function isOutlierLow(prev: number | null, current: number): boolean {
  return prev != null && current < (prev * (100 - OUTLIER_DROP_PCT)) / 100;
}

/**
 * On the run after a hold: is the price still at the held low, within
 * ±OUTLIER_CONFIRM_PCT of it? BOTH bounds (review, 2026-09-25): with only an
 * upper bound, an even LOWER figure the next run — the one-off bogus low the
 * hold exists to catch — counted as "confirmed" and was emailed at once, and
 * became the watermark that muted real alerts for 30 days. A price under the
 * band is not a confirmation; the run clears the pending low and judges it
 * afresh, which holds it again at the new figure.
 */
export function confirmsPendingLow(pendingLowCents: number, current: number): boolean {
  const lower = Math.ceil((pendingLowCents * (100 - OUTLIER_CONFIRM_PCT)) / 100);
  const upper = Math.floor((pendingLowCents * (100 + OUTLIER_CONFIRM_PCT)) / 100);
  return current >= lower && current <= upper;
}

/** Sold out long enough, seen so by enough runs, and priced again: "back in stock". */
export function isRestock(opts: { prev: number | null; soldOutAt: Date | null; soldOutRuns?: number | null; now: Date }): boolean {
  if (opts.prev == null || opts.soldOutAt == null) return false;
  if ((opts.soldOutRuns ?? 1) < RESTOCK_MIN_SOLDOUT_RUNS) return false;
  return opts.now.getTime() - opts.soldOutAt.getTime() >= RESTOCK_MIN_SOLDOUT_MS;
}

/**
 * Postage for ONE card from this store to the watcher's market. The listing's
 * own stated postage wins; otherwise shippingFor() (lib/shipping.ts) for a
 * store in that market — measured from its checkout, or its market's estimate
 * floor ("est.") when unmeasured. Nothing known → null, and the email says
 * "postage extra"; never a guess dressed as a quote.
 */
export function alertPostage(
  offer: Pick<AlertOffer, "retailer" | "priceCents" | "shippingCents">,
  market: Country,
): Pick<AlertStore, "postageCents" | "postageBasis" | "postageUpTo" | "deliveredCents"> {
  if (offer.shippingCents != null && offer.shippingCents >= 0) {
    return { postageCents: offer.shippingCents, postageBasis: "listing", postageUpTo: false, deliveredCents: offer.priceCents + offer.shippingCents };
  }
  const store = RETAILERS[offer.retailer];
  if (!store || (store.country ?? "AU") !== market) {
    return { postageCents: null, postageBasis: null, postageUpTo: false, deliveredCents: null };
  }
  try {
    const q = shippingFor(offer.retailer, { subtotalCents: offer.priceCents, items: 1 });
    if (q.unavailable) return { postageCents: null, postageBasis: null, postageUpTo: false, deliveredCents: null };
    return { postageCents: q.cents, postageBasis: q.basis, postageUpTo: q.upTo, deliveredCents: offer.priceCents + q.cents };
  } catch {
    return { postageCents: null, postageBasis: null, postageUpTo: false, deliveredCents: null };
  }
}

const isSupportedMarket = (m: string): m is Country => Object.prototype.hasOwnProperty.call(COUNTRIES, m);

// ── The run ──────────────────────────────────────────────────────────────────

// `deps` exists only so tests can run the whole thing against a stub client
// and sender (tests/helpers/alert-harness.ts); the cron passes nothing.
// notify() itself is not injectable (tests/design-system.test.ts pins its
// import and call shape); `notifyUsers: false` switches the in-app mirror off
// instead, so a test can never write a Notification row.
export interface AlertRunDeps {
  db?: Pick<typeof prisma, "priceAlert" | "retailerPrice" | "alertMute" | "deckWatch" | "sealedWatch" | "$transaction">;
  sendPriceDropEmail?: typeof sendPriceDropEmailImpl;
  now?: Date;
  notifyUsers?: boolean;
  // TCGplayer market for the below-market trigger. Defaults to
  // lib/arbitrage.ts tcgMarketFor (direct, scoped, uncached).
  tcgMarket?: (country: Country, cardIds: string[]) => Promise<Map<string, TcgMarketRef>>;
  // Defaults to alertDailyBudget() (env ALERT_DAILY_BUDGET, else 50).
  dailyBudget?: number;
}

export interface AlertRunOptions {
  scope?: AlertScope;
  // BASELINES ONLY, NO EMAIL — after a push-triggered re-import
  // (/api/cron/price-alerts/baseline). A push re-import follows a matcher
  // change, so its price moves are matching fixes, not market news; skipping
  // the alert run alone did not absorb them, because only this run writes the
  // baselines and the next scheduled run then emailed them. Every watch with a
  // price moves to the new alert price (lastPriceCents, soldOutAt, the drop
  // anchor, pending lows, target re-arms); nothing is sent, no watermark or
  // lastNotifiedAt is written. A watch with NO price yet is left alone, so a
  // card a matcher fix newly prices still gets its "now listed" notice.
  // Always scope "all".
  baselineOnly?: boolean;
}

type Patch = {
  lastPriceCents?: number | null;
  startPriceCents?: number | null;
  soldOutAt?: Date | null;
  soldOutRuns?: number | null;
  pendingLowCents?: number | null;
  targetEmailedCents?: number | null;
  dropAnchorCents?: number | null;
};

export async function runPriceAlerts(deps: AlertRunDeps = {}, opts: AlertRunOptions = {}): Promise<AlertRunSummary> {
  const db = deps.db ?? prisma;
  const sendPriceDropEmail = deps.sendPriceDropEmail ?? sendPriceDropEmailImpl;
  const loadTcgMarket = deps.tcgMarket ?? ((c: Country, ids: string[]) => tcgMarketFor(c, ids, db));
  const baselineOnly = opts.baselineOnly === true;
  const scope: AlertScope = baselineOnly ? "all" : opts.scope ?? "all";
  const now = deps.now ?? new Date();

  // "all" reads EVERY row, unfiltered — anonymous watchers are emailed exactly
  // like account-owned ones (tests/watchlist.test.ts). "paid" narrows the read
  // to rows whose account is inside a paid period, or is an admin — by the DB
  // flag OR by address (ADMIN_EMAILS, the same list the session honours);
  // isPremium() below stays the real check, this only trims the read.
  const paidOnly = scope === "paid"
    ? {
        user: {
          is: {
            OR: [
              { isAdmin: true },
              { premiumUntil: { gt: now } },
              ...(ADMIN_EMAILS.length ? [{ email: { in: ADMIN_EMAILS, mode: "insensitive" as const } }] : []),
            ],
          },
        },
      }
    : undefined;
  const alerts = await db.priceAlert.findMany({
    where: paidOnly,
    // Oldest watch first, so the order candidates of one priority open digests
    // in is stable between runs. ~200 rows: the sort is free.
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      market: true,
      lastPriceCents: true,
      lowestEmailedCents: true,
      lastNotifiedAt: true,
      targetCents: true,
      targetEmailedCents: true,
      // Read for the email's "you started watching at" line. Written here only
      // by the one-time reset of a pre-alert-price (Card-price) baseline.
      startPriceCents: true,
      soldOutAt: true,
      soldOutRuns: true,
      pendingLowCents: true,
      dropAnchorCents: true,
      snoozedUntil: true,
      cheaperNotifiedAt: true,
      cheaperNotifiedCents: true,
      createdAt: true,
      unsubToken: true,
      // Whether this watch belongs to an account — decides if the email
      // carries the "create a free account" block (anonymous watchers only).
      userId: true,
      user: { select: { email: true, isAdmin: true, premiumUntil: true, premiumTier: true, premiumTierFloor: true } },
      card: {
        select: {
          id: true,
          name: true,
          slug: true,
          setCode: true,
          collectorNumber: true,
          // Only for the ebayOnly counter: the alert price is lib/alert-price.ts.
          lowestPriceCents: true,
          lowestPriceCentsUs: true,
          lowestPriceCentsUk: true,
          lowestPriceCentsSg: true,
          lowestPriceCentsCa: true,
          lowestPriceCentsEu: true,
        },
      },
    },
  });
  type Row = (typeof alerts)[number];

  const summary: AlertRunSummary = {
    alerts: alerts.length,
    drops: 0,
    listed: 0,
    preorders: 0,
    restocks: 0,
    targets: 0,
    belowMarket: 0,
    cheaper: 0,
    suppressed: 0,
    outlierHeld: 0,
    cooldown: 0,
    snoozed: 0,
    paused: 0,
    deferred: 0,
    budgetDeferred: 0,
    soldOut: 0,
    unknown: 0,
    ebayOnly: 0,
    legacyMarket: 0,
    emails: 0,
    updated: 0,
    held: 0,
    overflow: 0,
    legacyReset: 0,
  };

  // ENTITLEMENT, once per row. A lapsed subscription is simply not entitled:
  // the watch runs the free rules (plus the free account's one target, below).
  const entitled = new Map<string, boolean>();
  // The target each ACCOUNT row may use: none when over targetAlertLimit and
  // not one of the oldest (honouredTargetIds — the rule the watchlist shows).
  // A free or lapsed account is tier null, so its oldest FREE_TARGET_ALERT_LIMIT
  // (one) target is live (2026-10-23, DECISIONS.md "Free accounts get one
  // alert"). Anonymous rows never carry a target. A free account's rows are
  // outside the "paid" read, so its target is checked by the daily "all" run.
  const honouredTarget = new Map<string, number>();
  const targetRowsByUser = new Map<string, { user: EntitlementUser; rows: Row[] }>();
  for (const a of alerts) {
    const user: EntitlementUser | null = a.user ? { ...a.user, isAdmin: a.user.isAdmin || isAdminEmail(a.user.email) } : null;
    const ok = a.userId != null && user != null && isPremium(user);
    entitled.set(a.id, ok);
    // Grouping targets by account only; this skips nobody's email.
    const ownsTarget = a.userId != null && user != null && a.targetCents != null;
    if (!ownsTarget) continue;
    const group = targetRowsByUser.get(a.userId!) ?? { user: user!, rows: [] };
    group.rows.push(a);
    targetRowsByUser.set(a.userId!, group);
  }
  for (const { user, rows } of targetRowsByUser.values()) {
    const live = honouredTargetIds(rows, targetAlertLimit(premiumTierOf(user)));
    for (const a of rows) if (live.has(a.id)) honouredTarget.set(a.id, a.targetCents!);
  }
  const inScope = (a: Row) => scope === "all" || entitled.get(a.id) === true;

  // Rows this run evaluates: in scope, on a supported market (legacy NZ rows
  // would otherwise be priced as AU).
  const rows: (Row & { market: Country })[] = [];
  for (const a of alerts) {
    if (!inScope(a)) continue;
    if (!isSupportedMarket(a.market)) {
      summary.legacyMarket++;
      continue;
    }
    rows.push(a as Row & { market: Country });
  }

  // THE ALERT PRICE for every evaluated (card, market): one bounded query.
  // A failed read throws — nothing is safe to compare, and it must never be
  // read as every watched card selling out.
  const prices = await computeAlertPrices(db, rows.map((a) => ({ cardId: a.card.id, market: a.market })), now);
  const priceOf = (a: Row & { market: Country }): AlertPrice | undefined => prices.get(alertPairKey(a.market, a.card.id));

  // TCGplayer market for the below-market trigger: only entitled, priced
  // candidates, one direct scoped read per market. A failure switches the
  // trigger off for this run.
  const tcgIdsByMarket = new Map<Country, Set<string>>();
  for (const a of rows) {
    if (baselineOnly || !entitled.get(a.id) || priceOf(a)?.state !== "priced") continue;
    const ids = tcgIdsByMarket.get(a.market) ?? new Set<string>();
    ids.add(a.card.id);
    tcgIdsByMarket.set(a.market, ids);
  }
  const tcgByMarket = new Map<Country, Map<string, TcgMarketRef>>();
  for (const [market, ids] of tcgIdsByMarket) {
    tcgByMarket.set(market, await loadTcgMarket(market, [...ids]).catch(() => new Map<string, TcgMarketRef>()));
  }

  // Cheaper on eBay or TCGplayer: the daily run only. A failed read switches it off for this run.
  const cheaperBy =
    baselineOnly || scope !== "all"
      ? new Map<string, CheaperFind>()
      : await findCheaper(db, rows.map((a) => ({ cardId: a.card.id, market: a.market })), now).catch(() => new Map<string, CheaperFind>());

  // THE DAILY BUDGET: distinct addresses emailed in the last
  // ALERT_BUDGET_WINDOW_MS, by any run. (A baseline pass sends nothing.)
  const budget = deps.dailyBudget ?? alertDailyBudget();
  // A GROUP BY in Postgres, not findMany's `distinct` (which Prisma dedupes
  // client-side after reading every row — tests/prisma-client-side-distinct).
  // Since 2026-09-29 the count spans every alert table (lib/alert-budget.ts):
  // a deck or sealed watch's email counts against the same fifty.
  const recentAddresses = baselineOnly ? new Set<string>() : await recentlyEmailedAddresses(db, now, ALERT_BUDGET_WINDOW_MS);
  const remaining = Math.max(0, budget - recentAddresses.size);
  const runBudget = scope === "all" ? Math.min(ALL_RUN_SHARE, remaining) : remaining;

  // When each ADDRESS was last emailed (the weekly cap's input), from the rows
  // already read.
  const lastEmailedByAddress = new Map<string, number>();
  for (const a of alerts) {
    if (a.lastNotifiedAt == null) continue;
    const t = a.lastNotifiedAt.getTime();
    const seen = lastEmailedByAddress.get(a.email);
    if (seen == null || t > seen) lastEmailedByAddress.set(a.email, t);
  }
  const everEmailed = new Set(lastEmailedByAddress.keys());

  // Per-row writes. `always` lands even when the row is held (a re-arm, an
  // outlier hold, a cleared pending low that was not confirmed); `base` — the
  // baseline — only when the row is not held, so a deferred or failed alert
  // re-detects next run.
  const always = new Map<string, Patch>();
  const base = new Map<string, Patch>();
  const heldIds = new Set<string>();
  const patch = (m: Map<string, Patch>, id: string, p: Patch) => m.set(id, { ...(m.get(id) ?? {}), ...p });

  interface Candidate {
    a: Row & { market: Country };
    item: PriceDropItem;
    paid: boolean; // exempt from the weekly cap
    cap: "paid" | "first" | "drop" | "cheaper";
    order: number;
  }
  const candidates: Candidate[] = [];

  const buildItem = (
    a: Row & { market: Country },
    ap: AlertPrice,
    kind: AlertKind,
    ref: { cents: number | null; basis: PriceDropItem["referenceBasis"] },
    extra: Partial<PriceDropItem> = {},
  ): PriceDropItem => {
    const current = ap.priceCents!;
    const preorder = isPreorderSetCode(a.card.setCode, now);
    const loc = `/email-alert-${kind.replace("_", "-")}`;
    // The row's one-tap links (lib/alert-actions.ts): stop, snooze 30 days,
    // and for an entitled account "set target at this price" / "lower target
    // 10%" — a free or anonymous row gets the Plus link instead. The POST
    // re-checks entitlement and the Plus limit. A signing failure (no
    // AUTH_SECRET in production) drops the links, never the alert.
    let actions: PriceDropItem["actions"] = null;
    try {
      const canTarget = entitled.get(a.id) === true;
      actions = alertActionLinks({ alertId: a.id, currentCents: current, targetCents: canTarget ? a.targetCents : null, canTarget, now });
    } catch {
      actions = null;
    }
    return {
      kind,
      alertId: a.id,
      cardId: a.card.id,
      name: a.card.name,
      setCode: a.card.setCode,
      collectorNumber: a.card.collectorNumber,
      url: `${SITE_URL}${cardHref(a.card)}`,
      market: a.market,
      currency: currencyOf(a.market),
      currentCents: current,
      referenceCents: ref.cents,
      referenceBasis: ref.basis,
      startPriceCents: a.startPriceCents ?? null,
      change:
        ref.cents != null && ref.cents > 0
          ? { cents: ref.cents - current, pct: Math.round(((ref.cents - current) / ref.cents) * 100) }
          : null,
      condition: ap.condition,
      stores: ap.stores.map((s) => ({
        retailer: s.retailer,
        name: s.name,
        url: affiliateUrl(s.url, s.retailer, loc),
        priceCents: s.priceCents,
        condition: s.condition,
        ...alertPostage(s, a.market),
      })),
      checkedAt: ap.checkedAt ?? now,
      targetCents: null,
      tcgMarket: null,
      soldOutAt: null,
      preorder,
      releasedOn: preorder ? setByCode(a.card.setCode)?.releasedOn ?? null : null,
      actions,
      ...extra,
    };
  };

  // The find leads the item's stores (its Buy opens our card page for eBay, the tagged listing for TCGplayer:
  // emailBuyUrl); the shops it beats follow, so the comparison is in the email.
  const cheaperItem = (a: Row & { market: Country }, ap: AlertPrice, f: CheaperFind): PriceDropItem => {
    const item = buildItem(a, ap, "cheaper", { cents: null, basis: null }, { condition: f.condition, checkedAt: f.checkedAt });
    const lead: AlertStore = {
      retailer: f.retailer,
      name: f.name,
      url: affiliateUrl(f.url, f.retailer, "/email-alert-cheaper"),
      priceCents: f.priceCents,
      condition: f.condition,
      postageCents: f.postageCents,
      postageBasis: f.postageCents == null ? null : "listing",
      postageUpTo: false,
      deliveredCents: f.postageCents == null ? null : f.totalCents,
    };
    return {
      ...item,
      currentCents: f.priceCents,
      stores: [lead, ...item.stores.filter((s) => s.retailer !== f.retailer)].slice(0, 3),
      cheaper: {
        venue: f.name,
        totalCents: f.totalCents,
        postageKnown: f.postageCents != null,
        shopName: f.shopName,
        shopCents: f.shopCents,
        saveCents: f.saveCents,
        savePct: f.savePct,
      },
    };
  };

  // ── Evaluate every row once ────────────────────────────────────────────────
  rows.forEach((a, order) => {
    const ap = priceOf(a);
    const prev = a.lastPriceCents;
    if (!ap || ap.state === "unknown") {
      // A failing feed claims stock (or claims a cheaper price than every
      // fresh copy): not a sell-out, not a price. Decide nothing and write
      // nothing until a fresh import says which it is.
      summary.unknown++;
      return;
    }

    if (ap.state === "soldout") {
      const cardPriced = pickPrice(a.card, a.market) != null;
      if (cardPriced) summary.ebayOnly++;
      if (a.pendingLowCents != null) patch(always, a.id, { pendingLowCents: null });
      if (shouldRearmTarget({ current: null, targetCents: a.targetCents, targetEmailedCents: a.targetEmailedCents })) {
        patch(always, a.id, { targetEmailedCents: null });
      }
      // A LEGACY BASELINE: seeded from Card.lowestPriceCents* (eBay, played
      // and stale copies included) and never yet confirmed by a priced run of
      // the alert price (dropAnchorCents is written on every priced run, and
      // at creation since 2026-09-25). No store has ever had it at that
      // figure, so it is not a sell-out: reset to "no price", and the first
      // store listing fires "now listed" — not "back in stock … $eBay before
      // it sold out". A start price equal to that figure goes too, so the
      // email never says "you started watching at" an eBay price.
      if (prev != null && a.dropAnchorCents == null && a.soldOutAt == null && cardPriced) {
        patch(always, a.id, { lastPriceCents: null, ...(a.startPriceCents === prev ? { startPriceCents: null } : {}) });
        summary.legacyReset++;
        return;
      }
      if (prev != null && a.soldOutAt == null) {
        patch(always, a.id, { soldOutAt: now, soldOutRuns: 1 });
        summary.soldOut++;
      } else if (a.soldOutAt != null && (a.soldOutRuns ?? 1) < RESTOCK_MIN_SOLDOUT_RUNS) {
        // Seen sold out again: now it counts as a real sell-out.
        patch(always, a.id, { soldOutRuns: RESTOCK_MIN_SOLDOUT_RUNS });
      }
      return;
    }

    const current = ap.priceCents!;

    if (baselineOnly) {
      // No email, no hold: every priced watch moves to the new price. A watch
      // with no price yet keeps prev null, so "now listed" still fires.
      if (prev == null) return;
      if (shouldRearmTarget({ current, targetCents: a.targetCents, targetEmailedCents: a.targetEmailedCents })) {
        patch(always, a.id, { targetEmailedCents: null });
      }
      if (prev !== current) patch(always, a.id, { lastPriceCents: current });
      if (a.dropAnchorCents !== current) patch(always, a.id, { dropAnchorCents: current });
      if (a.pendingLowCents != null) patch(always, a.id, { pendingLowCents: null });
      if (a.soldOutAt != null) patch(always, a.id, { soldOutAt: null, soldOutRuns: null });
      return;
    }

    if (shouldRearmTarget({ current, targetCents: a.targetCents, targetEmailedCents: a.targetEmailedCents })) {
      patch(always, a.id, { targetEmailedCents: null });
    }

    // OUTLIER HOLD. A held low is confirmed when the price is still at it
    // (±OUTLIER_CONFIRM_PCT); a confirmed low skips the check once (and its
    // clear rides the baseline, so a deferral keeps it confirmable); an
    // unconfirmed one — higher OR lower — is cleared and the price is judged
    // afresh, which holds a still-implausible figure again.
    let confirmed = false;
    if (a.pendingLowCents != null) {
      if (confirmsPendingLow(a.pendingLowCents, current)) {
        confirmed = true;
        patch(base, a.id, { pendingLowCents: null });
      } else {
        patch(always, a.id, { pendingLowCents: null });
      }
    }
    if (!confirmed && isOutlierLow(prev, current)) {
      patch(always, a.id, { pendingLowCents: current });
      summary.outlierHeld++;
      heldIds.add(a.id);
      return;
    }

    // Back from a sell-out: news after RESTOCK_MIN_SOLDOUT_MS and two sold-out
    // runs, otherwise the marker is just cleared (one missed scrape is not a
    // restock).
    const restock = isRestock({ prev, soldOutAt: a.soldOutAt, soldOutRuns: a.soldOutRuns, now });
    if (a.soldOutAt != null) {
      if (restock) patch(base, a.id, { soldOutAt: null, soldOutRuns: null });
      else patch(always, a.id, { soldOutAt: null, soldOutRuns: null });
    }
    if (prev !== current) patch(base, a.id, { lastPriceCents: current });
    // The drop anchor rides the baseline too: a held item keeps it. A send
    // resets it to the emailed price (the persist step below).
    const anchor = nextDropAnchor({ anchorCents: a.dropAnchorCents, prev, current });
    if (anchor !== a.dropAnchorCents) patch(base, a.id, { dropAnchorCents: anchor });

    const refOpts = { prev, lowestEmailedCents: a.lowestEmailedCents, lastNotifiedAt: a.lastNotifiedAt, now, anchorCents: a.dropAnchorCents };
    const ref = alertReference(refOpts);
    let cand: Candidate | null = null;

    // PAID TRIGGERS first: every one for entitled rows; for a free account's
    // row, only its one honoured target.
    const isPaid = entitled.get(a.id) === true;
    const target = honouredTarget.get(a.id) ?? null;
    if (isPaid || target != null) {
      const below = isPaid ? belowMarketSignal({ ...refOpts, country: a.market, current, tcg: tcgByMarket.get(a.market)?.get(a.card.id) }) : null;
      let item: PriceDropItem | null = null;
      if (shouldEmailTarget({ current, targetCents: target, targetEmailedCents: a.targetEmailedCents })) {
        summary.targets++;
        item = buildItem(a, ap, "target", ref, { targetCents: target });
      } else if (isPaid && restock) {
        summary.restocks++;
        item = buildItem(a, ap, isPreorderSetCode(a.card.setCode, now) ? "preorder" : "restock", { cents: prev, basis: "before_soldout" }, { soldOutAt: a.soldOutAt });
      } else if (below) {
        summary.belowMarket++;
        item = buildItem(a, ap, "below_market", ref, { tcgMarket: below });
      }
      if (item) {
        if (inPaidCooldown(a.lastNotifiedAt, now)) {
          // Emailed about this card inside PAID_COOLDOWN_MS: hold the baseline
          // so the trigger re-detects on the next run instead of being lost.
          summary.cooldown++;
          heldIds.add(a.id);
          return;
        }
        cand = { a, item, paid: true, cap: "paid", order };
      }
    }

    // FREE RULES, for every row no paid trigger took.
    if (!cand) {
      if (isFirstPrice(prev, current)) {
        summary.listed++;
        const pre = isPreorderSetCode(a.card.setCode, now);
        if (pre) summary.preorders++;
        cand = { a, item: buildItem(a, ap, pre ? "preorder" : "listed", { cents: null, basis: null }), paid: false, cap: "first", order };
      } else if (restock) {
        summary.restocks++;
        const kind: AlertKind = isPreorderSetCode(a.card.setCode, now) ? "preorder" : "restock";
        cand = { a, item: buildItem(a, ap, kind, { cents: prev, basis: "before_soldout" }, { soldOutAt: a.soldOutAt }), paid: false, cap: "first", order };
      } else if (prev != null && current < prev) {
        summary.drops++;
        if (shouldEmailDrop({ ...refOpts, current })) {
          cand = { a, item: buildItem(a, ap, "drop", ref), paid: false, cap: "drop", order };
        } else {
          // Real, but not material against its reference: quiet. The last
          // price still advances — a sawtooth must not queue forever — but
          // the drop ANCHOR holds, so a slow slide adds up to an email.
          summary.suppressed++;
        }
      }
    }

    if (!cand) {
      const find = cheaperBy.get(alertPairKey(a.market, a.card.id));
      if (find && shouldEmailCheaper({ find, cheaperNotifiedAt: a.cheaperNotifiedAt, cheaperNotifiedCents: a.cheaperNotifiedCents, now })) {
        summary.cheaper++;
        cand = { a, item: cheaperItem(a, ap, find), paid: false, cap: "cheaper", order };
      }
    }

    if (!cand) return;
    // SNOOZED ("Snooze 30 days" in the email): not emailed, but the baseline
    // advances so nothing backs up behind the snooze.
    if (a.snoozedUntil != null && a.snoozedUntil.getTime() > now.getTime()) {
      summary.snoozed++;
      return;
    }
    candidates.push(cand);
  });

  // ── Paused addresses ───────────────────────────────────────────────────────
  // "Pause alert emails, keep my watchlist" (AlertMute, lib/alert-mute.ts):
  // one scoped read for the addresses about to be emailed. A paused address's
  // triggers are dropped like a snoozed card's — not emailed, baselines
  // advance — so resuming never releases a backlog of stale news. A failed
  // read throws: emailing someone who asked for no email is worse than a run
  // that retries at the next import.
  const pausedSet = candidates.length ? await pausedAddresses(db, [...new Set(candidates.map((c) => c.a.email))]) : new Set<string>();
  if (pausedSet.size) {
    for (let i = candidates.length - 1; i >= 0; i--) {
      if (!pausedSet.has(candidates[i]!.a.email)) continue;
      candidates.splice(i, 1);
      summary.paused++;
    }
  }

  // ── Open digests in priority order ─────────────────────────────────────────
  // target > restock > below-market > new low > listed/pre-order, then oldest
  // watch first. An item for an address that already has a digest this run
  // joins it for free; opening a new one must clear the weekly cap (free
  // items), its per-run cap and the daily budget, or it is DEFERRED: no email,
  // no watermark, baseline held, so it re-detects next run.
  candidates.sort((x, y) => ALERT_KIND_PRIORITY[x.item.kind] - ALERT_KIND_PRIORITY[y.item.kind] || x.order - y.order);
  const byEmail = new Map<string, { token: string; items: PriceDropItem[]; anonymous: boolean; userId: string | null }>();
  const notifiedIds = new Set<string>();
  const deferred: Candidate[] = [];
  const opened = { paid: 0, first: 0, drop: 0, cheaper: 0, firstContact: 0, budget: 0 };
  const queue = (c: Candidate) => {
    const { a, item } = c;
    const bucket = byEmail.get(a.email) ?? { token: a.unsubToken, items: [], anonymous: true, userId: null };
    bucket.items.push(item);
    // ANY linked row means this address has an account.
    if (a.userId != null) bucket.anonymous = false;
    if (bucket.userId == null) bucket.userId = a.userId;
    byEmail.set(a.email, bucket);
    notifiedIds.add(a.id);
  };
  const quiet = (email: string) => {
    const last = lastEmailedByAddress.get(email);
    return addressInCooldown({ lastEmailedAt: last == null ? null : new Date(last), now });
  };
  for (const c of candidates) {
    const email = c.a.email;
    if (byEmail.has(email)) {
      queue(c);
      continue;
    }
    const firstContact = !everEmailed.has(email);
    const opensBudget = !recentAddresses.has(email);
    let reason: "week" | "cap" | "budget" | null = null;
    if (!c.paid && quiet(email)) reason = "week";
    else if (c.cap === "paid" && opened.paid >= PAID_SEND_CAP) reason = "cap";
    else if (c.cap === "first" && opened.first >= FIRST_PRICE_SEND_CAP) reason = "cap";
    else if (c.cap === "cheaper" && opened.cheaper >= CHEAPER_SEND_CAP) reason = "cap";
    else if (c.cap === "drop" && firstContact && opened.firstContact >= FIRST_CONTACT_SEND_CAP) reason = "cap";
    else if (opensBudget && opened.budget >= runBudget) reason = "budget";
    if (reason) {
      if (reason === "budget") summary.budgetDeferred++;
      deferred.push(c);
      continue;
    }
    if (c.cap === "paid") opened.paid++;
    else if (c.cap === "first") opened.first++;
    else if (c.cap === "cheaper") opened.cheaper++;
    else if (firstContact) opened.firstContact++;
    if (opensBudget) opened.budget++;
    queue(c);
  }
  // A deferred item whose address got a digest anyway (a paid alert opened
  // one) joins it: that email is going out, and the item costs nothing more.
  for (const c of deferred) {
    if (byEmail.has(c.a.email)) {
      queue(c);
      continue;
    }
    summary.deferred++;
    // A cheaper find re-detects by itself (nothing was written): its baseline must go on moving.
    if (c.item.kind !== "cheaper") heldIds.add(c.a.id);
  }

  // ── What one digest can show ───────────────────────────────────────────────
  // An email renders at most ALERT_EMAIL_FULL_ROWS + ALERT_EMAIL_COMPACT_ROWS
  // items (lib/email.ts renderedAlertItems, the same order it renders them
  // in); the rest become "and N more in your next alert email". Those are NOT
  // told: they are held exactly like deferred items — baseline kept, no
  // lastNotifiedAt or watermark written — so they re-detect next run, instead
  // of a later alert quoting "the price we last emailed you" that never was.
  const overflowIds = new Set<string>();
  const cheaperIds = new Set(candidates.filter((c) => c.item.kind === "cheaper").map((c) => c.a.id));
  for (const bucket of byEmail.values()) {
    const shown = new Set(renderedAlertItems(bucket.items));
    for (const item of bucket.items) {
      if (shown.has(item)) continue;
      overflowIds.add(item.alertId);
      summary.overflow++;
    }
  }
  for (const id of overflowIds) {
    notifiedIds.delete(id);
    if (!cheaperIds.has(id)) heldIds.add(id);
  }

  // ── Send one digest per address ────────────────────────────────────────────
  // Sequential to stay gentle on the provider's rate limits.
  const failedEmails = new Set<string>();
  for (const [email, { token, items, anonymous, userId }] of byEmail) {
    // The address's unsubToken addresses the email's pause / delete / manage
    // links and its List-Unsubscribe header (lib/email.ts alertAddressLinks).
    const sent = await sendPriceDropEmail(email, items, token, anonymous);
    if (sent) {
      summary.emails++;
      // In-app mirror for the account's own bell — only when the watch is
      // linked to one (anonymous watchers have nowhere in-app to see it).
      if (userId && deps.notifyUsers !== false) {
        const title = notificationTitle(items);
        void notify(userId, "price_drop", title, "Check your watchlist for the new price.", "/watching").catch(() => {});
      }
    } else failedEmails.add(email);
  }

  // ── Persist ────────────────────────────────────────────────────────────────
  // A failed digest's alerts are held exactly like deferred ones: the next run
  // must still see the move, or the alert the subscriber asked for is gone.
  const itemById = new Map<string, PriceDropItem>();
  for (const b of byEmail.values()) for (const i of b.items) if (notifiedIds.has(i.alertId)) itemById.set(i.alertId, i);
  for (const a of rows) {
    if (!failedEmails.has(a.email) || !notifiedIds.has(a.id)) continue;
    if (cheaperIds.has(a.id)) notifiedIds.delete(a.id);
    else heldIds.add(a.id);
  }
  const writes: { id: string; data: Record<string, unknown> }[] = [];
  for (const a of rows) {
    const held = heldIds.has(a.id);
    const data: Record<string, unknown> = { ...(always.get(a.id) ?? {}) };
    if (!held) Object.assign(data, base.get(a.id) ?? {});
    const item = !held && notifiedIds.has(a.id) ? itemById.get(a.id) : undefined;
    if (item?.kind === "cheaper") {
      // Told about a copy elsewhere, not about the watch's own price: the anchor and the emailed-price watermark stay as they
      // were. lastNotifiedAt still moves (the weekly cap and the daily budget count this email), so a watermark that had
      // already lapsed is cleared rather than brought back to life by the new date.
      data.lastNotifiedAt = now;
      data.cheaperNotifiedAt = now;
      data.cheaperNotifiedCents = item.cheaper!.totalCents;
      if (a.lowestEmailedCents != null && liveWatermark({ ...a, now }) == null) data.lowestEmailedCents = null;
    } else if (item) {
      // What we just told them. It becomes the reference for 30 days
      // (WATERMARK_TTL_MS) — the next alert on this card must be a material
      // move from it. A pre-order price is not a buying price yet and never
      // becomes the reference.
      data.lastNotifiedAt = now;
      if (item.kind !== "preorder") data.lowestEmailedCents = item.currentCents;
      if (item.kind === "target") data.targetEmailedCents = item.currentCents;
      // The slide we just told them about is over: the next one starts here.
      data.dropAnchorCents = item.currentCents;
    }
    if (Object.keys(data).length) writes.push({ id: a.id, data });
  }
  summary.held = heldIds.size;
  summary.updated = writes.length;
  if (writes.length) {
    await db.$transaction(writes.map((w) => db.priceAlert.update({ where: { id: w.id }, data: w.data })));
  }
  return summary;
}

// The in-app notification's title for one digest: the lead item (by the same
// priority the email uses), its price and the store behind it.
function notificationTitle(items: PriceDropItem[]): string {
  const lead = sortAlertItems(items)[0]!;
  const price = formatMoney(lead.currentCents, lead.currency);
  const at = lead.stores[0] ? ` at ${lead.stores[0].name}` : "";
  const more = items.length > 1 ? ` (+${items.length - 1} more)` : "";
  const head =
    lead.kind === "target"
      ? `${lead.name} hit your target: ${price}${at}`
      : lead.kind === "restock"
        ? `${lead.name} is back in stock: ${price}${at}`
        : lead.kind === "below_market"
          ? `${lead.name} is ${Math.round(lead.tcgMarket?.belowPct ?? 0)}% under TCGplayer market: ${price}${at}`
          : lead.kind === "preorder"
            ? `${lead.name} is open for pre-order from ${price}${at}`
            : lead.kind === "cheaper" && lead.cheaper
              ? `${lead.name} is ${lead.cheaper.savePct}% cheaper on ${lead.cheaper.venue}`
            : lead.kind === "listed"
              ? `${lead.name} is now listed from ${price}${at}`
              : `${lead.name} dropped to ${price}${at}`;
  return `${head}${more}`;
}
