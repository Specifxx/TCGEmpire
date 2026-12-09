import type Stripe from "stripe";
import { prisma } from "../db";
import { stripe } from "../stripe";
import { sendEmail, emailShell, escapeHtml } from "../email";
import { notifyOwnerBounded } from "../ops/notify-owner";
import { sisterSite } from "../sister-alerts/sites";
import { WEEK_MS, WEEK_PRICE_CENTS, amountFor, startFor, type AdInput, type AdRegion, type PublicAd } from "./core";
import { SPOTLIGHT, SPOTLIGHT_PRICE_CENTS, SPOTLIGHT_WEEKS, isSpotlightSite, spotlightStart, type PublicSpotlight, type SpotlightInput } from "./spotlight";
import { PACKAGE_WEEKS, TIER_INFO, adSite, packagePrice, scope as scopeOf, scopesCovering, usd, type Enquiry, type ScopeKey, type Tier } from "./packages";

/** A site an ad can be ordered from or drawn on: a sister site, or RiftCompare / OP Compare (packages.ts). */
function siteOf(key: string): { key: string; name: string; url: string } | null {
  return sisterSite(key) ?? adSite(key);
}
function siteName(key: string): string {
  return siteOf(key)?.name ?? key;
}

// PAID FEATURED LISTINGS, the request half (lib/sister-ads/core.ts has the rules).
// Orders live in SisterAd; the card is only AUTHORISED at Checkout
// (capture_method "manual") and captured when the owner approves, so a seller
// whose listing is refused is never charged. A card hold lasts seven days, so
// the owner is told about every order at once and the admin page lists the
// oldest first.

/** Make the order and its Checkout Session; the seller is sent to the session's url. */
export async function createOrder(siteKey: string, ad: AdInput, pkg?: { scope: ScopeKey; tier: Tier }): Promise<{ url: string }> {
  const site = siteOf(siteKey);
  if (!site) throw new Error("unknown site");
  // A company package: four weeks at the package's fixed price, for the scope bought.
  const pkgCents = pkg ? packagePrice(pkg.scope, pkg.tier) : null;
  if (pkg && pkgCents == null) throw new Error("unknown package");
  const weeks = pkg ? PACKAGE_WEEKS : ad.weeks;
  const row = await prisma.sisterAd.create({
    data: { site: site.key, weeks, amountCents: pkgCents ?? amountFor(ad.weeks), tier: pkg?.tier ?? null, scope: pkg?.scope ?? null, title: ad.title, blurb: ad.blurb, destUrl: ad.destUrl, imageUrl: ad.imageUrl, priceText: ad.priceText, region: ad.region, email: ad.email },
    select: { id: true },
  });
  const what = pkg ? `${TIER_INFO[pkg.tier].name} advertising: ${scopeOf(pkg.scope)!.name}, four weeks` : `Featured listing on ${site.name}, per week`;
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    customer_email: ad.email,
    line_items: [
      {
        quantity: pkg ? 1 : ad.weeks,
        price_data: {
          currency: "usd",
          unit_amount: pkgCents ?? WEEK_PRICE_CENTS,
          product_data: { name: what, description: ad.title.slice(0, 120) },
        },
      },
    ],
    payment_intent_data: {
      capture_method: "manual",
      description: pkg ? what : `${site.name} featured listing (${ad.weeks} week${ad.weeks > 1 ? "s" : ""})`,
      metadata: { kind: "sister_ad", adId: row.id, site: site.key },
    },
    metadata: { kind: "sister_ad", adId: row.id, site: site.key },
    custom_text: {
      submit: { message: "Your card is only held for now. It is charged when we approve your ad (usually within two days), and released if we can't." },
    },
    // A package returns to the page itself (every card site has /advertise; only the weekly listing has a thanks page).
    success_url: pkg ? `${site.url}/advertise?ordered=1#book` : `${site.url}/advertise/thanks`,
    cancel_url: `${site.url}/advertise?cancelled=1`,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  });
  await prisma.sisterAd.update({ where: { id: row.id }, data: { stripeSessionId: session.id } });
  if (!session.url) throw new Error("no checkout url");
  return { url: session.url };
}

