import { MAILING_ADDRESS, mailingAddressRow } from "./mailing-address";
import {
  SITE_NAME,
  SITE_URL,
  TIER_NAMES,
  PLUS_ON_SALE,
  ENTRY_TIER_NAME,
  PREMIUM_PRICE_AMOUNT,
  PREMIUM_PRICE_PERIOD,
  premiumEffectiveMonthly,
  premiumFromLine,
  premiumTrialFee,
  trialDaysPhrase,
  tierAnnualAmount,
  PREMIUM_NEXT_PRICE_AMOUNT,
  PREMIUM_NEXT_ANNUAL_AMOUNT,
  premiumPriceIncreaseAnnounced,
  tierMonthlyAmount,
  type PremiumTierKey,
} from "./site";
import { RISE_DAY } from "./plans";
import { SALE, saleOn } from "./premium-sale";
import { premiumStartHref } from "./premium-start";
import { DIAMOND_PRICE, GOLD_TOOLS, TIER_NAME, usd } from "./plans";
import { PLAN_SITE } from "./plan-config";
import { MONEY_BACK_DAYS, MONEY_BACK_LINE } from "./premium-plan-copy";
import { PREMIUM_TRIAL_DAYS, PREMIUM_TRIAL_FEE_CENTS } from "./trial-config";
import { DECK_WATCH_LIMIT, PLUS_TARGET_ALERT_LIMIT, SEALED_CHECK_CADENCE, SEALED_WATCH_LIMIT_PLUS } from "./alert-limits";

import { formatMoney } from "./format";
import { emailBuyUrl, impactUrl } from "./affiliate";
import { cyberBannerState, cyberBannerText } from "./tcgplayer-cyber";
import { currencyOf, type Country } from "./country";
import { issueNoun } from "./price-report";
import { RADIANCE_RELEASE_DATE } from "./sets/radiance";
import type { AlertActionLinks } from "./alert-actions";
import { DROP_MIN_CENTS, DROP_MIN_PCT } from "./alert-thresholds";
import { currentGiveaway, giveawayState, sydneyDate } from "./giveaway";
import { DEFAULT_SCAN_FREE_PER_DAY, DEFAULT_SCAN_PREMIUM_PER_DAY } from "./scan/caps";

export function isEmailEnabled(): boolean {
  return !!process.env.RESEND_API_KEY;
}

// The most recent reason a send failed (provider + HTTP status + response
// body, or the thrown error), for batch callers that count failures and want
// to say WHY in their summary. Every failure path below writes it; a
// successful send clears it. Deliberately a plain module variable, not part of
// sendEmail's return type, so the dozens of existing boolean callers are
// untouched.
let lastEmailError: string | null = null;
export function getLastEmailError(): string | null {
  return lastEmailError;
}
async function noteProviderFailure(provider: string, res: Response): Promise<void> {
  const body = await res.text().catch(() => "");
  // Brevo's "Authorised IPs" account setting rejects every request from a
  // platform with rotating outbound IPs (every Vercel serverless invocation)
  // with this exact message — first diagnosed 2026-09-14 after a live
  // premium-offer batch came back sent 0/90 with no other symptom (see
  // DECISIONS.md, "why Brevo failed"). It is an account setting, not
  // anything this code can retry or route around, so callers batching
  // hundreds of sends deserve the real cause on the first failure rather
  // than 90 identical opaque "401" lines before anyone reads one closely.
  const ipBlocked = provider === "Brevo" && res.status === 401 && /unrecognised ip address/i.test(body);
  lastEmailError = ipBlocked
    ? `Brevo: rejecting Vercel's IP (account "Authorised IPs" restriction is on — Brevo dashboard → Security → Authorised IPs → turn it off; Vercel's outbound IP is not static, so allow-listing one address will not hold)`
    : `${provider} ${res.status}: ${body.slice(0, 300)}`;
}

// Send a transactional email via Resend's REST API. Requires RESEND_API_KEY (and
// ideally a verified sender in EMAIL_FROM) to actually deliver; otherwise it
// no-ops and logs, so the rest of the app keeps working without email configured.
// `extras`: an explicit plain-text part and extra headers (List-Unsubscribe on
// the alert emails). Resend's POST /emails takes both as top-level `text` and
// `headers` fields; callers that pass neither send exactly what they always did.
export interface SendEmailExtras {
  text?: string;
  headers?: Record<string, string>;
  /** A different display name on the verified sender (the sister-site alerts, lib/sister-alerts/email.ts). */
  from?: string;
  /** Promotional, news or bulk mail. Refused while MARKETING_EMAIL_OFF holds (Bill, 2026-11-09). */
  marketing?: boolean;
  /** The one marketing campaign the owner turned back on (MARKETING_ALLOWED); every other one stays refused. */
  campaign?: MarketingCampaign;
  /** The recipient's unsubscribe page. A marketing send without this or its own List-Unsubscribe header is refused (2026-11-30). */
  unsubUrl?: string;
  /** Brevo tags: its statistics report opens, clicks and unsubscribes per tag (the weekly price-drop issue's own id). Brevo only. */
  tags?: string[];
}

// Bill, 2026-11-22: "marketing email is switched off … can we please fix that" for the Premium email
// (/admin/premium-offer). Only that campaign is let through; the newsletter, digests, welcome, release-day,
// win-back and checkout-recovery mail stay off (DECISIONS.md, 2026-11-22). It keeps its opt-out link,
// List-Unsubscribe headers and the announcement opt-out list.
export type MarketingCampaign = "premium-offer" | "watch-recap" | "premium-gift-pass" | "weekly-drop" | "premium-rise" | "watch-starter" | "checkout-recovery" | "xmas-last-week" | "giveaway-open" | "popups-off";
// Bill, 2026-11-22 (decision card): "Yes, send it" for the one-off watchlist recap to dormant accounts.
// Bill, 2026-11-27: "send like batches separately per website to all of these registered users who aren't premium … give them
// like a 3-day pass" (lib/premium-gift-pass.ts; it stops sending by itself on 1 Dec 2026).
// Bill, 2026-12-03: "lets do all of this then and implement and deploy" for the weekly price-drop email to the owned list
// (lib/weekly-drop.ts; accounts and newsletter subscribers who have not opted out).
// Bill, 2026-12-08: the one-off "Premium rises on 1 January 2027" note to non-Premium members (lib/premium-rise-email.ts).
// Bill, 2026-12-05: okays emailing users without asking; 2026-12-11 "what can we do about all these users": the one-off
// "Pick one to watch" email to accounts that set up nothing (lib/watch-starter.ts, one per account, ever).
// 2026-12-15 (Premium growth plan, action A20; Bill's 2026-12-05 okay to email users): the one-time "your checkout is still
// waiting" note to a signed-in RiftCompare member who opened Stripe checkout and left (12 of 23 checkouts in 60 days expired).
// Bill, 2026-12-22 (after a member asked for their account to be deleted): "We might be sending too many emails that is like
// spam … get rid of 95% of all emails and leave only the highly valuable ones". EVERY marketing campaign is refused again: the
// weekly price-drop email, the giveaway, pop-ups-off, Christmas, watch-starter, checkout-recovery and Premium notes. What still
// sends is mail a person asked for or needs: sign-in, verification and password links, receipts and Premium/billing notices,
// the price, restock, release, deal and watch alerts they set, and the weekly digests they turned on themselves. Adding a
// campaign back needs the owner's own yes (DECISIONS.md, 2026-12-22).
// Bill, 2026-12-26: "lets update our premium email to include more features and send a batch of 100 to the most recent users".
// Only that one batch: lib/premium-offer.ts stops the campaign for good at PREMIUM_OFFER_CAP accounts. Everything else stays off.
// Bill, 2027-01-02, on moving Resend to its paid plan: "can we now upgrade our email strategy across all of our websites? … our emails
// should be a way for us to retain users … advertise our premium … more like deals, newsletters". Three campaigns are let through, and
// all three take the same once-a-week slot per person (lib/marketing-pace.ts) and stop on bad results (lib/marketing-health.ts): the weekly price
// drops (active members; one last email to quiet ones), "Pick one to watch" (once per account) and the Premium email.
export const MARKETING_ALLOWED: ReadonlySet<MarketingCampaign> = new Set<MarketingCampaign>(["premium-offer", "weekly-drop", "watch-starter"]);

// Bill, 2026-11-09: email is for accounts, billing and the alerts people asked for. Every promotional,
// news or announcement send passes `marketing: true` and is refused here, whichever provider carries it.
export const MARKETING_EMAIL_OFF = true;
function marketingBlocked(extras: SendEmailExtras): boolean {
  if (!extras.marketing || !MARKETING_EMAIL_OFF) return false;
  if (extras.campaign && MARKETING_ALLOWED.has(extras.campaign)) return false;
  lastEmailError = "Marketing email is switched off (DECISIONS.md, 2026-11-09)";
  return true;
}

// Spam Act 2003 (AU) and CAN-SPAM (US), owner 2026-11-30: no marketing email leaves without a List-Unsubscribe header (and every
// template carries its visible link). A caller passes the header itself or `unsubUrl`; with neither, the send is refused, so a new
// campaign can never go out without an opt-out. Pure, exported for tests/email-preferences.test.ts.
export function withListUnsubscribe(extras: SendEmailExtras): SendEmailExtras | null {
  if (!extras.marketing) return extras;
  const has = Object.keys(extras.headers ?? {}).some((k) => k.toLowerCase() === "list-unsubscribe");
  if (has) return extras;
  if (!extras.unsubUrl || !/^https:\/\//.test(extras.unsubUrl)) return null;
  return { ...extras, headers: { ...(extras.headers ?? {}), "List-Unsubscribe": `<${extras.unsubUrl}>` } };
}

export async function sendEmail(to: string, subject: string, html: string, extras: SendEmailExtras = {}): Promise<boolean> {
  if (marketingBlocked(extras)) return false;
  const listed = withListUnsubscribe(extras);
  if (!listed) {
    lastEmailError = "Marketing email refused: no List-Unsubscribe (DECISIONS.md, 2026-11-30)";
    return false;
  }
  extras = listed;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn(`[email] RESEND_API_KEY not set — "${subject}" to ${to} was NOT sent.`);
    lastEmailError = "Resend: RESEND_API_KEY not set";
    return false;
  }
  // Send from the verified riftcompare.com domain by default so Resend allows
  // delivery to ANY recipient (the old onboarding@resend.dev fallback is Resend's
  // shared test sender and can only email the Resend account owner). Override with
  // EMAIL_FROM if you want a different address on the verified domain.
  const from = extras.from ?? process.env.EMAIL_FROM ?? `${SITE_NAME} <noreply@riftcompare.com>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(resendPayload({ from, to, subject, html }, extras)),
    });
    if (!res.ok) {
      console.warn(`[email] Resend returned ${res.status} for "${subject}".`);
      await noteProviderFailure("Resend", res);
      // Resend's daily quota (429): the same mail goes through Brevo, so a busy day never drops an alert or a sign-in link.
      if (res.status === 429 && isBrevoEnabled()) return sendEmailBrevo(to, subject, html, extras);
    } else lastEmailError = null;
    return res.ok;
  } catch (e) {
    console.warn("[email] send failed:", e);
    lastEmailError = `Resend: ${e instanceof Error ? e.message : String(e)}`;
    return false;
  }
}

// The Resend request body: the four fields every send has, plus `text` and
// `headers` only when given (exported for tests/alert-email-render.test.ts).
export function resendPayload(
  base: { from: string; to: string; subject: string; html: string },
  extras: SendEmailExtras = {},
): Record<string, unknown> {
  return {
    ...base,
    ...(extras.text ? { text: extras.text } : {}),
    ...(extras.headers && Object.keys(extras.headers).length ? { headers: extras.headers } : {}),
  };
}

// The Brevo request body: the base fields, plus `textContent` and `headers`
// only when given (exported for tests/premium-offer.test.ts).
export function brevoPayload(
  base: { sender: { name: string; email: string }; to: { email: string }[]; subject: string; htmlContent: string },
  extras: SendEmailExtras = {},
): Record<string, unknown> {
  return {
    ...base,
    ...(extras.text ? { textContent: extras.text } : {}),
    ...(extras.headers && Object.keys(extras.headers).length ? { headers: extras.headers } : {}),
    ...(extras.tags?.length ? { tags: extras.tags } : {}),
  };
}

export function isBrevoEnabled(): boolean {
  return !!process.env.BREVO_API_KEY;
}

// Splits the same "Name <email@x.com>" string EMAIL_FROM already uses for
// Resend into Brevo's separate sender.name/sender.email fields.
function parseFrom(raw: string): { name: string; email: string } {
  const m = raw.match(/^(.*)<(.+)>$/);
  if (m) return { name: m[1]!.trim().replace(/^"|"$/g, ""), email: m[2]!.trim() };
  return { name: SITE_NAME, email: raw.trim() };
}

// Sends via Brevo (app.brevo.com) instead of Resend. Used for the bulk sends
// to registered accounts (lib/user-digest.ts, lib/premium-offer.ts …) so that larger,
// recurring audience never eats into the Resend quota the rest of the app's
// transactional email (verification, password reset, price alerts, the
// opt-in newsletter) depends on. Free tier: 300 emails/day, no card required
// — app.brevo.com → SMTP & API → API Keys. The sender address must be
// verified inside Brevo separately from Resend's domain verification.
// `extras` mirrors sendEmail's: Brevo's /v3/smtp/email takes the plain-text
// part as `textContent` and extra headers (List-Unsubscribe) as `headers`.
// Callers that pass neither send exactly what they always did.
export async function sendEmailBrevo(to: string, subject: string, html: string, extras: SendEmailExtras = {}): Promise<boolean> {
  // `from` only renames the verified sender (a sister site's name on it, lib/premium-brand.ts brandFrom).
  return sendViaBrevo(process.env.BREVO_API_KEY, "BREVO_API_KEY", parseFrom(extras.from ?? process.env.EMAIL_FROM ?? `${SITE_NAME} <noreply@riftcompare.com>`), to, subject, html, extras);
}

// A second Brevo account with its own key and sender (DexCompare's alerts,
// lib/sister-alerts/send.ts). `from` is "Name <addr>"; the key's env name is
// only used in the not-set message.
export async function sendEmailBrevoAccount(key: string | undefined, keyName: string, from: string, to: string, subject: string, html: string, extras: SendEmailExtras = {}): Promise<boolean> {
  return sendViaBrevo(key, keyName, parseFrom(from), to, subject, html, extras);
}

async function sendViaBrevo(key: string | undefined, keyName: string, sender: { name: string; email: string }, to: string, subject: string, html: string, extras: SendEmailExtras): Promise<boolean> {
  if (marketingBlocked(extras)) return false;
  const listed = withListUnsubscribe(extras);
  if (!listed) {
    lastEmailError = "Marketing email refused: no List-Unsubscribe (DECISIONS.md, 2026-11-30)";
    return false;
  }
  extras = listed;
  if (!key) {
    console.warn(`[email] ${keyName} not set — "${subject}" to ${to} was NOT sent.`);
    lastEmailError = `Brevo: ${keyName} not set`;
    return false;
  }
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(brevoPayload({ sender, to: [{ email: to }], subject, htmlContent: html }, extras)),
    });
    if (!res.ok) {
      console.warn(`[email] Brevo returned ${res.status} for "${subject}".`);
      await noteProviderFailure("Brevo", res);
    } else lastEmailError = null;
    return res.ok;
  } catch (e) {
    console.warn("[email] Brevo send failed:", e);
    lastEmailError = `Brevo: ${e instanceof Error ? e.message : String(e)}`;
    return false;
  }
}

// Every email's <head>: a viewport so a phone lays the fluid table out at its
// own width instead of zooming a desktop-wide page out.
const EMAIL_HEAD = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`;

// On-brand HTML wrapper for transactional emails.
function layout(heading: string, body: string, cta: { label: string; url: string }): string {
  return `<!doctype html><html><head>${EMAIL_HEAD}</head><body style="margin:0;background:#0b0e14;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0e14;padding:32px 8px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:480px;background:#131a26;border:1px solid #233047;border-radius:16px">
      <tr><td style="padding:28px 32px 6px"><a href="${BRAND_HOME}" style="font-size:22px;font-weight:800;color:#fff;text-decoration:none">Rift<span style="color:#1ea65c">Compare</span></a></td></tr>
      <tr><td style="padding:6px 32px 4px"><h1 style="margin:0;font-size:20px;color:#fff">${heading}</h1></td></tr>
      <tr><td style="padding:8px 32px 16px;font-size:14px;line-height:1.6;color:#b8c0cc">${body}</td></tr>
      <tr><td style="padding:4px 32px 26px"><a href="${cta.url}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">${cta.label}</a></td></tr>
      <tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">RiftCompare · Riftbound card price comparison.<br/>If you didn't request this, you can safely ignore this email.</td></tr>
    </table></td></tr></table></body></html>`;
}

export async function sendVerificationEmail(to: string, token: string): Promise<boolean> {
  return sendEmail(
    to,
    "Confirm your RiftCompare email",
    layout("Confirm your email", "Thanks for signing up — confirm your email address to finish setting up your RiftCompare account.", {
      label: "Confirm email",
      url: `${SITE_URL}/verify?token=${encodeURIComponent(token)}`,
    })
  );
}

// The emailed sign-in link (2026-11-06, lib/email-sign-in.ts). `paid` is the
// version a guest Premium checkout sends the moment it is paid: their account
// already exists and this link is how they reach it, whatever their email is.
export function buildSignInLinkEmail(url: string, opts: { paid?: boolean; minutes?: number; days?: number } = {}): { subject: string; html: string; text: string } {
  const life = opts.days ? `${opts.days} days` : `${opts.minutes ?? 30} minutes`;
  if (opts.paid) {
    const body =
      "Thanks for joining RiftCompare Premium. Your payment went through and your account is ready. " +
      `Tap the button to sign in. It works once and lasts ${life}. Any time after that, go to ` +
      `${SITE_URL}/login and choose "Email me a sign-in link" with this address.`;
    return {
      subject: "Your RiftCompare Premium is ready: sign in here",
      html: layout("Your Premium is ready", body, { label: "Sign in to RiftCompare", url }),
      text: `Your RiftCompare Premium is ready.\n\n${body}\n\nSign in: ${url}\n`,
    };
  }
  const body = `Tap the button to sign in to RiftCompare. The link works once and lasts ${life}. No password needed.`;
  return {
    subject: "Your RiftCompare sign-in link",
    html: layout("Sign in to RiftCompare", body, { label: "Sign in", url }),
    text: `${body}\n\nSign in: ${url}\n\nIf you didn't ask for this, you can ignore this email.\n`,
  };
}

export async function sendSignInLinkEmail(to: string, url: string, opts: { paid?: boolean; minutes?: number; days?: number } = {}): Promise<boolean> {
  const e = buildSignInLinkEmail(url, opts);
  return sendEmail(to, e.subject, e.html, { text: e.text });
}

export async function sendPasswordResetEmail(to: string, token: string): Promise<boolean> {
  return sendEmail(
    to,
    "Reset your RiftCompare password",
    layout("Reset your password", "We received a request to reset your RiftCompare password. This link expires in 1 hour.", {
      label: "Reset password",
      url: `${SITE_URL}/reset?token=${encodeURIComponent(token)}`,
    })
  );
}

// ─── Wishlist price-drop alerts ──────────────────────────────────────────────

export interface AlertCard {
  name: string;
  setCode: string;
  collectorNumber: string;
  url: string; // absolute card-page link
}

// ── The alert item (lib/price-alerts.ts builds it, 2026-09-25 rework) ──────
// Every figure comes from the ALERT PRICE (lib/alert-price.ts): the cheapest
// in-stock Near-Mint-or-unstated copy at a real store, CardTrader or TCGplayer
// US listing, seen within 36h, never eBay. So the headline price and the
// stores named under it are the same rows, and the condition is always NM or
// unstated.

export type AlertKind = "drop" | "target" | "below_market" | "restock" | "listed" | "preorder" | "cheaper";

// One store behind an alert, cheapest first (up to 3 per item). `url` is the
// exact listing, affiliate-wrapped with loc /email-alert-<kind>.
export interface AlertStore {
  retailer: string; // retailer key
  name: string;
  url: string;
  priceCents: number; // this listing's own item price
  condition: string | null;
  // Postage for ONE card from this store to the watcher's market:
  //   "listing"  — stated on the listing itself (TCGplayer, CardTrader…)
  //   "measured" — shippingFor(): measured at the store's own checkout
  //   "estimate" — shippingFor(): unmeasured store, its market's floor ("est.")
  //   null       — nothing known: the copy says "postage extra", never "delivered"
  postageCents: number | null;
  postageBasis: "listing" | "measured" | "estimate" | null;
  postageUpTo: boolean; // measured, region unknown: the dearest regional rate
  deliveredCents: number | null; // priceCents + postageCents when postage is known
}

// Below-market context: TCGplayer US market, converted, and the gap.
export interface AlertTcgMarket {
  marketCents: number; // in the watch's currency
  marketUsdCents: number; // before conversion
  belowCents: number;
  belowPct: number; // one decimal, % of market (lib/arbitrage.ts belowTcgPct)
}

export interface PriceDropItem extends AlertCard {
  //   drop         — a material new low against the reference
  //   target       — a Plus/Premium watch at or under its own target
  //   below_market — a Plus/Premium watch ≥15% under TCGplayer market
  //   restock      — back in stock after being sold out ≥20h
  //   listed       — its first price in this market (no reference)
  //   preorder     — listed or restocked while the set is unreleased
  //   cheaper      — an eBay or TCGplayer copy well under the cheapest shop
  //                  (lib/cheaper-watch.ts): stores[0] is that copy, `cheaper` the shop it beats
  kind: AlertKind;
  alertId: string; // PriceAlert.id — what the per-card action links sign
  cardId: string;
  market: Country;
  currency: string; // ISO 4217, currencyOf(market)
  currentCents: number; // the alert price now
  // What changed is measured from: the price we last emailed while that is
  // under 30 days old ("emailed"), else the price before the current slide
  // when that is above the last price ("anchor"), else the last price seen
  // ("last"); for a restock the price before it sold out ("before_soldout");
  // null for listed/preorder.
  referenceCents: number | null;
  referenceBasis: "emailed" | "anchor" | "last" | "before_soldout" | null;
  startPriceCents: number | null; // "you started watching at"
  change: { cents: number; pct: number } | null; // referenceCents − currentCents (positive = cheaper), whole %
  condition: string | null; // the alert price's own condition (NM or unstated)
  stores: AlertStore[];
  checkedAt: Date; // when the import last saw the lead listing
  targetCents: number | null; // on a target item
  tcgMarket: AlertTcgMarket | null; // on a below_market item
  soldOutAt: Date | null; // on a restock item: when it sold out
  preorder: boolean; // the card's set has not released yet
  releasedOn: string | null; // ISO date the set ships, when preorder
  cheaper?: { venue: string; totalCents: number; postageKnown: boolean; shopName: string; shopCents: number; saveCents: number; savePct: number } | null;
  // The per-card one-tap links (lib/alert-actions.ts alertActionLinks), built
  // by the run, which knows the row's entitlement and target. Absent → the row
  // renders no action line (a hand-built item in a test, say).
  actions?: AlertActionLinks | null;
}

// ── Alert email mechanics (2026-09-25 rebuild) ───────────────────────────────
// One builder (buildPriceDropEmail) makes the subject, a hidden preheader, the
// HTML, an explicit plain-text part and the List-Unsubscribe headers; the send
// is a thin shell over it. Pure given the items, so every variant is rendered
// in tests (tests/alert-email-render.test.ts).

// Digests order and subjects lead by kind: target > restock > below-market >
// drop > listed/pre-order (lib/price-alerts.ts opens digests in this order too).
export const ALERT_KIND_PRIORITY: Record<AlertKind, number> = {
  target: 0,
  restock: 1,
  below_market: 2,
  drop: 3,
  listed: 4,
  preorder: 4,
  cheaper: 5,
};

/** Rows rendered in full; the rest of a big digest is listed one line each. */
export const ALERT_EMAIL_FULL_ROWS = 10;
/** One-line rows after the full ones; anything past this is "and N more". */
export const ALERT_EMAIL_COMPACT_ROWS = 30;

// The money a row saves against what it is measured from, for ordering.
function savingCents(i: PriceDropItem): number {
  if (i.kind === "cheaper" && i.cheaper) return i.cheaper.saveCents;
  if (i.kind === "below_market" && i.tcgMarket) return i.tcgMarket.belowCents;
  if (i.kind === "target" && i.targetCents != null) return Math.max(0, i.targetCents - i.currentCents);
  return i.change && i.change.cents > 0 ? i.change.cents : 0;
}

/**
 * The items one digest actually renders (full rows, then one-line rows), in
 * render order. lib/price-alerts.ts holds everything past this for the next
 * email, so nothing is recorded as told that the member never saw.
 */
export function renderedAlertItems(items: PriceDropItem[]): PriceDropItem[] {
  return sortAlertItems(items).slice(0, ALERT_EMAIL_FULL_ROWS + ALERT_EMAIL_COMPACT_ROWS);
}

/** Importance order: kind priority, then the biggest saving, then as given. */
export function sortAlertItems(items: PriceDropItem[]): PriceDropItem[] {
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => ALERT_KIND_PRIORITY[a.item.kind] - ALERT_KIND_PRIORITY[b.item.kind] || savingCents(b.item) - savingCents(a.item) || a.idx - b.idx)
    .map((x) => x.item);
}

