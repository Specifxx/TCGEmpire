// RiftCompare Premium + the collection portfolio engine.
//
// Premium is a Stripe subscription: the webhook stamps User.premiumUntil with the
// paid period's end on every successful payment, so entitlement is a simple date
// check — no live Stripe call on page loads, and a lapsed sub just stops being
// extended. Inert until STRIPE_PREMIUM_PRICE_ID is configured.
import type Stripe from "stripe";
import { prisma } from "./db";
import { cardHistoryRows } from "./price-history-store";
import { pickPrice, priceField, type Country } from "./country";
import { CONDITION_MULTIPLIER } from "./constants";
import { investedCents, unitCostCents } from "./collection-cost";
import { historySource } from "./price-history";
import { getMarketIndex, METHODOLOGY_BREAKS } from "./market-index";
import { portfolioPerformance } from "./portfolio-performance";
import { stripe, stripeEnabled } from "./stripe";
import { sendTrialEndingEmail, sendTrialEndingNoChargeEmail, sendCheckoutRecoveryEmail } from "./email";
import { notify } from "./notifications";
import { formatMoney } from "./format";
import { SALE, saleOffCents } from "./premium-sale";
import { PLUS_ON_SALE, PREMIUM_PRICE_AMOUNT, PREMIUM_PRICE_PERIOD, PREMIUM_RISE_CUTOVER_MS, TIER_NAMES, introFromLine, INTRO_MONTHS, introAmountOffCents, introOfferEnabled, type PremiumTierKey } from "./site";

// The portfolio's price-history read, per (exact card set, market). Read straight
// from the day files bundled with the release (lib/price-history-store.ts) and
// NOT cached since 2026-10-03: the cache existed to spare the Neon history
// project, a local read needs no sparing, and with daily snapshots a big
// collection's entry (~2,000 cards × a year of days) would sit far past the
// ~1.2 MB unstable_cache budget (src/lib/db.ts, rule 2) and be silently declined
// anyway.
//
// `day` is still re-hydrated with `new Date` below. LIVE CRASH (2026-09-01):
// "t.day.getTime is not a function" — unstable_cache replays a cached value
// through JSON, which turns every Date into an ISO string, and only a warm cache
// in production exposed it. Nothing caches this read now, but the guard costs
// nothing and keeps getPortfolio's `h.day.getTime()` safe if one is put back.
function portfolioHistory(
  cardIds: string[],
  country: Country,
  windowDays: number,
): Promise<{ cardId: string; day: Date; lowestPriceCents: number }[]> {
  const { convert } = historySource(country);
  const cutoff = new Date(Date.now() - windowDays * 86400_000);
  const rows = cardHistoryRows({ cardIds, since: cutoff });
  return Promise.resolve(rows.map((r) => ({ ...r, day: new Date(r.day), lowestPriceCents: convert(r.lowestPriceCents) })));
}
import { cardTileSelect } from "./cards";
import type { CardTileData } from "@/components/CardTile";
import type { PricePoint } from "./price-history";

export const PREMIUM_PRICE_ID = process.env.STRIPE_PREMIUM_PRICE_ID ?? "";
export function premiumCheckoutEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && PREMIUM_PRICE_ID);
}

