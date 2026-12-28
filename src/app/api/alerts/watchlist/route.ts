import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { cardTileSelect } from "@/lib/cards";
import { getCountry } from "@/lib/get-country";
import { alertBaselineSeed, alertPairKey, computeAlertPrices } from "@/lib/alert-price";
import { FREE_LIMIT_STATUS, freeLimitBody } from "@/lib/free-limits";
import { watchAllowance } from "@/lib/free-limits-server";
import { rewardWatch } from "@/lib/coins-server";
import { findCheaper } from "@/lib/cheaper-watch";
import { affiliateUrl } from "@/lib/affiliate";
import { COUNTRIES, currencyOf, type Country } from "@/lib/country";
import type { CheaperLine } from "@/components/CheaperFindLine";

/** Watches, newest first, checked for a cheaper eBay or TCGplayer copy per request: bounds the listings read. */
const CHEAPER_LOOKUP = 60;

// ─────────────────────────────────────────────────────────────────────────────
// The ACCOUNT-scoped half of price watches.
// ─────────────────────────────────────────────────────────────────────────────
// /api/alerts/subscribe is the anonymous half and stays exactly as it was: an
// email address, no session, no account. This route is what an account adds on
// top — the two things an email-only subscription structurally cannot do:
//   • list what you are watching (nothing links rows to a person);
//   • unwatch ONE card (the only removal was an unsubscribe-everything token).
//
// Rows are still written with `email` as well as `userId`. That is what keeps
// the drop cron (lib/price-alerts.ts) and the one-click unsubscribe working
// untouched — neither of them knows accounts exist.
//
// Session cookie ⇒ cookies() ⇒ never cacheable.
export const dynamic = "force-dynamic";

// GET — every card this account watches, newest first, in cardTileSelect() shape
// so the client can hand each row straight to <CardTile/>.
//
// ?ids=1 — card ids only. lib/use-watchlist.ts calls this on EVERY signed-in
// page view (the header's watch control and every tile's heart), and all it
// builds is a Set of card ids; the full shape below carries a card tile plus a
// per-card RetailerPrice _count subquery for each of up to 500 rows. Only the
// watchlist itself (Watchlist.tsx: /watching and the drawer) needs that.
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });

  if (new URL(req.url).searchParams.get("ids") === "1") {
    const ids = await prisma.priceAlert
      .findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 500,
        select: { cardId: true },
      })
      .catch(() => []);
    return NextResponse.json({ items: ids }, { headers: { "Cache-Control": "no-store" } });
  }

  // ?targets=1 — how many of this account's watches carry a target price, and
  // nothing else: the "N of 25 used" count for a target field rendered away
  // from the watchlist (PriceAlertModal), which has no rows to count. One
  // indexed count, no rows returned. null on a failed count: the field then
  // shows no count rather than a wrong one.
  if (new URL(req.url).searchParams.get("targets") === "1") {
    const used = await prisma.priceAlert
      .count({ where: { userId: user.id, targetCents: { not: null } } })
      .catch(() => null);
    return NextResponse.json({ used }, { headers: { "Cache-Control": "no-store" } });
  }

  const country = getCountry();
  const items = await prisma.priceAlert
    .findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      // Bounded on purpose: the subscribe route caps a single request at 500
      // cards, so this is the most one account can plausibly hold, and an
      // unbounded findMany over a growing table is how egress bills happen.
      take: 500,
      select: {
        id: true,
        cardId: true,
        market: true,
        lastPriceCents: true,
        // "Watching from": the price at creation (null on rows older than the
        // column — the client falls back to lastPriceCents).
        startPriceCents: true,
        // The member's "notify me at" price, for the row's target field and
        // the "N of 25 used" count.
        targetCents: true,
        // "Snoozed until …" from an email's one-tap Snooze 30 days.
        snoozedUntil: true,
        createdAt: true,
        card: { select: cardTileSelect(country) },
      },
    })
    .catch(() => []);

  // Whether this address paused alert emails (AlertMute, keyed by the address
  // the rows are written with): one primary-key read. null on a failed read —
  // the page then shows no pause state rather than a wrong one.
  const paused = await prisma.alertMute
    .findUnique({ where: { email: user.email }, select: { email: true } })
    .then((r) => r != null)
    .catch(() => null);

  // A cheaper eBay or TCGplayer copy per watch (owner, 2026-12-28; lib/cheaper-watch.ts), as a tagged link. An extra: a
  // failed read leaves the list exactly as it was.
  const pairs = items
    .filter((i) => Object.prototype.hasOwnProperty.call(COUNTRIES, i.market))
    .slice(0, CHEAPER_LOOKUP)
    .map((i) => ({ cardId: i.cardId, market: i.market as Country }));
  const finds = pairs.length ? await findCheaper(prisma, pairs).catch(() => null) : null;
  const withFinds = items.map((i) => {
    const f = finds?.get(alertPairKey(i.market, i.cardId));
    if (!f) return i;
    const cheaper: CheaperLine = {
      retailer: f.retailer,
      name: f.name,
      href: affiliateUrl(f.url, f.retailer, "/watching"),
      totalCents: f.totalCents,
      postageKnown: f.postageCents != null,
      shopName: f.shopName,
      shopCents: f.shopCents,
      savePct: f.savePct,
      currency: currencyOf(i.market as Country),
    };
    return { ...i, cheaper };
  });

  return NextResponse.json({ items: withFinds, paused }, { headers: { "Cache-Control": "no-store" } });
}