// Every site link in an alert email is attributable: utm_campaign names the
// email's lead kind (price-alert-drop, price-alert-target, …).
export function alertCampaign(kind: AlertKind | "confirm"): string {
  return `price-alert-${kind.replace("_", "-")}`;
}
function utm(campaign: string): string {
  return `utm_source=email&utm_medium=email&utm_campaign=${encodeURIComponent(campaign)}`;
}
function withQuery(url: string, q: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}${q}`;
}

// A card link that lands on the WATCH'S market. Card pages are ISR and take no
// searchParams (adding one would make them dynamic), so the link goes through
// /api/market, which sets the country cookie and redirects to the same-origin
// path — the page then shows the stores and prices the email quoted.
export function marketCardLink(item: Pick<PriceDropItem, "url" | "market">, campaign: string): string {
  const path = item.url.startsWith(SITE_URL) ? item.url.slice(SITE_URL.length) || "/" : item.url;
  if (!path.startsWith("/")) return withQuery(item.url, utm(campaign));
  return `${SITE_URL}/api/market?m=${item.market}&to=${encodeURIComponent(withQuery(path, utm(campaign)))}`;
}

// The address-level links, all addressed by PriceAlert.unsubToken.
export interface AlertAddressLinks {
  manage: string; // /watching for an account, the token page for anonymous watchers
  pause: string; // the page, which pauses by default
  deleteAll: string; // the page's explicit delete
  oneClick: string; // RFC 8058 List-Unsubscribe target: POST pauses, never deletes
}
export function alertAddressLinks(unsubToken: string, anonymous: boolean, campaign: string): AlertAddressLinks {
  const t = encodeURIComponent(unsubToken);
  return {
    manage: anonymous ? `${SITE_URL}/alerts/manage?token=${t}&${utm(campaign)}` : `${SITE_URL}/watching?${utm(campaign)}`,
    pause: `${SITE_URL}/unsubscribe?token=${t}`,
    deleteAll: `${SITE_URL}/unsubscribe?token=${t}&mode=delete`,
    oneClick: `${SITE_URL}/api/alerts/unsubscribe?token=${t}&mode=pause`,
  };
}

// List-Unsubscribe (RFC 2369) + one-click (RFC 8058): Gmail and Apple Mail
// show an "Unsubscribe" button that POSTs "List-Unsubscribe=One-Click" to the
// URL. It PAUSES alert email (reversible); it never deletes a watch.
export function alertListHeaders(links: Pick<AlertAddressLinks, "oneClick">): Record<string, string> {
  return {
    "List-Unsubscribe": `<${links.oneClick}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

