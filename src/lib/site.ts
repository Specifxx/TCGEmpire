import { GOLD_AMOUNT, GOLD_ANNUAL_AMOUNT } from "./plan-level";

// Site-wide constants.

// Public contact address — shown on the site and used to forward feedback emails.
export const CONTACT_EMAIL = "riftcompare@gmail.com";

// Where marketplace support tickets are emailed (see lib/support-email.ts).
// Same inbox as CONTACT_EMAIL by default; override independently if that changes.
export const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL ?? CONTACT_EMAIL;

export const SITE_NAME = "RiftCompare";

// The phone bottom nav (components/BottomNav.tsx; owner, 2026-11-18). "optin": only a visitor who opened a page with ?bn=1 has it
// (?bn=0 clears it); "on": every phone visitor (?bn=0 still hides it for that visitor); "off": nobody, the rollback.
export const BOTTOM_NAV: "off" | "optin" | "on" = "on";

// Community Discord invite (permanent; opens in a new tab). Since 2026-11-20 the family's ONE hub server
// ("TCG Deals & Restocks", with the restock and price-drop feeds), not the old RiftCompare server. The code is
// RiftCompare's own (lands in #riftbound), so the server's Invites list counts the members this site brings.
export const DISCORD_URL = "https://discord.gg/5pdA3QVPBS";

// Official social profiles — shown in the footer and listed in the Organization
// JSON-LD's sameAs (see app/layout.tsx) for entity-disambiguation SEO.
// One Instagram account for every card game; its old @riftcompare address no longer opens (checked 2026-12-22).
export const INSTAGRAM_URL = "https://www.instagram.com/riftcompare/";
export const X_URL = "https://x.com/tcgprices_app";
export const FACEBOOK_URL = "https://www.facebook.com/profile.php?id=61591482521945";

// Canonical origin (no trailing slash). Used for metadata, sitemap and robots.
export const SITE_URL = "https://riftcompare.com";

// Display price for RiftCompare Premium. Amount + period render the big price on the
// /premium pricing card; PREMIUM_PRICE_LABEL is the compact "$4.99/mo" used in CTAs.
// These are DISPLAY ONLY — set them to match the recurring price you created in
// Stripe (override any of them via the NEXT_PUBLIC_* env vars). Changing this
// constant alone does NOT change what Stripe actually charges: the real amount is
// whatever Price object STRIPE_PREMIUM_PRICE_ID / STRIPE_PREMIUM_ANNUAL_PRICE_ID
// (Vercel-only secrets, not in this repo) point to. Repoint those to match before
// or immediately after changing this, or the displayed price and the checkout
// price will disagree.
//
// Raised from $9.99/$79.99 to $14.99/$119.99 (2026-09-06), rolled back to
// $9.99/$79.99 (2026-09-09), then CUT to $4.99/$39.99 (2026-09-26, owner: "the
// price is not working") — see DECISIONS.md for all three. Stripe Prices are
// immutable, so every change here repoints STRIPE_PREMIUM_PRICE_ID /
// STRIPE_PREMIUM_ANNUAL_PRICE_ID at a different Price object. The 2026-09-26 cut
// is the first change that ALSO moves existing subscribers: the owner moves
// them DOWN onto the new Prices from their next renewal, in the Stripe
// dashboard. Nothing in this codebase re-prices a subscription by itself.
// $9.99 / $79.99 AGAIN from 2026-10-23 (owner: "make premium $9.99 again … get
// rid of plus and just have premium … grandfather the people who are currently
// paying $4.99"). DECISIONS.md, "One paid plan again: Premium at $9.99". The
// NEW Prices are STRIPE_PREMIUM_PRICE_ID / _ANNUAL_PRICE_ID; subscribers on the
// $4.99/$39.99 Prices stay on them (Stripe never re-prices a subscription by
// itself) and are listed in STRIPE_PREMIUM_LEGACY_PRICE_IDS.
// $6.99 a month or $47.88 a year ($3.99/mo) from 2026-10-26, and the plan is
// called Premium (owner: "$6.99 a month … if you go yearly plan, then it's around
// $3.99 a month"). Collectr PRO is $7.99 a month or $59.99 a year ($4.99/mo).
// $47.88 is exactly 12 × $3.99, so "$3.99/mo billed yearly" is literally true.
// DECISIONS.md, "Premium: Collectr's model, $6.99 or $3.99/mo yearly". Current
// subscribers keep what they pay (none pays more than $6.99 a month).
// BACK TO $4.99 a month or $39.99 a year from 2026-11-05 (owner: "I don't think
// anyone's buying premium … use something that we used early on which had the
// best retention"): August's setup, $4.99 with a free 14-day card-gated trial,
// converted 7 of 7 trials and lost none; nothing since has. DECISIONS.md,
// "Premium goes back to what worked in August". The owner repoints
// STRIPE_PREMIUM_PRICE_ID / _ANNUAL_PRICE_ID at the existing Sep 2026 $4.99 and
// $39.99 Prices and lists the $6.99/$47.88 ids in STRIPE_PREMIUM_LEGACY_PRICE_IDS;
// the subscribers on $6.99 move DOWN at renewal, nobody moves up.
// From 1 Jan 2027 00:00 Sydney (PREMIUM_RISE_CUTOVER_MS, decided 2026-12-08) the
// display follows the new price. Built pages pick this up at the next build, so the
// release that ships the cutover must also run after the cutover instant.
export const PREMIUM_RISE_CUTOVER_MS = Date.UTC(2026, 11, 31, 13, 0); // 2027-01-01 00:00 AEDT
export const PREMIUM_PRICE_AMOUNT = process.env.NEXT_PUBLIC_PREMIUM_PRICE_AMOUNT || (Date.now() >= PREMIUM_RISE_CUTOVER_MS ? "$5.99" : "$4.99");
export const PREMIUM_PRICE_PERIOD = process.env.NEXT_PUBLIC_PREMIUM_PRICE_PERIOD || "month";
export const PREMIUM_PRICE_LABEL = process.env.NEXT_PUBLIC_PREMIUM_PRICE || `${PREMIUM_PRICE_AMOUNT}/mo`;