// ── Plus: the second, cheaper paid tier (2026-09-11) ────────────────────────
// Same "inert until the price id is set" pattern as the annual price below.
// Plus is ad-free plus the full lists (Deal Finder, Rising Cards) and target
// alerts; Premium is Plus plus Best Basket's store-by-store plan and Demand
// Finder (the 2026-09-25 lineup). See the access-tier note further down.
export type PremiumTier = "plus" | "premium";
const TIER_RANK: Record<PremiumTier, number> = { plus: 1, premium: 2 };
export function normalizeTier(v: unknown): PremiumTier {
  return v === "plus" ? "plus" : "premium";
}
export const PLUS_PRICE_ID = process.env.STRIPE_PLUS_PRICE_ID ?? "";
export const PLUS_ANNUAL_PRICE_ID = process.env.STRIPE_PLUS_ANNUAL_PRICE_ID ?? "";
// PLUS IS OFF SALE from 2026-10-23: PLUS_ON_SALE lives in lib/site.ts (no DB
// import, so articles and client components can read it too) and is re-exported
// here. See its comment there.
export { PLUS_ON_SALE };
// Plus EXISTS in Stripe (its Price is set), whether or not it is on sale: the
// test for anything that serves a member who already has Plus, above all the
// one-click upgrade to Premium (api/premium/upgrade, the dashboard's and
// /premium's upgrade buttons). Grandfathered Plus members must be able to move
// up after Plus went off sale; only SELLING Plus (checkout, quotes, the switch
// down) reads premiumPlusEnabled().
export function plusConfigured(): boolean {
  return premiumCheckoutEnabled() && Boolean(PLUS_PRICE_ID);
}
export function premiumPlusEnabled(): boolean {
  return PLUS_ON_SALE && plusConfigured();
}
export function plusAnnualEnabled(): boolean {
  return premiumPlusEnabled() && Boolean(PLUS_ANNUAL_PRICE_ID);
}
// The price id for a given tier/interval — falls back to the tier's monthly
// price if the annual one isn't configured, same fallback checkout already
// does for Premium. Called after the caller has already confirmed the tier is
// enabled; an unconfigured tier returns "" (checkout's own gate stops it there).
// What NEW subscribers are sold: the US$5.99 / US$49.99 Prices since 1 Jan 2027 00:00 Sydney, and the US$7.79 / US$64.99 ones from
// 1 March 2027 00:00 Sydney (both made by scripts/premium-rise-prices.ts). Hard-coded, not env vars, so the switch happens at the
// cutover without a Vercel edit. Existing subscribers stay on their own Price; nothing here re-prices a subscription.
export const PREMIUM_NOW_PRICE_ID = "price_1UkCJFIw3OkCigu5CZS0oouZ";
export const PREMIUM_NOW_ANNUAL_PRICE_ID = "price_1UkCJFIw3OkCigu51jx25qdX";
export const PREMIUM_RISE_PRICE_ID = "price_1Ut3quIw3OkCigu5BfrChwrj";
export const PREMIUM_RISE_ANNUAL_PRICE_ID = "price_1Ut3qvIw3OkCigu5dFS5NTYx";
export function priceIdFor(tier: PremiumTier, plan: "monthly" | "annual"): string {
  if (tier === "plus") {
    return plan === "annual" && PLUS_ANNUAL_PRICE_ID ? PLUS_ANNUAL_PRICE_ID : PLUS_PRICE_ID;
  }
  if (Date.now() >= PREMIUM_RISE_CUTOVER_MS) {
    return plan === "annual" ? PREMIUM_RISE_ANNUAL_PRICE_ID : PREMIUM_RISE_PRICE_ID;
  }
  return plan === "annual" ? PREMIUM_NOW_ANNUAL_PRICE_ID : PREMIUM_NOW_PRICE_ID;
}
// Retired Stripe Price ids, comma-separated (2026-09-26). The price cut
// repointed STRIPE_PLUS_PRICE_ID / STRIPE_PLUS_ANNUAL_PRICE_ID at NEW Prices,
// but a subscriber stays on the OLD Price until the owner moves them at their
// next renewal. Without this list tierFromPriceId would read every such Plus
// subscriber as Premium (unknown → premium) — and the webhook re-stamps the
// tier from the price id on every event. STRIPE_PLUS_LEGACY_PRICE_IDS is
// therefore REQUIRED before the Plus env vars are repointed.
// STRIPE_PREMIUM_LEGACY_PRICE_IDS changes no behaviour (an unknown price
// already resolves to Premium); it exists so admin reporting can say a
// Premium subscriber is still on a retired Price (isLegacyPriceId).
function parsePriceIdList(v: string | undefined): string[] {
  return (v ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}
export const PLUS_LEGACY_PRICE_IDS: readonly string[] = parsePriceIdList(process.env.STRIPE_PLUS_LEGACY_PRICE_IDS);
export const PREMIUM_LEGACY_PRICE_IDS: readonly string[] = parsePriceIdList(process.env.STRIPE_PREMIUM_LEGACY_PRICE_IDS);
/**
 * Can this process tell a Plus price from a Premium one at all? False when no
 * Plus price id (current or legacy) is in the environment — e.g. a GitHub
 * Actions step that forwards only STRIPE_SECRET_KEY — where tierFromPriceId
 * reads EVERY subscriber as Premium. Anything that WRITES a tier from a price
 * outside the Vercel runtime must check this first (audit-premium-vs-stripe).
 */
export function plusPriceIdsConfigured(): boolean {
  return Boolean(PLUS_PRICE_ID || PLUS_ANNUAL_PRICE_ID || PLUS_LEGACY_PRICE_IDS.length);
}
/** Is this a retired (legacy) Plus or Premium Price, per the two env lists above? */
export function isLegacyPriceId(priceId: string | null | undefined): boolean {
  return !!priceId && (PLUS_LEGACY_PRICE_IDS.includes(priceId) || PREMIUM_LEGACY_PRICE_IDS.includes(priceId));
}

// Resolve a live Stripe price id back to a tier. Unknown/retired price ids —
// including a price that used to be a standalone offer and was retired —
// resolve to "premium", the grandfathered default, rather than silently
// downgrading someone. A price id counts as Plus only when it IS a currently
// configured Plus price or is listed in STRIPE_PLUS_LEGACY_PRICE_IDS. A Plus
// list always wins over the Premium list: the Premium one is documentation
// only, and a Price in both is a misconfiguration better read as the tier it
// was sold as ("never reuse a Price across tiers").
export function tierFromPriceId(priceId: string | null | undefined): PremiumTier {
  if (!priceId) return "premium";
  if (priceId === PLUS_PRICE_ID || priceId === PLUS_ANNUAL_PRICE_ID) return "plus";
  if (PLUS_LEGACY_PRICE_IDS.includes(priceId)) return "plus";
  return "premium";
}

// The trial's two knobs — PREMIUM_TRIAL_DAYS (default 30) and PREMIUM_TRIAL_FEE_CENTS
// (default 100, i.e. $1) — are defined in ./trial-config.ts (a module with no
// database import, so lib/articles.ts can read them too) and re-exported here,
// where every server caller imports them from. See that file for the full history,
// the kill switch (PREMIUM_TRIAL_DAYS=0 + a redeploy) and the Vercel env caveat.
export { PREMIUM_TRIAL_DAYS, PREMIUM_TRIAL_FEE_CENTS, parseTrialEnv, parseTrialFeeCents, premiumTrialEnabled } from "./trial-config";
import { PREMIUM_TRIAL_DAYS, PREMIUM_TRIAL_FEE_CENTS, premiumTrialEnabled } from "./trial-config";

// A trial requires BOTH the Stripe customer portal (api/premium/portal — done) AND
// the trial-ending reminder email (runPremiumTrialReminders below — done) so
// trialists can see the charge coming and cancel before it happens. Abuse is
// blocked by card fingerprint regardless of trial length (see the webhook). Trials
// that already exist are unaffected by these constants: the reminder cron, the Keep
// button (api/premium/resume), the /premium card and the webhook all read the
// SUBSCRIPTION's own status and trial_end, never these.

// ── Intro offer: the Stripe side ────────────────────────────────────────────
// The coupon behind "first 3 months half price" (site.ts has the display side
// and the one rounding rule both use). Amount-off, not percent-off: 50% of
// 999 cents is 499.5, and a percent coupon would leave the rounding to Stripe;
// an amount computed by introAmountOffCents() from the Price's own unit_amount
// makes the charge exactly the figure the page printed.
//
// The coupon id ENCODES the amount and currency, so a price change can never
// reuse a coupon sized for the old price — it simply creates the next one.
// Created on first use (and pre-created by the maintenance task
// ensure-intro-coupons, which also proves the key may write coupons), so the
// owner has nothing to set up in the Stripe dashboard.
//
// Duration: `repeating` for INTRO_MONTHS months from the subscription's start.
// With a 3-day trial that covers the invoices at day 3, month 1 and month 2 —
// three discounted charges — and the fourth is full price.
export function introCouponId(tier: PremiumTier, amountOffCents: number, currency: string, months: number = INTRO_MONTHS): string {
  return `rc-intro-${tier}-${amountOffCents}${currency.toLowerCase()}-${months}mo`;
}

export function isIntroCouponId(id: string | null | undefined): boolean {
  return !!id && id.startsWith("rc-intro-");
}

// The currency a Stripe Price is denominated in, for the trial's one-time fee
// line: Stripe refuses a subscription-mode Checkout whose line items are in two
// currencies, and the plan's Price (not this code) decides which one it is. A
// Price's currency is immutable, so it is cached for the life of the instance.
// A failed read THROWS: guessing "usd" against a non-USD Price would fail the
// whole checkout at Stripe instead, and the route turns a throw into "try again".
const priceCurrencyCache = new Map<string, string>();
export async function priceCurrencyOf(priceId: string): Promise<string> {
  const hit = priceCurrencyCache.get(priceId);
  if (hit) return hit;
  const price = await stripe().prices.retrieve(priceId);
  priceCurrencyCache.set(priceId, price.currency);
  return price.currency;
}

const introCouponCache = new Map<string, string>();
/** Drop cached coupon ids — after Stripe rejects one (checkout retries at full price). */
export function forgetIntroCoupons(): void {
  introCouponCache.clear();
}

/**
 * The intro coupon for a monthly price, created if missing. Returns its id.
 * `months` is INTRO_MONTHS at checkout; a tier switch mid-intro asks for the
 * renewals REMAINING (introDiscountsForPriceChange), so switching never restarts
 * the half-price window.
 */
export async function ensureIntroCoupon(tier: PremiumTier, priceId: string, months: number = INTRO_MONTHS): Promise<string> {
  const cacheKey = `${priceId}:${months}`;
  const cached = introCouponCache.get(cacheKey);
  if (cached) return cached;
  const price = await stripe().prices.retrieve(priceId);
  if (price.unit_amount == null || price.recurring?.interval !== "month") {
    throw new Error(`intro coupon: ${priceId} is not a fixed monthly price`);
  }
  const amountOff = introAmountOffCents(price.unit_amount);
  const id = introCouponId(tier, amountOff, price.currency, months);
  try {
    await stripe().coupons.retrieve(id);
  } catch (e) {
    if ((e as { code?: string }).code !== "resource_missing") throw e;
    try {
      await stripe().coupons.create({
        id,
        name: `${tier === "plus" ? "Plus" : "Premium"}: half price, ${months === INTRO_MONTHS ? `first ${months} months` : `${months} more month${months === 1 ? "" : "s"}`}`,
        amount_off: amountOff,
        currency: price.currency,
        duration: "repeating",
        duration_in_months: months,
        metadata: { purpose: "intro-offer", tier },
      });
    } catch (createErr) {
      // Two first-ever checkouts racing to create the same id: the loser's
      // create fails, but the coupon now exists — confirm and carry on.
      await stripe().coupons.retrieve(id).catch(() => {
        throw createErr;
      });
    }
  }
  introCouponCache.set(cacheKey, id);
  return id;
}

/**
 * What to pass as `discounts` when a subscription changes PRICE (tier switch,
 * switch to annual). undefined = leave discounts alone (no intro coupon on
 * it). Stripe keeps a subscription's discount through a price change, and an
 * amount-off coupon sized for one tier is wrong on another: Premium's $5.00
 * off on the $4.99 Plus price bills $0. Stripe computes the change's prorations
 * against the discounts passed in the SAME call, so the swap and the price
 * change go together.
 *   - monthly target: the target tier's intro coupon for the discounted
 *     RENEWALS remaining (introRenewalsRemaining — never a fresh three, never
 *     one extra);
 *   - annual target, or a window already over: no intro — cleared.
 */
export async function introDiscountsForPriceChange(
  sub: Stripe.Subscription,
  targetTier: PremiumTier,
  targetPriceId: string,
  now: number = Date.now(),
): Promise<Stripe.Emptyable<Stripe.SubscriptionUpdateParams.Discount[]> | undefined> {
  const d = sub.discount;
  if (!d || !isIntroCouponId(d.coupon?.id)) return undefined;
  const months = introRenewalsRemaining(sub.current_period_end, d.end);
  if (months <= 0 || (d.end != null && d.end * 1000 <= now)) return "";
  const price = await stripe().prices.retrieve(targetPriceId);
  if (price.recurring?.interval !== "month") return "";
  return [{ coupon: await ensureIntroCoupon(targetTier, targetPriceId, months) }];
}

/**
 * How many discounted renewals the intro still owes: monthly renewal dates,
 * starting at the next one (`periodEndSec`), that fall strictly before the
 * discount's end. Pure. Counting RENEWALS, not rounding the time left, is what
 * keeps a tier switch exact: the next renewal is always less than a month
 * away, so a fresh n-month coupon applied now covers exactly those n renewals
 * and not the one after. Rounding the time up (the first version) gave a
 * fourth half-price invoice on most switches, and chained switches kept the
 * intro going forever. Review of the intro offer, 2026-09-25.
 */
export function introRenewalsRemaining(periodEndSec: number | null | undefined, introEndSec: number | null | undefined): number {
  if (!periodEndSec || !introEndSec) return 0;
  let n = 0;
  const t = new Date(periodEndSec * 1000);
  while (t.getTime() / 1000 < introEndSec && n < INTRO_MONTHS) {
    n++;
    t.setUTCMonth(t.getUTCMonth() + 1);
  }
  return n;
}

/**
 * Has this Stripe customer ever PAID us anything? The intro offer is for new
 * subscribers: anyone who never paid — including everyone who cancelled a
 * trial — gets it; someone who has paid does not, so cancelling and
 * resubscribing is not a way to keep paying half. Fails OPEN (false): a
 * lookup error costs one discounted subscription, not a broken promise.
 */
export async function hasEverPaid(stripeCustomerId: string | null | undefined): Promise<boolean> {
  if (!stripeCustomerId || !stripeEnabled()) return false;
  try {
    const invoices = await stripe().invoices.list({ customer: stripeCustomerId, status: "paid", limit: 20 });
    return invoices.data.some((i) => i.amount_paid > 0);
  } catch {
    return false;
  }
}

/**
 * Would checkout attach the half-price intro for this viewer? The SAME rule
 * api/premium/checkout applies (never paid), so no surface quotes $4.99 to
 * someone Stripe will bill $9.99, or $9.99 to a cancelled trialist it will
 * bill $4.99 (review, 2026-09-25). Signed out, or no Stripe customer yet:
 * eligible, no API call. Otherwise one invoices.list, memoised per customer
 * for 10 minutes so /api/me doesn't call Stripe on every page view.
 */
const everPaidMemo = new Map<string, { paid: boolean; at: number }>();
async function everPaidCached(id: string, now: number): Promise<boolean> {
  const hit = everPaidMemo.get(id);
  if (hit && now - hit.at < 10 * 60_000) return hit.paid;
  const paid = await hasEverPaid(id);
  if (everPaidMemo.size > 5000) everPaidMemo.clear();
  everPaidMemo.set(id, { paid, at: now });
  return paid;
}
export async function introEligibleFor(user: { stripeCustomerId?: string | null } | null, now: number = Date.now()): Promise<boolean> {
  if (!introOfferEnabled()) return false;
  const id = user?.stripeCustomerId;
  if (!id) return true;
  return !(await everPaidCached(id, now));
}

/**
 * Is the $1 first month on offer to this viewer? The rule checkout applies and
 * every surface quotes: the trial is switched on, the account has never started
 * one (trialStartedAt), and its Stripe customer has never paid us (owner,
 * 2026-09-30: "Lapsed payers should not be offered" — a subscriber from before
 * the trial existed has no trialStartedAt, so hasEverPaid is what keeps them off
 * it). Signed out, or no Stripe customer yet: offered, no API call. Same
 * 10-minute memo as introEligibleFor.
 */
export async function trialOfferedTo(
  user: { trialStartedAt?: Date | null; stripeCustomerId?: string | null } | null,
  now: number = Date.now(),
): Promise<boolean> {
  if (!premiumTrialEnabled()) return false;
  if (!user) return true;
  if (user.trialStartedAt) return false;
  if (!user.stripeCustomerId) return true;
  return !(await everPaidCached(user.stripeCustomerId, now));
}

// The reminder half of the trial precondition above. Stripe's own
// customer.subscription.trial_will_end webhook only fires 3 days before a trial
// converts, which is too coarse to rely on alone (and fires too late to matter at
// all for a trial 3 days or shorter) — so this runs as a daily cron (see
// api/cron/premium-trial-reminders) instead of reacting to that webhook.
//
// Finds trials converting to paid within the next 24h that haven't been warned yet,
// looks up each trialist's OWN live Stripe subscription for the real charge amount
// (never PREMIUM_PRICE_AMOUNT alone — an annual trial converts to the yearly price,
// and guessing wrong in a billing email is worse than the extra API call), and
// stamps trialReminderSentAt regardless of send success so a lost email doesn't
// retry forever (same convention as Order.shipReminderAt).
/**
 * How far ahead the trial reminder looks. 48h, not 24h (2026-09-24): the
 * workflow is scheduled for 19:00 UTC but has started anywhere up to 22:30,
 * so a 24h window let the email land minutes before the charge, and a trial
 * ending in the gap between two runs got none. With 48h every trial is caught
 * once, 24–48h before it ends — which is what "a day or two before" promises.
 * ONE constant for both branches below: the stamp is unconditional, so a
 * narrower window on one branch would silently drop that branch's email.
 */
export const TRIAL_REMINDER_WINDOW_MS = 48 * 3_600_000;

/**
 * What this subscription's customer PAID to start its trial, in cents, or 0 for
 * a free one. Read off the subscription's own metadata (stamped at checkout by
 * lib/checkout-params.ts), never off PREMIUM_TRIAL_FEE_CENTS: a trial started
 * before the fee changed (or before it existed: the 3- and 14-day trials were
 * free) must be described as what it was. Pure.
 */
export function trialFeeCentsOf(sub: { metadata?: Record<string, string> | null } | null | undefined): number {
  const n = Number(sub?.metadata?.trialFeeCents);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export async function runPremiumTrialReminders(): Promise<number> {
  if (!stripeEnabled()) return 0;

  const cutoff = new Date(Date.now() + TRIAL_REMINDER_WINDOW_MS);
  const candidates = await prisma.user.findMany({
    where: {
      trialStartedAt: { not: null },
      trialReminderSentAt: null,
      stripeCustomerId: { not: null },
      premiumUntil: { gt: new Date(), lte: cutoff },
    },
    select: { id: true, email: true, stripeCustomerId: true, signupSource: true },
  });
  if (!candidates.length) return 0;
  // Lazy: premium-brand reads sister-premium, which imports this module.
  const { premiumBrandFor, brandFrom } = await import("./premium-brand");

  let sent = 0;
  for (const u of candidates) {
    try {
      const subs = await stripe().subscriptions.list({
        customer: u.stripeCustomerId!,
        status: "trialing",
        limit: 1,
        expand: ["data.items.data.price"],
      });
      const sub = subs.data[0];
      if (sub?.trial_end) {
        const price = sub.items.data[0]?.price;
        const planName = tierFromPriceId(price?.id) === "plus" ? "Plus" : "Premium";
        const endsAt = new Date(sub.trial_end * 1000);
        // The site the trial was started on names the notice and sends it (lib/premium-brand.ts).
        const b = premiumBrandFor({ surface: sub.metadata?.surface ?? null, signupSource: u.signupSource });
        const brand = { name: b.name, url: b.url, sister: b.sister, color: b.color, from: brandFrom(b) };
        const interval = price?.recurring?.interval === "year" ? "year" : price?.recurring?.interval === "month" ? "month" : null;
        const coupon = sub.discount?.coupon;
        const introAmountOff = coupon && isIntroCouponId(coupon.id) ? coupon.amount_off ?? 0 : 0;
        if (subscriptionIsCancelling(sub)) {
          // RENEWAL ALREADY OFF — nothing will be charged, so no charge
          // warning (it used to say "the card on file will be charged" to
          // exactly these people). One plain note instead: it ends, nothing
          // is charged, and if they want to keep it, here is what that costs
          // (intro-aware: resume attaches the intro on the same rule as
          // checkout) and the one page where they can. No countdown, and the
          // link changes nothing by itself.
          const introOnKeep =
            introOfferEnabled() &&
            interval === "month" &&
            !sub.discount &&
            price?.unit_amount != null &&
            !(await hasEverPaid(u.stripeCustomerId));
          const keepLine = subscriptionChargeLine({
            unitAmount: price?.unit_amount ?? null,
            currency: price?.currency ?? null,
            interval,
            introAmountOff: introOnKeep ? introAmountOffCents(price!.unit_amount!) : introAmountOff,
            saleAmountOff: saleAmountOffNext(sub, price?.unit_amount),
          });
          if (await sendTrialEndingNoChargeEmail(u.email, endsAt, planName, keepLine, brand)) {
            sent++;
            void notify(u.id, "trial_ending", "Your trial ends soon", "Renewal is off, so nothing more will be charged.", "/premium?keep=1").catch(() => {});
          }
        } else {
          // RENEWING — the charge warning, quoting the FIRST charge (the
          // intro price while the coupon lasts) and what follows it.
          const off = introAmountOff || saleAmountOffNext(sub, price?.unit_amount);
          const amountLabel =
            price?.unit_amount != null
              ? `${formatMoney(Math.max(0, price.unit_amount - off), price.currency.toUpperCase())}/${price.recurring?.interval ?? "mo"}`
              : `${PREMIUM_PRICE_AMOUNT}/${PREMIUM_PRICE_PERIOD}`;
          const months = coupon?.duration_in_months;
          const thenLabel =
            off > 0 && price?.unit_amount != null
              ? `${formatMoney(price.unit_amount, price.currency.toUpperCase())}/${price.recurring?.interval ?? "mo"}${months ? ` after ${months} months` : ""}`
              : undefined;
          if (await sendTrialEndingEmail(u.email, endsAt, amountLabel, planName, thenLabel, trialFeeCentsOf(sub), brand)) {
            sent++;
            void notify(u.id, "trial_ending", "Your trial ends soon", `${amountLabel} starts once it converts.`, "/premium").catch(() => {});
          }
        }
      }
      // No trialing subscription (already converted, ended, or a lookup race)
      // — nothing to say, but still stamp below so this account is never
      // re-checked.
    } catch {
      /* best-effort — one failed lookup must not block the rest of the batch */
    }
    await prisma.user.update({ where: { id: u.id }, data: { trialReminderSentAt: new Date() } }).catch(() => {});
  }
  return sent;
}

// The highest-intent, still-unconverted signal on the site: someone who opened
// Stripe checkout for Plus or Premium (recorded server-side, with its tier, the
// moment checkout starts — see api/premium/checkout's PremiumClick write) but never came back with a
// paid or trialing subscription. Runs as a daily cron (see
// api/cron/premium-checkout-recovery), same idempotent-stamp shape as
// runPremiumTrialReminders above: the stamp is written unconditionally after
// each attempt, outside the try, with .catch — a lost email must never retry
// forever.
//
// WINDOWED 20h-72h after the click: the lower bound avoids nagging someone
// still mid-checkout (a card can take a few minutes, or they may have simply
// tabbed away and come back); the upper bound means a click older than 3 days
// is treated as cold rather than "still waiting". Capped at 200/run for the
// same reason the maintenance workflow's other batch jobs cap themselves.
// "Your Premium checkout is waiting" (A44/A49, 2027-01-01): a signed-in account that is not Premium now and started a
// RiftCompare checkout in the last CHECKOUT_WAITING_DAYS days without paying. It replaces the checkout-recovery email, which
// is off (owner, 2026-12-21 email cut): the line shows INLINE on the member's own /dashboard and on /premium, never as a
// pop-up, banner or corner card (the 2026-11-03 "no uninvited Premium prompt" rule). One bounded indexed read (userId).
export const CHECKOUT_WAITING_DAYS = 14;
export async function checkoutWaitingFor(user: (EntitlementUser & { id: string; isAdmin?: boolean | null }) | null): Promise<boolean> {
  if (!user || user.isAdmin || isPremium(user)) return false;
  const row = await prisma.premiumClick.findFirst({
    where: {
      userId: user.id,
      source: "checkout",
      createdAt: { gte: new Date(Date.now() - CHECKOUT_WAITING_DAYS * 86_400_000) },
      OR: [{ surface: null }, { NOT: { surface: { startsWith: "sister-" } } }],
    },
    select: { id: true },
  });
  return row != null;
}

export async function runCheckoutRecovery(): Promise<number> {
  const now = Date.now();
  const windowStart = new Date(now - 72 * 3600_000);
  const windowEnd = new Date(now - 20 * 3600_000);

  // groupBy, NOT findMany({ distinct: [...] }) — Prisma's `distinct` dedupes in
  // the CLIENT (every matching row still comes back over the wire), where a
  // real GROUP BY pushes the dedup into Postgres. See
  // tests/prisma-client-side-distinct.test.ts for the incident this rule
  // exists to prevent.
  //
  // Grouped by tier too, so each account's LATEST checkout in the window says
  // which plan it abandoned — most walls open a Plus checkout, and a Plus
  // abandoner used to be told they had started Premium, at Premium's price. A
  // row from before the tier column (null) reads as Premium, as it did then.
  const clicks = await prisma.premiumClick.groupBy({
    by: ["userId", "tier"],
    // A checkout started on a sister site (surface "sister-<site>…") is left out: this email is RiftCompare's and links
    // riftcompare.com, where a sister member never goes (lib/premium-brand.ts). Null surfaces stay in (old or direct).
    where: {
      source: "checkout",
      userId: { not: null },
      createdAt: { gte: windowStart, lte: windowEnd },
      OR: [{ surface: null }, { NOT: { surface: { startsWith: "sister-" } } }],
    },
    _max: { createdAt: true },
  });
  const latestTier = new Map<string, { tier: PremiumTierKey; at: number }>();
  for (const c of clicks) {
    if (c.userId == null) continue;
    const at = c._max.createdAt?.getTime() ?? 0;
    const tier: PremiumTierKey = c.tier === "plus" && premiumPlusEnabled() ? "plus" : "premium";
    const seen = latestTier.get(c.userId);
    if (!seen || at > seen.at) latestTier.set(c.userId, { tier, at });
  }
  const userIds = [...latestTier.keys()];
  if (!userIds.length) return 0;

  const candidates = await prisma.user.findMany({
    where: {
      id: { in: userIds },
      checkoutRecoverySentAt: null,
      isAdmin: false,
      // Never nag someone who's already Premium right now — the checkout they
      // abandoned may have been superseded by a later, successful one.
      OR: [{ premiumUntil: null }, { premiumUntil: { lt: new Date() } }],
    },
    select: { id: true, email: true, trialStartedAt: true, stripeCustomerId: true },
    take: 200,
  });
  if (!candidates.length) return 0;

  let sent = 0;
  for (const u of candidates) {
    try {
      // Only offer the trial framing if this account genuinely hasn't used one
      // yet — otherwise state the plain price, never a trial that no longer applies.
      const trialDays = (await trialOfferedTo(u)) ? PREMIUM_TRIAL_DAYS : 0;
      // The plan they abandoned, and the price line its checkout would really
      // charge: the half-price intro for anyone who has never paid (almost
      // every abandoner), else the list price.
      const tier = latestTier.get(u.id)?.tier ?? "premium";
      const fromLine = introFromLine(tier, await introEligibleFor(u));
      if (await sendCheckoutRecoveryEmail(u.email, trialDays, fromLine, tier, PREMIUM_TRIAL_FEE_CENTS)) {
        sent++;
        void notify(u.id, "checkout_recovery", "Still thinking it over?", `Your ${TIER_NAMES[tier]} checkout is right where you left it.`, "/premium").catch(() => {});
      }
    } catch {
      /* best-effort — one failed send must not block the rest of the batch */
    }
    await prisma.user.update({ where: { id: u.id }, data: { checkoutRecoverySentAt: new Date() } }).catch(() => {});
  }
  return sent;
}

// Annual plan — inert until STRIPE_PREMIUM_ANNUAL_PRICE_ID is set (a yearly Stripe
// price). When present, the /premium page shows an annual option alongside monthly.
export const PREMIUM_ANNUAL_PRICE_ID = process.env.STRIPE_PREMIUM_ANNUAL_PRICE_ID ?? "";
export function premiumAnnualEnabled(): boolean {
  return premiumCheckoutEnabled() && Boolean(PREMIUM_ANNUAL_PRICE_ID);
}

// ── Live subscription detail, for a Premium user looking at their OWN account ──
export interface PremiumSubscriptionDetails {
  status: Stripe.Subscription.Status;
  interval: "month" | "year" | null;
  /** Set to end: cancel_at_period_end OR a cancel_at date (subscriptionIsCancelling). */
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date;
  tier: PremiumTier;
  /** The Stripe Price it bills on: tells Silver, Gold and Diamond apart (lib/plan-level.ts). */
  priceId: string | null;
  /** The recurring price in minor units, and its currency — for an intro-aware charge line. */
  unitAmount: number | null;
  currency: string | null;
  /** The intro coupon's amount off per invoice while it lasts (0 when none). */
  introAmountOff: number;
  /** What the New Year offer takes off the next charge (0 when none). */
  saleAmountOff: number;
  /** What the customer paid to START this trial, in cents (0 = a free trial, or not a trial). From the subscription's metadata. */
  trialFeeCents: number;
}

/**
 * What the subscription will actually charge, from the subscription itself:
 * "US$4.99/mo (half price), then US$9.99/mo" while an intro coupon lasts,
 * else "US$9.99/mo". One wording for the /premium card, the keep buttons and
 * the trial emails, so none of them can quote a different figure. Pure.
 */
export function subscriptionChargeLine(d: {
  unitAmount: number | null;
  currency: string | null;
  introAmountOff: number;
  /** What the New Year offer takes off the next charge (saleAmountOffNext), in cents. */
  saleAmountOff?: number;
  interval: "month" | "year" | null;
}): string | null {
  if (d.unitAmount == null || !d.currency) return null;
  const per = d.interval === "year" ? "yr" : "mo";
  const cur = d.currency.toUpperCase();
  const full = `${formatMoney(d.unitAmount, cur)}/${per}`;
  if (d.introAmountOff > 0 && d.introAmountOff < d.unitAmount) {
    return `${formatMoney(d.unitAmount - d.introAmountOff, cur)}/${per} (half price), then ${full}`;
  }
  if (d.saleAmountOff) return `${formatMoney(d.unitAmount - d.saleAmountOff, cur)}/${per} (${SALE.pct}% off your first year), then ${full}`;
  return full;
}

/** What the New Year offer (lib/premium-sale.ts) takes off a subscription's NEXT charge, in cents: 0 without it, or once that charge falls
 *  after the discount has ended (a yearly plan's second year). */
export function saleAmountOffNext(sub: Pick<Stripe.Subscription, "discount" | "current_period_end">, unitAmount: number | null | undefined): number {
  const d = sub.discount;
  if (d?.coupon?.id !== SALE.coupon || !unitAmount || (d.end != null && d.end <= sub.current_period_end)) return 0;
  return saleOffCents(unitAmount);
}

/**
 * Is this subscription set to END rather than renew? cancel_at_period_end is
 * what the Stripe portal sets; cancel_at is the same intent expressed as a
 * date (the dashboard, or flexible billing mode). Either means no charge.
 */
export function subscriptionIsCancelling(sub: Pick<Stripe.Subscription, "cancel_at_period_end" | "cancel_at">): boolean {
  return sub.cancel_at_period_end || sub.cancel_at != null;
}

// Real, live Stripe read for the /premium page's "Your subscription" card —
// deliberately a SEPARATE query from api/premium/subscription/route.ts's, not a
// shared call: that route restricts to status:"active" on purpose (it drives the
// annual-switch nudge, which must never fire for someone mid-trial who hasn't
// paid yet), while a Premium user checking their own account is just as often
// trialing as paying, and both deserve their real status here — narrowing to
// "active" would make every trialist's subscription card come back empty.
//
// Returns null for anyone without a real Stripe subscription at all — an
// admin-granted comp (feedback/referral reward, isAdmin) has a premiumUntil date
// but no Stripe customer behind it, and the page falls back to stating just that
// date rather than inventing a plan/renewal status that doesn't exist.
export async function getPremiumSubscriptionDetails(stripeCustomerId: string | null | undefined): Promise<PremiumSubscriptionDetails | null> {
  if (!stripeCustomerId || !stripeEnabled()) return null;
  try {
    const subs = await stripe().subscriptions.list({
      customer: stripeCustomerId,
      status: "all",
      limit: 10,
      expand: ["data.items.data.price"],
    });
    // Several subscriptions can exist for one customer over time (a cancelled
    // one from before a resubscribe, say) — the live one, trialing, paying or
    // in a payment retry, is what the account page is about. No fallback to a
    // dead subscription (2026-09-24): an ended one used to outrank a comp
    // grant and describe a plan the person no longer has.
    const sub = subs.data.find((s) => s.status === "active" || s.status === "trialing" || s.status === "past_due");
    if (!sub) return null;
    const price = sub.items.data[0]?.price as Stripe.Price | undefined;
    const interval = price?.recurring?.interval;
    const coupon = sub.discount?.coupon;
    return {
      status: sub.status,
      interval: interval === "month" || interval === "year" ? interval : null,
      cancelAtPeriodEnd: subscriptionIsCancelling(sub),
      currentPeriodEnd: new Date(sub.current_period_end * 1000),
      tier: tierFromPriceId(price?.id),
      priceId: price?.id ?? null,
      unitAmount: price?.unit_amount ?? null,
      currency: price?.currency ?? null,
      introAmountOff: coupon && isIntroCouponId(coupon.id) ? coupon.amount_off ?? 0 : 0,
      saleAmountOff: saleAmountOffNext(sub, price?.unit_amount),
      trialFeeCents: trialFeeCentsOf(sub),
    };
  } catch (e) {
    console.error("premium subscription detail read failed:", e);
    return null;
  }
}

// The portfolio tracker (value history, cost-basis P&L, benchmark, CSV export) is
// FREE for now to drive adoption — flip this to false to put it back behind
// Premium. Gates read `isPremium(user) || PORTFOLIO_FREE`, so re-gating is a
// one-line change with no other edits.
export const PORTFOLIO_FREE = true;

// ── Access tiers ──────────────────────────────────────────────────────────────
// The site has FOUR tiers (2026-09-11, Premium went two-tier), and every gate
// is one of three checks:
//
//   1. SIGNED OUT — the whole public site: search, browse, card/set/store pages,
//      the deck builder, trade calculator, box EV, sealed prices, the index and
//      movers. No wall anywhere.
//   2. ACCOUNT (free, `hasAccount`) — the above PLUS watchlists, price alerts,
//      the portfolio, and the TOP THREE rows of Deal Finder and Rising Cards
//      (2026-09-23, owner: "even if free accounts get to see the top 3").
//      Those two pages query at that size for a free account and skip the
//      query entirely when signed out — the rows past three are never fetched,
//      so they cannot leak through the HTML.
//   3. PLUS (paid, `isPremium(user)` — the default `min` of "plus") — the above
//      plus no ads and the LISTS THEMSELVES: every row of Deal Finder, Rising
//      Cards and Rising Sealed (which still shows everyone its top pick).
//   4. PREMIUM (paid, `isPremium(user, "premium")`) — everything in Plus, plus
//      Best Basket's store-by-store plan and Demand Finder (2026-09-25; Value
//      Finder and the Bulk Pricer left the product that day).
//
// `isPremium`'s `min` argument is the only thing that changed on any existing
// gate: a plain `isPremium(user)` still means "any paid tier", exactly as it
// did as a single-tier boolean, so every list gate and every ad component
// needed no edit at all. Only the four pro-tool gates pass "premium" as the
// second argument. `premiumTierOf(user)` returns the actual tier name (or
// null) for surfaces that need to SAY which one, rather than just gate on it.
//
// Best Basket moved BACK to tier 3, reversing the tier-2 experiment described in
// an earlier version of this comment (giving it away free to grow signups). It
// is Premium again, alongside the Bulk Pricer it briefly sat next to before —
// the two tools are allowed to sit on different tiers independently (see
// tests/access-tiers.test.ts), it just happens that they agree again now. Every
// surface that pitched Best Basket as a free-account perk (the header nav link,
// the sign-up popup's comparison (the popup is gone since 2026-09-30), articles.ts's own copy, /premium's feature
// list) had to be updated in the same pass this comment was — see git history
// for the full file list, the same six-plus-files problem TierComparisonTable's
// own header comment warns about.
//
// Tier 2 replaced a "free week of Premium on signup" comp that handed new
// accounts the PAID tier and silently withdrew it a week later — that reasoning
// (a durable free payoff beats a comp that expires) still holds for
// watchlists/alerts/portfolio, which stay free regardless of Premium. The grant
// machinery for that WEEK-long comp (and its signup email) is gone rather than
// switched off by env, so a stale EARLY_PREMIUM_DAYS in a deploy environment
// can't quietly resurrect it.
//
// A shorter Premium preview was reintroduced after that, then removed outright
// on 2026-08-23 — see the "NO PREMIUM ON SIGNUP" note further down.
// The old comp's problem was duration, not the idea of a taste: a week is long
// enough to feel like the account's own tier, so losing it read as a downgrade.
// A day reads as exactly what it is — a preview — with tier 2's own perks above
// still the thing signing up permanently keeps.
export function hasAccount(user: { id: string } | null | undefined): boolean {
  return !!user;
}

// `min` defaults to "plus" — the historical, single-tier meaning of "is this
// account entitled at all" — so every existing call site (all 17 server gates
// bar the four pro tools, all six ad components) is unchanged by the tiering
// split. Only the four pro-tool gates pass `isPremium(user, "premium")`.
// The shape every entitlement read needs. premiumTierFloor is optional so a
// caller with a narrower select still type-checks — safe because the floor can
// only ever RAISE a tier, so omitting it can never hand out access that wasn't
// bought. The four pro-tool gates all receive SessionUser, which carries it.
export type EntitlementUser = {
  premiumUntil: Date | null;
  isAdmin?: boolean;
  premiumTier?: string | null;
  premiumTierFloor?: string | null;
};

// max(billing tier, hand-set floor). See premiumTierFloor in schema.prisma:
// billing keeps writing the true tier, and this is where a promise that
// outranks it gets applied — once, at read time, so there is no second copy of
// the truth to drift or to re-pin after a renewal.
//
// PLUS MEMBERS GET PREMIUM, AT THEIR PLUS PRICE (2026-10-23, owner: "make sure
// the people who were plus are also now premium but grandfathered"). While Plus
// is off sale, a billed "plus" reads as "premium" HERE, at read time, and
// nowhere else: the webhook keeps writing the true billed tier, every billing
// route (checkout, switch-to-annual, upgrade, the portal) resolves the tier from
// the Stripe Price itself (tierFromPriceId), and no subscription is touched, so
// each member keeps paying exactly what they pay today. Turning PLUS_ON_SALE
// back on restores the old split. DECISIONS.md, "Plus members get Premium".
export function effectiveTier(user: EntitlementUser): PremiumTier {
  const billedRaw = normalizeTier(user.premiumTier);
  const billed: PremiumTier = !PLUS_ON_SALE && billedRaw === "plus" ? "premium" : billedRaw;
  // Only an explicit "plus"/"premium" string is a floor; null/garbage is none.
  // normalizeTier can't do this job — it maps anything unrecognized to
  // "premium", which would turn an empty column into a free upgrade for all.
  const floor = user.premiumTierFloor === "plus" || user.premiumTierFloor === "premium" ? user.premiumTierFloor : null;
  if (!floor) return billed;
  return TIER_RANK[floor] > TIER_RANK[billed] ? floor : billed;
}

export function isPremium(
  user: EntitlementUser | null | undefined,
  min: PremiumTier = "plus",
): boolean {
  if (!user) return false;
  // Admins always count as Premium (top tier) — the team can use every paid
  // feature without holding a subscription. Otherwise it's an active paid
  // period AT OR ABOVE the requested tier.
  if (user.isAdmin) return true;
  const active = !!user.premiumUntil && user.premiumUntil.getTime() > Date.now();
  if (!active) return false;
  return TIER_RANK[effectiveTier(user)] >= TIER_RANK[min];
}

// The tier a user is actually on right now, or null if they aren't entitled at
// all. Admins read as "premium" (the top tier) even with no subscription —
// mirrors isPremium's own admin short-circuit. Used by /api/me and the
// account-detail card, which both need to NAME the tier, not just a boolean.
export function premiumTierOf(
  user: EntitlementUser | null | undefined,
): PremiumTier | null {
  if (!user) return null;
  if (user.isAdmin) return "premium";
  const active = !!user.premiumUntil && user.premiumUntil.getTime() > Date.now();
  return active ? effectiveTier(user) : null;
}

export async function getPremiumUntil(userId: string): Promise<Date | null> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } });
  return u?.premiumUntil ?? null;
}