// "17:10 AEST 25 Sep" in the watch's market — when the lead listing was seen.
const MARKET_CLOCK: Record<Country, { tz: string; locale: string }> = {
  AU: { tz: "Australia/Sydney", locale: "en-AU" },
  US: { tz: "America/New_York", locale: "en-US" },
  UK: { tz: "Europe/London", locale: "en-GB" },
  SG: { tz: "Asia/Singapore", locale: "en-SG" },
  CA: { tz: "America/Toronto", locale: "en-CA" },
  EU: { tz: "Europe/Paris", locale: "en-GB" },
};
export function checkedLabel(d: Date, market: Country): string {
  const { tz, locale } = MARKET_CLOCK[market] ?? MARKET_CLOCK.US;
  try {
    const time = new Intl.DateTimeFormat(locale, { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" }).format(d);
    return `${time} ${shortDate(d, tz)}`;
  } catch {
    return `${d.toISOString().slice(11, 16)} UTC ${shortDate(d, "UTC")}`;
  }
}
// "25 Sep" (en-US month names: en-GB now prints "Sept").
function shortDate(d: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, day: "numeric", month: "short" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month")}`;
}
// An ISO release date ("2026-10-23") → "23 Oct".
function isoDayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : shortDate(d, "UTC");
}

// What the store line says about postage for one card. Only a figure the
// listing states or shippingFor() measured is quoted plainly; an unmeasured
// store's floor is marked "est."; nothing known says so, never "delivered".
export function postageNote(store: Pick<AlertStore, "postageCents" | "postageBasis" | "postageUpTo">, currency: string): string {
  if (store.postageCents == null || store.postageBasis == null) return "item price, postage extra";
  if (store.postageCents === 0) return "free postage";
  const money = formatMoney(store.postageCents, currency);
  if (store.postageBasis === "estimate") return `+ ${money} postage (est.)`;
  return `+ ${store.postageUpTo ? "up to " : ""}${money} postage`;
}

// "A$27.50 + A$8.95 postage ≈ A$36.45 delivered" — the delivered total only
// when postage is known, "up to" when the postage is.
export function storePriceText(store: AlertStore, currency: string): string {
  const price = formatMoney(store.priceCents, currency);
  const note = postageNote(store, currency);
  if (store.deliveredCents == null || store.postageCents == null || store.postageBasis == null) return `${price} ${note}`;
  const delivered = formatMoney(store.deliveredCents, currency);
  if (store.postageCents === 0) return `${price}, free postage = ${delivered} delivered`;
  return `${price} ${note} ≈ ${store.postageUpTo ? "up to " : ""}${delivered} delivered`;
}

// The headline under a card's name: what changed, in money and %, by kind.
// `html` and `text` say the same thing.
export function alertHeadline(item: PriceDropItem): { html: string; text: string } {
  const cur = item.currency;
  const m = (c: number) => formatMoney(c, cur);
  const now = m(item.currentCents);
  const nowHtml = `<strong style="color:#34d17e">${now}</strong>`;
  const pct = item.change && item.change.pct > 0 ? item.change.pct : null;
  const save = item.change && item.change.cents > 0 ? item.change.cents : null;
  switch (item.kind) {
    case "target": {
      const t = item.targetCents;
      const under = t != null && t > item.currentCents ? ` · ${m(t - item.currentCents)} under it` : "";
      return {
        html: t != null ? `Your target ${m(t)} · now ${nowHtml}${under}` : `At your target · now ${nowHtml}`,
        text: t != null ? `Your target ${m(t)} · now ${now}${under}` : `At your target · now ${now}`,
      };
    }
    case "restock": {
      const since = item.soldOutAt ? ` · sold out since ${shortDate(item.soldOutAt, MARKET_CLOCK[item.market]?.tz ?? "UTC")}` : "";
      const was = item.referenceCents != null ? ` · ${m(item.referenceCents)} before it sold out` : "";
      return { html: `Back in stock at ${nowHtml}${since}${was}`, text: `Back in stock at ${now}${since}${was}` };
    }
    case "below_market": {
      const tm = item.tcgMarket;
      if (!tm) return { html: `${nowHtml} · below TCGplayer market`, text: `${now} · below TCGplayer market` };
      const converted = cur === "USD" ? "" : ` (${formatMoney(tm.marketUsdCents, "USD")} converted)`;
      const tail = ` vs TCGplayer market ≈ ${m(tm.marketCents)}${converted} · ${Math.round(tm.belowPct)}% under, save ${m(tm.belowCents)}`;
      return { html: `${nowHtml}${tail}`, text: `${now}${tail}` };
    }
    case "preorder": {
      const ships = item.releasedOn ? ` · ships ~${isoDayLabel(item.releasedOn)}` : "";
      return { html: `Open for pre-order at ${nowHtml}${ships}`, text: `Open for pre-order at ${now}${ships}` };
    }
    case "cheaper": {
      const c = item.cheaper;
      if (!c) return { html: `Now ${nowHtml}`, text: `Now ${now}` };
      const total = m(c.totalCents);
      const post = c.postageKnown ? "with postage" : "plus postage";
      const tail = ` on ${c.venue}, ${post} · cheapest shop ${m(c.shopCents)} at ${c.shopName} · save ${m(c.saveCents)} (${c.savePct}%) · Ad`;
      return { html: `<strong style="color:#34d17e">${total}</strong>${escapeHtml(tail)}`, text: `${total}${tail}` };
    }
    case "listed":
      return { html: `Now in stock · from ${nowHtml}`, text: `Now in stock · from ${now}` };
    case "drop": {
      if (item.referenceCents == null) return { html: `Now ${nowHtml}`, text: `Now ${now}` };
      const from = m(item.referenceCents);
      const gain = save != null ? ` · save ${m(save)}${pct != null ? ` (−${pct}%)` : ""}` : "";
      const basis =
        item.referenceBasis === "emailed"
          ? "the price we last emailed you"
          : item.referenceBasis === "anchor"
            ? "where it stood before this slide"
            : "the last price we saw";
      return {
        html: `<span style="color:#6b7585;text-decoration:line-through">${from}</span> → ${nowHtml}${gain}<div style="font-size:12px;color:#6b7585;margin-top:2px">Down from ${basis}</div>`,
        text: `${from} → ${now}${gain} (down from ${basis})`,
      };
    }
  }
}

// "You started watching at A$35.00 · Near Mint". The alert price is Near Mint
// (or a store that doesn't state condition) by construction, so it is always
// said which.
export function watchingSinceText(item: PriceDropItem): string {
  const start = item.startPriceCents != null ? `You started watching at ${formatMoney(item.startPriceCents, item.currency)}` : "No price when you started watching";
  const condition = item.condition ?? "Condition not stated by the store";
  return `${start} · ${condition}`;
}

function actionItems(item: PriceDropItem): { label: string; url: string }[] {
  const a = item.actions;
  if (!a) return [];
  const cur = item.currency;
  const out = [
    { label: "Stop watching", url: a.stop },
    { label: "Snooze 30 days", url: a.snooze },
  ];
  if (a.targetDown) {
    const x = formatMoney(a.targetDown.cents, cur);
    out.push({ label: a.hasTarget ? `Lower target to ${x}` : `Target 10% under this price (${x})`, url: a.targetDown.url });
  }
  if (a.upsell) out.push({ label: `Set a target price with ${ENTRY_TIER_NAME}`, url: a.upsell });
  return out;
}

// One store, with its Buy button. Inline-blocks, so the button drops under the
// line on a narrow screen instead of pushing the email wider.
function storeBlock(store: AlertStore, currency: string, ourPage: string): string {
  return `
      <div style="margin-top:6px;padding:8px 10px;background:#0f1622;border:1px solid #233047;border-radius:10px">
        <div style="display:inline-block;vertical-align:middle;max-width:100%;margin:2px 8px 2px 0;font-size:13px;line-height:1.5;color:#b8c0cc"><strong style="color:#fff">${escapeHtml(store.name)}</strong> · ${escapeHtml(storePriceText(store, currency))}</div>
        <a href="${escapeHtml(emailBuyUrl(store.url, ourPage))}" style="display:inline-block;vertical-align:middle;margin:2px 0;background:#1ea65c;color:#0b0e14;font-size:13px;font-weight:700;text-decoration:none;padding:6px 14px;border-radius:8px">Buy</a>
      </div>`;
}

/** One card row of the alert table (HTML). */
export function dropRow(item: PriceDropItem, campaign: string = alertCampaign(item.kind)): string {
  const cur = item.currency;
  const head = alertHeadline(item);
  const stores = item.stores.slice(0, 3).map((s) => storeBlock(s, cur, marketCardLink(item, campaign))).join("");
  const actions = actionItems(item)
    .map((x) => `<a href="${escapeHtml(x.url)}" style="color:#9aa4b2;text-decoration:underline">${escapeHtml(x.label)}</a>`)
    .join(" &nbsp;·&nbsp; ");
  return `<tr><td style="padding:14px 0;border-bottom:1px solid #233047">
    <a href="${escapeHtml(marketCardLink(item, campaign))}" style="color:#fff;font-weight:700;text-decoration:none;font-size:15px">${escapeHtml(item.name)}</a>
    <div style="font-size:12px;color:#6b7585;margin-top:2px">${escapeHtml(item.setCode)} · ${escapeHtml(item.collectorNumber)} · <span style="border:1px solid #233047;border-radius:6px;padding:0 5px">${item.market}</span></div>
    <div style="margin-top:6px;font-size:14px;line-height:1.5;color:#b8c0cc">${head.html}</div>
    <div style="margin-top:4px;font-size:12px;color:#6b7585">${escapeHtml(watchingSinceText(item))}</div>${stores}
    <div style="margin-top:6px;font-size:12px;color:#6b7585">Checked ${checkedLabel(item.checkedAt, item.market)}. Prices move, so confirm at the store.</div>
    ${actions ? `<div style="margin-top:6px;font-size:12px;line-height:1.8;color:#6b7585">${actions}</div>` : ""}
  </td></tr>`;
}

// A one-line row for the tail of a big digest.
function compactRow(item: PriceDropItem, campaign: string): string {
  return `<tr><td style="padding:6px 0;border-bottom:1px solid #1b2433;font-size:13px;line-height:1.5;color:#b8c0cc">
    <a href="${escapeHtml(marketCardLink(item, campaign))}" style="color:#fff;font-weight:700;text-decoration:none">${escapeHtml(item.name)}</a> · ${escapeHtml(alertHeadline(item).text)}
  </td></tr>`;
}

/** One card, as plain text. */
export function alertRowText(item: PriceDropItem, campaign: string = alertCampaign(item.kind)): string {
  const lines = [
    `${item.name} (${item.setCode} · ${item.collectorNumber} · ${item.market})`,
    `  ${alertHeadline(item).text}`,
    `  ${watchingSinceText(item)}`,
  ];
  for (const s of item.stores.slice(0, 3)) lines.push(`  - ${s.name}: ${storePriceText(s, item.currency)}`, `    Buy: ${emailBuyUrl(s.url, marketCardLink(item, campaign))}`);
  lines.push(`  Checked ${checkedLabel(item.checkedAt, item.market)}. Prices move, so confirm at the store.`);
  lines.push(`  Compare every store: ${marketCardLink(item, campaign)}`);
  for (const a of actionItems(item)) lines.push(`  ${a.label}: ${a.url}`);
  return lines.join("\n");
}

// The price an alert quotes: the lead listing's own price (the alert price is
// that listing's price by construction).
function alertPrice(item: PriceDropItem): string {
  return formatMoney(item.stores[0]?.priceCents ?? item.currentCents, item.currency);
}

// Subject, heading, intro and hidden preheader for a digest, led by the most
// important item (sortAlertItems). The subject names the card and the saving:
// "Jinx, Loose Cannon: A$18.40 at Cherry, 12% off". Pure; unit-tested.
export function priceDropCopy(items: PriceDropItem[]): { heading: string; intro: string; subject: string; preheader: string } {
  const sorted = sortAlertItems(items);
  const count = sorted.length;
  const lead = sorted[0]!;
  const more = count > 1 ? ` (+${count - 1} more)` : "";
  const at = lead.stores[0] ? ` at ${lead.stores[0].name}` : "";
  const price = alertPrice(lead);
  const m = (c: number) => formatMoney(c, lead.currency);
  let subject: string;
  let single: string;
  switch (lead.kind) {
    case "target":
      subject = `${lead.name} hit your ${lead.targetCents != null ? `${m(lead.targetCents)} ` : ""}target: ${price}${at}`;
      single = "Your target price is met";
      break;
    case "restock":
      subject = `${lead.name} is back in stock: ${price}${at}`;
      single = "Back in stock";
      break;
    case "below_market":
      subject = `${lead.name}: ${price}${at}, ${lead.tcgMarket ? `${Math.round(lead.tcgMarket.belowPct)}% under` : "below"} TCGplayer market`;
      single = "Below TCGplayer market";
      break;
    case "drop":
      subject = `${lead.name}: ${price}${at}${lead.change && lead.change.pct > 0 ? `, ${lead.change.pct}% off` : ""}`;
      single = "A card you're watching got cheaper";
      break;
    case "cheaper":
      subject = `${lead.name}: ${lead.cheaper ? `${lead.cheaper.savePct}% cheaper on ${lead.cheaper.venue}` : "a cheaper copy"}`;
      single = `We found a card you're watching for less`;
      break;
    case "preorder":
      subject = `${lead.name} is open for pre-order from ${price}${at}`;
      single = "Open for pre-order";
      break;
    case "listed":
      subject = `${lead.name} is now in stock from ${price}${at}`;
      single = "Now in stock";
      break;
  }
  const saving = savingCents(lead);
  const preheader = `${saving > 0 ? `Save ${m(saving)} · ` : ""}checked ${checkedLabel(lead.checkedAt, lead.market)}`;
  return {
    heading: count === 1 ? single : `Price news on ${count} cards you're watching`,
    intro: count === 1 ? "" : "Biggest news first.",
    subject: `${subject}${more}`,
    preheader,
  };
}

// The hub Discord's own invite for email (lands in #welcome; owner, 2026-11-20), a separate code from the site's
// so the server's Invites list shows how many members the alert emails bring.
const DISCORD_EMAIL_INVITE = "https://discord.gg/cdJEpmuTW2";

// The giveaway, one line in every alert email's footer while it is open (owner, 2026-11-22: "we need more people to sign
// up to our giveaway"; lib/giveaway-prompt.ts). Gone by itself once it closes.
// TCGplayer's Cyber Weekend sale (owner, 2026-11-27: "capture this opportunity with TCG Player"): one labelled line in the alert
// footer while the sale is on (9AM New York 27 Nov to 11PM 30 Nov, lib/tcgplayer-cyber.ts). Inside emails people asked for.
export function tcgplayerSaleFooterLine(now: Date = new Date()): { html: string; text: string } | null {
  if (cyberBannerState(now.getTime()) !== "on") return null;
  const url = impactUrl("https://www.tcgplayer.com/", "email-rift-cyber");
  const { head, line } = cyberBannerText("on");
  return {
    html: `Ad · <a href="${escapeHtml(url)}" rel="sponsored" style="color:#9aa4b2;text-decoration:underline">${escapeHtml(head)}</a>: ${escapeHtml(line)}<br/>`,
    text: `Ad: ${head}, ${line} ${url}`,
  };
}

function giveawayLine(now: Date = new Date()): { html: string; text: string } | null {
  const g = currentGiveaway(now);
  if (giveawayState(g, now) !== "open") return null;
  const closes = sydneyDate(g.closesAt).replace(/ 20\d\d$/, "");
  const url = `${SITE_URL}/giveaway?utm_source=email&utm_medium=email&utm_campaign=giveaway-footer`;
  return {
    html: `Free giveaway: <a href="${escapeHtml(url)}" style="color:#9aa4b2;text-decoration:underline">${escapeHtml(g.title)}</a> (worldwide, closes ${escapeHtml(closes)}).<br/>`,
    text: `Free giveaway, ${g.title} (worldwide, closes ${closes}): ${url}`,
  };
}

// The brand, named and linked in every RiftCompare email (Rift Google plan item 4, 2026-11-24: brand searches halved when
// Reddit stopped, so every owned channel carries the name and a link). RiftCompare's own mail only: never a sister's
// (owner, 2026-11-19, lib/sister-alerts/email.ts senderOf).
const BRAND_HOME = `${SITE_URL}/`; // plain: the shell also wraps transactional mail, which carries no campaign tags
const BRAND_FOOTER_URL = `${SITE_URL}/?utm_source=email&utm_medium=email&utm_campaign=brand-footer`;
const LEGACY_UNTIL = Date.UTC(2026, 11, 14); // through launch day, 13 Dec (UTC)

/** One footer line pointing alert readers at Legacy pre-order prices, until the set launches. */
export function legacyLine(now: Date = new Date()): { html: string; text: string } | null {
  if (now.getTime() >= LEGACY_UNTIL) return null;
  const url = `${SITE_URL}/legacy-preorders?utm_source=email&utm_medium=email&utm_campaign=legacy-footer`;
  return {
    html: `Legacy is coming: <a href="${escapeHtml(url)}" style="color:#9aa4b2;text-decoration:underline">compare Legacy pre-order prices on RiftCompare</a>.<br/>`,
    text: `Legacy is coming, compare pre-order prices on RiftCompare: ${url}`,
  };
}

/** "RiftCompare (riftcompare.com) · Riftbound card price comparison.", the name linked home. */
export function brandSignOff(): string {
  return `<a href="${escapeHtml(BRAND_FOOTER_URL)}" style="color:#9aa4b2;text-decoration:underline">RiftCompare (riftcompare.com)</a> · Riftbound card price comparison.`;
}

// Footer for every alert email: why it came, how often, and the two separate
// choices — pause (keeps the watchlist) and delete.
function alertFooter(links: Pick<AlertAddressLinks, "pause" | "deleteAll">): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;line-height:1.6;color:#6b7585">
    You're getting this because you asked RiftCompare to watch these cards for price changes. Free alerts come at most once a week;
    Target, below-market and restock alerts on a paid plan can arrive after each price update.<br/>
    <a href="${escapeHtml(links.pause)}" style="color:#9aa4b2;text-decoration:underline">Pause alert emails (your watchlist is kept)</a>
    &nbsp;·&nbsp; <a href="${escapeHtml(links.deleteAll)}" style="color:#9aa4b2;text-decoration:underline">Delete all my watches</a><br/>
    Want restocks sooner? <a href="${escapeHtml(DISCORD_EMAIL_INVITE)}" style="color:#9aa4b2;text-decoration:underline">Our Discord posts sealed restocks and price drops twice a day</a>.<br/>
    ${tcgplayerSaleFooterLine()?.html ?? ""}
    ${giveawayLine()?.html ?? ""}
    ${legacyLine()?.html ?? ""}
    ${brandSignOff()}
  </td></tr>`;
}
function alertFooterText(links: Pick<AlertAddressLinks, "pause" | "deleteAll">): string {
  return [
    "You're getting this because you asked RiftCompare to watch these cards for price changes. Free alerts come at most once a week; Target, below-market and restock alerts on a paid plan can arrive after each price update.",
    `Pause alert emails (your watchlist is kept): ${links.pause}`,
    `Delete all my watches: ${links.deleteAll}`,
    `Restocks sooner, free on our Discord: ${DISCORD_EMAIL_INVITE}`,
    ...(tcgplayerSaleFooterLine() ? [tcgplayerSaleFooterLine()!.text] : []),
    ...(giveawayLine() ? [giveawayLine()!.text] : []),
    ...(legacyLine() ? [legacyLine()!.text] : []),
    `RiftCompare, Riftbound card price comparison: ${BRAND_FOOTER_URL}`,
    MAILING_ADDRESS,
  ].join("\n");
}

const button = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">${label}</a>`;
/** The green button, for the watch emails in lib/watch-emails.ts. */
export const emailButton = button;

export interface BuiltEmail {
  subject: string;
  heading: string;
  preheader: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

// The one Premium offer in a FREE price-drop email (owner's Premium prompt, 2 Dec 2026, item 1): the alert just fired, which is the
// moment the limit is felt. States only what Premium really does for alerts and the real trial terms; a paid digest (target or
// below-market rows) never carries it.
function premiumAfterAlertCopy(): string {
  const trial = PREMIUM_TRIAL_DAYS > 0 && PREMIUM_TRIAL_FEE_CENTS === 0 ? ` ${PREMIUM_TRIAL_DAYS}-day free trial, card required.` : "";
  return `Premium checks your alerts after every price update and emails them straight away, with as many target prices as you like (${PREMIUM_PRICE_AMOUNT} a month).${trial}`;
}
function premiumAfterAlertUrl(campaign: string): string {
  return `${SITE_URL}/premium?from=alert-fired&${utm(campaign)}`;
}
function premiumAfterAlertBlock(campaign: string): string {
  return `<tr><td style="padding:0 32px 18px;font-size:13px;line-height:1.6;color:#b8c0cc">${escapeHtml(premiumAfterAlertCopy())} <a href="${escapeHtml(premiumAfterAlertUrl(campaign))}" style="color:#34d17e;font-weight:700;text-decoration:none">See Premium →</a></td></tr>`;
}
function premiumAfterAlertText(campaign: string): string {
  return `${premiumAfterAlertCopy()} See Premium: ${premiumAfterAlertUrl(campaign)}`;
}

// The digest itself. `anonymous` = this address has no linked account
// (PriceAlert.userId null on every row): the manage link is the token page,
// and only these recipients get the account CTA.
export function buildPriceDropEmail(items: PriceDropItem[], unsubToken: string, anonymous = false): BuiltEmail {
  const sorted = sortAlertItems(items);
  const { heading, intro, subject, preheader } = priceDropCopy(sorted);
  const campaign = alertCampaign(sorted[0]!.kind);
  const links = alertAddressLinks(unsubToken, anonymous, campaign);
  const full = sorted.slice(0, ALERT_EMAIL_FULL_ROWS);
  const compact = sorted.slice(ALERT_EMAIL_FULL_ROWS, ALERT_EMAIL_FULL_ROWS + ALERT_EMAIL_COMPACT_ROWS);
  const hidden = sorted.length - full.length - compact.length;
  // A paid digest also links Deal Finder filtered to the member's own watchlist.
  const paid = sorted.some((i) => i.kind === "target" || i.kind === "below_market");
  const dealFinder = `${SITE_URL}/tools/deal-finder?mine=watch&${utm(campaign)}`;
  // The feedback ask (owner, 2026-11-18: "we need more feedback"): the /feedback form, one line, no reply address needed.
  const feedbackHref = `${SITE_URL}/feedback?${utm(campaign)}`;
  // Items past the rows above are NOT recorded as emailed (lib/price-alerts.ts
  // holds them), so they arrive in the next alert email.
  const moreLine = hidden > 0 ? `${hidden} more card${hidden === 1 ? "" : "s"} with news will come in your next alert email` : "";
  const inner = `
    ${intro ? `<tr><td style="padding:8px 32px 0;font-size:14px;line-height:1.6;color:#b8c0cc">${intro}</td></tr>` : ""}
    <tr><td style="padding:4px 32px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%">${full.map((i) => dropRow(i, campaign)).join("")}${compact.map((i) => compactRow(i, campaign)).join("")}</table>
    ${moreLine ? `<div style="margin-top:8px;font-size:13px"><a href="${escapeHtml(links.manage)}" style="color:#34d17e;font-weight:700;text-decoration:none">${moreLine} →</a></div>` : ""}</td></tr>
    <tr><td style="padding:4px 32px 20px">${button(links.manage, "Manage your watchlist")}
    ${paid ? `<div style="margin-top:10px;font-size:13px"><a href="${escapeHtml(dealFinder)}" style="color:#34d17e;font-weight:700;text-decoration:none">Your watched cards in Deal Finder →</a></div>` : ""}
    <div style="margin-top:12px;font-size:13px;color:#b8c0cc">What would make RiftCompare better? <a href="${escapeHtml(feedbackHref)}" style="color:#34d17e;font-weight:700;text-decoration:none">Tell us in a sentence →</a></div></td></tr>
    ${paid ? "" : premiumAfterAlertBlock(campaign)}
    ${anonymous ? accountCtaBlock("price-drop", "Manage your price watches with a free account — your existing alerts come with you automatically.") : ""}`;
  const text = [
    heading,
    intro,
    "",
    ...full.map((i) => alertRowText(i, campaign)).flatMap((t) => [t, ""]),
    ...compact.map((i) => `${i.name}: ${alertHeadline(i).text}`),
    ...(moreLine ? [`${moreLine}: ${links.manage}`] : []),
    `Manage your watchlist: ${links.manage}`,
    ...(paid ? [`Your watched cards in Deal Finder: ${dealFinder}`] : []),
    ...(paid ? [] : [premiumAfterAlertText(campaign)]),
    `What would make RiftCompare better? Tell us in a sentence: ${feedbackHref}`,
    "",
    alertFooterText(links),
  ]
    .filter((l, idx, arr) => !(l === "" && arr[idx - 1] === ""))
    .join("\n");
  return {
    subject,
    heading,
    preheader,
    html: emailShell(heading, inner, alertFooter(links), preheader),
    text,
    headers: alertListHeaders(links),
  };
}

// One digest per address (lib/price-alerts.ts). The row's unsubToken addresses
// every address-level link; the per-card links ride on each item.
export async function sendPriceDropEmail(to: string, items: PriceDropItem[], unsubToken: string, anonymous = false): Promise<boolean> {
  const email = buildPriceDropEmail(items, unsubToken, anonymous);
  return sendEmail(to, email.subject, email.html, { text: email.text, headers: email.headers });
}

// ── The watch confirmation ───────────────────────────────────────────────────
// Sent once, to a NEW address, when it subscribes via the wishlist pop-up
// (/api/alerts/subscribe). Says what is being watched — each card, its market
// and today's alert price (the same cheapest-Near-Mint-at-a-store figure the
// alerts use) — how often we will email, and where to manage or pause it.
export interface AlertConfirmationCard {
  name: string;
  setCode: string;
  collectorNumber: string;
  url: string; // absolute card-page link
  market: Country;
  priceCents: number | null; // today's alert price; null = not in stock at a store
  storeName: string | null;
  // That copy's condition as the store states it: Near Mint, or null when
  // the store states none (the alert price admits both; review, 2026-09-25).
  condition?: string | null;
}

/** Cards listed by name in the confirmation; the rest are counted. */
export const CONFIRMATION_CARD_ROWS = 10;

export function buildAlertConfirmationEmail(cards: AlertConfirmationCard[], total: number, unsubToken: string, anonymous = false): BuiltEmail {
  const campaign = alertCampaign("confirm");
  const links = alertAddressLinks(unsubToken, anonymous, campaign);
  const shown = cards.slice(0, CONFIRMATION_CARD_ROWS);
  const rest = Math.max(0, total - shown.length);
  // The alert price admits Near Mint AND unstated-condition copies, so the
  // condition is printed as the store states it, never assumed.
  const priceText = (c: AlertConfirmationCard) =>
    c.priceCents != null
      ? `cheapest now ${formatMoney(c.priceCents, currencyOf(c.market))}${c.storeName ? ` at ${c.storeName}` : ""} · ${c.condition ?? "Condition not stated by the store"}`
      : "not in stock at a store yet: we'll email you when it is";
  // The minimum drop in the watched market's own minor unit (50 cents, 50
  // pence…); a mix of markets gets the neutral wording.
  const markets = [...new Set(shown.map((c) => c.market))];
  const minDrop =
    markets.length === 1 ? formatMoney(DROP_MIN_CENTS, currencyOf(markets[0]!)) : `${DROP_MIN_CENTS} cents or pence, in your market's currency`;
  const rows = shown
    .map(
      (c) => `<tr><td style="padding:8px 0;border-bottom:1px solid #233047;font-size:13px;line-height:1.5;color:#b8c0cc">
      <a href="${escapeHtml(marketCardLink(c, campaign))}" style="color:#fff;font-weight:700;text-decoration:none">${escapeHtml(c.name)}</a>
      <span style="color:#6b7585">· ${escapeHtml(c.setCode)} · ${escapeHtml(c.collectorNumber)} · ${c.market}</span><br/>${escapeHtml(priceText(c))}
    </td></tr>`,
    )
    .join("");
  const cadence =
    `At most one email a week for free alerts: when a card falls at least ${DROP_MIN_PCT}% (and at least ${minDrop}) to a new low, when it's first listed or opens for pre-order, and when it's back in stock. Each email names the stores and their postage. Target, below-market and restock alerts on a paid plan can arrive after each price update.`;
  const count = total === 1 ? "this card" : `these ${total} cards`;
  const inner = `
    <tr><td style="padding:8px 32px 8px;font-size:14px;line-height:1.6;color:#b8c0cc">You're all set. We're watching ${count}:</td></tr>
    <tr><td style="padding:0 32px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%">${rows}</table>
    ${rest > 0 ? `<div style="margin-top:6px;font-size:13px;color:#b8c0cc">and ${rest} more.</div>` : ""}</td></tr>
    <tr><td style="padding:8px 32px 16px;font-size:14px;line-height:1.6;color:#b8c0cc">${cadence}</td></tr>
    <tr><td style="padding:4px 32px 24px">${button(links.manage, "Manage these alerts")}</td></tr>
    ${anonymous ? accountCtaBlock("alert-confirm", "Manage your price watches with a free account — your existing alerts come with you automatically.") : ""}`;
  const heading = "Price alerts are on";
  const text = [
    heading,
    "",
    `You're all set. We're watching ${count}:`,
    ...shown.map((c) => `- ${c.name} (${c.setCode} · ${c.collectorNumber} · ${c.market}): ${priceText(c)}`),
    ...(rest > 0 ? [`and ${rest} more.`] : []),
    "",
    cadence,
    "",
    `Manage these alerts: ${links.manage}`,
    "",
    alertFooterText(links),
  ].join("\n");
  const subject = total === 1 ? `You're watching ${cards[0]?.name ?? "a card"} on RiftCompare` : `You're watching ${total} cards on RiftCompare`;
  return { subject, heading, preheader: "At most one email a week, and only when there's news.", html: emailShell(heading, inner, alertFooter(links), "At most one email a week, and only when there's news."), text, headers: alertListHeaders(links) };
}

export async function sendAlertConfirmationEmail(to: string, cards: AlertConfirmationCard[], total: number, unsubToken: string, anonymous = false): Promise<boolean> {
  const email = buildAlertConfirmationEmail(cards, total, unsubToken, anonymous);
  return sendEmail(to, email.subject, email.html, { text: email.text, headers: email.headers });
}

// One-row "create a free account" block for MARKETING-ADJACENT emails going to
// people we know DON'T have an account (anonymous price-alert watchers, the
// newsletter list). These lists get value from us indefinitely and, until this
// existed, were never once asked to register — the softest possible audience,
// asked nowhere. Deliberately NOT added to user-digest or transactional sends:
// those recipients are registered already, and an account CTA there is noise.
//
// The link lands on /login?src=email…, which AuthForm converts into
// markSignupSource("email") — so email-attributed signups show up in
// User.signupSource and the admin breakdown, closing the loop.
export function accountCtaBlock(campaign: string, line?: string): string {
  const copy =
    line ??
    "Price alerts, a live portfolio and a watchlist you can manage in one place — free.";
  const url = `${SITE_URL}/login?src=email&utm_source=email&utm_medium=email&utm_campaign=${encodeURIComponent(campaign)}`;
  return `<tr><td style="padding:4px 32px 20px">
    <div style="border:1px solid #233047;border-radius:12px;padding:14px 16px">
      <div style="font-size:13px;line-height:1.5;color:#b8c0cc">${copy}</div>
      <a href="${url}" style="display:inline-block;margin-top:10px;border:1px solid #1ea65c;color:#34d17e;font-size:13px;font-weight:700;text-decoration:none;padding:8px 16px;border-radius:8px">Create your free account</a>
    </div>
  </td></tr>`;
}

// FLUID, NOT 520px (2026-09-25). The card table was a fixed width="520", so at
// a 390px phone every email scrolled sideways or was zoomed out to unreadable
// text. It is now width 100% capped at max-width 520px, with a viewport meta;
// the outer cell keeps an 8px gutter. `preheader` is the hidden inbox-preview
// line (alert emails: "Save A$3.75 · checked 17:10 AEST 25 Sep").
export function emailShell(heading: string, inner: string, footer: string, preheader?: string, brand?: MailBrand): string {
  const pre = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px">${escapeHtml(preheader)}</div>`
    : "";
  return `<!doctype html><html><head>${EMAIL_HEAD}</head><body style="margin:0;background:#0b0e14;font-family:Arial,Helvetica,sans-serif">${pre}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0e14;padding:32px 8px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px;background:#131a26;border:1px solid #233047;border-radius:16px">
      <tr><td style="padding:28px 32px 6px">${
        brand?.sister
          ? `<a href="${escapeHtml(brand.url)}" style="font-size:22px;font-weight:800;color:${escapeHtml(brand.color ?? "#fff")};text-decoration:none">${escapeHtml(brand.name)}</a>`
          : `<a href="${BRAND_HOME}" style="font-size:22px;font-weight:800;color:#fff;text-decoration:none">Rift<span style="color:#1ea65c">Compare</span></a>`
      }</td></tr>
      <tr><td style="padding:6px 32px 4px"><h1 style="margin:0;font-size:20px;color:#fff">${heading}</h1></td></tr>
      ${inner}
      ${footer}
      ${mailingAddressRow("#6b7585")}
    </table></td></tr></table></body></html>`;
}

// ─── Weekly newsletter digest ────────────────────────────────────────────────

// Newsletter footer: the audience opted in via the footer signup, so the copy
// reflects that consent (distinct from the wishlist-alert footer above).
function newsletterFooter(unsubUrl: string): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">
    You're getting this because you signed up for the weekly ${SITE_NAME} Index summary.<br/>
    <a href="${unsubUrl}" style="color:#9aa4b2;text-decoration:underline">Unsubscribe</a> · ${brandSignOff()}
  </td></tr>`;
}

// Footer for PRODUCT ANNOUNCEMENTS sent to registered accounts. A separate footer
// from newsletterFooter because that one states "you signed up for the weekly Index
// summary" — which is simply untrue for someone who made an account and never
// subscribed to anything. Saying so on a commercial email is both inaccurate and
// the fastest way to get marked as spam, so this one states the real reason and
// points at the announcement-specific opt-out (which does NOT touch their account
// emails, price alerts or the weekly digest — see app/announcements/unsubscribe).
function announcementFooter(unsubUrl: string): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">
    You're getting this because you have a ${SITE_NAME} account. This is a one-off product announcement, not a subscription.<br/>
    <a href="${unsubUrl}" style="color:#9aa4b2;text-decoration:underline">Don't email me announcements</a> · Sent by RiftCompare (riftcompare.com), Riftbound card price comparison · <a href="${SITE_URL}/contact" style="color:#9aa4b2;text-decoration:underline">Contact us</a>.
  </td></tr>`;
}

// The weekly digest itself; `inner` is built by lib/newsletter.ts so the content
// (movers tables, Index summary) lives next to the data that produces it.
export async function sendNewsletterDigestEmail(to: string, subject: string, heading: string, inner: string, unsubUrl: string): Promise<boolean> {
  // The newsletter list (NewsletterSubscriber) is captured without an account,
  // so the weekly digest carries the generic account CTA. Some subscribers may
  // also hold accounts — acceptable noise for one soft block, unlike the alert
  // emails where the caller knows userId and gates it precisely.
  return sendEmail(to, subject, emailShell(heading, inner + accountCtaBlock("newsletter"), newsletterFooter(unsubUrl)), { marketing: true, unsubUrl });
}

// One-off release-day blast for a new set (e.g. Vendetta, 31 Jul 2026). Sent to the
// countdown/newsletter list from scripts/send-release-day.ts on release day — the
// moment of peak buy-intent the countdown page promises. `setName`/`setSlug` keep it
// reusable for future sets.
//
// EVERY NUMBER IS PASSED IN, NOT HARDCODED. The previous version of this template
// asserted "60+ stores in AU, US and the UK" in static copy. That silently went
// stale: the comparison now covers FIVE markets (Singapore and Canada were added
// after it was written) and well over a hundred stores, so the email was
// understating coverage and omitting markets entirely to real subscribers.
// Counts now come from live queries at send time (see the script), and any stat the
// caller can't resolve is simply omitted rather than guessed — same rule the site
// itself follows for prices.
export interface ReleaseDayStats {
  cardCount: number | null; // cards tracked for this set
  pricedCount: number | null; // how many of those have a live price
  storeCount: number | null; // retailers in the comparison
  marketCount: number | null; // markets covered
  sealedAvailable: boolean; // whether sealed products for this set are live
}

export async function sendReleaseDayEmail(
  to: string,
  setName: string,
  setSlug: string,
  unsubUrl: string,
  stats: ReleaseDayStats,
  // Which footer to use. "subscriber" = they opted into the newsletter, so the
  // newsletter footer/unsub is correct. "account" = a registered user receiving a
  // one-off announcement; claiming they subscribed would be false.
  recipient: "subscriber" | "account" = "subscriber"
): Promise<boolean> {
  const utmq = "utm_source=newsletter&utm_medium=email&utm_campaign=release-day";
  const setUrl = `${SITE_URL}/sets/${setSlug}?${utmq}`;
  const sealedUrl = `${SITE_URL}/sealed?q=${encodeURIComponent(setName.toLowerCase())}&${utmq}`;
  const browseUrl = `${SITE_URL}/browse?${utmq}`;
  const deckUrl = `${SITE_URL}/deck?${utmq}`;

  // Stat tiles. Table-based (not flex/grid) because Outlook ignores modern CSS —
  // this is the one layout that renders identically in Gmail, Apple Mail and
  // Outlook. Only tiles with a REAL number are emitted, so a failed stat query
  // shrinks the row rather than printing "—" or a guess.
  const tiles: { value: string; label: string }[] = [];
  if (stats.cardCount != null && stats.cardCount > 0)
    // "printings", not "cards": the live count includes alt-arts, Signatures,
    // Overnumbers and promos, so it is legitimately HIGHER than the set's headline
    // card count (e.g. Vendetta: 235 printings vs a 166-card set). Labelling it "cards"
    // would misstate the set's size to anyone who knows the number.
    tiles.push({ value: stats.cardCount.toLocaleString(), label: "printings live" });
  if (stats.storeCount != null && stats.storeCount > 0)
    tiles.push({ value: String(stats.storeCount), label: "stores compared" });
  if (stats.marketCount != null && stats.marketCount > 0)
    tiles.push({ value: String(stats.marketCount), label: "markets" });

  const tileRow = tiles.length
    ? `<tr><td style="padding:4px 32px 20px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        ${tiles
          .map(
            (t, i) => `<td width="${Math.floor(100 / tiles.length)}%" align="center" style="background:#0f1622;border:1px solid #233047;border-radius:12px;padding:14px 6px;${i < tiles.length - 1 ? "border-right-width:1px" : ""}">
              <div style="font-size:24px;font-weight:800;color:#34d17e;line-height:1.1">${t.value}</div>
              <div style="font-size:11px;color:#8b95a5;text-transform:uppercase;letter-spacing:.5px;margin-top:4px">${t.label}</div>
            </td>${i < tiles.length - 1 ? '<td width="8"></td>' : ""}`
          )
          .join("")}
        </tr></table></td></tr>`
    : "";

  const pricedLine =
    stats.pricedCount != null && stats.pricedCount > 0
      ? ` <strong style="color:#e6ebf2">${stats.pricedCount.toLocaleString()}</strong> already have a live price.`
      : "";

  // One reusable "feature card" block — a bordered panel with an accent bar, so the
  // three value props read as distinct sections instead of a wall of paragraphs.
  const card = (accent: string, title: string, body: string, link: { href: string; label: string } | null) => `
    <tr><td style="padding:0 32px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0f1622;border:1px solid #233047;border-radius:12px">
        <tr>
          <td width="4" style="background:${accent};border-radius:12px 0 0 12px"></td>
          <td style="padding:14px 16px">
            <div style="font-size:15px;font-weight:700;color:#fff;margin-bottom:4px">${title}</div>
            <div style="font-size:13px;line-height:1.6;color:#b8c0cc">${body}</div>
            ${link ? `<div style="margin-top:8px"><a href="${link.href}" style="color:${accent};font-weight:700;font-size:13px;text-decoration:none">${link.label} →</a></div>` : ""}
          </td>
        </tr>
      </table>
    </td></tr>`;

  const sealedCard = stats.sealedAvailable
    ? card(
        "#f2c94c",
        "Sealed is priced too",
        // Deliberately names no SKU. This read "Booster boxes, packs and Proving
        // Grounds kits", which was true of the set it was written for and is not
        // true of the next one — Radiance leads with a Vault and Showdown Decks,
        // and Proving Grounds is a 2025 product. Nothing else in this template
        // hardcodes a fact about a specific set; this was the exception.
        `Every sealed product we can find for the set — cheapest first, with an at-RRP flag so you can see instantly whether a box is a fair price or a scalp.`,
        { href: sealedUrl, label: `Compare ${setName} sealed` }
      )
    : "";

  const inner = `
    <!-- Hero band -->
    <tr><td style="padding:0 32px 4px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#132a1e;border:1px solid #2f6b4a;border-radius:12px">
        <tr><td style="padding:16px 18px">
          <div style="display:inline-block;background:#1ea65c;color:#0b0e14;font-size:11px;font-weight:800;letter-spacing:.6px;padding:3px 8px;border-radius:5px">OUT NOW</div>
          <div style="font-size:17px;font-weight:700;color:#fff;margin-top:10px;line-height:1.4">
            ${setName} has landed — and every card is already priced.
          </div>
          <div style="font-size:13px;line-height:1.6;color:#a9d9c0;margin-top:6px">
            You asked us to tell you the moment prices went live. They're live now.
          </div>
        </td></tr>
      </table>
    </td></tr>

    <tr><td style="height:18px"></td></tr>
    ${tileRow}

    ${card(
      "#34d17e",
      "The full card database, ready",
      `Every ${setName} card has its own page with the complete store-by-store comparison, price history and printing variants — alt-arts, Signatures, Overnumbers and promos all tracked separately.${pricedLine}`,
      { href: setUrl, label: `Browse ${setName}` }
    )}
    ${card(
      "#4a9eff",
      "Cheapest delivered, not cheapest listed",
      `We rank by what you actually pay — item price plus postage, with each store's free-shipping threshold factored in. Launch-week prices move fast, so it's worth checking before you commit.`,
      null
    )}
    ${sealedCard}
    ${card(
      "#a855f7",
      "Building a deck?",
      `Paste a decklist into the deck pricer and it works out the cheapest way to buy the whole thing — consolidating stores so you don't pay postage five times over.`,
      { href: deckUrl, label: "Price a deck" }
    )}

    <!-- Primary CTA -->
    <tr><td align="center" style="padding:14px 32px 6px">
      <a href="${setUrl}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:800;font-size:15px;text-decoration:none;padding:14px 30px;border-radius:10px">See every ${setName} price →</a>
    </td></tr>
    <tr><td align="center" style="padding:0 32px 24px;font-size:12px;color:#6b7585">
      or <a href="${browseUrl}" style="color:#9aa4b2;text-decoration:underline">browse the whole database</a>
    </td></tr>`;

  const subject =
    stats.storeCount != null
      ? `${setName} is out — every card priced across ${stats.storeCount} stores`
      : `${setName} is out — see every card's cheapest price`;

  const footer = recipient === "account" ? announcementFooter(unsubUrl) : newsletterFooter(unsubUrl);
  return sendEmail(to, subject, emailShell(`${setName} is here`, inner, footer), { marketing: true, unsubUrl });
}

