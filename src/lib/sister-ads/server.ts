import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { prisma } from "../db";
import { stripe } from "../stripe";
import { sendEmail, emailShell, escapeHtml } from "../email";
import { notifyOwnerBounded } from "../ops/notify-owner";
import { sisterSite } from "../sister-alerts/sites";
import { WEEK_MS, WEEK_PRICE_CENTS, amountFor, startFor, type AdInput, type AdRegion, type PublicAd } from "./core";
import { OWNER_GRANTS, RENEWAL_NOTICE_DAYS, SPOTLIGHT, SPOTLIGHT_SITE_NAMES, SPOTLIGHT_SITES, SPOTLIGHT_PRICE_CENTS, spotlightPriceCents, usdText, SPOTLIGHT_WEEKS, foldStoreTraffic, isSpotlightSite, monthKey, storeClickKey, storeOrdersKey, storeSalesKey, type StoreTraffic, renewalsDue, spotlightStart, urlIsStore, type SpotlightApplication, type PublicSpotlight, type SpotlightInput } from "./spotlight";
import { PACKAGE_WEEKS, TIERS, TIER_INFO, adSite, packagePrice, scope as scopeOf, scopesCovering, usd, type DataRequest, type Enquiry, type PackageGrant, type ScopeKey, type Tier } from "./packages";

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
    const held = await prisma.sisterAd.findUnique({ where: { id }, select: { tier: true, scope: true, paymentIntentId: true } });
    if (pi && held && isPayLinkRow(held) && held.paymentIntentId !== pi) await stripe().paymentIntents.cancel(pi).catch((e) => console.error("[sister-ads] second spotlight hold not released", id, e));
    return;
  }
  const ad = await prisma.sisterAd.findUnique({ where: { id }, select: { site: true, title: true, weeks: true, destUrl: true, email: true, tier: true, scope: true, amountCents: true, stripeSessionId: true } });
  if (!ad) return;
  // Paid through an older Checkout of the same pay link: close the newer one so it cannot be paid as well.
  if (isPayLinkRow(ad) && ad.stripeSessionId && ad.stripeSessionId !== session.id) await stripe().checkout.sessions.expire(ad.stripeSessionId).catch(() => {});
  // A store that has already run a spotlight was reviewed then: its next four weeks are charged and booked at once (owner,
  // 2026-12-09: "a strong pipeline and ability for these stores to pay"), so a renewal never waits on the owner or lets the
  // 7-day card hold lapse. A first-time store still waits for the owner's Approve.
  if (ad.tier === SPOTLIGHT) {
    const host = (await prisma.sisterAd.findUnique({ where: { id }, select: { storeHost: true } }))?.storeHost;
    const ranBefore = host ? await prisma.sisterAd.count({ where: { tier: SPOTLIGHT, storeHost: host, status: "approved", NOT: { id } } }) : 0;
    if (ranBefore > 0) {
      const r2 = await approveAd(id);
      if (r2.ok) return;
    }
  }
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