/** Webhook: Checkout finished, the card is authorised. Idempotent. */
export async function adPaid(session: Stripe.Checkout.Session): Promise<void> {
  const id = session.metadata?.adId;
  if (!id) return;
  const pi = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
  const r = await prisma.sisterAd.updateMany({
    where: { id, status: "awaiting_payment" },
    data: { status: "pending", paymentIntentId: pi, paidAt: new Date() },
  });
  if (r.count === 0) {
    // A Store spotlight's pay link can be opened twice at the same moment and both Checkouts paid, or paid in the moment the
    // offer is withdrawn. The order keeps the hold it recorded; any other hold is released here, so the store never has two
    // holds for one month or a hold for a withdrawn offer. (A redelivered event carries the recorded hold and is left alone.)
    const held = await prisma.sisterAd.findUnique({ where: { id }, select: { tier: true, paymentIntentId: true } });
    if (pi && held?.tier === SPOTLIGHT && held.paymentIntentId !== pi) await stripe().paymentIntents.cancel(pi).catch((e) => console.error("[sister-ads] second spotlight hold not released", id, e));
    return;
  }
  const ad = await prisma.sisterAd.findUnique({ where: { id }, select: { site: true, title: true, weeks: true, destUrl: true, email: true, tier: true, scope: true, amountCents: true, stripeSessionId: true } });
  if (!ad) return;
  // Paid through an older Checkout of the same pay link: close the newer one so it cannot be paid as well.
  if (ad.tier === SPOTLIGHT && ad.stripeSessionId && ad.stripeSessionId !== session.id) await stripe().checkout.sessions.expire(ad.stripeSessionId).catch(() => {});
  await notifyOwnerBounded({
    kind: "sister-ad",
    headline: `${siteName(ad.site)}: ${ad.title}`,
    from: ad.email,
    fields: [["Site", siteName(ad.site)], ["Package", ad.tier && ad.scope ? `${ad.tier} · ${scopeOf(ad.scope)?.name ?? ad.scope} · ${usd(ad.amountCents)}` : null], ["Weeks", String(ad.weeks)], ["Link", ad.destUrl], ["Approve or reject", "riftcompare.com/admin/sister-ads (the card is held, not charged, until you approve)"]],
  });
}

/** Webhook: the seller never finished Checkout. */
export async function adAbandoned(session: Stripe.Checkout.Session): Promise<void> {
  const id = session.metadata?.adId;
  if (!id) return;
  // A Store spotlight month stays on offer: its pay link must keep working after an abandoned or expired Checkout.
  await prisma.sisterAd.updateMany({ where: { id, status: "awaiting_payment", tier: SPOTLIGHT, stripeSessionId: session.id }, data: { status: "offered", stripeSessionId: null } });
  // (A spotlight whose stale session expired after a newer one opened keeps waiting for the newer one.)
  await prisma.sisterAd.updateMany({ where: { id, status: "awaiting_payment", OR: [{ tier: null }, { tier: { not: SPOTLIGHT } }] }, data: { status: "cancelled", reason: "Checkout was not completed." } });
}

function mail(to: string, subject: string, lines: string[]) {
  const inner = lines.map((l) => `<tr><td style="padding:6px 32px;font-size:14px;color:#b8c0cc">${escapeHtml(l)}</td></tr>`).join("");
  return sendEmail(to, subject, emailShell(subject, inner, "Compare Empire featured listings"), { text: lines.join("\n\n") }).catch(() => false);
}