// ── Promotional Premium grants (feedback + referral + signup preview) ───────────
// These grant Premium WITHOUT Stripe (a comp), by extending premiumUntil directly.
// Feedback and referral are earned by an action after signup. The automatic
// signup-time grant that used to sit alongside them
// below is the one exception — a short preview handed out for merely registering,
// deliberately reintroduced; see its own comment and the access-tier note above
// for why this is safe against the failure mode the original, week-long version
// of this had.
//
// Day-granular, not month-granular: a full calendar month was a disproportionate
// reward for a single form submission or a single friend signing up (2026-08-31 —
// cut from 1 month to 1 week for feedback, 3 days for referral).
//
// FEEDBACK REWARD OFF (owner, 2026-10-27: "Let's just turn the reward off"). A
// rating or review given for a reward is an incentivised review, and reviews
// show publicly by default; the FTC's 2024 rule and the ACCC don't allow
// soliciting one and showing it unlabelled. Hard 0, not an env default, so a
// leftover FEEDBACK_PREMIUM_DAYS in Vercel can't switch it back on.
export const FEEDBACK_PREMIUM_DAYS: number = 0;
// Invite a friend, both get a week (owner, 2026-11-18, "Both get 7 days Premium"):
// 7 days of Premium to the REFERRER for each friend who signs up via their link,
// and 7 days to the FRIEND's new account. Hard numbers, not env defaults, so a
// leftover REFERRAL_PREMIUM_DAYS in Vercel can't quietly change the owner's offer.
import { REFERRAL_PREMIUM_DAYS, REFERRED_PREMIUM_DAYS } from "./premium-days";
export { REFERRAL_PREMIUM_DAYS, REFERRED_PREMIUM_DAYS };
export function feedbackPremiumActive(): boolean {
  return FEEDBACK_PREMIUM_DAYS > 0;
}
export function referralPremiumActive(): boolean {
  return REFERRAL_PREMIUM_DAYS > 0;
}