// ─── Weekly digest to registered accounts (not opt-in subscribers) ──────────

// A separate footer from newsletterFooter above: this audience never opted
// into anything, so the copy says so — and it points at the digest-specific
// opt-out (UserDigestOptOut), which is deliberately its own suppression list,
// not AnnouncementOptOut (see the long comment on that model in schema.prisma
// for why sharing it with the one-off release-day blast would be a bug).
function accountDigestFooter(unsubUrl: string): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">
    You're getting this because you have a ${SITE_NAME} account. It's our weekly market digest, sent to every member.<br/>
    <a href="${unsubUrl}" style="color:#9aa4b2;text-decoration:underline">Unsubscribe from this digest</a> · RiftCompare · Riftbound card price comparison.
  </td></tr>`;
}

// Same content shape as sendNewsletterDigestEmail (built by lib/user-digest.ts
// reusing lib/newsletter.ts's buildDigest). BREVO BY DEFAULT (this audience is
// too large for Resend's 100/day quota, which transactional email depends on)
// — but `via: "resend"` exists as an escape hatch, same pattern as
// sendPremiumOfferEmail. THIS IS NOT HYPOTHETICAL: Brevo's "Authorised IPs"
// account setting silently refused every send from this route for an unknown
// stretch (see DECISIONS.md, 2026-09-10 — "the daily registered-account digest
// has been failing silently ... its summary counts `failed` but nothing
// alerts on it"), and the fix was a Brevo dashboard setting, not code. `via`
// lets a run continue reaching accounts through Resend while that setting (or
// any future Brevo outage) is unresolved.
export async function sendUserDigestEmail(
  to: string,
  subject: string,
  heading: string,
  inner: string,
  unsubUrl: string,
  via: "brevo" | "resend" = "brevo"
): Promise<boolean> {
  const html = emailShell(heading, inner, accountDigestFooter(unsubUrl));
  return via === "resend" ? sendEmail(to, subject, html, { marketing: true, unsubUrl }) : sendEmailBrevo(to, subject, html, { marketing: true, unsubUrl });
}

// ─── Premium trial reminder ──────────────────────────────────────────────────

// Sent once, 24-48h before a Plus or Premium trial converts to a paid subscription
// (see runPremiumTrialReminders in lib/premium.ts) — a card was collected up front,
// so without this warning the first a trialist hears about the charge is the charge
// itself. amountLabel/chargeDate come from the trialist's own live Stripe
// subscription, never guessed, since it also has to be right for annual trials.
//
// Since 2026-09-30 the trial is a PAID one ($1 for the first 30 days), so this
// says "trial", never "free trial", and never "nothing was charged": the customer
// paid to start it. `paidCents` is what THIS subscription's customer paid (its
// metadata, lib/premium.ts trialFeeCentsOf; 0 for the free 3- and 14-day trials
// that already exist), so each email describes the trial its reader really had.
//
// planName is the TIER the trial actually converts to ("Plus" or "Premium"),
// resolved by the caller from the same live subscription the amount comes from.
// A billing email that names the wrong plan next to the right price is the one
// thing a trialist will read as a mistake — or as a charge for something they
// didn't buy.
// The site a trial was started on (lib/premium-brand.ts): a sister member's notice is in that site's name and links
// back to it; it never says RiftCompare (owner, 2026-11-25). Absent = RiftCompare, as before.
export interface MailBrand {
  name: string;
  url: string;
  sister: boolean;
  color?: string;
  /** "DexCompare <noreply@…>" for a sister, undefined for RiftCompare's default sender. */
  from?: string;
}
function trialReminderFooter(planName: string, brand?: MailBrand): string {
  const tagline = brand?.sister ? `${escapeHtml(brand.name)} · card price comparison.` : "RiftCompare · Riftbound card price comparison.";
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">
    You're getting this because you started a ${escapeHtml(brand?.name ?? "RiftCompare")} ${planName} trial.<br/>
    ${tagline}
  </td></tr>`;
}