// Annual plan (display only; the actual charge comes from the Stripe annual price,
// enabled via STRIPE_PREMIUM_ANNUAL_PRICE_ID — see lib/premium.ts).
export const PREMIUM_ANNUAL_AMOUNT = process.env.NEXT_PUBLIC_PREMIUM_ANNUAL_AMOUNT || (Date.now() >= PREMIUM_RISE_CUTOVER_MS ? "$49.99" : "$39.99");
export const PREMIUM_ANNUAL_PERIOD = process.env.NEXT_PUBLIC_PREMIUM_ANNUAL_PERIOD || "year";

// ── Plus: the second, cheaper paid tier (2026-09-11) ────────────────────────
// Display only, same rule as the Premium constants above — the real charge
// comes from STRIPE_PLUS_PRICE_ID / STRIPE_PLUS_ANNUAL_PRICE_ID (Vercel-only
// secrets). Every existing flat PREMIUM_* export above is kept byte-for-byte
// (dozens of consumers and several tests read them directly) and doubles as
// the "premium" tier's amount for the helpers below — PLUS_* is additive.
// $4.99/$39.99 until 2026-09-26, then $2.99/$23.99 (same cut as Premium's).
// Subscribers still on the OLD Plus Prices resolve to Plus through
// STRIPE_PLUS_LEGACY_PRICE_IDS (lib/premium.ts tierFromPriceId).
// PLUS IS OFF SALE from 2026-10-23 (owner: "plus adds like no value at all. So
// let's just get rid of plus and just have premium"). DECISIONS.md, "One paid
// plan again: Premium at $9.99". Off sale, not deleted: STRIPE_PLUS_PRICE_ID /
// _ANNUAL_PRICE_ID stay set so tierFromPriceId (lib/premium.ts) still reads the
// existing Plus subscribers as Plus — they keep what they pay for, grandfathered,
// and can still upgrade to Premium. Nothing sells Plus, quotes Plus or offers a
// switch down to it while this is false; turning it back on is this one line.
// Lives here (client-safe, no DB) so articles, the comparison table and client
// components read the same flag; lib/premium.ts re-exports it.
export const PLUS_ON_SALE = false;
// The plan a visitor is told to buy for what Plus used to unlock (the full
// deal lists, target alerts, sealed watches, no free limits): "Plus" while Plus
// is on sale, "Premium" (which includes all of it) while it is not. No ads in
// the list: Premium sees all ads (owner, 2026-12-02), so "no ads" is not a
// Premium benefit any more. For upsell copy only — a sentence addressed to a
// CURRENT Plus member still says "Plus".
export const ENTRY_TIER_NAME: "Plus" | "Premium" = PLUS_ON_SALE ? "Plus" : "Premium";
export const PLUS_PRICE_AMOUNT = process.env.NEXT_PUBLIC_PLUS_PRICE_AMOUNT || "$2.99";
export const PLUS_ANNUAL_AMOUNT = process.env.NEXT_PUBLIC_PLUS_ANNUAL_AMOUNT || "$23.99";