// NO PREMIUM ON SIGNUP. REMOVED 2026-08-23, DELIBERATELY AND ENTIRELY.
// ONE MEASURED EXCEPTION (owner, 2026-11-26): lib/premium-free-week.ts gives half of the accounts created between
// 2 and 16 Dec 2026 a 7-day week, by arm, with hard-coded dates and no environment switch, so it can be read and ends
// by itself. Nothing below changes outside that window.
//
// New accounts used to receive an automatic 3-day Premium grant in the OAuth
// callback's isNew branch (SIGNUP_PREMIUM_DAYS, env-overridable). The whole
// mechanism is gone: the constant, the grant call, and the pitches on /login,
// AuthForm and /premium.
//
// DELETED RATHER THAN DEFAULTED TO ZERO, on purpose. SIGNUP_PREMIUM_DAYS read
// from the environment, so a lingering SIGNUP_PREMIUM_DAYS=3 in Vercel would
// have kept granting silently while the code said the feature was off — the
// failure would be invisible until someone audited premiumUntil against
// Stripe. With no constant to read, no environment can turn it back on.
//
// What a new account still gets is the free ACCOUNT tier — watchlist, price
// alerts, portfolio — which is permanent and is the durable reason to sign up.
// Premium is now reached only by: the card-gated Stripe trial
// (PREMIUM_TRIAL_DAYS), checkout, feedback, or a referral.