/** Admin: capture the payment, set the dates, tell the seller. */
export async function approveAd(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const ad = await prisma.sisterAd.findUnique({ where: { id } });
  if (!ad || ad.status !== "pending" || !ad.paymentIntentId) return { ok: false, error: "Not waiting for approval." };
  try {
    await stripe().paymentIntents.capture(ad.paymentIntentId);
  } catch (e) {
    return { ok: false, error: `Stripe could not take the payment (the 7-day card hold may have expired): ${(e as Error).message}` };
  }
  const now = Date.now();
  const live = await prisma.sisterAd.findMany({ where: { site: ad.site, tier: null, status: "approved", endsAt: { gt: new Date(now) } }, select: { endsAt: true } });
  // A package starts at once (its tier, not a queue, decides where it shows); a single listing waits for one of the site's three slots.
  // A Store spotlight follows the same store's current one (a month bought during the free month starts when it ends).
  const sameStore =
    ad.tier === SPOTLIGHT && ad.storeHost
      ? await prisma.sisterAd.findMany({ where: { tier: SPOTLIGHT, storeHost: ad.storeHost, status: "approved", endsAt: { gt: new Date(now) }, NOT: { id } }, select: { endsAt: true } })
      : [];
  const start = ad.tier === SPOTLIGHT ? spotlightStart(now, sameStore.map((l) => l.endsAt!.getTime())) : ad.tier ? now : startFor(now, live.map((l) => l.endsAt!.getTime()));
  const end = start + ad.weeks * WEEK_MS;
  await prisma.sisterAd.update({ where: { id }, data: { status: "approved", startsAt: new Date(start), endsAt: new Date(end), reason: null } });
  const day = (t: number) => new Date(t).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  if (ad.tier === SPOTLIGHT) {
    await mail(ad.email, `Your Store spotlight is confirmed`, [
      `Thanks. Your card has been charged US$${(ad.amountCents / 100).toFixed(0)} for four weeks of the Store spotlight for ${ad.title} on DexCompare, MTG Compare and OP Compare.`,
      `It runs from ${day(start)} to ${day(end)} (UTC)${start > now + 3_600_000 ? ", straight after your current weeks" : ""}, and does not renew by itself.`,
      `Questions: reply to this email.`,
    ]);
    return { ok: true };
  }
  const site = ad.scope ? { name: scopeOf(ad.scope)?.name ?? siteName(ad.site) } : siteOf(ad.site);
  await mail(ad.email, `Your featured listing on ${site?.name ?? ad.site} is approved`, [
    `Your listing "${ad.title}" is approved and your card has been charged US$${(ad.amountCents / 100).toFixed(0)}.`,
    `It shows on ${site?.name ?? ad.site} from ${day(start)} to ${day(end)} (UTC)${start > now + 3_600_000 ? ", when the next featured slot frees up" : ""}. New ads appear within about six hours of approval and come down on their own at the end date.`,
    `It is labelled "Paid link" and is kept apart from the price comparison. Questions: reply to this email.`,
  ]);
  return { ok: true };
}

/** Admin: refuse it and release the held card. */
export async function rejectAd(id: string, reason: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const ad = await prisma.sisterAd.findUnique({ where: { id } });
  if (!ad || ad.status !== "pending") return { ok: false, error: "Not waiting for approval." };
  if (ad.paymentIntentId) {
    try {
      await stripe().paymentIntents.cancel(ad.paymentIntentId);
    } catch (e) {
      return { ok: false, error: `Stripe could not release the card hold: ${(e as Error).message}` };
    }
  }
  const why = reason.trim().slice(0, 300) || "It does not meet our featured listing rules.";
  await prisma.sisterAd.update({ where: { id }, data: { status: "rejected", reason: why } });
  await mail(ad.email, `Your featured listing was not approved`, [
    `We couldn't approve "${ad.title}": ${why}`,
    `You have not been charged; the hold on your card is released and disappears from your statement within a few days.`,
  ]);
  return { ok: true };
}

/** Admin: take a live ad down early (the seller keeps no refund unless the owner refunds in Stripe). */
export async function endAd(id: string): Promise<void> {
  await prisma.sisterAd.updateMany({ where: { id, status: "approved" }, data: { endsAt: new Date() } });
}