// ── The founding-rate message: RETIRED 2026-09-26 ───────────────────────────
// FOUNDING_RATE_BADGE / _HEADLINE / _LINE / _SHORT ("Prices rise as coverage
// grows — your rate never does") lived here from 2026-09-22. They were never
// rendered anywhere, and on 2026-09-26 the owner CUT both tiers' prices and
// moved existing subscribers down onto the new ones, so "prices rise as the
// site grows" is contradicted by the site's own latest move. Deleted rather
// than left for someone to wire up. See premiumLockInLine() below for what the
// price banner says instead.

// "gold" joined on 2026-12-25 (lib/plan-level.ts). "premium" is the plan sold as SILVER: its key, its Prices and its members
// are unchanged. Diamond is the Stores plan and has its own checkout (lib/store-plan.ts).
export type PremiumTierKey = "plus" | "premium" | "gold";
export const TIER_NAMES: Record<PremiumTierKey, string> = { plus: "Plus", premium: "Premium", gold: "Gold" };

function monthlyAmountFor(tier: PremiumTierKey): string {
  return tier === "gold" ? GOLD_AMOUNT : tier === "plus" ? PLUS_PRICE_AMOUNT : PREMIUM_PRICE_AMOUNT;
}
function annualAmountFor(tier: PremiumTierKey): string {
  return tier === "gold" ? GOLD_ANNUAL_AMOUNT : tier === "plus" ? PLUS_ANNUAL_AMOUNT : PREMIUM_ANNUAL_AMOUNT;
}
// The monthly/annual display amount for a given tier — "premium" (the
// default) returns exactly PREMIUM_PRICE_AMOUNT/PREMIUM_ANNUAL_AMOUNT, so
// every existing call site that never mentions a tier keeps reading the same
// number it always has.
export function tierMonthlyAmount(tier: PremiumTierKey = "premium"): string {
  return monthlyAmountFor(tier);
}
export function tierAnnualAmount(tier: PremiumTierKey = "premium"): string {
  return annualAmountFor(tier);
}

// Shared numeric parse for a display price string ("$9.99" -> 9.99). Lifted
// out of annualSavingPct/AnnualPriceBlock's own local copies so every "do the
// math on the display price" call site (this file, AnnualPriceBlock,
// PremiumDialog's due-today derivation) reads the same parsing rule instead
// of three near-identical regexes drifting independently.
export function premiumMoneyNum(s: string): number {
  return Number(s.replace(/[^0-9.]/g, "")) || 0;
}

// The bare currency symbol/prefix off PREMIUM_PRICE_AMOUNT ("$9.99" -> "$"),
// for building a "$1 due today" string that carries whatever symbol the real
// price uses (a re-denominated £/€ amount) rather than assuming dollars.
// Falls back to "$" if the amount is bare digits.
export function premiumCurrencySymbol(): string {
  return PREMIUM_PRICE_AMOUNT.replace(/[\d.,]+.*$/, "") || "$";
}

// Percent saved on annual vs paying monthly for a year (rounded). Parses the numeric
// part of each amount; falls back to 0 if either can't be read. `tier` defaults to
// "premium" so a zero-arg call reads exactly PREMIUM_PRICE_AMOUNT/PREMIUM_ANNUAL_AMOUNT,
// same as before Plus existed.
export function annualSavingPct(tier: PremiumTierKey = "premium"): number {
  const monthly = premiumMoneyNum(monthlyAmountFor(tier));
  const annual = premiumMoneyNum(annualAmountFor(tier));
  if (!monthly || !annual) return 0;
  return Math.max(0, Math.round((1 - annual / (monthly * 12)) * 100));
}