/** A Store spotlight email: from Compare Empire, and a reply reaches the owner's inbox, where the store's thread already is. */
export const SPOT_REPLY_TO = "riftcompare@gmail.com";
function spotMail(to: string, subject: string, lines: string[]) {
  const inner = lines.map((l) => `<tr><td style="padding:6px 32px;font-size:14px;color:#b8c0cc">${escapeHtml(l)}</td></tr>`).join("");
  return sendEmail(to, subject, emailShell(subject, inner, `Compare Empire · Store spotlight on our card price sites`), {
    text: lines.join("\n\n"),
    from: "Compare Empire <noreply@riftcompare.com>",
    headers: { "Reply-To": SPOT_REPLY_TO },
  }).catch(() => false);
}
const spotDay = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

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
  // A package bought while the same buyer's weeks on that scope still run (Pullstar's free weeks) starts when they end.
  const sameBuyer =
    ad.tier && ad.tier !== SPOTLIGHT && ad.scope
      ? await prisma.sisterAd.findMany({ where: { tier: { not: SPOTLIGHT }, scope: ad.scope, email: ad.email, status: "approved", endsAt: { gt: new Date(now) }, NOT: { id } }, select: { endsAt: true } })
      : [];
  const start = ad.tier === SPOTLIGHT ? spotlightStart(now, sameStore.map((l) => l.endsAt!.getTime())) : ad.tier ? spotlightStart(now, sameBuyer.map((l) => l.endsAt!.getTime())) : startFor(now, live.map((l) => l.endsAt!.getTime()));
  const end = start + ad.weeks * WEEK_MS;
  await prisma.sisterAd.update({ where: { id }, data: { status: "approved", startsAt: new Date(start), endsAt: new Date(end), reason: null } });
  const day = (t: number) => new Date(t).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  if (ad.tier === SPOTLIGHT) {
    await mail(ad.email, `Your Store spotlight is confirmed`, [
      `Thanks. Your card has been charged ${usdText(ad.amountCents)} for four weeks of the Store spotlight for ${ad.title} on ${SPOTLIGHT_SITE_NAMES}.`,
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

/** Someone wants our shop prices ("Use our prices", 2026-12-28): nothing is stored, the owner is told (bounded) and approves any price. */
export async function sendDataRequest(siteKey: string, r: DataRequest): Promise<void> {
  const wants = r.offer ? `Offers US$${(r.offer.cents / 100).toFixed(2)} ${r.offer.per === "month" ? "a month" : "once"}` : "Free sample for a credit link";
  await notifyOwnerBounded({
    kind: "data-request",
    headline: `${r.company}: ${wants} (${siteName(siteKey)})`,
    from: `${r.company} <${r.email}>`,
    fields: [["Asked on", siteName(siteKey)], ["Wants", wants], ["Website", r.website]],
    body: r.message,
  });
}

/** Admin: a package placed by hand (free weeks, or four weeks paid by invoice). Live at once; no Stripe, no email. */
export async function grantPackage(g: PackageGrant): Promise<{ id: string; startsAt: Date; endsAt: Date }> {
  const now = Date.now();
  const end = now + PACKAGE_WEEKS * WEEK_MS;
  const row = await prisma.sisterAd.create({
    data: {
      site: scopeOf(g.scope)?.sites[0] ?? g.scope,
      tier: g.tier,
      scope: g.scope,
      title: g.title,
      blurb: g.blurb,
      destUrl: g.destUrl,
      imageUrl: g.imageUrl,
      priceText: null,
      region: g.region,
      email: g.email,
      weeks: PACKAGE_WEEKS,
      amountCents: g.amountCents,
      status: "approved",
      reason: g.amountCents > 0 ? "Paid by invoice (owner's grant)" : "Free weeks (owner's grant)",
      startsAt: new Date(now),
      endsAt: new Date(end),
      paidAt: g.amountCents > 0 ? new Date(now) : null,
    },
    select: { id: true },
  });
  return { id: row.id, startsAt: new Date(now), endsAt: new Date(end) };
}

/**
 * Admin: offer a package by Stripe pay link (owner, 2026-12-16: "its better to pay by stripe"), for a deal agreed by email such
 * as Pullstar's. Same as a booking from /advertise (card held at Checkout, charged on Approve) but at the amount agreed. One open
 * offer per buyer and scope: asking twice hands back the same link, so nobody can pay for the same four weeks twice.
 */
export async function offerPackage(g: PackageGrant): Promise<{ id: string; payUrl: string; amountCents: number }> {
  const open = await prisma.sisterAd.findFirst({ where: { tier: g.tier, scope: g.scope, email: g.email, status: { in: ["offered", "awaiting_payment"] } }, orderBy: { createdAt: "desc" }, select: { id: true, amountCents: true } });
  if (open) return { id: open.id, payUrl: payLink(open.id), amountCents: open.amountCents };
  const row = await prisma.sisterAd.create({
    data: {
      site: scopeOf(g.scope)?.sites[0] ?? g.scope,
      tier: g.tier,
      scope: g.scope,
      title: g.title,
      blurb: g.blurb,
      destUrl: g.destUrl,
      imageUrl: g.imageUrl,
      priceText: null,
      region: g.region,
      email: g.email,
      weeks: PACKAGE_WEEKS,
      amountCents: g.amountCents,
      status: "offered",
      reason: "Offered by pay link (owner's deal)",
    },
    select: { id: true },
  });
  return { id: row.id, payUrl: payLink(row.id), amountCents: g.amountCents };
}

const payLink = (id: string) => `https://riftcompare.com/api/sister-ads/pay?id=${id}`;

/** A row sold by pay link: a Store spotlight, or a package with a tier and scope. */
const isPayLinkRow = (ad: { tier: string | null; scope: string | null }) =>
  ad.tier === SPOTLIGHT || (!!ad.scope && (TIERS as readonly string[]).includes(ad.tier ?? ""));

// ── STORE SPOTLIGHT (lib/sister-ads/spotlight.ts has the rules) ──────────────────────────────────────────────────

const SPOT_IMAGE = "https://riftcompare.com/icon.png";

function spotRow(sp: SpotlightInput) {
  return { site: "dex", tier: SPOTLIGHT, scope: SPOTLIGHT, storeHost: sp.storeHost, title: sp.name, blurb: sp.line, destUrl: `https://${sp.storeHost}/`, imageUrl: SPOT_IMAGE, priceText: null, region: sp.region, email: sp.email, weeks: SPOTLIGHT_WEEKS };
}

/** Admin: four free weeks, live at once (or after the store's current weeks). No card, no Stripe. */
export async function grantSpotlight(sp: SpotlightInput, notify = true): Promise<{ id: string; startsAt: Date; endsAt: Date }> {
  const now = Date.now();
  const same = await prisma.sisterAd.findMany({ where: { tier: SPOTLIGHT, storeHost: sp.storeHost, status: "approved", endsAt: { gt: new Date(now) } }, select: { endsAt: true } });
  const start = spotlightStart(now, same.map((l) => l.endsAt!.getTime()));
  const end = start + SPOTLIGHT_WEEKS * WEEK_MS;
  const row = await prisma.sisterAd.create({
    data: { ...spotRow(sp), amountCents: 0, status: "approved", reason: "Free weeks (owner's grant)", startsAt: new Date(start), endsAt: new Date(end) },
    select: { id: true },
  });
  if (notify) await spotLiveMail(sp.email, sp.name, sp.line, start, end, true, spotlightPriceCents(sp.storeHost));
  return { id: row.id, startsAt: new Date(start), endsAt: new Date(end) };
}

/** Admin: a paid four weeks on offer. The store opens the returned link to pay; nothing is charged until the owner approves. */
export async function offerSpotlight(sp: SpotlightInput): Promise<{ id: string; payUrl: string; amountCents: number }> {
  // One open offer per store: asking twice (the admin form after the daily job, a double click) hands back the same pay link, so
  // a store can never hold two links and pay for the same four weeks twice.
  const price = spotlightPriceCents(sp.storeHost);
  const open = await prisma.sisterAd.findFirst({ where: { tier: SPOTLIGHT, storeHost: sp.storeHost, status: { in: ["offered", "awaiting_payment"] } }, orderBy: { createdAt: "desc" }, select: { id: true, status: true, amountCents: true } });
  if (open) {
    // An offer nobody has opened yet takes today's price (a founding rate added after it was made); one with a Checkout
    // already open keeps its own. Either way the caller gets the amount the row will charge, so an email never names another.
    let amountCents = open.amountCents;
    if (open.status === "offered" && amountCents !== price) {
      const moved = await prisma.sisterAd.updateMany({ where: { id: open.id, status: "offered" }, data: { amountCents: price } });
      if (moved.count === 1) amountCents = price;
    }
    return { id: open.id, payUrl: `https://riftcompare.com/api/sister-ads/spotlight/pay?id=${open.id}`, amountCents };
  }
  const row = await prisma.sisterAd.create({ data: { ...spotRow(sp), amountCents: price, status: "offered" }, select: { id: true } });
  return { id: row.id, payUrl: `https://riftcompare.com/api/sister-ads/spotlight/pay?id=${row.id}`, amountCents: price };
}

/**
 * The store opened its pay link: a fresh Stripe Checkout (card held, like every order), or the one already open, so two clicks
 * never make two holds. Null when the offer is gone (paid, withdrawn) and the store should be told so.
 */
export async function spotlightCheckout(id: string): Promise<string | null> {
  return offerCheckout(id);
}

/** A pay link was opened (a Store spotlight or an offered package): see spotlightCheckout. */
export async function offerCheckout(id: string): Promise<string | null> {
  // Twice at most: a second pass only after another click won the race for the offer, to hand back that click's Checkout.
  for (let attempt = 0; attempt < 2; attempt++) {
    const ad = await prisma.sisterAd.findUnique({ where: { id } });
    if (!ad || !isPayLinkRow(ad) || ad.amountCents <= 0) return null;
    if (ad.status !== "offered" && ad.status !== "awaiting_payment") return null;
    if (ad.status === "awaiting_payment" && ad.stripeSessionId) {
      // Throws when Stripe cannot be asked: better "try again in a minute" than a second Checkout beside one that may be open.
      const open = await stripe().checkout.sessions.retrieve(ad.stripeSessionId);
      if (open.status === "open" && open.url) return open.url;
      // Paid a moment ago and the webhook has not landed yet: never a second hold.
      if (open.status === "complete") return null;
    }
    const what =
      ad.tier === SPOTLIGHT
        ? `Store spotlight: all ${SPOTLIGHT_SITES.length} card price sites, four weeks`
        : `${TIER_INFO[ad.tier as Tier]?.name ?? "Featured"} package: ${scopeOf(ad.scope as ScopeKey)?.name ?? ad.scope}, four weeks`;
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
  const ad = await prisma.sisterAd.findUnique({ where: { id }, select: { tier: true, scope: true, status: true, stripeSessionId: true } });
  if (!ad || !isPayLinkRow(ad) || (ad.status !== "offered" && ad.status !== "awaiting_payment")) return { ok: false, error: "Not on offer." };
  const r = await prisma.sisterAd.updateMany({ where: { id, tier: ad.tier, status: ad.status }, data: { status: "cancelled", reason: "Offer withdrawn." } });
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

function spotLiveMail(to: string, name: string, line: string | null, start: number, end: number, free: boolean, priceCents = SPOTLIGHT_PRICE_CENTS) {
  return spotMail(to, `Your Store spotlight is ${start > Date.now() + 3_600_000 ? "booked" : "live"}`, [
    `${name}'s Store spotlight runs from ${spotDay(start)} to ${spotDay(end)} on ${SPOTLIGHT_SITE_NAMES}.${free ? " These four weeks are free." : ""}`,
    `It shows as a labelled box under the price table on product pages where you have the item in stock, for shoppers in your market${line ? `, with your line: "${line}"` : ""}. It never changes the price order.`,
    `It can take up to six hours to appear. Clicks reach your product pages tagged utm_source=<the site's domain> (dexcompare.io, mtgcompare.app, riftcompare.com and so on) and utm_medium=spotlight (referral for your price rows), so you can see them in your own analytics.`,
    `${RENEWAL_NOTICE_DAYS} days before the end we'll email you its views and clicks, and a link to book the next four weeks for ${usdText(priceCents)}${priceCents < SPOTLIGHT_PRICE_CENTS ? ` (your founding-store rate; the standard price is ${usdText(SPOTLIGHT_PRICE_CENTS)})` : ""} if you want them. Nothing renews by itself. To change your line or share feedback, just reply to this email.`,
  ]);
}

/** The most applications and feedback notes the public form takes in one UTC day, whoever sends them. */
export const INTAKE_DAILY_CAP = 40;
/** The most acknowledgement emails one address is sent in one UTC day. */
export const ACK_PER_ADDRESS = 2;

async function bumpTo(key: string): Promise<number> {
  return (await prisma.counter.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } }, select: { value: true } })).value;
}

/**
 * The public form is open to anyone who can type an address, so it is bounded here, in the database, not only by the route's
 * per-instance rate limit: a hard cap on what one day takes in, and at most ACK_PER_ADDRESS acknowledgements to one address a
 * day, so the form can never be used to flood somebody's inbox from our domain. The address is kept only as a hash, for the day.
 */
async function intakeGate(email: string): Promise<{ ack: boolean }> {
  const day = new Date().toISOString().slice(0, 10);
  const n = await bumpTo(`spot:intake:${day}`);
  if (n > INTAKE_DAILY_CAP) throw new Error("Store spotlight form: daily cap reached");
  if (n === 1) await prisma.counter.deleteMany({ where: { key: { startsWith: "spot:ack:" }, NOT: { key: { startsWith: `spot:ack:${day}:` } } } }).catch(() => {});
  const who = createHash("sha256").update(email).digest("hex").slice(0, 24);
  return { ack: (await bumpTo(`spot:ack:${day}:${who}`)) <= ACK_PER_ADDRESS };
}

/** A name we repeat in an email we send to an address a stranger typed: never one that carries a link. */
export function mailName(name: string): string {
  return /https?:|www\.|\/|\.[a-z]{2,}\b/i.test(name) ? "" : name;
}

/** A store's application from a site's /advertise page: kept as an "applied" row for the owner, acknowledged at once. */
export async function applySpotlight(a: SpotlightApplication): Promise<void> {
  const { ack } = await intakeGate(a.email);
  const hi = mailName(a.storeName) ? `Thanks, ${mailName(a.storeName)}.` : "Thanks.";
  if (a.kind === "feedback") {
    await prisma.feedback.create({ data: { message: `[Store spotlight, ${a.site}] ${a.storeName}${a.storeHost ? ` (${a.storeHost})` : ""}: ${a.message}`.slice(0, 2000), email: a.email } });
    await notifyOwnerBounded({ kind: "sister-ad", headline: `Store spotlight feedback: ${a.storeName}`, from: `${a.storeName} <${a.email}>`, fields: [["Site", siteName(a.site)], ["Store", a.storeHost]], body: a.message ?? undefined });
    // The acknowledgement never repeats what was typed: the form must not be a way to send a stranger somebody else's words.
    if (ack)
      await spotMail(a.email, "Thanks for your feedback", [
        `${hi} We've got your feedback about the Store spotlight and a person reads every message. If it needs an answer, we'll reply to this address within two working days.`,
        `If you didn't send us anything, someone typed your address by mistake and you can ignore this email.`,
      ]);
    return;
  }
  const dup = await prisma.sisterAd.findFirst({ where: { tier: SPOTLIGHT, storeHost: a.storeHost!, status: "applied" }, select: { id: true } });
  if (!dup) {
    await prisma.sisterAd.create({
      data: { site: a.site, tier: SPOTLIGHT, scope: SPOTLIGHT, storeHost: a.storeHost, title: a.storeName, blurb: a.line, destUrl: `https://${a.storeHost}/`, imageUrl: SPOT_IMAGE, priceText: null, region: a.region!, email: a.email, weeks: SPOTLIGHT_WEEKS, amountCents: 0, status: "applied", reason: a.message?.slice(0, 300) ?? null },
    });
  }
  await notifyOwnerBounded({ kind: "sister-ad", headline: `Store spotlight application: ${a.storeName}`, from: `${a.storeName} <${a.email}>`, fields: [["Site", siteName(a.site)], ["Store", a.storeHost], ["Market", a.region], ["Line", a.line], ["Start or decline", "riftcompare.com/admin/sister-ads"]], body: a.message ?? undefined });
  if (ack)
    await spotMail(a.email, "We've got your Store spotlight application", [
      `${hi} We've got your application for the Store spotlight on ${SPOTLIGHT_SITE_NAMES}.`,
      `Next, we check that we list your store in ${a.region} and read its prices cleanly. That usually takes one or two working days. Then we email you the start and end dates. New stores get their first four weeks free, and after that it's US$${SPOTLIGHT_PRICE_CENTS / 100} per four weeks, paid by card through Stripe, with no automatic renewal.`,
      `If we don't list your store yet, we'll tell you what we need to add it. Questions: reply to this email. If you didn't apply, someone typed your address by mistake and you can ignore this email.`,
    ]);
}

/** Admin: start an applied store's free weeks. The application is claimed first, so two presses never start two runs. */
export async function startApplied(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await prisma.sisterAd.findUnique({ where: { id } });
  if (!a || a.status !== "applied" || a.tier !== SPOTLIGHT || !a.storeHost) return { ok: false, error: "Not an open application." };
  const claim = await prisma.sisterAd.updateMany({ where: { id, status: "applied" }, data: { status: "cancelled", reason: "Application started as free weeks" } });
  if (claim.count === 0) return { ok: false, error: "It changed just now; reload the page." };
  try {
    await grantSpotlight({ storeHost: a.storeHost, name: a.title, line: a.blurb, region: a.region as SpotlightInput["region"], email: a.email });
  } catch (e) {
    await prisma.sisterAd.updateMany({ where: { id, status: "cancelled" }, data: { status: "applied", reason: a.reason } }).catch(() => {});
    throw e;
  }
  return { ok: true };
}

/** Admin: decline an application, and tell the store why (once). */
export async function declineApplied(id: string, reason: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await prisma.sisterAd.findUnique({ where: { id } });
  if (!a || a.status !== "applied") return { ok: false, error: "Not an open application." };
  const why = (reason.trim().slice(0, 300) || "we don't list your store yet").replace(/[.\s]+$/, "");
  const claim = await prisma.sisterAd.updateMany({ where: { id, status: "applied" }, data: { status: "rejected", reason: why } });
  if (claim.count === 0) return { ok: false, error: "It changed just now; reload the page." };
  await spotMail(a.email, "About your Store spotlight application", [`Thanks for applying, ${a.title}. We can't start a spotlight for you right now: ${why}.`, `Nothing was charged. Reply to this email if you'd like to talk it through.`]);
  return { ok: true };
}

// ── Views and clicks, counted by us so every store gets real numbers ─────────────────────────────────────────────

const seenKey = (id: string) => `spot:seen:${id}`;
const clickKey = (id: string) => `spot:click:${id}`;
const renewalKey = (id: string) => `spot:renewal:${id}`;

async function bump(key: string): Promise<void> {
  await prisma.counter.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } } });
}

