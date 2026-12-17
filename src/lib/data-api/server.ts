// TCG Prices Data: the money side (plans.ts says what is sold and why only here). Stripe Checkout with inline prices
// (no Price ids to set up), keys and report passes signed with the sisters' Ed25519 key (lib/sister-sign-in.ts, JWKS at
// /api/sister-sign-in/jwks), and the list of live subscriptions tcgprices.app checks a key against.
//
// No database: Stripe is the record. A key is an EdDSA JWT naming its subscription (sub) and tier; it never expires by
// itself, it stops working when its subscription leaves the active list (lib/data-product/keys.ts on tcgprices.app).
import { createHash, randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { SignJWT } from "jose";
import { stripe } from "@/lib/stripe";
import { sisterKeyPair, SISTER_SIGN_IN_ISSUER } from "@/lib/sister-sign-in";
import { DATA_KEY_AUDIENCE, DATA_KIND, DATA_PLANS, DATA_REPORT_KIND, DATA_REPORT_USD_CENTS, DATA_SITE_URL, type DataTier } from "./plans";

const KID = "sister-sign-in-1";

export function dataCors(origin: string | null, methods = "POST, GET, OPTIONS"): Record<string, string> {
  if (!origin || !isDataOrigin(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function isDataOrigin(origin: string | null): boolean {
  if (!origin) return false;
  try {
    const u = new URL(origin);
    return u.protocol === "https:" && !u.port && u.hostname.replace(/^www\./, "") === new URL(DATA_SITE_URL).hostname;
  } catch {
    return false;
  }
}

/** The hash tcgprices.app looks a key up by: the subscription id never leaves this site in the clear. */
export function subHash(subId: string): string {
  return createHash("sha256").update(`tcgp-data:${subId}`).digest("hex").slice(0, 24);
}

export function subscriptionCheckoutParams(tier: DataTier): Stripe.Checkout.SessionCreateParams {
  const plan = DATA_PLANS[tier];
  const metadata = { kind: DATA_KIND, tier, site: "tcgprices" };
  return {
    mode: "subscription",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: plan.usdCents,
          recurring: { interval: "month" },
          product_data: { name: `TCG Prices Data: ${plan.name}`, description: plan.blurb },
        },
      },
    ],
    metadata,
    subscription_data: { metadata },
    allow_promotion_codes: true,
    billing_address_collection: "auto",
    success_url: `${DATA_SITE_URL}/data/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${DATA_SITE_URL}/data/pricing`,
  };
}

export function reportCheckoutParams(reportId: string, title: string): Stripe.Checkout.SessionCreateParams {
  const metadata = { kind: DATA_REPORT_KIND, report: reportId, site: "tcgprices" };
  return {
    mode: "payment",
    line_items: [
      {
        quantity: 1,
        price_data: { currency: "usd", unit_amount: DATA_REPORT_USD_CENTS, product_data: { name: `TCG Prices report: ${title}`.slice(0, 120) } },
      },
    ],
    metadata,
    payment_intent_data: { metadata },
    customer_creation: "always",
    success_url: `${DATA_SITE_URL}/data/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${DATA_SITE_URL}/data/reports/${reportId}`,
  };
}

export async function signDataKey(subId: string, tier: DataTier): Promise<string> {
  return new SignJWT({ use: "data-api", tier, h: subHash(subId) })
    .setProtectedHeader({ alg: "EdDSA", kid: KID })
    .setIssuer(SISTER_SIGN_IN_ISSUER)
    .setAudience(DATA_KEY_AUDIENCE)
    .setSubject(subHash(subId))
    .setJti(randomUUID())
    .setIssuedAt()
    .sign(sisterKeyPair().privateKey);
}

/** A report pass: opens one report for 90 days (the buyer can come back to it from the receipt's link). */
export async function signReportPass(sessionId: string, reportId: string): Promise<string> {
  return new SignJWT({ use: "data-report", report: reportId })
    .setProtectedHeader({ alg: "EdDSA", kid: KID })
    .setIssuer(SISTER_SIGN_IN_ISSUER)
    .setAudience(DATA_KEY_AUDIENCE)
    .setSubject(createHash("sha256").update(sessionId).digest("hex").slice(0, 24))
    .setIssuedAt()
    .setExpirationTime("90d")
    .sign(sisterKeyPair().privateKey);
}

export type ClaimResult =
  | { kind: "key"; key: string; tier: DataTier; email: string | null }
  | { kind: "report"; pass: string; report: string; email: string | null }
  | { kind: "pending" }
  | { kind: "none" };

/** Pure: what a completed Checkout Session entitles its buyer to. */
export function claimFromSession(s: Pick<Stripe.Checkout.Session, "status" | "payment_status" | "metadata" | "created" | "subscription">, now = Date.now()): { kind: "key"; subId: string; tier: DataTier } | { kind: "report"; report: string } | { kind: "pending" } | { kind: "none" } {
  const m = s.metadata ?? {};
  if (m.kind !== DATA_KIND && m.kind !== DATA_REPORT_KIND) return { kind: "none" };
  // A claim link works for 30 days; after that the buyer writes to us.
  if (now - s.created * 1000 > 30 * 86400_000) return { kind: "none" };
  if (s.status !== "complete") return { kind: "pending" };
  if (s.payment_status !== "paid" && s.payment_status !== "no_payment_required") return { kind: "pending" };
  if (m.kind === DATA_KIND) {
    const tier = m.tier === "pro" ? "pro" : m.tier === "analyst" ? "analyst" : null;
    const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
    if (!tier || !subId) return { kind: "none" };
    return { kind: "key", subId, tier };
  }
  return m.report ? { kind: "report", report: m.report } : { kind: "none" };
}

/** Every live data subscription, as subHash -> tier. Stripe is searched, never a table. */
export async function activeDataKeys(): Promise<Record<string, DataTier>> {
  const out: Record<string, DataTier> = {};
  for (const status of ["active", "past_due"] as const) {
    for await (const sub of stripe().subscriptions.list({ status, limit: 100 })) {
      if (sub.metadata?.kind !== DATA_KIND) continue;
      out[subHash(sub.id)] = sub.metadata.tier === "pro" ? "pro" : "analyst";
    }
  }
  return out;
}

export interface DataRevenue {
  active: { analyst: number; pro: number };
  mrrCents: number;
  everSubscribed: number;
  canceled: number;
  reportsSold: number;
  reportCents: number;
  checkoutsStarted: number;
  checkoutsPaid: number;
  since: string;
}

/** The admin read: subscriptions, report sales and checkout conversion since the product started (2026-12-17). */
export async function dataRevenue(sinceIso = "2026-12-17"): Promise<DataRevenue> {
  const since = Math.floor(Date.parse(`${sinceIso}T00:00:00Z`) / 1000);
  const r: DataRevenue = { active: { analyst: 0, pro: 0 }, mrrCents: 0, everSubscribed: 0, canceled: 0, reportsSold: 0, reportCents: 0, checkoutsStarted: 0, checkoutsPaid: 0, since: sinceIso };
  for await (const sub of stripe().subscriptions.list({ status: "all", limit: 100, created: { gte: since } })) {
    if (sub.metadata?.kind !== DATA_KIND) continue;
    r.everSubscribed++;
    if (sub.status === "active" || sub.status === "past_due") {
      const tier: DataTier = sub.metadata.tier === "pro" ? "pro" : "analyst";
      r.active[tier]++;
      r.mrrCents += DATA_PLANS[tier].usdCents;
    } else if (sub.status === "canceled") r.canceled++;
  }
  for await (const s of stripe().checkout.sessions.list({ limit: 100, created: { gte: since } })) {
    const k = s.metadata?.kind;
    if (k !== DATA_KIND && k !== DATA_REPORT_KIND) continue;
    r.checkoutsStarted++;
    if (s.status === "complete") {
      r.checkoutsPaid++;
      if (k === DATA_REPORT_KIND) {
        r.reportsSold++;
        r.reportCents += s.amount_total ?? 0;
      }
    }
  }
  return r;
}