// Whole months free on annual against twelve monthly payments, for the "4 months free" label
// (A20/A27, 2026-12-18). Rounded DOWN, with a 5-cent-of-a-month tolerance so US$39.99 vs 12 x 4.99
// (3.99 months) reads 4 and the risen US$49.99 vs 12 x 5.99 (3.65 months) reads 3, never more
// than the real saving. 0 when either price can't be read.
export function annualMonthsFree(tier: PremiumTierKey = "premium"): number {
  const monthly = premiumMoneyNum(monthlyAmountFor(tier));
  const annual = premiumMoneyNum(annualAmountFor(tier));
  if (!monthly || !annual) return 0;
  return Math.max(0, Math.floor((monthly * 12 - annual) / monthly + 0.05));
}
export function annualMonthsFreeLabel(tier: PremiumTierKey = "premium"): string {
  const n = annualMonthsFree(tier);
  return n >= 1 ? `${n} month${n === 1 ? "" : "s"} free` : "";
}

// The annual price's per-month equivalent ("$39.99" -> "$3.33"), for the
// "from $3.33/mo billed yearly" framing used across the slide-in, dialog and
// /premium page. "" when there's no annual price configured, so callers can
// cleanly fall back to the monthly-only framing.
export function premiumEffectiveMonthly(tier: PremiumTierKey = "premium"): string {
  const annual = premiumMoneyNum(annualAmountFor(tier));
  if (!annual) return "";
  return `${premiumCurrencySymbol()}${(annual / 12).toFixed(2)}`;
}

// The lead price framing used across the slide-in, dialog and /premium page —
// "from $3.33/mo billed yearly, or $4.99 month-to-month" when an annual plan
// exists, otherwise just the monthly price. Centralised so the effective-annual
// number can't drift between surfaces the way the tool list once did (see
// PITCH_TOOLS's own header comment for that history repeating itself).
export function premiumFromLine(tier: PremiumTierKey = "premium"): string {
  const effective = premiumEffectiveMonthly(tier);
  const monthly = monthlyAmountFor(tier);
  if (!effective) return `${monthly}/${PREMIUM_PRICE_PERIOD}`;
  return `from ${effective}/mo billed yearly, or ${monthly}/${PREMIUM_PRICE_PERIOD} month-to-month`;
}

// ── The $1 first month (2026-09-30) ─────────────────────────────────────────
// Owner, 2026-09-30: "Can we do $1 free trial for both pro and premium please?
// And the trial is for the first month?" Built as a PAID trial: $1 at checkout
// buys the first PREMIUM_TRIAL_DAYS (30) days of Plus or Premium, then the normal
// price starts unless the member cancels first (DECISIONS.md, "A $1 first month
// for both tiers", 2026-09-30). It is NOT a free trial and no surface may say
// "free trial" or "$0 today" while the fee is above zero.
//
// Every helper here takes the fee as a parameter in CENTS because this file is
// client-safe and the constant (PREMIUM_TRIAL_FEE_CENTS, lib/premium.ts) reads a
// server-only env var: server code passes the constant, client code passes
// `trialFeeCents` from /api/me (lib/use-me.ts). With a fee of 0 the same helpers
// say "free", so PREMIUM_TRIAL_FEE_CENTS=0 turns the offer back into a genuinely
// free trial without touching a single surface.
//
// The currency symbol comes off the real price (a re-denominated £/€ amount
// carries its own), as premiumZeroToday() did before this.

/** The amount charged today for the trial, bare: 100 -> "$1", 150 -> "$1.50", 0 -> "$0". */
export function premiumTrialFee(feeCents: number): string {
  const c = Math.max(0, Math.round(feeCents || 0));
  return `${premiumCurrencySymbol()}${c % 100 === 0 ? c / 100 : (c / 100).toFixed(2)}`;
}

/** "$1 today" (inline caption). "$0 today" only for a genuinely free trial. */
export function premiumChargedToday(feeCents: number): string {
  return `${premiumTrialFee(feeCents)} today`;
}