const isLive = (id: string) => prisma.sisterAd.count({ where: { id, tier: SPOTLIGHT, status: "approved", startsAt: { lte: new Date() }, endsAt: { gt: new Date() } } });

/** A box was shown (one beacon per visitor tab per spotlight). Only a live spotlight counts. */
export async function spotlightSeen(id: string): Promise<void> {
  if (await isLive(id)) await bump(seenKey(id));
}

/** A click on a box's link (a beacon from the box; the link itself goes straight to the store). Only a live spotlight counts. */
export async function spotlightClicked(id: string): Promise<void> {
  if (await isLive(id)) await bump(clickKey(id));
}

/**
 * The redirect form of a click (kept for any page still carrying a /go link): the store's own page, and only for a spotlight the
 * owner approved, so an application nobody reviewed can never turn this into a redirect to its host. Else null.
 */
export async function spotlightClick(id: string, to: string, count = true): Promise<string | null> {
  const ad = await prisma.sisterAd.findFirst({ where: { id, tier: SPOTLIGHT, status: "approved" }, select: { storeHost: true, startsAt: true, endsAt: true } });
  if (!ad?.storeHost || !urlIsStore(to, ad.storeHost)) return null;
  const now = Date.now();
  if (count && ad.startsAt && ad.endsAt && ad.startsAt.getTime() <= now && ad.endsAt.getTime() > now) await bump(clickKey(id)).catch(() => {});
  return to;
}