/** The ads one site may draw now: approved, started or about to, not ended. */
export async function liveAds(siteKey: string): Promise<PublicAd[]> {
  const now = new Date();
  const rows = await prisma.sisterAd.findMany({
    // The site's own single listings, and every package whose scope covers the site.
    where: { status: "approved", endsAt: { gt: now }, startsAt: { not: null }, OR: [{ site: siteKey, scope: null }, { scope: { in: scopesCovering(siteKey) } }] },
    orderBy: { startsAt: "asc" },
    take: 12,
    select: { id: true, title: true, blurb: true, destUrl: true, imageUrl: true, priceText: true, region: true, startsAt: true, endsAt: true, tier: true },
  });
  const rank = (t: string | null) => (t === "gold" ? 0 : t === "silver" ? 1 : 2);
  return [...rows].sort((a, b) => rank(a.tier) - rank(b.tier)).map((r) => ({
    id: r.id,
    tier: r.tier === "gold" || r.tier === "silver" ? r.tier : "bronze",
    pkg: r.tier != null,
    title: r.title,
    blurb: r.blurb,
    url: r.destUrl,
    image: r.imageUrl,
    price: r.priceText,
    region: r.region as AdRegion,
    startsAt: r.startsAt!.toISOString(),
    endsAt: r.endsAt!.toISOString(),
  }));
}

/** A company's enquiry from an /advertise page: nothing is stored, the owner is told (bounded) and replies by email. */
export async function sendEnquiry(siteKey: string, e: Enquiry): Promise<void> {
  const price = packagePrice(e.scope, e.tier);
  await notifyOwnerBounded({
    kind: "sister-ad",
    headline: `Advertising enquiry: ${e.company} (${siteName(siteKey)})`,
    from: `${e.company} <${e.email}>`,
    fields: [["Asked on", siteName(siteKey)], ["Wants", `${TIER_INFO[e.tier].name} · ${scopeOf(e.scope)?.name ?? e.scope}${price ? ` · ${usd(price)} per four weeks` : ""}`], ["Website", e.website]],
    body: e.message,
  });
}

// ── STORE SPOTLIGHT (lib/sister-ads/spotlight.ts has the rules) ──────────────────────────────────────────────────

const SPOT_IMAGE = "https://riftcompare.com/icon.png";

function spotRow(sp: SpotlightInput) {
  return { site: "dex", tier: SPOTLIGHT, scope: SPOTLIGHT, storeHost: sp.storeHost, title: sp.name, blurb: sp.line, destUrl: `https://${sp.storeHost}/`, imageUrl: SPOT_IMAGE, priceText: null, region: sp.region, email: sp.email, weeks: SPOTLIGHT_WEEKS };
}

/** Admin: four free weeks, live at once (or after the store's current weeks). No card, no Stripe. */
export async function grantSpotlight(sp: SpotlightInput): Promise<{ id: string; startsAt: Date; endsAt: Date }> {
  const now = Date.now();
  const same = await prisma.sisterAd.findMany({ where: { tier: SPOTLIGHT, storeHost: sp.storeHost, status: "approved", endsAt: { gt: new Date(now) } }, select: { endsAt: true } });
  const start = spotlightStart(now, same.map((l) => l.endsAt!.getTime()));
  const end = start + SPOTLIGHT_WEEKS * WEEK_MS;
  const row = await prisma.sisterAd.create({
    data: { ...spotRow(sp), amountCents: 0, status: "approved", reason: "Free weeks (owner's grant)", startsAt: new Date(start), endsAt: new Date(end) },
    select: { id: true },
  });
  return { id: row.id, startsAt: new Date(start), endsAt: new Date(end) };
}

/** Admin: a paid four weeks on offer. The store opens the returned link to pay; nothing is charged until the owner approves. */
export async function offerSpotlight(sp: SpotlightInput): Promise<{ id: string; payUrl: string }> {
  const row = await prisma.sisterAd.create({ data: { ...spotRow(sp), amountCents: SPOTLIGHT_PRICE_CENTS, status: "offered" }, select: { id: true } });
  return { id: row.id, payUrl: `https://riftcompare.com/api/sister-ads/spotlight/pay?id=${row.id}` };
}

/**
 * The store opened its pay link: a fresh Stripe Checkout (card held, like every order), or the one already open, so two clicks
 * never make two holds. Null when the offer is gone (paid, withdrawn) and the store should be told so.
 */
