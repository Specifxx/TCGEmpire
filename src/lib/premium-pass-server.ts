// The one-off passes' database and Stripe half (rules in lib/premium-pass.ts).
import type Stripe from "stripe";
import { prisma } from "./db";
import { isPremium } from "./premium";
import { freeWeekMayCheckout } from "./premium-free-week-server";
import { notifyOwnerBounded } from "./ops/notify-owner";
import {
  FOUNDER_SEATS,
  FOUNDER_SOLD_KEY,
  PASSES,
  parsePassKind,
  passEndKey,
  passHolderKey,
  passOffersFor,
  passSoldKey,
  passUntil,
  premiumSource,
  type PassKind,
  type PassOffer,
  type PremiumSource,
} from "./premium-pass";

export const WEEK_SOLD_KEY = passSoldKey("week");

export async function founderSold(): Promise<number> {
  const row = await prisma.counter.findUnique({ where: { key: FOUNDER_SOLD_KEY }, select: { value: true } });
  return row?.value ?? 0;
}

type PassUser = {
  id: string;
  createdAt: Date;
  stripeCustomerId: string | null;
  premiumUntil: Date | null;
  premiumTier: string | null;
  premiumTierFloor: string | null;
  isAdmin: boolean;
};

export const PASS_USER_SELECT = {
  id: true,
  email: true,
  createdAt: true,
  stripeCustomerId: true,
  premiumUntil: true,
  premiumTier: true,
  premiumTierFloor: true,
  isAdmin: true,
} as const;

/** The end (ms) of the Premium the account's latest day/week/month pass gave, or null. */
export async function passEnd(userId: string): Promise<number | null> {
  const row = await prisma.counter.findUnique({ where: { key: passEndKey(userId) }, select: { value: true } }).catch(() => null);
  return row ? row.value * 1000 : null;
}

/** Where this account's Premium comes from right now (lib/premium-pass.ts premiumSource). */
export async function premiumSourceFor(u: { id: string; premiumUntil: Date | null }, now: number = Date.now()): Promise<PremiumSource> {
  return premiumSource({ premiumUntil: u.premiumUntil ? u.premiumUntil.getTime() : null, passEnd: await passEnd(u.id), now });
}

/**
 * Is a renewing plan holding this account's Premium? A Stripe customer with active time that is not a pass's and not a
 * free week's. Admins count (they need nothing). A free week, an emailed gift or a pass does not: those members may buy.
 */
async function onSubscription(u: PassUser, source: PremiumSource): Promise<boolean> {
  if (u.isAdmin) return true;
  if (source !== "subscription" || !isPremium(u)) return false;
  if (!u.stripeCustomerId) return false;
  return !(await freeWeekMayCheckout(u).catch(() => false));
}

/**
 * A renewing plan now holds this account's Premium: forget the pass's end, so the account reads as a subscriber from here on
 * (no pass offered, "Manage billing" shown, no second subscription). Without this, a member whose pass time ran past the
 * plan's first period (two Month Passes, then a monthly plan) kept premiumUntil at the pass's end and still read as a pass
 * holder while Stripe renewed them. Called wherever a subscription stamps entitlement (the webhook, the daily reconcile),
 * only for a subscription that is entitled now. Best effort: it never fails the stamp.
 */
export async function passSupersededBySubscription(userId: string, entitledUntil: Date, now: number = Date.now()): Promise<void> {
  if (entitledUntil.getTime() <= now) return;
  await prisma.counter.deleteMany({ where: { key: passEndKey(userId) } }).catch(() => {});
}

/** Did this account ever buy a pass? */
export async function holdsPass(userId: string): Promise<boolean> {
  return !!(await prisma.counter.findUnique({ where: { key: passHolderKey(userId) }, select: { key: true } }));
}

/**
 * Take one Founder seat, atomically: the row is created at 0 once, then only an update whose value is still under the
 * cap goes through, so 100 is a hard ceiling however many checkouts open at once. Returns false when none is left.
 */
export async function reserveFounderSeat(): Promise<boolean> {
  await prisma.counter.upsert({ where: { key: FOUNDER_SOLD_KEY }, create: { key: FOUNDER_SOLD_KEY, value: 0 }, update: {} });
  const r = await prisma.counter.updateMany({ where: { key: FOUNDER_SOLD_KEY, value: { lt: FOUNDER_SEATS } }, data: { value: { increment: 1 } } });
  return r.count === 1;
}

/** Give a seat back: a Founder checkout expired unpaid, or could not be opened. Never below 0. */
export async function releaseFounderSeat(): Promise<void> {
  await prisma.counter.updateMany({ where: { key: FOUNDER_SOLD_KEY, value: { gt: 0 } }, data: { value: { decrement: 1 } } });
}

export async function passOffersForUser(u: PassUser, now: number = Date.now()): Promise<PassOffer[]> {
  const source = await premiumSourceFor(u, now);
  return passOffersFor({
    userId: u.id,
    createdAt: u.createdAt.getTime(),
    onSubscription: await onSubscription(u, source),
    lifetime: source === "lifetime",
    founderSold: await founderSold().catch(() => FOUNDER_SEATS),
    now,
  });
}

/**
 * The one-off Checkout for a pass. Inline price_data (no Stripe Price to create), mode "payment", no saved customer:
 * a pass is never tied to a subscription, so nothing can ever renew it. `kind: "premium_pass"` in the metadata is what
 * the webhook reads.
 */
