import { z } from "zod";
import type { prisma } from "./db";
import { isPremium, type EntitlementUser } from "./premium";
import { alertPairKey, type AlertPrice } from "./alert-price";
import { ENTRY_TIER_NAME } from "./site";
import { BULK_TARGET_PCTS, targetUnder } from "./target-percent";
import { MAX_TARGET_CENTS } from "./target-price";
import { applyTargetPrice, type TargetDb } from "./target-alerts";

// ONE TAP, A TARGET ON EVERY CARD YOU WATCH (Premium; 2026-12-22, DECISIONS.md
// "Premium that sets itself up"). On 22 Dec none of the 15 paying members had a
// target price: each one had to be typed, card by card. This sets them all at
// once, a chosen percentage under today's price.
//
//   • Only watches WITHOUT a target are touched: a price a member typed is
//     never overwritten.
//   • "Today's price" is the ALERT price (lib/alert-price.ts), the same figure
//     the alert run compares with, in each watch's own market currency. A card
//     no store lists today is skipped and counted, never guessed at.
//   • Premium only, because it is the tier with unlimited targets. The free
//     target and Plus's 25 stay as they were, set one at a time.
//   • `undo` clears exactly the watches the last tap set (their ids go back to
//     the browser), so trying it costs nothing.
//
// Every read and write is scoped by userId: that is the ownership check.

export const BULK_TARGET_MAX = 500; // the watchlist's own cap

const bodySchema = z.union([
  z.object({ pct: z.number().int().refine((n) => (BULK_TARGET_PCTS as readonly number[]).includes(n)) }),
  z.object({ undo: z.array(z.string().min(1).max(64)).min(1).max(BULK_TARGET_MAX), pct: z.undefined() }),
]);

export type BulkTargetDb = { priceAlert: Pick<typeof prisma.priceAlert, "findMany" | "updateMany"> };
export type AlertPricesFor = (pairs: { cardId: string; market: string }[]) => Promise<Map<string, AlertPrice>>;

export async function applyBulkTargets(
  db: BulkTargetDb,
  user: EntitlementUser & { id: string },
  rawBody: unknown,
  pricesFor: AlertPricesFor,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) return { status: 400, body: { error: `Send { pct }: one of ${BULK_TARGET_PCTS.join(", ")}.` } };

  // Undo is open to a lapsed member too: clearing is never blocked.
  if ("undo" in parsed.data) {
    const res = await db.priceAlert.updateMany({
      where: { userId: user.id, id: { in: parsed.data.undo } },
      data: { targetCents: null, targetEmailedCents: null },
    });
    return { status: 200, body: { ok: true, cleared: res.count } };
  }

  if (!isPremium(user, "premium")) {
    return { status: 402, body: { error: `Setting every target at once comes with ${ENTRY_TIER_NAME}.`, code: "premium" } };
  }

  const { pct } = parsed.data;
  const rows = await db.priceAlert.findMany({
    where: { userId: user.id, targetCents: null },
    orderBy: { createdAt: "desc" },
    take: BULK_TARGET_MAX,
    select: { id: true, cardId: true, market: true },
  });
  if (!rows.length) return { status: 200, body: { ok: true, set: [], skipped: 0 } };

  let prices: Map<string, AlertPrice>;
  try {
    prices = await pricesFor(rows.map((r) => ({ cardId: r.cardId, market: r.market })));
  } catch {
    return { status: 503, body: { error: "Couldn't read today's prices. Please try again." } };
  }

  // Watches that get the same target share one statement: a watchlist is full
  // of cards at the same few prices, so this is far fewer writes than rows.
  const byTarget = new Map<number, string[]>();
  for (const r of rows) {
    const p = prices.get(alertPairKey(r.market, r.cardId));
    const target = p?.state === "priced" && p.priceCents != null ? targetUnder(p.priceCents, pct) : null;
    if (target == null || target > MAX_TARGET_CENTS) continue;
    byTarget.set(target, [...(byTarget.get(target) ?? []), r.id]);
  }
  const set: { id: string; targetCents: number }[] = [];
  for (const [targetCents, ids] of byTarget) {
    // targetCents: null again in the where: a target typed in another tab
    // between the read and this write is kept.
    await db.priceAlert.updateMany({
      where: { userId: user.id, id: { in: ids }, targetCents: null },
      data: { targetCents, targetEmailedCents: null },
    });
    for (const id of ids) set.push({ id, targetCents });
  }
  return { status: 200, body: { ok: true, set, skipped: rows.length - set.length } };
}

const oneSchema = z.object({
  cardId: z.string().min(1).max(64),
  market: z.enum(["AU", "US", "UK", "SG", "CA", "EU"]),
  pct: z.number().int().refine((n) => (BULK_TARGET_PCTS as readonly number[]).includes(n)),
});

/**
 * The same tap for ONE card, straight after its watch was made (components/TargetAsk.tsx): `pct` under today's alert price.
 * Open to every account, inside its own limit: the write is applyTargetPrice's, so a free account's one target, Plus's 25 and
 * the ownership check are exactly the typed field's. 409 "no_price" when no store lists the card today.
 */
export async function applyOneTarget(
  db: TargetDb,
  user: EntitlementUser & { id: string },
  rawBody: unknown,
  pricesFor: AlertPricesFor,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const parsed = oneSchema.safeParse(rawBody);
  if (!parsed.success) return { status: 400, body: { error: "Send { cardId, market, pct }." } };
  const { cardId, market, pct } = parsed.data;
  let price: AlertPrice | undefined;
  try {
    price = (await pricesFor([{ cardId, market }])).get(alertPairKey(market, cardId));
  } catch {
    return { status: 503, body: { error: "Couldn't read today's price. Please try again." } };
  }
  const targetCents = price?.state === "priced" && price.priceCents != null ? targetUnder(price.priceCents, pct) : null;
  if (targetCents == null) return { status: 409, body: { error: "No store has a price for this card today, so there is nothing to work from yet.", code: "no_price" } };
  return applyTargetPrice(db, user, cardId, { market, targetCents });
}