export function buildTrialEndingEmail(opts: {
  chargeDate: Date;
  amountLabel: string;
  planName?: string;
  /** During the intro offer: the full price the plan moves to afterwards, e.g. "$9.99/month after 3 months". */
  thenLabel?: string;
  /** What the customer paid to start the trial (cents); 0 = a free trial. */
  paidCents?: number;
  brand?: MailBrand;
}): { subject: string; heading: string; html: string } {
  const planName = opts.planName ?? "Premium";
  const brandName = opts.brand?.name ?? "RiftCompare";
  const base = opts.brand?.url ?? SITE_URL;
  const dateLabel = opts.chargeDate.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const charge = opts.thenLabel ? `${opts.amountLabel} (then ${opts.thenLabel})` : opts.amountLabel;
  const paid = (opts.paidCents ?? 0) > 0 ? ` You paid ${premiumTrialFee(opts.paidCents!)} to start it.` : "";
  const inner = `
    <tr><td style="padding:8px 32px 16px;font-size:14px;line-height:1.6;color:#b8c0cc">
      Your ${escapeHtml(brandName)} ${planName} trial ends on <strong style="color:#e6ebf2">${dateLabel}</strong>.${paid} Unless you cancel
      before then, the card on file will be charged ${charge} and your subscription continues automatically.
    </td></tr>
    <tr><td style="padding:4px 32px 24px"><a href="${base}/premium" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">Manage subscription</a></td></tr>`;
  const heading = "Your trial is ending soon";
  return {
    subject: `Your ${brandName} ${planName} trial ends ${dateLabel}`,
    heading,
    html: emailShell(heading, inner, trialReminderFooter(planName, opts.brand), undefined, opts.brand),
  };
}

export async function sendTrialEndingEmail(
  to: string,
  chargeDate: Date,
  amountLabel: string,
  planName = "Premium",
  thenLabel?: string,
  paidCents = 0,
  brand?: MailBrand,
): Promise<boolean> {
  const { subject, html } = buildTrialEndingEmail({ chargeDate, amountLabel, planName, thenLabel, paidCents, brand });
  return sendEmail(to, subject, html, brand?.from ? { from: brand.from } : {});
}

// The trial reminder for a trial whose renewal is already OFF (2026-09-24).
// It used to get the charge warning above, which was false. This says what is
// true — it ends on <date> and nothing MORE is charged (a paid trial's $1 was
// already taken; the plan price is what won't be) — and, once, what keeping it
// would cost, linking to /premium?keep=1, where keeping is a deliberate click
// (the link itself changes nothing: mail scanners prefetch links).
export function buildTrialEndingNoChargeEmail(opts: {
  endsAt: Date;
  planName?: string;
  keepLine?: string | null;
  brand?: MailBrand;
}): { subject: string; heading: string; html: string } {
  const planName = opts.planName ?? "Premium";
  const keepLine = opts.keepLine ?? null;
  const brandName = opts.brand?.name ?? "RiftCompare";
  const base = opts.brand?.url ?? SITE_URL;
  const dateLabel = opts.endsAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const inner = `
    <tr><td style="padding:8px 32px 16px;font-size:14px;line-height:1.6;color:#b8c0cc">
      Your ${escapeHtml(brandName)} ${planName} trial ends on <strong style="color:#e6ebf2">${dateLabel}</strong>. You turned off
      renewal, so <strong style="color:#e6ebf2">nothing more will be charged</strong> and ${planName} simply stops then.
    </td></tr>
    <tr><td style="padding:0 32px 16px;font-size:14px;line-height:1.6;color:#b8c0cc">
      If you'd like to keep it${keepLine ? `, it's ${keepLine}` : ""} — one click on your account page. Otherwise there's nothing to do.
    </td></tr>
    <tr><td style="padding:4px 32px 24px"><a href="${base}/premium?keep=1#keep" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">Keep ${planName}</a></td></tr>`;
  const heading = "Your trial ends soon";
  return {
    subject: `Your ${brandName} ${planName} trial ends ${dateLabel} — no further charge`,
    heading,
    html: emailShell(heading, inner, trialReminderFooter(planName, opts.brand), undefined, opts.brand),
  };
}

export async function sendTrialEndingNoChargeEmail(
  to: string,
  endsAt: Date,
  planName = "Premium",
  keepLine: string | null = null,
  brand?: MailBrand,
): Promise<boolean> {
  const { subject, html } = buildTrialEndingNoChargeEmail({ endsAt, planName, keepLine, brand });
  return sendEmail(to, subject, html, brand?.from ? { from: brand.from } : {});
}

// ─── Premium checkout-recovery (one-time) ────────────────────────────────────

// Sent ONCE, roughly a day after someone opens Stripe checkout for Premium but
// never completes it (see runCheckoutRecovery in lib/premium.ts) — the single
// highest-intent audience on the site, so this is worth a nudge no scheduled
// email covers. NOT an unsubscribe-bearing marketing send: it's tied to one
// action the recipient themselves took, same category as the trial-ending
// notice above, and the copy itself states it will not repeat — so no footer
// opt-out link is offered (mirrors trialReminderFooter's shape exactly).
//
// The list is the 2026-09-25 lineup in buyer's words (the rows of
// TierComparisonTable's TIER_COMPARISON a payment changes) — kept as a
// separate plain-string list because an email template has no business
// importing React component modules. It names no retired tool, and no ad-free
// benefit: Premium sees all ads (owner, 2026-12-02), so "no ads" is not a
// Premium feature any more (tests/ad-free-tier.test.ts).
const CHECKOUT_RECOVERY_TOOLS = [
  "Every deal: the full Deal Finder and Rising Cards lists",
  "An email naming the store when a card you watch hits your target price",
  "No limit on your watchlist or portfolio, so a whole set fits in the set checklist",
  "Sealed watches: an email when a box is back in stock or at RRP",
  "Premium: a deck price watch — a saved list re-priced delivered after every price update, emailed at your price",
  "Premium: Best Basket, the cheapest delivered order for your whole deck, watchlist, binder or the rest of a set, at the condition you'll play",
  "Premium: Demand Finder, the cards players are searching for and opening most",
];

/** The one-off passes (Bill, 2026-12-11): the low-commitment step now that no plan has a trial. Never renews. */
export const RECOVERY_PASS_LINE = "A one-off Day Pass is US$0.99 (a Week Pass US$2.99), and it never renews.";

/** Bill, 2026-12-16 (TCGEmpire PR 1037): the first monthly or yearly payment is refundable for 30 days, once per account; passes are not. */
export const RECOVERY_MONEY_BACK = `Your first monthly or yearly payment comes with a ${MONEY_BACK_LINE}: email us within ${MONEY_BACK_DAYS} days for a full refund.`;

function checkoutRecoveryFooter(name: string): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">
    You're getting this once because you started RiftCompare ${name} checkout. We won't send it again.<br/>
    <a href="${SITE_URL}/profile#email" style="color:#9aa4b2;text-decoration:underline">Email preferences</a> · RiftCompare · Riftbound card price comparison.
  </td></tr>`;
}

// `tier` is the plan the abandoned checkout was for (PremiumClick.tier, read by
// runCheckoutRecovery) — the email names that plan and quotes ITS price. A Plus
// abandoner used to be told they had started Premium, at Premium's price.
export function buildCheckoutRecoveryEmail(
  trialDays: number,
  fromLine: string,
  tier: PremiumTierKey = "premium",
  trialFeeCents = 0,
): { subject: string; heading: string; html: string } {
  const name = TIER_NAMES[tier];
  const toolList = CHECKOUT_RECOVERY_TOOLS.map(
    (t) => `<li style="margin:4px 0">${t}</li>`
  ).join("");
  // The trial, stated as it is charged (2026-09-30: $1 for the first 30 days,
  // then the plan price). "free" only when the fee really is 0.
  const trialLine =
    trialDays > 0
      ? trialFeeCents > 0
        ? `Your first ${trialDaysPhrase(trialDays)} are still ${premiumTrialFee(trialFeeCents)}. After that, ${name} is ${fromLine}.`
        : `Your ${trialDays}-day free trial is still available — $0 today, then ${fromLine}.`
      : `${name} is ${fromLine}.`;
  // Plus is off sale since 2026-10-23 (PLUS_ON_SALE): a Premium abandoner is no
  // longer pointed at it, and the pitch names Premium alone.
  const otherPlan =
    tier === "premium"
      ? PLUS_ON_SALE
        ? "Prefer something lighter? Plus is the cheaper plan, on the same page."
        : ""
      : "Buying a whole deck? Premium adds Best Basket's store-by-store plan and Demand Finder, on the same page.";
  const bothPitch =
    PLUS_ON_SALE || tier === "plus"
      ? "Plus and Premium both show every deal; Premium also works out the cheapest way to buy a whole want-list or decklist, postage included."
      : "Premium shows every deal and works out the cheapest way to buy a whole want-list or decklist, postage included.";
  const inner = `
    <tr><td style="padding:8px 32px 4px;font-size:14px;line-height:1.6;color:#b8c0cc">
      You started signing up for RiftCompare ${name} but didn't finish checkout. ${trialLine} ${RECOVERY_MONEY_BACK} ${bothPitch} ${otherPlan}
    </td></tr>
    <tr><td style="padding:4px 32px 8px;font-size:14px;line-height:1.6;color:#b8c0cc">
      <ul style="margin:8px 0;padding-left:20px;color:#e6ebf2">${toolList}</ul>
    </td></tr>
    <tr><td style="padding:4px 32px 8px"><a href="${SITE_URL}/premium?src=recovery" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">Finish setting up ${name}</a></td></tr>
    <tr><td style="padding:4px 32px 24px;font-size:13px;line-height:1.6;color:#9aa4b2">
      Not ready for a plan? ${RECOVERY_PASS_LINE} <a href="${SITE_URL}/premium?tab=passes&src=recovery" style="color:#9aa4b2;text-decoration:underline">See the passes</a>.
    </td></tr>`;
  return {
    subject:
      trialDays > 0
        ? trialFeeCents > 0
          ? `Your first ${trialDaysPhrase(trialDays)} of RiftCompare ${name} for ${premiumTrialFee(trialFeeCents)} are still waiting`
          : `Your RiftCompare ${name} free trial is still waiting`
        : `Your RiftCompare ${name} checkout is still waiting`,
    heading: `Still want ${name}?`,
    html: emailShell(`Still want ${name}?`, inner, checkoutRecoveryFooter(name)),
  };
}

export async function sendCheckoutRecoveryEmail(
  to: string,
  trialDays: number,
  fromLine: string,
  tier: PremiumTierKey = "premium",
  trialFeeCents = 0,
): Promise<boolean> {
  const { subject, html } = buildCheckoutRecoveryEmail(trialDays, fromLine, tier, trialFeeCents);
  return sendEmail(to, subject, html, { marketing: true, campaign: "checkout-recovery", unsubUrl: `${SITE_URL}/profile#email` });
}

// ─── Welcome email to a new account (one-time) ────────────────────────────────
// Sent ONCE, within about an hour of an account being created (runWelcomeEmails
// in lib/welcome-email.ts, 2026-09-23). Before this, a new account got no email
// at all — the only welcome was a checklist on /profile that nobody who signed
// up from a card page ever saw.
//
// WHAT IT IS FOR: the three things a free account does that a visitor cannot,
// in the order most people will get value from them, and then — one short
// block, not the headline — what Premium adds, with its trial stated the way
// every other surface states it (premiumTrialFee / premiumFromLine, never a
// typed price; the trial only when the account is actually eligible).
//
// Same category as the checkout-recovery email: tied to one action the
// recipient took, sent once, and the footer says so; no opt-out link because
// there is nothing further to opt out of.
export interface WelcomeEmailOpts {
  displayName: string;
  trialDays: number; // 0 = no trial available (disabled, or somehow already used)
  fromLine: string; // premiumFromLine()
  trialFeeCents: number; // what the trial costs today (PREMIUM_TRIAL_FEE_CENTS); 0 = free
}

const WELCOME_UTM = "utm_source=email&utm_medium=email&utm_campaign=welcome";