export async function spotlightStats(ids: string[]): Promise<Map<string, { seen: number; clicks: number }>> {
  const keys = ids.flatMap((id) => [seenKey(id), clickKey(id)]);
  const rows = keys.length ? await prisma.counter.findMany({ where: { key: { in: keys } }, select: { key: true, value: true } }) : [];
  const v = new Map(rows.map((r) => [r.key, r.value]));
  return new Map(ids.map((id) => [id, { seen: v.get(seenKey(id)) ?? 0, clicks: v.get(clickKey(id)) ?? 0 }]));
}

// ── Visitors our price tables send each spotlight store, and what the store says they bought ─────────────────────

const TRAFFIC_STATUSES = ["approved", "offered", "awaiting_payment", "pending"];
let storeHostsCache: { at: number; hosts: Set<string> } | null = null;

/** The stores we count traffic for: any with a spotlight run, booked or on offer. Read at most every ten minutes per instance. */
async function spotlightHosts(): Promise<Set<string>> {
  if (storeHostsCache && Date.now() - storeHostsCache.at < 600_000) return storeHostsCache.hosts;
  const rows = await prisma.sisterAd.findMany({ where: { tier: SPOTLIGHT, status: { in: TRAFFIC_STATUSES }, storeHost: { not: null } }, select: { storeHost: true }, orderBy: { createdAt: "desc" }, take: 500 });
  storeHostsCache = { at: Date.now(), hosts: new Set(rows.map((r) => r.storeHost!)) };
  return storeHostsCache.hosts;
}