export async function spotlightCheckout(id: string): Promise<string | null> {
  // Twice at most: a second pass only after another click won the race for the offer, to hand back that click's Checkout.
  for (let attempt = 0; attempt < 2; attempt++) {
    const ad = await prisma.sisterAd.findUnique({ where: { id } });
    if (!ad || ad.tier !== SPOTLIGHT || ad.amountCents <= 0) return null;
    if (ad.status !== "offered" && ad.status !== "awaiting_payment") return null;
    if (ad.status === "awaiting_payment" && ad.stripeSessionId) {
      // Throws when Stripe cannot be asked: better "try again in a minute" than a second Checkout beside one that may be open.
      const open = await stripe().checkout.sessions.retrieve(ad.stripeSessionId);
      if (open.status === "open" && open.url) return open.url;
      // Paid a moment ago and the webhook has not landed yet: never a second hold.
      if (open.status === "complete") return null;
    }
    const what = `Store spotlight: DexCompare, MTG Compare and OP Compare, four weeks`;
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      customer_email: ad.email,
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: ad.amountCents, product_data: { name: what, description: ad.title.slice(0, 120) } } }],
      payment_intent_data: { capture_method: "manual", description: what, metadata: { kind: "sister_ad", adId: ad.id, site: ad.site } },
      metadata: { kind: "sister_ad", adId: ad.id, site: ad.site },
      custom_text: { submit: { message: "Your card is only held for now. It is charged when we confirm your four weeks (usually within a day), and released if we can't." } },
      success_url: `https://dexcompare.io/advertise?ordered=1`,
      cancel_url: `https://dexcompare.io/advertise?cancelled=1`,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    // Claim the offer for this session, only if the row is still exactly as it was read (same status, same Checkout). If
    // another click got there first, close ours and go round again to use that click's Checkout.
    const r = await prisma.sisterAd.updateMany({ where: { id, status: ad.status, stripeSessionId: ad.stripeSessionId }, data: { status: "awaiting_payment", stripeSessionId: session.id } });
    if (r.count === 1) return session.url ?? null;
    await stripe().checkout.sessions.expire(session.id).catch(() => {});
  }
  return null;
}

/** Admin: take back a paid month that is on offer and not paid for (the pay link then says it is no longer on offer). */
export async function withdrawSpotlight(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const ad = await prisma.sisterAd.findUnique({ where: { id }, select: { tier: true, status: true, stripeSessionId: true } });
  if (!ad || ad.tier !== SPOTLIGHT || (ad.status !== "offered" && ad.status !== "awaiting_payment")) return { ok: false, error: "Not on offer." };
  const r = await prisma.sisterAd.updateMany({ where: { id, tier: SPOTLIGHT, status: ad.status }, data: { status: "cancelled", reason: "Offer withdrawn." } });
  if (r.count === 0) return { ok: false, error: "It changed just now; reload the page." };
  // Close the open Checkout too. If it was paid in this very moment, adPaid finds the order cancelled and releases the hold.
  if (ad.stripeSessionId) await stripe().checkout.sessions.expire(ad.stripeSessionId).catch(() => {});
  return { ok: true };
}

/** The spotlights one site may draw now (public: no email, no money). */
export async function liveSpotlights(siteKey: string): Promise<PublicSpotlight[]> {
  if (!isSpotlightSite(siteKey)) return [];
  const rows = await prisma.sisterAd.findMany({
    where: { tier: SPOTLIGHT, status: "approved", endsAt: { gt: new Date() }, startsAt: { not: null }, storeHost: { not: null } },
    orderBy: { startsAt: "asc" },
    take: 40,
    select: { id: true, storeHost: true, title: true, blurb: true, region: true, startsAt: true, endsAt: true },
  });
  return rows.map((r) => ({ id: r.id, store: r.storeHost!, name: r.title, line: r.blurb, region: r.region, startsAt: r.startsAt!.toISOString(), endsAt: r.endsAt!.toISOString() }));
}