export function buildWelcomeEmail(opts: WelcomeEmailOpts): { subject: string; heading: string; html: string } {
  const name = escapeHtml(opts.displayName.trim().split(/\s+/)[0] || "there");
  const link = (path: string, label: string) =>
    `<a href="${SITE_URL}${path}${path.includes("?") ? "&" : "?"}${WELCOME_UTM}" style="color:#34d17e;font-weight:700;text-decoration:none">${label}</a>`;
  // The first-month fee (2026-09-30): it is charged today, so this never says
  // "free" or "you pay nothing" unless PREMIUM_TRIAL_FEE_CENTS really is 0.
  const trialLine =
    opts.trialDays > 0
      ? opts.trialFeeCents > 0
        ? `Start with ${trialDaysPhrase(opts.trialDays)} for ${premiumTrialFee(opts.trialFeeCents)}, then ${opts.fromLine}. Cancel before day ${opts.trialDays} and you pay nothing more.`
        : `Try it free for ${opts.trialDays} days — ${premiumTrialFee(0)} today, then ${opts.fromLine}. Cancel before the trial ends and you pay nothing.`
      : `Premium is ${opts.fromLine}.`;
  const step = (n: number, title: string, body: string) =>
    `<tr><td style="padding:6px 32px;font-size:14px;line-height:1.6;color:#b8c0cc">
      <strong style="color:#e6ebf2">${n}. ${title}</strong><br/>${body}
    </td></tr>`;
  const inner = `
    <tr><td style="padding:8px 32px 8px;font-size:14px;line-height:1.6;color:#b8c0cc">
      Hi ${name}, your free account is ready. Four things it does that a visitor can't:
    </td></tr>
    ${step(1, "Watch a card", `Press <em>Watch price</em> on any card and we'll email you when its price drops — as many cards as you like, free. ${link("/browse", "Find a card&nbsp;→")}`)}
    ${step(2, "See today's top 3 deals", `Your account shows the three biggest deals in Deal Finder and the three top-ranked Rising Cards, updated daily. ${link("/tools/deal-finder", "Deal&nbsp;Finder&nbsp;→")} · ${link("/tools/rising", "Rising&nbsp;Cards&nbsp;→")}`)}
    ${step(3, "Track your collection", `Add the cards you own and see what they're worth today. ${link("/portfolio", "Your&nbsp;portfolio&nbsp;→")}`)}
    ${step(4, "See what a set is missing", `Tick what's in your binder and the set checklist shows what's missing and the cheapest listing for each card, before postage. Free, with no card limit. ${link("/portfolio/sets", "Set&nbsp;checklist&nbsp;→")}`)}
    <tr><td style="padding:14px 32px 22px">
      <div style="border:1px solid #6b5a1f;border-radius:12px;padding:14px 16px;background:#1a1810">
        <div style="font-size:13px;line-height:1.55;color:#d8cfa8">
          <strong style="color:#f3c969">Want every deal, not just the top three?</strong> ${PLUS_ON_SALE ? "Plus and Premium both come with" : "Premium comes with"}:
          <ul style="margin:6px 0;padding-left:18px">
            <li>No limit on your watchlist or portfolio, so a whole set fits in the set checklist</li>
            <li>Every deal: the full Deal Finder and Rising Cards lists</li>
            <li>An email naming the store when a card you watch hits your target price</li>
            <li>Sealed watches: an email when a box is back in stock or at RRP (the price Riot sets), checked ${SEALED_CHECK_CADENCE}</li>
          </ul>
          ${PLUS_ON_SALE ? "Premium plans" : "It also plans"} the order: Best Basket's store-by-store plan for your deck, watchlist or the rest of a set,
          skipping the cards you already own, at the minimum condition you set. It also adds a deck price watch,
          which re-prices a saved list after every price update and emails you when its delivered total reaches your
          price, and Demand Finder, the full list of what people are searching for. ${trialLine}
        </div>
        <a href="${SITE_URL}/premium?src=welcome" style="display:inline-block;margin-top:10px;background:#f3c969;color:#1a1405;font-size:13px;font-weight:700;text-decoration:none;padding:8px 16px;border-radius:8px">See Premium</a>
      </div>
    </td></tr>`;
  const heading = "Welcome to RiftCompare";
  return {
    subject: "Welcome to RiftCompare — here's what your account does",
    heading,
    html: emailShell(heading, inner, welcomeFooter()),
  };
}

function welcomeFooter(): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">
    Want restocks sooner? <a href="${escapeHtml(DISCORD_EMAIL_INVITE)}" style="color:#9aa4b2;text-decoration:underline">Our free Discord posts sealed restocks and price drops twice a day</a>.<br/>
    You're getting this once because you created a RiftCompare account. We won't send it again.<br/>
    <a href="${SITE_URL}/profile#email" style="color:#9aa4b2;text-decoration:underline">Email preferences</a> · RiftCompare · Riftbound card price comparison.
  </td></tr>`;
}

export async function sendWelcomeEmail(to: string, opts: WelcomeEmailOpts): Promise<boolean> {
  const { subject, html } = buildWelcomeEmail(opts);
  return sendEmail(to, subject, html, { marketing: true, unsubUrl: `${SITE_URL}/profile#email` });
}

// The welcome for an account that is ALREADY IN A TRIAL (2026-09-24). Twelve of
// the first sixteen trialists started their trial the day they signed up, and
// got the free-account welcome above: a "Premium is $9.99/month" pitch, a "See
// Premium" button to the page where Cancel lives, and "your account shows the
// three biggest deals" — false for a trialist, who sees them all. This is the
// enrolment confirmation instead: the plan, when the trial ends, what the first
// charge is (read from the subscription, so intro-aware), the reminder, where
// to manage it — and three first steps into what they now have. A trial whose
// renewal is already off says so and never says "will convert".
export interface TrialWelcomeEmailOpts {
  displayName: string;
  planName: string;
  endsAt: Date;
  chargeLine: string | null;
  cancelling: boolean;
  /** What the customer paid to start the trial (cents); 0 or absent = a free trial. */
  paidCents?: number;
}

const WELCOME_TRIAL_UTM = "utm_source=email&utm_medium=email&utm_campaign=welcome-trial";