/** "30 days" / "1 day". */
export function trialDaysPhrase(days: number): string {
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** "First 30 days for $1", or "First 30 days free" when the fee is 0. */
export function trialOfferLead(days: number, feeCents: number): string {
  return feeCents > 0 ? `First ${trialDaysPhrase(days)} for ${premiumTrialFee(feeCents)}` : `First ${trialDaysPhrase(days)} free`;
}

/** "First 30 days for $1, then $2.99/mo" — `then` is the plan's own price line, e.g. "$2.99/mo". */
export function trialThenLine(days: number, feeCents: number, then: string): string {
  return `${trialOfferLead(days, feeCents)}, then ${then}`;
}

/** The buy button: "Start 30 days for $1", or "Start 14-day free trial" (3 days 2026-11-03, 14 from 2026-11-05). */
export function trialButtonLabel(days: number, feeCents: number): string {
  return feeCents > 0 ? `Start ${trialDaysPhrase(days)} for ${premiumTrialFee(feeCents)}` : `Start ${days}-day free trial`;
}

/**
 * The disclosure a card-gated trial owes the buyer (card-network rules), in one
 * short sentence under a buy button: a card is required, what is charged today,
 * when the plan price starts and how to stop it. `then` is the plan's price line
 * ("$2.99/mo"). The full terms are section 8 of /terms and the /premium FAQ.
 */
export function trialDisclosure(days: number, feeCents: number, then: string): string {
  return feeCents > 0
    ? `A card is required: ${premiumTrialFee(feeCents)} today, then ${then} from day ${days} unless you cancel first. We email you a day or two before.`
    : `A card is required: free for ${trialDaysPhrase(days)}, then ${then} unless you cancel first. We email you a day or two before.`;
}

// ── Intro offer: first 3 months half price (monthly plans) ─────────────────
// Owner's call, 2026-09-24, after the trial-cancel report showed 5 of the 6
// trials started since 11 Sept cancelled — half of them within the first hour,
// "too expensive" the top Stripe reason. DECISIONS.md, "Trial model: 3-day
// trial, then the first 3 months half price", 2026-09-24.
//
// ONE rule for "half": the discount is the price's cents halved and ROUNDED
// UP, so the charged amount rounds DOWN — $9.99 → $4.99, $4.99 → $2.49 (and,
// at the 2026-09-26 prices, $4.99 → $2.49 for Premium, $2.99 → $1.49 for Plus).
// lib/premium.ts builds the Stripe coupon from the same function applied to
// the Stripe Price's own unit_amount, so what these helpers print is, to the
// cent, what Stripe charges (the display amounts already mirror the Price
// objects — see the header of this block's price constants).
//
// Monthly only: annual stays the cheapest way to pay for a year even with the
// intro, so it needs no second discount. NEXT_PUBLIC_ so the checkout route and
// every client surface read one switch.
//
// OFF BY DEFAULT since 2026-09-26 (owner: "the price is not working" — both
// tiers' prices cut, and the intro and the free trial dropped with them;
// DECISIONS.md, 2026-09-26). The machinery stays, so NEXT_PUBLIC_PREMIUM_INTRO_OFFER=1
// turns the whole offer back on everywhere at once; unset, or anything else,
// is off. Existing rc-intro-* coupons on live subscriptions keep running out on
// their own schedule — the reminder, the /premium card and the plan-switch
// routes read the coupon ON the subscription, never this switch.
export const INTRO_MONTHS = 3;
export function introOfferEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PREMIUM_INTRO_OFFER === "1";
}
/** Cents taken off each of the first INTRO_MONTHS monthly invoices. */
export function introAmountOffCents(priceCents: number): number {
  return Math.ceil(priceCents / 2);
}
/** "$2.49" for Premium, "$1.49" for Plus at the 2026-09-26 prices — the monthly price during the intro months. */
export function tierIntroMonthlyAmount(tier: PremiumTierKey = "premium"): string {
  const cents = Math.round(premiumMoneyNum(monthlyAmountFor(tier)) * 100);
  return `${premiumCurrencySymbol()}${((cents - introAmountOffCents(cents)) / 100).toFixed(2)}`;
}
/** "$2.49/mo for your first 3 months, then $4.99/mo" */
export function introPriceLine(tier: PremiumTierKey = "premium"): string {
  return `${tierIntroMonthlyAmount(tier)}/mo for your first ${INTRO_MONTHS} months, then ${monthlyAmountFor(tier)}/mo`;
}

/**
 * premiumFromLine() for someone checkout will give the intro to: "from $6.67/mo
 * billed yearly, or $4.99/mo for your first 3 months, then $9.99/mo
 * month-to-month". Callers decide eligibility (lib/premium.ts introEligibleFor);
 * the kill switch is honoured here too.
 */
export function introFromLine(tier: PremiumTierKey = "premium", eligible = true): string {
  if (!eligible || !introOfferEnabled()) return premiumFromLine(tier);
  const effective = premiumEffectiveMonthly(tier);
  return effective ? `from ${effective}/mo billed yearly, or ${introPriceLine(tier)} month-to-month` : introPriceLine(tier);
}

