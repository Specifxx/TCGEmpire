// One-off Premium passes (owner, 2026-12-11: "once-off premium access, like one day premium access for like $1 … 1 day access,
// 1 week access, like one time, one off, like gym memberships … on all of our compare websites"; DECISIONS.md "One-off Premium
// passes for everyone, and no trials anywhere").
//
// Beside the subscription (lib/plans.ts SILVER_NOW, never re-priced) every signed-in member who is not on a
// subscription may buy, as often as they like:
//   - Day Pass,   US$0.99: every Premium feature for 24 hours.
//   - Week Pass,  US$2.99: 7 days.
//   - Month Pass, US$6.99: 30 days; US$8.99 from 1 March 2027, when Silver goes to US$7.79 (lib/plans.ts RISE_AT).
// Each is charged once and never renews: there is nothing to cancel. Per day each costs more than the plan on purpose (a
// day is 20x the yearly plan's day rate, a month pass is US$1 more than a month of the subscription). Buying again adds the
// time to the end of what is left (extend-only), so a pass never shortens anyone's Premium.
//
// The Founder Lifetime (US$99, 100 seats, accounts 14+ days old) is still the 2026-11-26 test: arm "b" only, 7-21 Dec 2026.
// The Week Pass left that test on 2026-12-11, when every member was offered it.
//
// HARD CONSTANTS, NOT ENV: amounts live here, so no leftover variable can change what is sold. Stripe charges them through
// inline price_data in a one-off ("payment") Checkout: no Price object to create, no owner step. Entitlement is premiumUntil,
// extend-only, written by the webhook (lib/premium-pass-server.ts). Access ends when premiumUntil passes: isPremium compares
// it with the clock on every request, so nothing has to run for a pass to stop.
//
// Pure: tests, routes and pages import it; the database half is lib/premium-pass-server.ts.

import { silverRisen } from "./plans";

export type PassKind = "day" | "week" | "month" | "founder";
/** The passes anyone may buy, cheapest first. */
export const OPEN_PASSES = ["day", "week", "month"] as const;
export type OpenPassKind = (typeof OPEN_PASSES)[number];

export const PASS_TEST = {
  key: "pl1",
  start: Date.UTC(2026, 11, 7), // 7 Dec 2026 00:00 UTC
  end: Date.UTC(2026, 11, 21), // 21 Dec 2026 00:00 UTC
  readOn: Date.UTC(2027, 0, 4),
} as const;

export interface PassInfo {
  cents: number;
  label: string;
  /** Stripe's line item name. */
  name: string;
  /** Short title on the card. */
  title: string;
  /** One line under the title. */
  line: string;
  cta: string;
  /** null = lifetime. */
  days: number | null;
}

export const PASSES: Record<PassKind, PassInfo> = {
  day: { cents: 99, label: "US$0.99", name: "Premium Day Pass", title: "Day Pass", line: "Every Premium feature for 24 hours. Charged once, never renews.", cta: "Get a Day Pass", days: 1 },
  week: { cents: 299, label: "US$2.99", name: "Premium Week Pass", title: "Week Pass", line: "Every Premium feature for 7 days. Charged once, never renews.", cta: "Get a Week Pass", days: 7 },
  month: { get cents() { return silverRisen() ? 899 : 699; }, get label() { return silverRisen() ? "US$8.99" : "US$6.99"; }, name: "Premium Month Pass", title: "Month Pass", line: "Every Premium feature for 30 days. Charged once, never renews.", cta: "Get a Month Pass", days: 30 },
  // Lifetime is a date a century away, so every read that compares premiumUntil keeps working unchanged.
  founder: { cents: 9900, label: "US$99", name: "Premium Founder Lifetime", title: "Founder Lifetime", line: "Premium for good, one payment.", cta: "Become a Founder", days: null },
};