export function buildTrialWelcomeEmail(opts: TrialWelcomeEmailOpts): { subject: string; heading: string; html: string } {
  const name = escapeHtml(opts.displayName.trim().split(/\s+/)[0] || "there");
  const dateLabel = opts.endsAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const link = (path: string, label: string) =>
    `<a href="${SITE_URL}${path}${path.includes("?") ? "&" : "?"}${WELCOME_TRIAL_UTM}" style="color:#34d17e;font-weight:700;text-decoration:none">${label}</a>`;
  const step = (n: number, title: string, body: string) =>
    `<tr><td style="padding:6px 32px;font-size:14px;line-height:1.6;color:#b8c0cc">
      <strong style="color:#e6ebf2">${n}. ${title}</strong><br/>${body}
    </td></tr>`;
  const paid = (opts.paidCents ?? 0) > 0 ? ` You paid ${premiumTrialFee(opts.paidCents!)} to start it.` : "";
  const terms = opts.cancelling
    ? `Your ${opts.planName} trial runs until <strong style="color:#e6ebf2">${dateLabel}</strong>.${paid} Renewal is off, so nothing more will be charged — it simply ends then.`
    : `Your ${opts.planName} trial runs until <strong style="color:#e6ebf2">${dateLabel}</strong>.${paid} Then it's ${opts.chargeLine ?? "your plan's price"} unless you cancel. We'll email you a day or two before.`;
  const inner = `
    <tr><td style="padding:8px 32px 8px;font-size:14px;line-height:1.6;color:#b8c0cc">
      Hi ${name}, everything in ${opts.planName} is unlocked. ${terms}
    </td></tr>
    ${/* FIRST since 2026-10-12: trialists with an alert or a collection cancelled 13% of the time, those with neither 38% (trial-cancel-report). */ ""}
    ${step(1, "Start here: watch the cards you want", `Watch a card and tell us what you'd pay. After every price update we check every tracked store in your country and email you the store when it's there. ${link("/browse", "Find&nbsp;cards&nbsp;→")} ${link("/watching", "Your&nbsp;watchlist&nbsp;→")}`)}
    ${step(2, "Every deal, not just three", `The full Deal Finder lists: every card underpriced vs TCGplayer or vs eBay at a real store, which you can narrow to only the cards you watch or own. ${link("/tools/deal-finder?mine=watch", "Deal&nbsp;Finder&nbsp;→")}`)}
    ${step(3, "Watch a sealed product", `Tap the heart on a box: we email you when it is back in stock after selling out everywhere, at RRP, or at your price. Stores are checked ${SEALED_CHECK_CADENCE}, and each email says when. ${link("/sealed", "Sealed&nbsp;products&nbsp;→")}`)}
    ${step(4, "Track a whole set", `Your binder has no card limit now, so a whole set fits. The set checklist shows what's missing and the cheapest listing for each card, before postage. ${link("/portfolio/sets", "Set&nbsp;checklist&nbsp;→")}`)}
    ${
      opts.planName === "Plus"
        ? ""
        : `${step(5, "Watch a whole deck's price", `Save a list from Best Basket or the deck pricer with the delivered price you'd pay; we re-price it after every update and email you when it's there. ${link("/tools/best-basket", "Best&nbsp;Basket&nbsp;→")}`)}
    ${step(6, "Buy a whole list for less", `Send a decklist, your watchlist or the rest of a set to Best Basket, skip the copies you own, choose the lowest condition you'll accept, and get the cheapest delivered order. ${link("/tools/best-basket", "Best&nbsp;Basket&nbsp;→")}`)}
    ${step(7, "See what people are searching for", `Demand Finder ranks the cards most searched and most viewed over the last 7 or 30 days. ${link("/tools/demand", "Demand&nbsp;Finder&nbsp;→")}`)}`
    }
    <tr><td style="padding:10px 32px 22px;font-size:13px;line-height:1.55;color:#8b95a5">
      Manage or cancel any time: ${link("/premium", "your account page")}.
    </td></tr>`;
  const heading = `Your ${opts.planName} trial has started`;
  return {
    subject: opts.cancelling
      ? `Your RiftCompare ${opts.planName} trial — runs until ${dateLabel}, no further charge`
      : `Your RiftCompare ${opts.planName} trial — runs until ${dateLabel}`,
    heading,
    html: emailShell(heading, inner, welcomeFooter()),
  };
}

export async function sendTrialWelcomeEmail(to: string, opts: TrialWelcomeEmailOpts): Promise<boolean> {
  const { subject, html } = buildTrialWelcomeEmail(opts);
  return sendEmail(to, subject, html);
}

// ─── One-off price-drop announcement to accounts not currently paying ─────────
// See lib/premium-offer.ts for the audience, idempotency and how it is run.
//
// Until 2026-09-27 this slot held the "a full month of Premium, on us" offer
// (2026-09-10). The owner repurposed the campaign after the 2026-09-26 price
// cut: "send emails to all non premium users saying premium is now $3.33 a
// month and plus is now $1.99 a month, and give them links to subscribe" —
// then kept Plus yearly at $23.99, so the Plus yearly figure is whatever
// premiumEffectiveMonthly("plus") says ($2.00), never a typed "$1.99".
//
// HONESTY RULES THIS TEMPLATE HOLDS ITSELF TO (tests/premium-offer.test.ts):
//   • Every price comes from lib/site.ts — the four amounts and
//     premiumEffectiveMonthly(). Nothing typed here can drift from checkout.
//   • The per-month figure of a yearly plan ALWAYS appears as "…/mo billed
//     yearly", beside the yearly total. Quoted bare it would read as a monthly
//     price nobody can buy.
//   • No deadline, no countdown, no "spots left": the new prices are simply
//     the prices. No "down from" figure either — the email states what things
//     cost now, not a comparison the reader cannot check.
//   • Each subscribe link goes through the real checkout entry
//     (premiumStartHref → /premium/start) with the tier and plan preselected,
//     so what the button says is what Stripe opens.
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Attribution for every link in the email: `src` is the PremiumClick source /
// checkout surface (lib/premium-surface.ts) that /admin/premium and
// scripts/funnel-report.ts group by; the utm_* trio is for GA4.
export const PRICE_DROP_SRC = "price-drop-email" as const;
export const PRICE_DROP_CAMPAIGN = "premium-plans-2026-12";
const PRICE_DROP_UTM = `utm_source=email&utm_medium=email&utm_campaign=${PRICE_DROP_CAMPAIGN}`;

/** The subscribe links, each opening checkout for exactly that tier and plan. */
export function priceDropLinks(): { plusAnnual: string; plusMonthly: string; premiumAnnual: string; premiumMonthly: string; goldAnnual: string; goldMonthly: string; compare: string } {
  const start = (tier: PremiumTierKey, plan: "monthly" | "annual") =>
    `${SITE_URL}${premiumStartHref({ tier, plan, src: PRICE_DROP_SRC })}&${PRICE_DROP_UTM}`;
  return {
    plusAnnual: start("plus", "annual"),
    plusMonthly: start("plus", "monthly"),
    premiumAnnual: start("premium", "annual"),
    premiumMonthly: start("premium", "monthly"),
    goldAnnual: start("gold", "annual"),
    goldMonthly: start("gold", "monthly"),
    compare: `${SITE_URL}/premium?src=${PRICE_DROP_SRC}&${PRICE_DROP_UTM}`,
  };
}

export interface PremiumOfferEmailOpts {
  displayName: string;
  // The announcement opt-out page (/announcements/unsubscribe?token=…), linked
  // from the footer. The List-Unsubscribe header points at the API route with
  // the same token, which accepts the RFC 8058 one-click POST.
  unsubUrl: string;
  oneClickUrl?: string;
  via?: "brevo" | "resend";
  // Subject-line test E1: which subject this account gets (premiumOfferArm). Default "a".
  subjectArm?: PremiumOfferSubjectArm;
  // Today's Deal Finder rows for the snippet (loadEmailDeals); none means no snippet.
  deals?: PremiumEmailDeal[];
  /** For tests: when the email is built (the New Year offer line ends by itself). */
  now?: number;
}

// 2026-11-21: the campaign is the PREMIUM SHOWCASE email (owner: "one page where I
// can send a premium ad to people where it includes a snippet of the deal finder
// or scanner or something and lists the feature and is a very nicely formatted
// email"). It replaced the feedback + Premium email of 2026-10-27, whose star
// rating is gone; a plain link to /feedback stays, with no reward named (an
// incentivised review must not be solicited unlabelled). The function names stay
// (the admin console, its API route and the audience code all read them).
//
// THE SNIPPET is real: today's top Deal Finder rows in the US, read ONCE per send
// run by loadEmailDeals() in lib/premium-offer.ts from the same ranking the tool
// shows (store rows only, never an eBay listing). When the read fails or finds
// nothing, the email goes out without the snippet rather than with a made-up one.
// Each row links to the card's own page on riftcompare.com; the only other host is
// the card image. There is no trial (PREMIUM_TRIAL_DAYS 0 since 2026-10-26), so the
// email promises none. No eBay or other affiliate link: eBay Partner Network does
// not allow its links in email without approval.
export const FEEDBACK_EMAIL_SRC = "feedback-email" as const;

/** One row of the Deal Finder snippet: every figure is pre-formatted from real data. */
export interface PremiumEmailDeal {
  name: string;
  setName: string;
  href: string; // absolute riftcompare.com card URL
  imageUrl: string | null;
  price: string; // formatMoney of the store price
  store: string;
  market: string; // TCGplayer market, same currency
  belowPct: number;
}

// 2026-12-26 (owner: "update our premium email to include more features"): the email now shows the whole Silver, Gold and
// Diamond line-up of 25 December. The Gold tools' names and lines are lib/plans.ts's own, so the email says what the site says.
const GOLD_ONLY_TOOLS = GOLD_TOOLS.filter((t) => t.tier === "gold");

// Subject-line test E1 (Premium team, 2026-11-22; ops/premium/tests.md): every
// account is put in arm "a" or "b" by premiumOfferArm() in lib/premium-offer.ts,
// fixed by its id, so each batch splits about 50/50 and the read needs no stored
// arm. A keeps the original subject. B leads with the batch's real biggest gap
// below TCGplayer market; with no deals read it falls back to A's words (the
// arm is still "b" in the read, so a batch without deals dilutes B, never inflates it).
export type PremiumOfferSubjectArm = "a" | "b";

export function premiumOfferSubject(arm: PremiumOfferSubjectArm = "a", deals: PremiumEmailDeal[] = []): string {
  const a = `${GOLD_ONLY_TOOLS.length} new Riftbound price tools in ${TIER_NAMES.premium}`;
  if (arm !== "b") return a;
  const top = deals.reduce<PremiumEmailDeal | null>((best, d) => (!best || d.belowPct > best.belowPct ? d : best), null);
  if (!top || !(top.belowPct >= 1)) return a;
  return `${top.name} is ${top.belowPct.toFixed(0)}% under TCGplayer market today`;
}

/** One star link per rating, 1–5, each opening /feedback with that rating picked. */
export function feedbackStarLinks(): string[] {
  return [1, 2, 3, 4, 5].map((n) => `${SITE_URL}/feedback?rating=${n}&src=${FEEDBACK_EMAIL_SRC}&${PRICE_DROP_UTM}`);
}

/** The plain feedback link the showcase email carries (no rating picked, no reward named). */
export function premiumEmailFeedbackUrl(): string {
  return `${SITE_URL}/feedback?src=${FEEDBACK_EMAIL_SRC}&${PRICE_DROP_UTM}`;
}

/** Where the snippet's "see every deal" and the feature rows point. */
export function premiumEmailToolLinks(): { dealFinder: string; scan: string; alerts: string; basket: string; demand: string; rising: string; insights: string; stores: string } {
  const to = (path: string) => `${SITE_URL}${path}?src=${PRICE_DROP_SRC}&${PRICE_DROP_UTM}`;
  return {
    dealFinder: to("/tools/deal-finder"),
    scan: to("/scan"),
    alerts: to("/alerts"),
    basket: to("/tools/best-basket"),
    demand: to("/tools/demand"),
    rising: to("/tools/rising"),
    insights: to("/market/insights"),
    stores: to(PLAN_SITE.toolHref("store-report")),
  };
}

/** The nine Gold tools with their pages, as the Premium menu lists them. */
export function premiumEmailGoldTools(): { title: string; line: string; url: string }[] {
  return GOLD_ONLY_TOOLS.map((t) => ({ title: t.name, line: t.line, url: `${SITE_URL}${PLAN_SITE.toolHref(t.id)}?src=${PRICE_DROP_SRC}&${PRICE_DROP_UTM}` }));
}

// One tier's price line: "$6.99/month, or $3.99/mo billed yearly ($47.88 a year)".
function priceDropTierLine(tier: PremiumTierKey): string {
  const monthly = `${tierMonthlyAmount(tier)}/${PREMIUM_PRICE_PERIOD}`;
  const effective = premiumEffectiveMonthly(tier);
  return effective ? `${monthly}, or ${effective}/mo billed yearly (${tierAnnualAmount(tier)} a year)` : monthly;
}

// What Silver includes, one row each: title, one line, link. Facts only, each one as /premium states it. "No pop-up ads" is not
// listed: pop-ups are off for everyone. No ad-free benefit either (owner, 2026-12-02).
function premiumEmailFeatures(): { title: string; line: string; url: string }[] {
  const t = premiumEmailToolLinks();
  return [
    { title: "Every deal in Deal Finder", line: `Cards selling below TCGplayer market right now, the whole list, including "only my cards".`, url: t.dealFinder },
    { title: "Best Basket", line: "The cheapest delivered order for your whole list, store by store with postage counted.", url: t.basket },
    { title: "Unlimited price and restock alerts", line: "An email when a card hits your price, or a sealed product is back in stock.", url: t.alerts },
    { title: "Market Insights", line: "Where prices may go next, checked against what past calls got right.", url: t.insights },
    { title: "Rising Cards", line: "The full list of cards on the way up.", url: t.rising },
    { title: "Demand Finder", line: "What players are searching for this week.", url: t.demand },
    { title: `${DEFAULT_SCAN_PREMIUM_PER_DAY} card scans a day`, line: `Point your phone at a card and see its price in every store (free accounts get ${DEFAULT_SCAN_FREE_PER_DAY}).`, url: t.scan },
    { title: "Deck watch and full price history", line: `Up to ${DECK_WATCH_LIMIT} decks re-priced after every update, and every chart in full with a CSV download.`, url: t.basket },
  ];
}

// The email's palette is the Premium pages' own night sky (components/plans/plans.css). Every gradient has a flat colour behind it
// for the mail apps that drop gradients.
const PE = { bg: "#0a0d1f", card: "#131730", raise: "#1b2040", line: "#2a3157", ink: "#f3f5ff", mut: "#b4bbda", faint: "#8f98bf", up: "#54dca6", link: "#b3beff", gold: "#ffd166" } as const;

const peKicker = (label: string, color: string) => `<div style="font-size:12px;font-weight:700;color:${color}">${label}</div>`;
const peTitle = (label: string) => `<div style="margin-top:3px;font-size:19px;line-height:1.3;font-weight:800;color:${PE.ink}">${label}</div>`;

function dealSnippetHtml(deals: PremiumEmailDeal[], seeAll: string): string {
  const rows = deals
    .map((d, i) => {
      const top = i ? `border-top:1px solid ${PE.line};` : "";
      const img = d.imageUrl
        ? `<img src="${escapeHtml(d.imageUrl)}" width="48" alt="" style="display:block;width:48px;height:auto;border-radius:4px;border:0">`
        : `<div style="width:48px;height:67px;border-radius:4px;background:${PE.line}"></div>`;
      return `<tr>
        <td width="60" style="${top}padding:10px 0 10px 12px;vertical-align:middle"><a href="${d.href}">${img}</a></td>
        <td style="${top}padding:10px 8px;vertical-align:middle">
          <a href="${d.href}" style="color:${PE.ink};font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(d.name)}</a>
          <div style="font-size:13px;color:${PE.mut};margin-top:2px">${escapeHtml(d.setName)} · ${escapeHtml(d.store)}</div>
          <div style="font-size:13px;color:${PE.mut};margin-top:2px">TCGplayer market ${escapeHtml(d.market)}</div>
        </td>
        <td align="right" style="${top}padding:10px 12px 10px 4px;vertical-align:middle;white-space:nowrap">
          <div style="font-size:18px;font-weight:800;color:${PE.ink}">${escapeHtml(d.price)}</div>
          <div style="margin-top:3px;color:${PE.up};font-size:13px;font-weight:700">${d.belowPct.toFixed(0)}% below</div>
        </td>
      </tr>`;
    })
    .join("");
  return `<tr><td style="padding:24px 24px 0">
      ${peKicker("Live from Deal Finder", PE.up)}
      ${peTitle("Today's biggest gaps below market (US)")}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;background:${PE.raise};border-radius:14px">${rows}</table>
      <div style="margin-top:8px;font-size:13px;line-height:1.5;color:${PE.faint}">Store prices from our last update; they move. Free accounts see the top 3, ${TIER_NAME.silver} shows every one.
        <a href="${seeAll}" style="color:${PE.link};text-decoration:underline">See every deal</a></div>
    </td></tr>`;
}

export function buildPremiumOfferEmail(opts: PremiumOfferEmailOpts): BuiltEmail {
  // A display name that is really just an email address reads oddly after
  // "Hi" — fall back to a plain greeting rather than "Hi bill.j@…".
  const first = opts.displayName.includes("@") ? "" : (opts.displayName.trim().split(/\s+/)[0] ?? "");
  const greeting = first ? `Hi ${escapeHtml(first)},` : "Hi there,";
  const greetingText = first ? `Hi ${first},` : "Hi there,";
  const links = priceDropLinks();
  const tools = premiumEmailToolLinks();
  const gold = premiumEmailGoldTools();
  const feedback = premiumEmailFeedbackUrl();
  const subject = premiumOfferSubject(opts.subjectArm ?? "a", opts.deals ?? []);
  const heading = "Know when to buy, and when to wait";
  const intro = `${TIER_NAMES.premium} on ${SITE_NAME} just got much bigger: ${gold.length} new price tools for Riftbound cards and sealed, on top of the deals, alerts and buying plans it already had.`;
  const now = opts.now ?? Date.now();
  // The New Year offer (lib/premium-sale.ts), said only while checkout really gives it.
  const saleLine = saleOn(now) ? `New Year offer: ${SALE.pct}% off your first ${SALE.months} months of ${TIER_NAME.silver} or ${TIER_NAME.gold}, monthly or yearly, taken off at checkout until ${SALE.endsText}.` : "";
  const freeLine = "The top 5 rows of every new tool are free to look at.";
  const deals = (opts.deals ?? []).slice(0, 3);
  const features = premiumEmailFeatures();
  const plans = [
    { key: "premium" as const, name: TIER_NAME.silver, color: "#d5dcec", what: "Everything in the list above: every deal, alert, buying plan and insight.", monthly: links.premiumMonthly, annual: links.premiumAnnual },
    { key: "gold" as const, name: TIER_NAME.gold, color: PE.gold, what: `Everything in ${TIER_NAME.silver}, plus all ${gold.length} new tools and a CSV download of every list.`, monthly: links.goldMonthly, annual: links.goldAnnual },
  ];
  // The decided rise (lib/site.ts), said once as a fact; it disappears by itself on the day the new price starts.
  const riseLine = premiumPriceIncreaseAnnounced()
    ? `${TIER_NAME.silver} goes up to ${PREMIUM_NEXT_PRICE_AMOUNT} a month or ${PREMIUM_NEXT_ANNUAL_AMOUNT} a year for new members on ${RISE_DAY}. If you join at today's price, you keep it for as long as you stay subscribed.`
    : "";
  const moneyBack = `${MONEY_BACK_LINE} on your first monthly or yearly payment.`;
  const storeLine = `Run a game store? ${TIER_NAME.diamond} (${usd(DIAMOND_PRICE.month)} a month) ranks your prices against every rival and shows what they stock that you don't.`;

  // Two tools side by side; the odd one out at the end takes the whole width.
  const toolCell = (t: { title: string; line: string; url: string }, wide: boolean) =>
    `<td${wide ? ' colspan="2"' : ' width="50%"'} style="padding:5px;vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PE.raise};border-radius:12px"><tr><td${wide ? "" : ' height="62"'} style="padding:12px 13px;vertical-align:top">
          <a href="${t.url}" style="color:${PE.gold};font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(t.title)}</a>
          <div style="font-size:13px;line-height:1.45;color:${PE.mut};margin-top:3px">${escapeHtml(t.line)}</div>
        </td></tr></table></td>`;
  const toolRows: string[] = [];
  for (let i = 0; i < gold.length; i += 2) {
    const pair = gold.slice(i, i + 2);
    toolRows.push(`<tr>${pair.map((t) => toolCell(t, pair.length === 1)).join("")}</tr>`);
  }
  const featureRows = features
    .map(
      (f, i) => `<tr><td style="padding:11px 0;${i ? `border-top:1px solid ${PE.line}` : ""}">
          <a href="${f.url}" style="color:${PE.ink};font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(f.title)}</a>
          <div style="font-size:14px;line-height:1.5;color:${PE.mut};margin-top:2px">${escapeHtml(f.line)}</div>
        </td></tr>`,
    )
    .join("");
  const planRows = plans
    .map(
      (p) => `<tr><td style="padding:0 0 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PE.raise};border:1px solid ${PE.line};border-radius:14px"><tr><td style="padding:16px 18px">
          <div style="font-size:18px;font-weight:800;color:${p.color}">${p.name}</div>
          <div style="margin-top:4px;font-size:15px;line-height:1.5;color:${PE.ink}">${priceDropTierLine(p.key)}</div>
          <div style="margin-top:4px;font-size:14px;line-height:1.5;color:${PE.mut}">${p.what}</div>
          <div style="margin-top:10px">
            <a href="${p.monthly}" style="display:inline-block;margin:4px 8px 4px 0;background:#f4f6ff;color:#12152b;font-weight:800;font-size:15px;text-decoration:none;padding:12px 18px;border-radius:10px">Get ${p.name}</a>
            <a href="${p.annual}" style="display:inline-block;margin:4px 0;color:${PE.link};font-weight:700;font-size:15px;text-decoration:underline;padding:12px 4px">Pay yearly (${tierAnnualAmount(p.key)})</a>
          </div>
        </td></tr></table></td></tr>`,
    )
    .join("");
  const small = (html: string) => `<div style="margin-top:8px;font-size:14px;line-height:1.6;color:${PE.mut}">${html}</div>`;

  const oneClick = opts.oneClickUrl ?? opts.unsubUrl;
  const headers = {
    "List-Unsubscribe": `<${oneClick}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
  const preheader = `${gold.slice(0, 3).map((t) => t.title).join(", ")} and ${gold.length - 3} more. The top 5 rows of each are free.`;
  const html = `<!doctype html><html lang="en"><head>${EMAIL_HEAD}</head><body style="margin:0;background:${PE.bg};font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PE.bg}"><tr><td align="center" style="padding:20px 8px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:580px;background:${PE.card};border-radius:20px">
      <tr><td bgcolor="#2c3392" style="padding:26px 24px 30px;border-radius:20px 20px 0 0;background-color:#2c3392;background-image:radial-gradient(circle at 100% 0%,rgba(17,170,164,.95),rgba(17,170,164,0) 58%),radial-gradient(circle at 78% 120%,rgba(168,107,216,.9),rgba(168,107,216,0) 55%),linear-gradient(135deg,#151a4a,#3b41bd)">
        <a href="${BRAND_HOME}" style="font-size:18px;font-weight:800;color:#fff;text-decoration:none">${SITE_NAME}</a>
        <h1 style="margin:26px 0 0;font-size:31px;line-height:1.12;font-weight:800;color:#fff">${heading}</h1>
        <div style="margin-top:14px;font-size:16px;line-height:1.55;color:#e4e8ff">${greeting}</div>
        <div style="margin-top:6px;font-size:16px;line-height:1.55;color:#e4e8ff">${intro}</div>
        ${saleLine ? `<div style="margin-top:14px;padding:11px 14px;border-radius:10px;background:#12152b;font-size:15px;line-height:1.5;font-weight:700;color:${PE.gold}">${saleLine}</div>` : ""}
        <div style="margin-top:20px"><a href="${links.compare}" style="display:inline-block;background:#fff;color:#12152b;font-weight:800;font-size:16px;text-decoration:none;padding:14px 22px;border-radius:12px">See the new tools</a></div>
        <div style="margin-top:12px;font-size:14px;color:#d3d9ff">${freeLine}</div>
      </td></tr>
      <tr><td style="padding:26px 19px 0">
        <div style="padding:0 5px">${peKicker(`New in ${TIER_NAME.gold}`, PE.gold)}${peTitle(`${gold.length} tools that read the market for you`)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:9px">${toolRows.join("")}</table>
        <div style="padding:4px 5px 0;font-size:13px;line-height:1.5;color:${PE.faint}">Built from independent stores' own prices, updated daily. They show what has happened, not a promise about what comes next.</div>
      </td></tr>
      ${deals.length ? dealSnippetHtml(deals, tools.dealFinder) : ""}
      <tr><td style="padding:26px 24px 0">
        ${peKicker(`In ${TIER_NAME.silver} and ${TIER_NAME.gold}`, "#d5dcec")}
        ${peTitle("Pay less, without the searching")}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px">${featureRows}</table>
      </td></tr>
      <tr><td style="padding:22px 24px 0">
        ${peTitle("Pick a plan")}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px">${planRows}</table>
        ${riseLine ? small(riseLine) : ""}
        ${small(`${moneyBack} Cancel from your account page any time. Price comparison, your watchlist and your portfolio stay free either way.`)}
        ${small(`<a href="${links.compare}" style="color:${PE.link};text-decoration:underline">Compare every plan</a>, one-off passes included.`)}
        ${small(`${storeLine} <a href="${tools.stores}" style="color:${PE.link};text-decoration:underline">See the store report</a>`)}
        ${small(`Something missing or annoying? <a href="${feedback}" style="color:${PE.link};text-decoration:underline">Tell us</a>, we read every note.`)}
        <div style="height:22px;line-height:22px;font-size:0">&nbsp;</div>
      </td></tr>
      ${announcementFooter(opts.unsubUrl)}
      ${mailingAddressRow(PE.faint)}
    </table></td></tr></table></body></html>`;

  const text = [
    greetingText,
    "",
    intro,
    ...(saleLine ? [saleLine] : []),
    `${freeLine} See the new tools: ${links.compare}`,
    "",
    `NEW IN ${TIER_NAME.gold.toUpperCase()}`,
    ...gold.map((t) => `- ${t.title}: ${t.line}. ${t.url}`),
    "Built from independent stores' own prices, updated daily. They show what has happened, not a promise about what comes next.",
    "",
    ...(deals.length
      ? [
          "LIVE FROM DEAL FINDER: TODAY'S BIGGEST GAPS BELOW MARKET (US)",
          ...deals.map((d) => `- ${d.name} (${d.setName}): ${d.price} at ${d.store}, ${d.belowPct.toFixed(0)}% below TCGplayer market ${d.market}. ${d.href}`),
          `Store prices from our last update; they move. Free accounts see the top 3, ${TIER_NAME.silver} shows every one: ${tools.dealFinder}`,
          "",
        ]
      : []),
    `IN ${TIER_NAME.silver.toUpperCase()} AND ${TIER_NAME.gold.toUpperCase()}`,
    ...features.map((f) => `- ${f.title}: ${f.line} ${f.url}`),
    "",
    ...plans.flatMap((p) => [
      `${p.name.toUpperCase()}: ${priceDropTierLine(p.key)}`,
      p.what,
      `Get ${p.name} monthly: ${p.monthly}`,
      `Get ${p.name} yearly (${tierAnnualAmount(p.key)}): ${p.annual}`,
      "",
    ]),
    ...(riseLine ? [riseLine] : []),
    `${moneyBack} Cancel from your account page any time. Price comparison, your watchlist and your portfolio stay free either way.`,
    `Compare every plan, one-off passes included: ${links.compare}`,
    `${storeLine} ${tools.stores}`,
    `Something missing or annoying? Tell us: ${feedback}`,
    "",
    "—",
    `You're getting this because you have a ${SITE_NAME} account. This is a one-off product announcement, not a subscription.`,
    `Don't email me announcements: ${opts.unsubUrl}`,
    `Sent by ${SITE_NAME}, ${SITE_URL}. Questions: ${SITE_URL}/contact`,
  ].join("\n");

  return { subject, heading, preheader, html, text, headers };
}

export async function sendPremiumOfferEmail(to: string, opts: PremiumOfferEmailOpts): Promise<boolean> {
  const { subject, html, text, headers } = buildPremiumOfferEmail(opts);
  const extras = { text, headers, marketing: true, campaign: "premium-offer" } as const;
  return opts.via === "resend" ? sendEmail(to, subject, html, extras) : sendEmailBrevo(to, subject, html, extras);
}

// One-off "your watchlist" recap to dormant accounts (lib/watch-recap.ts, 2026-11-22). Every figure is
// a real TCGplayer market price from the committed history; a card with no price RECAP_DAYS ago shows
// today's price and no change. Marketing (campaign "watch-recap"): refused until the owner adds the
// campaign to MARKETING_ALLOWED. Every link is riftcompare.com.
export interface WatchRecapRow {
  name: string;
  setName: string;
  href: string;
  imageUrl: string | null;
  now: string;
  then: string | null;
  changePct: number | null;
}

export interface WatchRecapEmailOpts {
  displayName: string;
  rows: WatchRecapRow[];
  days: number;
  watchlistUrl: string;
  unsubUrl: string;
  oneClickUrl?: string;
}

export function watchRecapSubject(rows: WatchRecapRow[]): string {
  const moved = rows.filter((r) => r.changePct != null && Math.abs(r.changePct) >= 1).length;
  return moved ? `${moved} of your watched cards moved this month` : "Your watched cards, priced today";
}

export function buildWatchRecapEmail(opts: WatchRecapEmailOpts): BuiltEmail {
  const first = opts.displayName.includes("@") ? "" : (opts.displayName.trim().split(/\s+/)[0] ?? "");
  const greeting = first ? `Hi ${escapeHtml(first)},` : "Hi there,";
  const greetingText = first ? `Hi ${first},` : "Hi there,";
  const subject = watchRecapSubject(opts.rows);
  const heading = "Your watchlist, priced today";
  const change = (r: WatchRecapRow) =>
    r.changePct == null
      ? { label: "new", color: "#9aa4b2", bg: "#1b2536" }
      : r.changePct <= -1
        ? { label: `▼ ${Math.abs(r.changePct).toFixed(0)}%`, color: "#34d17e", bg: "#11331f" }
        : r.changePct >= 1
          ? { label: `▲ ${r.changePct.toFixed(0)}%`, color: "#f87171", bg: "#3a1717" }
          : { label: "steady", color: "#9aa4b2", bg: "#1b2536" };
  const rows = opts.rows
    .map((r) => {
      const c = change(r);
      const img = r.imageUrl
        ? `<img src="${escapeHtml(r.imageUrl)}" width="40" alt="" style="display:block;width:40px;height:auto;border-radius:4px;border:0">`
        : `<div style="width:40px;height:56px;border-radius:4px;background:#1b2536"></div>`;
      return `<tr>
        <td width="52" style="padding:8px 0 8px 12px;vertical-align:middle"><a href="${r.href}">${img}</a></td>
        <td style="padding:8px;vertical-align:middle">
          <a href="${r.href}" style="color:#fff;font-size:14px;font-weight:700;text-decoration:none">${escapeHtml(r.name)}</a>
          <div style="font-size:12px;color:#9aa4b2;margin-top:2px">${escapeHtml(r.setName)}${r.then ? ` · ${escapeHtml(r.then)} ${opts.days} days ago` : ""}</div>
        </td>
        <td align="right" style="padding:8px 12px 8px 4px;vertical-align:middle;white-space:nowrap">
          <div style="font-size:15px;font-weight:800;color:#fff">${escapeHtml(r.now)}</div>
          <div style="display:inline-block;margin-top:4px;background:${c.bg};color:${c.color};font-size:12px;font-weight:700;padding:2px 7px;border-radius:999px">${c.label}</div>
        </td>
      </tr>`;
    })
    .join(`<tr><td colspan="3" style="border-top:1px solid #233047;font-size:0;line-height:0">&nbsp;</td></tr>`);
  const inner = `
    <tr><td style="padding:8px 32px 4px;font-size:14px;line-height:1.6;color:#b8c0cc">${greeting}</td></tr>
    <tr><td style="padding:4px 32px 4px;font-size:14px;line-height:1.6;color:#b8c0cc">
      You're watching these cards on ${SITE_NAME}. Here's where their TCGplayer market price sits today, and how it moved over the last ${opts.days} days.
    </td></tr>
    <tr><td style="padding:10px 32px 4px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0f1520;border:1px solid #233047;border-radius:12px">${rows}</table>
      <div style="margin-top:8px;font-size:12px;line-height:1.5;color:#6b7585">TCGplayer market price in US dollars, from our daily price history. Store prices on each card page.</div>
    </td></tr>
    <tr><td style="padding:12px 32px 18px">
      <a href="${opts.watchlistUrl}" style="display:inline-block;background:#1ea65c;color:#0b1a10;font-weight:800;font-size:14px;text-decoration:none;padding:12px 20px;border-radius:10px">Open your watchlist</a>
      <div style="margin-top:10px;font-size:13px;line-height:1.6;color:#9aa4b2">Set a target price on any card and we'll email you when a store hits it.</div>
    </td></tr>`;
  const text = [
    greetingText,
    "",
    `You're watching these cards on ${SITE_NAME}. Here's where their TCGplayer market price sits today, and how it moved over the last ${opts.days} days.`,
    "",
    ...opts.rows.map((r) => `- ${r.name} (${r.setName}): ${r.now}${r.then ? `, ${r.then} ${opts.days} days ago` : ""}${r.changePct != null ? ` (${r.changePct > 0 ? "+" : ""}${r.changePct.toFixed(0)}%)` : ""}. ${r.href}`),
    "",
    "TCGplayer market price in US dollars, from our daily price history. Store prices on each card page.",
    `Open your watchlist: ${opts.watchlistUrl}`,
    "Set a target price on any card and we'll email you when a store hits it.",
    "",
    "—",
    `You're getting this because you have a ${SITE_NAME} account with cards on your watchlist. This is a one-off, not a subscription.`,
    `Don't email me announcements: ${opts.unsubUrl}`,
    `Sent by ${SITE_NAME}, ${SITE_URL}. Questions: ${SITE_URL}/contact`,
  ].join("\n");
  const headers = { "List-Unsubscribe": `<${opts.oneClickUrl ?? opts.unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  const preheader = opts.rows[0] ? `${opts.rows[0].name} is ${opts.rows[0].now} today.` : "Your watched cards, priced today.";
  return { subject, heading, preheader, html: emailShell(heading, inner, announcementFooter(opts.unsubUrl), preheader), text, headers };
}

export async function sendWatchRecapEmail(to: string, opts: WatchRecapEmailOpts): Promise<boolean> {
  const { subject, html, text, headers } = buildWatchRecapEmail(opts);
  return sendEmailBrevo(to, subject, html, { text, headers, marketing: true, campaign: "watch-recap" });
}

// One-off "N days of Premium, free, no card" win-back email. See
// lib/premium-winback.ts's header for how this differs from the offer above:
// this one grants the moment the link is claimed, with no checkout at all.
export interface PremiumWinbackEmailOpts {
  displayName: string;
  days: number; // how many days the claim link grants
  claimUrl: string;
  claimWindowDays: number; // how long the link stays live before it expires
  unsubUrl: string;
  via?: "brevo" | "resend";
}

export function premiumWinbackSubject(days: number): string {
  return `${days} days of RiftCompare Premium, free — no card needed`;
}

export function buildPremiumWinbackEmail(opts: PremiumWinbackEmailOpts): { subject: string; heading: string; html: string } {
  const name = opts.displayName.includes("@") ? "" : escapeHtml(opts.displayName.trim().split(/\s+/)[0] ?? "");
  const greeting = name ? `Hi ${name},` : "Hi there,";
  const heading = `${opts.days} days of Premium, on us`;
  const inner = `
    <tr><td style="padding:8px 32px 4px;font-size:14px;line-height:1.6;color:#b8c0cc">
      ${greeting}
    </td></tr>
    <tr><td style="padding:4px 32px 4px;font-size:14px;line-height:1.6;color:#b8c0cc">
      You joined RiftCompare recently, so here's a proper look at what Premium adds on top of the free tools you're
      already using: the full Deal Finder and Rising Cards lists, target-price alerts that name
      the store, Best Basket's cheapest delivered order for a whole deck, watchlist or binder, and Demand Finder's
      most searched and most viewed cards.
    </td></tr>
    <tr><td style="padding:4px 32px 8px;font-size:14px;line-height:1.6;color:#b8c0cc">
      <strong style="color:#fff">${opts.days} days, completely free — no card required, nothing to cancel.</strong>
      Click below once to switch it on for your account. The link works once, and it's live for the next
      ${opts.claimWindowDays} days.
    </td></tr>
    <tr><td style="padding:4px 32px 24px"><a href="${opts.claimUrl}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">Claim my ${opts.days} free days</a></td></tr>`;

  return { subject: premiumWinbackSubject(opts.days), heading, html: emailShell(heading, inner, announcementFooter(opts.unsubUrl)) };
}

export async function sendPremiumWinbackEmail(to: string, opts: PremiumWinbackEmailOpts): Promise<boolean> {
  const { subject, html } = buildPremiumWinbackEmail(opts);
  return opts.via === "resend" ? sendEmail(to, subject, html, { marketing: true, unsubUrl: opts.unsubUrl }) : sendEmailBrevo(to, subject, html, { marketing: true, unsubUrl: opts.unsubUrl });
}

// One-off note to non-Premium members (Bill, 2026-12-08): Premium's price rises on 1 January 2027. Plain facts,
// no countdown, no pressure beyond the real date. Existing subscribers are never re-priced; the copy says so.
export interface PremiumRiseEmailOpts {
  displayName: string;
  premiumUrl: string;
  unsubUrl: string;
}

export function premiumRiseSubject(): string {
  return "Premium's price rises on 1 January 2027";
}

export function buildPremiumRiseEmail(opts: PremiumRiseEmailOpts): { subject: string; heading: string; html: string; text: string } {
  const first = opts.displayName.includes("@") ? "" : (opts.displayName.trim().split(/\s+/)[0] ?? "");
  const greeting = first ? `Hi ${escapeHtml(first)},` : "Hi there,";
  const heading = "Premium's price is going up on 1 January 2027";
  const inner = `
    <tr><td style="padding:8px 32px 4px;font-size:14px;line-height:1.6;color:#b8c0cc">${greeting}</td></tr>
    <tr><td style="padding:4px 32px 4px;font-size:14px;line-height:1.6;color:#b8c0cc">
      From 1 January 2027, RiftCompare Premium is US$5.99 a month or US$49.99 a year for new subscribers. It is US$4.99 a month
      or US$39.99 a year today.
    </td></tr>
    <tr><td style="padding:4px 32px 8px;font-size:14px;line-height:1.6;color:#b8c0cc">
      If you're thinking about Premium, subscribing before then keeps US$4.99 a month for as long as you stay subscribed.
      Nothing changes for anyone who already subscribes: existing subscribers are never re-priced. There is no contract, and you can cancel from your account page.
    </td></tr>
    <tr><td style="padding:4px 32px 24px"><a href="${opts.premiumUrl}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">See Premium</a></td></tr>`;
  const text = [
    `${first ? `Hi ${first},` : "Hi there,"}`,
    "",
    "From 1 January 2027, RiftCompare Premium is US$5.99 a month or US$49.99 a year for new subscribers. It is US$4.99 a month or US$39.99 a year today.",
    "",
    "If you're thinking about Premium, subscribing before then keeps US$4.99 a month for as long as you stay subscribed. Existing subscribers are never re-priced. There is no contract, and you can cancel from your account page.",
    "",
    opts.premiumUrl,
  ].join("\n");
  return { subject: premiumRiseSubject(), heading, html: emailShell(heading, inner, announcementFooter(opts.unsubUrl)), text };
}

// One-off "last week to order for Christmas" note (lib/xmas-last-week-email.ts builds the content; Bill okayed emailing
// users on 2026-12-05, the coordinator relayed the go-ahead 2026-12-13). Announcement footer and opt-out, like the rise note.
export async function sendXmasLastWeekEmail(to: string, subject: string, heading: string, inner: string, text: string, unsubUrl: string): Promise<boolean> {
  return sendEmailBrevo(to, subject, emailShell(heading, inner, announcementFooter(unsubUrl)), { text, marketing: true, campaign: "xmas-last-week", unsubUrl });
}

// One-off "three giveaways are open, and the last six were real" note (lib/giveaway-email.ts builds the content; Bill okayed
// emailing users on 2026-12-05 and asked for giveaway marketing with the winners on 2026-12-16). Announcement footer and opt-out.
export async function sendGiveawayOpenEmail(to: string, subject: string, heading: string, inner: string, text: string, unsubUrl: string): Promise<boolean> {
  return sendEmailBrevo(to, subject, emailShell(heading, inner, announcementFooter(unsubUrl)), { text, marketing: true, campaign: "giveaway-open", unsubUrl });
}

// One-off "we tried pop-up ads and switched them off" note (lib/popups-off-email.ts builds the content; Bill, 2026-12-20; emailing
// users okayed 2026-12-05). Announcement footer and opt-out, like the other one-offs.
export async function sendPopupsOffEmail(to: string, subject: string, heading: string, inner: string, text: string, unsubUrl: string): Promise<boolean> {
  return sendEmailBrevo(to, subject, emailShell(heading, inner, announcementFooter(unsubUrl)), { text, marketing: true, campaign: "popups-off", unsubUrl });
}

export async function sendPremiumRiseEmail(to: string, opts: PremiumRiseEmailOpts): Promise<boolean> {
  const { subject, html, text } = buildPremiumRiseEmail(opts);
  return sendEmailBrevo(to, subject, html, { text, marketing: true, campaign: "premium-rise", unsubUrl: opts.unsubUrl });
}

// Sent once on first signup so subscribers hear from us immediately (and get the
// unsubscribe link up front) instead of silence until Friday.
// `source` is the NewsletterSubscriber.source the route stored. A "radiance-launch"
// signup came from a "Get an email the day Radiance prices go live" card, so its
// welcome confirms THAT promise first — release-day.ts sends the email itself on
// the day — instead of only describing the weekly summary it also joined
// (2026-09-23). Every other source gets the unchanged welcome.
export async function sendNewsletterWelcomeEmail(to: string, unsubUrl: string, source?: string): Promise<boolean> {
  const releaseDay = new Date(`${RADIANCE_RELEASE_DATE}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const radianceLine =
    source === "radiance-launch"
      ? `
    <tr><td style="padding:8px 32px 0;font-size:14px;line-height:1.6;color:#e8eaee">
      <strong>You'll get one email on ${releaseDay}</strong>, the day Riftbound Radiance releases, as soon as its card prices are live.
    </td></tr>`
      : "";
  const inner = `${radianceLine}
    <tr><td style="padding:8px 32px 16px;font-size:14px;line-height:1.6;color:#b8c0cc">
      You're on the list — every week you'll get the ${SITE_NAME} Index summary: the cards that spiked,
      the cards that dropped, and where the best value is across AU, US, UK, SG, CA and EU stores.
      The next edition lands this Saturday morning (Sydney time).
    </td></tr>
    <tr><td style="padding:4px 32px 24px"><a href="${SITE_URL}/movers?utm_source=newsletter&utm_medium=email&utm_campaign=welcome" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">See this week's movers</a></td></tr>`;
  return sendEmail(to, `You're on the ${SITE_NAME} weekly Index summary`, emailShell("Welcome aboard", inner, newsletterFooter(unsubUrl)), { marketing: true, unsubUrl });
}

// ─── Wrong-price report fixed (thank-you) ────────────────────────────────────

// Sent when an admin moves a PriceReport to FIXED (see
// app/api/admin/price-reports and shouldNotifyReporter in lib/price-report.ts),
// to the address the reporter volunteered — or their account's, only if it is
// verified. Until 2026-09-23 a reporter never heard back, and being told "you
// were right, it's fixed" is what makes someone report the next one too.
//
// TRANSACTIONAL, like the trial and checkout notices above: tied to one thing
// the recipient did, so no opt-out link and no account CTA (accountCtaBlock's
// own header rules it out of transactional sends). The footer promises nothing
// about "again": a report reopened and fixed a second time sends a second one,
// on purpose (see shouldNotifyReporter), so "we won't email you about this
// report again" would be false exactly then.
//
// IT CLAIMS ONLY WHAT FIXED MEANS (2026-09-23): an admin marked the report
// fixed. Not that the page already shows it — a card page revalidates daily
// (revalidate = 86400), sealed groups sit behind a 48h data cache and a
// 15-minute memo until the next import busts them, and some fixes only land
// with that import — hence "it can take up to a day", and a button that says
// "See it on RiftCompare" rather than "See the corrected price", which an
// out-of-stock or broken-link report never had. The noun follows the report's
// issue for the same reason (issueNoun): "the <store> link you reported".
//
// Nothing the reporter typed reaches it. The route passes a store name only when
// it is ours (a null storeName drops it), and the item name is our tile or card
// name. Both are escaped regardless — a setless sealed group's name is a
// store's listing title.
function priceReportFixedFooter(): string {
  return `<tr><td style="padding:16px 32px 26px;border-top:1px solid #233047;font-size:12px;color:#6b7585">
    You're getting this because you reported a problem with a listing on ${SITE_NAME} and it has now been fixed.<br/>
    RiftCompare · Riftbound card price comparison.
  </td></tr>`;
}

export interface PriceReportFixedOpts {
  itemName: string; // the card or sealed product the report was about, as the site names it
  storeName: string | null; // the store whose listing was wrong — null when we can't vouch for the name
  issue: string; // the report's issue code (lib/price-report ISSUES), which picks the noun
  url: string; // absolute link to that item on the site
}

export async function sendPriceReportFixedEmail(to: string, opts: PriceReportFixedOpts): Promise<boolean> {
  // "the Cherry Collectables price" / "the link" — the store, when we have one
  // we trust, qualifies the noun rather than getting a clause of its own.
  const what = `${opts.storeName ? `${opts.storeName} ` : ""}${issueNoun(opts.issue)}`;
  const item = escapeHtml(opts.itemName);
  const inner = `
    <tr><td style="padding:8px 32px 16px;font-size:14px;line-height:1.6;color:#b8c0cc">
      Thanks — the ${escapeHtml(what)} you reported for <strong style="color:#fff">${item}</strong> has been fixed.
      It can take up to a day to show everywhere on the site.
    </td></tr>
    <tr><td style="padding:4px 32px 24px"><a href="${escapeHtml(opts.url)}" style="display:inline-block;background:#1ea65c;color:#0b0e14;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:10px">See it on ${SITE_NAME}</a></td></tr>`;
  return sendEmail(
    to,
    `Fixed: the ${what} you reported for ${opts.itemName}`,
    emailShell("Your report is fixed", inner, priceReportFixedFooter())
  );
}