const schema = z.object({
  cardId: z.string().min(1).max(64),
  market: z.enum(["AU", "US", "UK", "SG", "CA", "EU"]).default("US"),
});

// POST — watch one card for the signed-in account.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });

  const rl = rateLimit(`alerts:watch:${user.id}`, 60, 60_000);
  if (!rl.ok) return tooManyRequests(rl.retryAfter);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { cardId, market } = parsed.data;

  const card = await prisma.card.findUnique({ where: { id: cardId }, select: { id: true } });
  if (!card) return NextResponse.json({ error: "No matching card" }, { status: 400 });

  // THE FREE WATCHLIST LIMIT (lib/free-limits.ts, 2026-09-28): a free account
  // watches up to FREE_WATCHLIST_LIMIT distinct cards; any paid tier is
  // unlimited. Only a NEW card is refused — a card already watched (in any
  // market, or as an email-only watch this account is about to adopt) always
  // passes, and nothing already watched is touched. Checked before the price
  // read, so a refused add costs two tiny reads and no price query.
  const allowance = await watchAllowance(prisma, { email: user.email, account: user, cardIds: [card.id] });
  if (allowance.blocked.length) {
    return NextResponse.json(freeLimitBody("watchlist", allowance.count ?? allowance.limit), { status: FREE_LIMIT_STATUS });
  }

  // THE BASELINE, for a new row: today's ALERT PRICE for this (card, market),
  // null when no store has it — the same seed as /api/alerts/subscribe
  // (alertBaselineSeed; never the eBay-inclusive Card price). One card, one
  // bounded slim query. A failed read saves nothing.
  let seed: ReturnType<typeof alertBaselineSeed>;
  try {
    const prices = await computeAlertPrices(prisma, [{ cardId: card.id, market }], new Date(), { slim: true });
    seed = alertBaselineSeed(prices.get(alertPairKey(market, card.id)));
  } catch {
    return NextResponse.json({ error: "Couldn't read today's price. Please try again." }, { status: 503 });
  }

  // Reuse this address's existing unsubscribe token, so one emailed link still
  // covers every row for the address — account-owned or not.
  const existing = await prisma.priceAlert.findFirst({
    where: { email: user.email },
    select: { unsubToken: true },
  });

  // upsert, NOT createMany: the update branch is what lets an account ADOPT a row
  // the same person created anonymously before signing in. It stamps ownership
  // and deliberately touches nothing else — rewriting lastPriceCents would reset
  // the baseline and swallow the very drop the watch exists to catch.
  // The seed (lastPriceCents, startPriceCents, dropAnchorCents) is written in
  // the create branch ONLY — startPriceCents is "the price when you started
  // watching", so adopting an older anonymous row keeps that row's own start.
  const item = await prisma.priceAlert.upsert({
    where: { email_cardId_market: { email: user.email, cardId: card.id, market } },
    update: { userId: user.id },
    create: {
      email: user.email,
      userId: user.id,
      cardId: card.id,
      market,
      unsubToken: existing?.unsubToken ?? randomUUID(),
      ...seed,
    },
  });

  // RiftCompare Coins: a Premium member earns a pull for each new card watched,
  // up to three a day (lib/coins-server.ts). Best-effort; never fails the watch.
  const coins = await rewardWatch(user, card.id);

  return NextResponse.json({ ok: true, id: item.id, coins });
}