function addMonths(base: Date, months: number): Date {
  const d = new Date(base);
  d.setMonth(d.getMonth() + months);
  return d;
}
function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

// Extend a user's Premium by `months`, STACKING onto any current future period (so a
// reward always adds time; it never shortens an existing/paid subscription). Returns
// the new premiumUntil.
//
// `tier` defaults to "premium" (every comp path predates tiering and should keep
// granting full access). The tier is written ONLY when this grant is creating
// access from nothing (no active premiumUntil) — an extension of an existing
// paid period must never change what tier that period already is, or a 7-day
// feedback comp could flip a paying Plus subscriber to Premium and then flip
// back on their next renewal.
export async function grantPremiumMonths(userId: string, months: number, tier: PremiumTier = "premium"): Promise<Date | null> {
  if (months <= 0) return null;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } });
  if (!u) return null;
  const now = new Date();
  const hadActive = !!u.premiumUntil && u.premiumUntil > now;
  const base = hadActive ? u.premiumUntil! : now;
  const until = addMonths(base, months);
  await prisma.user.update({
    where: { id: userId },
    data: { premiumUntil: until, ...(hadActive ? {} : { premiumTier: tier }) },
  });
  return until;
}

// Same as grantPremiumMonths, but day-granular, for any comp whose natural unit is
// days rather than calendar months (support goodwill, a short campaign). See
// grantPremiumMonths for why `tier` only applies when there's no active period.
export async function grantPremiumDays(userId: string, days: number, tier: PremiumTier = "premium"): Promise<Date | null> {
  if (days <= 0) return null;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } });
  if (!u) return null;
  const now = new Date();
  const hadActive = !!u.premiumUntil && u.premiumUntil > now;
  const base = hadActive ? u.premiumUntil! : now;
  const until = addDays(base, days);
  await prisma.user.update({
    where: { id: userId },
    data: { premiumUntil: until, ...(hadActive ? {} : { premiumTier: tier }) },
  });
  return until;
}