/** A visitor on one of our sites clicked a spotlight store's own price row (or its box). Any other host is ignored. */
export async function storeClicked(site: string, host: string): Promise<void> {
  if (!isSpotlightSite(site) || !(await spotlightHosts()).has(host)) return;
  await bump(storeClickKey(host, site, monthKey(Date.now())));
}

/** Admin: the store's own figure for one month's orders from our traffic (replaces what was recorded for that month). */
export async function recordStoreSales(host: string, month: string, salesCents: number, orders: number): Promise<void> {
  await prisma.$transaction([
    prisma.counter.upsert({ where: { key: storeSalesKey(host, month) }, create: { key: storeSalesKey(host, month), value: salesCents }, update: { value: salesCents } }),
    prisma.counter.upsert({ where: { key: storeOrdersKey(host, month) }, create: { key: storeOrdersKey(host, month), value: orders }, update: { value: orders } }),
  ]);
}

/** One line per store host: visitors sent (by site, all time and this month) and the sales it reported. */
export async function storeTraffic(hosts: string[], now = Date.now()): Promise<Map<string, StoreTraffic>> {
  const list = [...new Set(hosts)].slice(0, 200);
  if (!list.length) return new Map();
  const rows = await prisma.counter.findMany({ where: { OR: list.flatMap((h) => [{ key: { startsWith: `store:click:${h}:` } }, { key: { startsWith: `store:sales:${h}:` } }, { key: { startsWith: `store:orders:${h}:` } }]) }, select: { key: true, value: true }, take: 5000 });
  return foldStoreTraffic(rows, now);
}