// ── Announced price increase ────────────────────────────────────────────────
// History: $9.99/mo → $14.99/mo (2026-09-06) → back to $9.99/mo (2026-09-09) →
// CUT to $4.99/mo (2026-09-26, owner: "the price is not working"; existing
// subscribers moved DOWN onto the new Prices at their next renewal). There is
// no announced future increase, so PREMIUM_NEXT_PRICE_AMOUNT defaults to
// PREMIUM_PRICE_AMOUNT ITSELF rather than to a hand-typed copy of it: the day
// the price was cut, a copy left at "$9.99" would have made every surface below
// claim "we're raising Premium's price soon, to $9.99" — a fake increase, the
// exact thing /editorial-policy's "nothing here describes a process we don't
// actually run" rule exists to block. Defaulting to the live amount means a
// price change (in code OR via NEXT_PUBLIC_PREMIUM_PRICE_AMOUNT) can never
// announce an increase by itself; only setting NEXT_PUBLIC_PREMIUM_NEXT_PRICE_AMOUNT
// to a real, decided, HIGHER figure does. premiumPriceIncreaseAnnounced() also
// requires the next amount to be numerically higher, so a stale value left in
// the Vercel dashboard from the $9.99 era can't dress a price CUT up as a
// "rise". Same self-retiring shape as release-calendar.ts's countdown: the
// moment the two amounts match, every surface below retires itself.
// DECIDED 2026-12-08 (owner, Bill): Premium rises to $5.99/month or $49.99/year
// for NEW subscribers from 1 January 2027, 00:00 Sydney (AEDT, UTC+11). Existing
// subscribers keep what they pay; nothing re-prices them. The announcement shows
// only until that cutover instant; after it, the cutover itself (new Stripe Prices
// in STRIPE_PREMIUM_PRICE_ID / _ANNUAL_PRICE_ID, then PREMIUM_PRICE_AMOUNT bumped
// to match) must have happened, or the display and the checkout disagree.
export const PREMIUM_NEXT_PRICE_AMOUNT = process.env.NEXT_PUBLIC_PREMIUM_NEXT_PRICE_AMOUNT || "$5.99";
export const PREMIUM_NEXT_ANNUAL_AMOUNT = process.env.NEXT_PUBLIC_PREMIUM_NEXT_ANNUAL_AMOUNT || "$49.99";
export function premiumPriceIncreaseAnnounced(): boolean {
  return Date.now() < PREMIUM_RISE_CUTOVER_MS && PREMIUM_NEXT_PRICE_AMOUNT !== PREMIUM_PRICE_AMOUNT && premiumMoneyNum(PREMIUM_NEXT_PRICE_AMOUNT) > premiumMoneyNum(PREMIUM_PRICE_AMOUNT);
}

// ── The price banner's copy, in both states ─────────────────────────────────
// One function per wording so an announced increase updates every surface at
// once (the /premium page, the Premium dialog, the corner slide-in) instead of
// hand-typed copies drifting independently.
//
// THE STEADY STATE WAS REWRITTEN 2026-09-26. From 2026-09-22 it said
// "Premium's price goes up as the site grows … Your rate doesn't: subscribe
// at $X and keep it for as long as you stay subscribed", and the headline
// "Lock in $X before the price goes up". Two things made that untrue on
// 2026-09-26: the owner CUT both tiers' prices (so "the price goes up as the
// site grows" is contradicted by the site's own latest move), and existing
// subscribers were moved onto the new Prices (down, but moved — so the
// "your rate is fixed to the Price you joined on" mechanism the promise
// rested on is no longer what happens). With no increase decided, "lock in"
// protects nobody from anything. The steady state now states the price and
// the one thing that is unconditionally true: no contract, cancel anytime
// from the account page (Stripe's portal, api/premium/portal).
//
// The ANNOUNCED branch is kept for the day a real, higher price is decided.
// Before anyone sets NEXT_PUBLIC_PREMIUM_NEXT_PRICE_AMOUNT, decide whether
// existing subscribers really will keep their rate — its "keep $X for as long
// as you stay subscribed" is a promise, and 2026-09-26 showed subscriptions
// CAN be moved in the Stripe dashboard. Neither branch names a date or an
// invented future figure (tests/premium-price-increase.test.ts).
export function premiumLockInLine(): string {
  return premiumPriceIncreaseAnnounced()
    ? `Silver's price rises on 1 January 2027, to ${PREMIUM_NEXT_PRICE_AMOUNT}/${PREMIUM_PRICE_PERIOD} or ${PREMIUM_NEXT_ANNUAL_AMOUNT}/year. Subscribe before then to keep ${PREMIUM_PRICE_AMOUNT}/${PREMIUM_PRICE_PERIOD} for as long as you stay subscribed. Existing subscribers are never re-priced.`
    : `No contract: cancel anytime from your account page, in a couple of clicks.`;
}