// Synthetic seed accounts (local dev-reset personas + the marketplace test buyer) —
// never real users, so they're excluded from real-user counts and reporting.
export function isSeedEmail(email: string): boolean {
  return email.endsWith("@tcgempire.au") || email === "test@test.com";
}
export const NOT_SEED_WHERE = {
  NOT: {
    OR: [{ email: { endsWith: "@tcgempire.au" } }, { email: { equals: "test@test.com" } }],
  },
};

// An account a SISTER site made (signupSource "sister:<site>…", lib/sister-premium.ts) is a DexCompare, MTG Compare… member
// who never visited riftcompare.com. Owner, 2026-11-25: such a member never sees "RiftCompare". So RiftCompare's own
// welcome, Premium-offer and win-back mail (Riftbound content, RiftCompare's name) skips them; mail they must get
// (the trial-ending notice) is sent in their site's name (lib/premium-brand.ts).
export const RIFT_SIGNUP_WHERE = {
  OR: [{ signupSource: null }, { NOT: { signupSource: { startsWith: "sister:" } } }],
};

// ── Portfolio ─────────────────────────────────────────────────────────────────

export interface Holding {
  card: CardTileData; // full tile data so a holding can open the QuickView popup
  cardId: string;
  name: string;
  slug: string | null;
  setCode: string;
  collectorNumber: string;
  imageThumbUrl: string | null;
  quantity: number;
  condition: string;
  isFoil: boolean;
  unitCents: number | null; // current lowest market price × condition multiplier
  valueCents: number; // unit × quantity (0 when unpriced)
  d7pct: number | null; // the card's own 7-day price move
  costBasisCents: number | null; // per-copy cost (averaged when the row stores a total); null = unknown
  investedCents: number | null; // what the owner actually paid for this row; null = unknown
  plCents: number | null; // unrealised profit/loss for this row (null without cost+price)
  plPct: number | null;
}