const storeToldKey = (host: string) => `store:told:${host}`;

/**
 * Visitors sent to one store since its last renewal email (all of them, the first time). Counters are by month, so a run is
 * measured from the all-time total at the last email (Counter `store:told:<host>`), never by adding whole months: two runs that
 * share a month would count that month's visitors twice. `total` is what to save once this email has gone.
 */
async function storeClicksSinceTold(host: string): Promise<{ visitors: number; total: number; first: boolean }> {
  const total = (await storeTraffic([host])).get(host)?.clicks ?? 0;
  const told = await prisma.counter.findUnique({ where: { key: storeToldKey(host) }, select: { value: true } });
  return { visitors: Math.max(0, total - (told?.value ?? 0)), total, first: !told };
}

// ── The daily job: numbers and an offer of the next four weeks, before a spotlight ends ──────────────────────────

export async function runSpotlightLifecycle({ dryRun = false }: { dryRun?: boolean } = {}): Promise<{ due: number; offered: string[]; failed: string[]; granted: string[] }> {
  // Owner's free-weeks grants (OWNER_GRANTS), once each: a store with any free spotlight row already is never granted again.
  const granted: string[] = [];
  const grantFailed: string[] = [];
  for (const g of OWNER_GRANTS) {
    try {
      const had = await prisma.sisterAd.findFirst({ where: { tier: SPOTLIGHT, storeHost: g.storeHost, amountCents: 0 }, select: { id: true } });
      if (had) continue;
      if (!dryRun) await grantSpotlight(g);
      granted.push(g.storeHost);
    } catch (e) {
      console.error("[spotlight grant]", g.storeHost, e);
      grantFailed.push(`grant:${g.storeHost}`);
    }
  }
  const now = Date.now();
  const rows = await prisma.sisterAd.findMany({
    where: { tier: SPOTLIGHT, OR: [{ status: { in: ["offered", "awaiting_payment", "pending"] } }, { status: "approved", endsAt: { gt: new Date(now - 86_400_000) } }] },
    select: { id: true, storeHost: true, status: true, startsAt: true, endsAt: true, title: true, blurb: true, region: true, email: true },
  });
  // Once per spotlight, whatever happens to the offer afterwards (paid, withdrawn by the owner, left to lapse): a marker row.
  const candidates = renewalsDue(rows, now);
  const told = new Set((candidates.length ? await prisma.counter.findMany({ where: { key: { in: candidates.map((r) => renewalKey(r.id)) } }, select: { key: true } }) : []).map((c) => c.key));
  const due = candidates.filter((r) => !told.has(renewalKey(r.id)));
  const offered: string[] = [];
  const failed: string[] = [];
  for (const r of due) {
    if (dryRun) {
      offered.push(r.storeHost!);
      continue;
    }
    try {
      const stats = (await spotlightStats([r.id])).get(r.id)!;
      // A count we could not read is left out of the email, never sent as "0 visitors".
      const sentTo = await storeClicksSinceTold(r.storeHost!).catch(() => null);
      const { id: offerId, payUrl, amountCents: offerCents } = await offerSpotlight({ storeHost: r.storeHost!, name: r.title, line: r.blurb, region: r.region as SpotlightInput["region"], email: r.email });
      const sent = await spotMail(r.email, `Your Store spotlight: the numbers, and the next four weeks`, [
        `${r.title}'s Store spotlight ends on ${spotDay(r.endsAt!.getTime())}. So far it has been shown ${stats.seen.toLocaleString("en-US")} times and clicked ${stats.clicks.toLocaleString("en-US")} times (each click went straight to your product page, tagged utm_medium=spotlight in your analytics).`,
        ...(sentTo
          ? [`Across all your price rows on our card price sites, we sent you ${sentTo.visitors.toLocaleString("en-US")} visitors ${sentTo.first ? "since your spotlight began" : "since our last report"} (tagged utm_source=<the site's domain>, such as dexcompare.io, mtgcompare.app or riftcompare.com, in your analytics). If you can, reply with how many orders and sales they made: it helps us show your store where it sells best.`]
          : []),
        `If you'd like the next four weeks, it's ${usdText(offerCents)}${offerCents < SPOTLIGHT_PRICE_CENTS ? " (your founding-store rate)" : ""} for ${SPOTLIGHT_SITE_NAMES} together, starting the moment these weeks end. Book and pay by card here: ${payUrl}`,
        `If not, do nothing: it simply ends, nothing renews by itself, and you stay listed in the price comparison as before. Reply to this email with any feedback.`,
      ]);
      if (!sent) {
        // The store never got its link: take the offer back so tomorrow's run starts clean and tries again.
        await withdrawSpotlight(offerId).catch(() => {});
        failed.push(r.storeHost!);
      } else {
        await bump(renewalKey(r.id));
        if (sentTo) await prisma.counter.upsert({ where: { key: storeToldKey(r.storeHost!) }, create: { key: storeToldKey(r.storeHost!), value: sentTo.total }, update: { value: sentTo.total } }).catch(() => {});
        offered.push(r.storeHost!);
      }
    } catch (e) {
      console.error("[spotlight lifecycle]", r.id, e);
      failed.push(r.storeHost!);
    }
  }
  if (offered.length && !dryRun) await notifyOwnerBounded({ kind: "sister-ad", headline: `Store spotlight: next four weeks offered to ${offered.join(", ")}`, fields: [["Admin", "riftcompare.com/admin/sister-ads"]] });
  return { due: due.length, offered, failed: [...grantFailed, ...failed], granted };
}