export function premiumLockInHeadline(): string {
  return premiumPriceIncreaseAnnounced()
    ? `Price going up: lock in ${PREMIUM_PRICE_AMOUNT}/${PREMIUM_PRICE_PERIOD} now.`
    : `Premium is ${PREMIUM_PRICE_AMOUNT}/${PREMIUM_PRICE_PERIOD} — cancel anytime`;
}

// The compact tail for a small inline caption ("$4.99/month · …"), used by the
// low-intrusion corner slide-in, whose design intent is to stay out of the way
// rather than carry a full banner. (Removed with PremiumSlideIn on 2026-09-28;
// back with it on 2026-09-29.)
export function premiumLockInTail(): string {
  return premiumPriceIncreaseAnnounced()
    ? `locked in before it rises to ${PREMIUM_NEXT_PRICE_AMOUNT} — cancel anytime`
    : `cancel anytime`;
}

// Tags the Premium funnel events (slide-in/popup shown, checkout started) with
// which price/framing pass they were rendered under, so GA4 can split
// before/after instead of averaging different pitches (or different price
// levels) into one number. Bump this string — no other code changes required
// — whenever the wording OR the underlying price on any of these surfaces
// changes again, including a price-only change like this one: without a bump,
// events from the $14.99 era and the reverted $9.99 era would share one tag
// and the before/after comparison this constant exists for would be lost.
// lineup-2026-09-25: the new Plus/Premium lineup (Plus = no ads, every deal,
// target alerts; Premium = Best Basket's plan + Buy this list) and the four
// retired tools gone from every pitch. Prices, trial and intro unchanged.
// lineup-2026-09-25b: the same day, Demand Finder back as a Premium tool on
// every tier surface (table row, pricing cards, /premium, dialog, emails), to
// widen the Plus→Premium gap. Prices, trial and intro unchanged.
// price-2026-09-26: Premium $4.99/$39.99, Plus $2.99/$23.99 (were $9.99/$79.99
// and $4.99/$39.99); no free trial and no half-price intro by default; the
// "lock in before the price goes up" copy retired to "cancel anytime".
// limits-2026-09-28: the free limits (10 watched cards, 50 portfolio cards,
// lib/free-limits.ts) on every tier surface, the at-the-limit upgrade panels,
// Best Basket's preview leading with the list's own saving in money, and the
// signed-in slide-in and gold header CTAs gone. Prices unchanged.
// premium-2026-09-29: "Premium works while you're away" — the deck price watch
// (Premium) and sealed watches (Plus and Premium) on every tier surface, the
// /premium page rewritten for a newcomer (one section per paid feature, what it
// does / when you'd use it / which tier), the inline did-you-know lines, and
// the Premium tagline "Works while you're away". Prices unchanged.
// premium-2026-09-29b: the same pass's second and third items: the minimum
// condition (Premium) and the set tracker (free within the 50-card portfolio,
// whole sets on Plus) on the table, the slide-in chips, /premium and the pricing
// cards. Prices unchanged.
// premium-2026-09-29c: Finish this set (Best Basket's set source and the set
// checklist's "Plan the purchase") on the table, the slide-in chips, /premium and
// the pricing cards. Prices unchanged.
// premium-2026-09-29d: sealed watches "checked about every six hours" (four store
// reads a day, the checked time in every email) on the table, /premium, the FAQ,
// the watch form and the article. Prices unchanged.
// personas-2026-09-29: the persona pass's one bump for all its copy (owner: "picture
// a trading card player or collector: what would they pay for"): /premium leads with
// "Know what you're missing. Buy it for less." and a section each for the collector,
// the player, the sealed buyer and the Radiance launch; the set checklist, Finish this
// set, the minimum condition and the six-hourly sealed watches on the table, the
// slide-in, the dialog, the pricing cards, the tools index, the emails and the
// article; Demand Finder moved lower and described as what people are searching for;
// "Beating the market by X%" softened to "Since you bought". Prices unchanged.
// premium-2026-09-29c (the label is reused: the "c" of the Finish-this-set line
// above was overwritten by the personas bump before it was measured on its own):
// /premium is plans first and a fifth of the words (owner: "way too wordy now and
// the buttons to get premium are at the bottom of the page"): the hero, the
// Monthly/Annual toggle and the two plan cards with their buy buttons are the first
// screen at 390x844 and 1280x720; What you get is one line a feature, the table is
// collapsed, the FAQ is seven questions, and the persona sections and per-feature
// cards are gone. Plans, prices and every entitlement unchanged.
// nudges-2026-09-29: the corner cards ask later and smaller (DECISIONS.md, "Nudges:
// value first"): the sign-up card is never on a visit's first page view, the Premium
// slide-in waits for the 3rd page and a 48-hour-old account and is a compact card
// with the tier table behind "See what's included", and both wait 12 s. No copy,
// plan or price changed; the label separates the funnel events from the era of
// instant cards.
// trial-2026-09-30: the $1 first month (owner: "Can we do $1 free trial for both pro
// and premium please? And the trial is for the first month?"): "Start 30 days for $1"
// on every buy button, "First 30 days for $1, then $2.99/mo" on the plan cards,
// the checkout text, the emails, the terms and the FAQ. Plans and prices unchanged.
// Compare the funnel against `nudges-2026-09-29` (no trial, price at once).
// signup-inline-2026-09-30: the signed-out sign-up slider is gone (DECISIONS.md,
// "The sign-up slider is gone: sign-up prompts live in the page"): no corner card
// for a signed-out visitor at all, and free-account prompts inside five pages
// instead (InlineSignupPrompt; its events carry this tag). The FREQUENCY of the
// sign-up ask changed, which is what feeds every Premium funnel downstream, so the
// label separates the $1-trial-with-slider hours from what follows. The Premium
// slide-in, plans, prices and every Premium surface's copy are unchanged.
// search-caps-2026-10-09: search is metered again, 10 signed out / 30 free / 100
// Plus / unlimited Premium (DECISIONS.md, "Search is metered again: 10 / 30 / 100 /
// unlimited"), and the plans gain full price history with CSV, graded price
// tracking (Plus) and auction alerts (Premium): new rows in the tier table and the
// slide-in. Prices unchanged. The label separates the funnel from the uncapped era.
// search-caps-2026-10-15: the allowance loosened to 25 signed out / 100 free / 500
// Plus / unlimited Premium (owner: traffic and bounce, "be more generous"). The tier
// table's numbers change with it; nothing else does.
// signup-card-2026-10-16: the signed-out sign-up card asks from the 2nd page of a
// visit, not the 4th (owner: "add the sign up slider back to get users to sign
// up"), the day phones lost most Google ads. A frequency change, so the funnel
// gets its own era; no plan, price or Premium wording changes.
// akali-slider-2026-10-17: one corner Premium card for everyone, signed in or
// out, 3 s after the page settles: the owner's Akali art, the Free vs Premium
// table and Google/Discord into checkout (owner: "bring back the Akali sign-in
// slider"). A new surface and a new audience, so a new era; prices unchanged.
// "premium-simple-2026-10-17": /premium cut to plan cards and a ticks-only table
// (DECISIONS.md, "/premium, 70% simpler"); prices unchanged.
// "premium-limits-2026-10-22": real limits in the table, annual default, card bullets
// "one-plan-2026-10-23": Premium only at $9.99/$79.99, 30-day free trial, Plus off sale
// "rebrand-2026-10-23": "Never overpay for Riftbound again", live proof, outcome cards, one free alert
// "one-table-2026-10-25": /premium is one plan table (Monthly, Annual) and the Free vs Premium comparison
// "pro-theme-2026-11-02": the same Premium plan and prices, the page restyled in the site's own theme (orange, flat panels)
// "pro-trial-2026-11-03": the same page and prices with a free 3-day trial ("Start 3-day free trial").
// "dashboard-499-7day-2026-12-30": /premium opens at once as a dashboard anyone can see, with a free 7-day trial; no upgrade dialog.
export const PREMIUM_COPY_VERSION = "dashboard-499-7day-2026-12-30";