export function passSessionParams(o: {
  kind: PassKind;
  userId: string;
  email: string;
  siteKey: string;
  billedBy: string;
  successUrl: string;
  cancelUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  const p = PASSES[o.kind];
  return {
    mode: "payment",
    customer_email: o.email,
    client_reference_id: o.userId,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: p.cents,
          product_data: {
            name: p.name,
            description: p.line,
          },
        },
      },
    ],
    metadata: { kind: "premium_pass", pass: o.kind, userId: o.userId, surface: o.siteKey === "rift" ? "premium-page" : `sister-${o.siteKey}` },
    payment_intent_data: { metadata: { kind: "premium_pass", pass: o.kind, userId: o.userId } },
    custom_text: { submit: { message: `${o.billedBy} One payment, no subscription.` } },
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    // Stripe's shortest hold, so an abandoned Founder checkout gives its seat back within the hour.
    expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
  };
}

/**
 * The webhook's branch for a paid pass. Idempotent per Checkout session (a Counter row per session id), extend-only
 * on premiumUntil, and the Founder seat count goes up once per paid session.
 */
export async function passPaid(session: Stripe.Checkout.Session, now: number = Date.now()): Promise<"granted" | "duplicate" | "ignored"> {
  const kind = parsePassKind(session.metadata?.pass);
  const userId = session.metadata?.userId;
  if (!kind || !userId || session.payment_status !== "paid") return "ignored";
  const marker = `pass:s:${session.id}`;
  try {
    await prisma.counter.create({ data: { key: marker, value: Math.floor(now / 1000) } });
  } catch {
    return "duplicate";
  }
  try {
    return await grantPass(session.id, kind, userId, now);
  } catch (e) {
    // Let Stripe's retry try again: the marker must not block it.
    await prisma.counter.delete({ where: { key: marker } }).catch(() => {});
    throw e;
  }
}

async function grantPass(sessionId: string, kind: PassKind, userId: string, now: number): Promise<"granted" | "ignored"> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } });
  if (!u) {
    // Paid with nowhere to put it: the marker stays (a retry cannot help), and the owner hears about it to refund.
    console.error(`[premium-pass] paid ${kind} session ${sessionId} for a missing account ${userId}`);
    await notifyOwnerBounded({
      kind: "support",
      headline: `A ${PASSES[kind].name} was paid for an account that no longer exists`,
      fields: [["Stripe Checkout session", sessionId], ["Account id", userId]],
      body: "Refund it in the Stripe dashboard (Payments, search the session id).",
    });
    return "ignored";
  }
  const current = u.premiumUntil ? u.premiumUntil.getTime() : null;
  const until = passUntil(kind, now, current);
  const endSec = Math.floor(until / 1000);
  // One transaction: the grant, the holder marker, the pass's end and the tally land together or not at all. The Founder
  // seat was already taken when the checkout opened (reserveFounderSeat), so Founder has no tally here.
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { premiumUntil: new Date(until), premiumTier: "premium" } }),
    prisma.counter.upsert({ where: { key: passHolderKey(userId) }, create: { key: passHolderKey(userId), value: Math.floor(now / 1000) }, update: {} }),
    ...(kind === "founder"
      ? []
      : [
          // The end this pass gave: while premiumUntil is no later, the account's Premium is a pass's (it ends, nothing renews).
          prisma.counter.upsert({ where: { key: passEndKey(userId) }, create: { key: passEndKey(userId), value: endSec }, update: { value: endSec } }),
          prisma.counter.upsert({ where: { key: passSoldKey(kind) }, create: { key: passSoldKey(kind), value: 1 }, update: { value: { increment: 1 } } }),
        ]),
  ]);
  return "granted";
}

/**
 * Premium days earned with member points (lib/loyalty.ts), extend-only. Kept as a pass is: it ends, nothing renews, and its holder
 * may still buy a pass or a plan while it runs. Time that a gift or a plan already gave stays that gift's or plan's.
 */
export async function grantEarnedDays(userId: string, days: number, now: number = Date.now()): Promise<Date | null> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { premiumUntil: true } });
  if (!u || days <= 0) return null;
  const current = u.premiumUntil ? u.premiumUntil.getTime() : null;
  const active = current !== null && current > now;
  const asPass = !active || (await premiumSourceFor({ id: userId, premiumUntil: u.premiumUntil }, now)) === "pass";
  const until = (active ? current : now) + days * 86_400_000;
  const endSec = Math.floor(until / 1000);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { premiumUntil: new Date(until), ...(active ? {} : { premiumTier: "premium" }) }, select: { id: true } }),
    ...(asPass
      ? [
          prisma.counter.upsert({ where: { key: passHolderKey(userId) }, create: { key: passHolderKey(userId), value: Math.floor(now / 1000) }, update: {} }),
          prisma.counter.upsert({ where: { key: passEndKey(userId) }, create: { key: passEndKey(userId), value: endSec }, update: { value: endSec } }),
        ]
      : []),
  ]);
  return new Date(until);
}

/** checkout.session.expired for a Founder checkout that was never paid: its reserved seat goes back. */
export async function passExpired(session: Stripe.Checkout.Session): Promise<void> {
  if (session.metadata?.kind !== "premium_pass" || session.metadata?.pass !== "founder" || session.payment_status === "paid") return;
  const marker = `pass:x:${session.id}`;
  try {
    await prisma.counter.create({ data: { key: marker, value: 1 } });
  } catch {
    return; // already released
  }
  await releaseFounderSeat();
}