// Cost-basis profit & loss, over holdings that have BOTH a recorded cost and a
// current price (so the comparison is coherent).
export interface PnL {
  investedCents: number; // total paid across costed holdings
  valueCents: number; // current value of those same holdings
  plCents: number;
  plPct: number | null;
  costedRows: number; // how many holdings have a cost basis recorded
}

export interface Portfolio {
  totalCents: number;
  pricedCount: number; // holdings rows with a live price
  unpricedCount: number;
  holdings: Holding[]; // dearest first
  // Value per weekly snapshot, like-for-like: a card's first price and a
  // methodology break never put a step in it (lib/portfolio-performance.ts).
  series: PricePoint[];
  // % moves over the same like-for-like steps. There is no d1: PriceHistory is
  // weekly, so the previous snapshot is a week back and "1 day" was d7 relabelled.
  d7: number | null;
  d30: number | null;
  pnl: PnL | null; // null when no cost basis is recorded anywhere
  // Benchmark: the RiftCompare Index move over the same windows, so the portfolio's
  // performance can be read against the market ("you're beating the market by X").
  index: { d7: number | null; d30: number | null } | null;
}

const condMult = (condition: string) => CONDITION_MULTIPLIER[condition] ?? 1;

// Value the user's collection in their market: current totals for everyone, plus
// a weekly value-over-time series rebuilt from PriceHistory (carry-forward per
// card, weighted by owned quantity × condition; see lib/portfolio-performance.ts).
export async function getPortfolio(userId: string, country: Country, windowDays = 90): Promise<Portfolio> {
  const rows = await prisma.collectionCard.findMany({
    where: { userId },
    include: {
      card: { select: cardTileSelect(country) },
    },
  });

  // Defensive: CollectionCard.card is a required relation, but a stale cardId
  // that no longer resolves to a real Card row (a database restore/migration
  // that didn't carry every row across in lockstep, or a card removed from
  // the catalogue some other way) makes Prisma's `include` come back with a
  // row whose `card` is actually missing at runtime despite the non-null
  // type. One bad row must not 500 the entire portfolio for every OTHER
  // holding the visitor has — drop it and keep going.
  const validRows = rows.filter((r) => r.card != null);

  const cardIds = [...new Set(validRows.map((r) => r.cardId))].sort();
  // Best-effort: a history-DB hiccup should cost the value chart and d7/d30
  // deltas, not the whole portfolio page.
  const hist = cardIds.length ? await portfolioHistory(cardIds, country, windowDays).catch(() => []) : [];

  // Per-card price map, one point per snapshot (weekly since the egress fix).
  const byCard = new Map<string, Map<number, number>>();
  for (const h of hist) {
    const t = h.day.getTime();
    (byCard.get(h.cardId) ?? byCard.set(h.cardId, new Map()).get(h.cardId)!).set(t, h.lowestPriceCents);
  }
  // Each card's own week-over-week move, break-aware like the total below.
  const d7ByCard = new Map<string, number | null>();
  for (const cardId of byCard.keys()) {
    d7ByCard.set(cardId, portfolioPerformance([{ cardId, quantity: 1, multiplier: 1 }], byCard, METHODOLOGY_BREAKS).change(7));
  }

  const holdings: Holding[] = validRows
    .map((r) => {
      const market = pickPrice(r.card, country);
      const unit = market != null ? Math.round(market * condMult(r.condition)) : null;
      const valueCents = (unit ?? 0) * r.quantity;
      // NEVER `cost * quantity` BY HAND. A row's recorded figure is per-copy or
      // the whole row's outlay depending on costBasisIsTotal — see
      // lib/collection-cost.ts, and the feedback that made the flag exist.
      const investedRow = investedCents(r);
      const cost = unitCostCents(r);
      // P&L only when we know both what they paid AND the current value.
      const plCents = investedRow != null && unit != null ? valueCents - investedRow : null;
      const plPct = plCents != null && investedRow != null && investedRow > 0 ? Math.round((plCents / investedRow) * 1000) / 10 : null;
      return {
        card: r.card as unknown as CardTileData,
        cardId: r.cardId,
        name: r.card.name,
        slug: r.card.slug,
        setCode: r.card.setCode,
        collectorNumber: r.card.collectorNumber,
        imageThumbUrl: r.card.imageThumbUrl,
        quantity: r.quantity,
        condition: r.condition,
        isFoil: r.isFoil,
        unitCents: unit,
        valueCents,
        d7pct: d7ByCard.get(r.cardId) ?? null,
        costBasisCents: cost,
        investedCents: investedRow,
        plCents,
        plPct,
      };
    })
    .sort((a, b) => b.valueCents - a.valueCents);

  // Aggregate P&L over holdings that have both a cost and a current price.
  const costed = holdings.filter((h) => h.investedCents != null && h.unitCents != null);
  const anyCost = holdings.some((h) => h.investedCents != null);
  const pnl: PnL | null = anyCost
    ? (() => {
        // Each holding already carries what was PAID for it, flag applied. The
        // old `costBasisCents * quantity` here was the second place that
        // multiply was written out, and a row recording a total would have been
        // counted quantity times over.
        const invested = costed.reduce((s, h) => s + (h.investedCents ?? 0), 0);
        const valueCents = costed.reduce((s, h) => s + h.valueCents, 0);
        const plCents = valueCents - invested;
        return {
          investedCents: invested,
          valueCents,
          plCents,
          plPct: invested > 0 ? Math.round((plCents / invested) * 1000) / 10 : null,
          costedRows: holdings.filter((h) => h.investedCents != null).length,
        };
      })()
    : null;

  // Value series and the 7/30-day moves (carry-forward per card so gaps don't
  // crater the line). Like-for-like: a step only compares holdings priced at both
  // of its ends, so a newly priced card (Radiance from 23 Oct) never reads as a
  // gain, and a step ending inside a methodology break (the 2026-09-23 TCGplayer
  // re-basing) is flat, exactly as on the Index this is benchmarked against.
  const perf = portfolioPerformance(
    validRows.map((r) => ({ cardId: r.cardId, quantity: r.quantity, multiplier: condMult(r.condition) })),
    byCard,
    METHODOLOGY_BREAKS,
  );

  // Market benchmark for the same windows (best-effort — never block the page).
  const idx = await getMarketIndex(country).catch(() => null);
  const index = idx ? { d7: idx.d7, d30: idx.d30 } : null;

  return {
    totalCents: holdings.reduce((s, h) => s + h.valueCents, 0),
    pricedCount: holdings.filter((h) => h.unitCents != null).length,
    unpricedCount: holdings.filter((h) => h.unitCents == null).length,
    holdings,
    series: perf.series,
    d7: perf.change(7),
    d30: perf.change(30),
    pnl,
    index,
  };
}

export { priceField };