export const FOUNDER_SEATS = 100;
export const FOUNDER_MIN_ACCOUNT_DAYS = 14;
export const LIFETIME_UNTIL = Date.UTC(2126, 0, 1);
/** Anything ending after this is a lifetime grant, not a pass or a subscription. */
export const LIFETIME_AFTER = Date.UTC(2100, 0, 1);
/** Founder seats taken: reserved atomically when a checkout opens, released when that checkout expires unpaid. */
export const FOUNDER_SOLD_KEY = "pass:founder:sold";
/** How many of each pass were sold (a Counter row per kind). */
export function passSoldKey(kind: PassKind): string {
  return `pass:${kind}:sold`;
}
/** Marks an account that bought a pass (its value is the epoch second it was first granted). */
export function passHolderKey(userId: string): string {
  return `pass:u:${userId}`;
}
/** The end (epoch seconds) of the Premium the account's latest day/week/month pass gave. */
export function passEndKey(userId: string): string {
  return `pass:end:${userId}`;
}

export function passTestOpen(now: number = Date.now()): boolean {
  return now >= PASS_TEST.start && now < PASS_TEST.end;
}

/** FNV-1a with the test's own salt, so this split is independent of the free-week split. */
export function passArm(userId: string): "a" | "b" {
  const s = `${PASS_TEST.key}:${userId}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 2 === 0 ? "a" : "b";
}

export function parsePassKind(v: unknown): PassKind | null {
  return v === "day" || v === "week" || v === "month" || v === "founder" ? v : null;
}

/** What a page shows for one pass. The sister sites draw exactly this, so a price or a word changes here only. */
export interface PassOffer {
  kind: PassKind;
  label: string;
  title: string;
  line: string;
  cta: string;
  days: number | null;
  /** Founder seats left, for the live count; null for the others. */
  left: number | null;
}

export function passOffer(kind: PassKind, left: number | null = null): PassOffer {
  const p = PASSES[kind];
  return { kind, label: p.label, title: p.title, line: p.line, cta: p.cta, days: p.days, left };
}

/** The open passes, for a signed-out visitor's page (they sign in to buy). */
export function publicPassOffers(): PassOffer[] {
  return OPEN_PASSES.map((k) => passOffer(k));
}

/**
 * Where an account's Premium comes from right now. "pass" = the time left is a day/week/month pass's (it ends, nothing
 * renews); "lifetime" = Founder; "subscription" = anything else that is active (a Stripe plan, or a grant).
 */
export type PremiumSource = "pass" | "lifetime" | "subscription" | null;

export function premiumSource(o: { premiumUntil: number | null; passEnd: number | null; now?: number }): PremiumSource {
  const now = o.now ?? Date.now();
  if (o.premiumUntil === null || o.premiumUntil <= now) return null;
  if (o.premiumUntil >= LIFETIME_AFTER) return "lifetime";
  // A subscription started after the pass moves premiumUntil past the pass's end (extend-only), so it reads as a subscription.
  if (o.passEnd !== null && o.premiumUntil <= o.passEnd + 60_000) return "pass";
  return "subscription";
}

/**
 * What a member may be offered right now. `onSubscription` means a renewing Stripe plan holds their Premium: they are
 * never sold a pass on top (they already have every feature). Anyone else, a current pass holder included, may buy any
 * open pass again; its time is added to the end. Founder: the test's arm "b", in its window, accounts 14+ days old, a
 * seat left, and not already a Founder.
 */
export function passOffersFor(o: {
  userId: string;
  createdAt: number;
  onSubscription: boolean;
  lifetime: boolean;
  founderSold: number;
  now?: number;
}): PassOffer[] {
  const now = o.now ?? Date.now();
  if (o.onSubscription || o.lifetime) return [];
  const out = OPEN_PASSES.map((k) => passOffer(k));
  const left = Math.max(0, FOUNDER_SEATS - o.founderSold);
  if (passTestOpen(now) && passArm(o.userId) === "b" && left > 0 && now - o.createdAt >= FOUNDER_MIN_ACCOUNT_DAYS * 86_400_000) {
    out.push(passOffer("founder", left));
  }
  return out;
}

/** The premiumUntil a pass gives, extend-only: the pass's days are added to whatever is later, now or the current end. */
export function passUntil(kind: PassKind, now: number, currentUntil: number | null): number {
  if (kind === "founder") return Math.max(LIFETIME_UNTIL, currentUntil ?? 0);
  const base = currentUntil !== null && currentUntil > now ? currentUntil : now;
  return base + (PASSES[kind].days as number) * 86_400_000;
}
