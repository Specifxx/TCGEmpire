// The cards one set's packs are dealt from (the simulator's page and /api/games/pack). Server only.
//
// One entry per set, held a day and purged with every release (CONTENT_TAG): the catalogue and its prices only change with
// one. It was read again every ten minutes, for the same rows.
import { prisma } from "./db";
import { poolOf, usdByCardFrom } from "./box-ev";
import { openableSets } from "./pack-deal";
import { cachedOrDirect } from "./price-history";
import { CONTENT_TAG } from "./revalidate-content";
import type { PoolCardOut } from "./rip-source";
import { preferMarketRows, TCG_US_MARKET_READ_KEYS } from "./tcg-market-rows";

async function read(setCode: string) {
  return prisma.card.findMany({
    // NO `variant: null` FILTER. It used to be here, and it silently made three of the four rates the page publishes
    // impossible: scripts/fix-altart-rarity.ts rewrites every `variant != null` row to rarity "Showcase", so filtering
    // them out removed every alt-art, and the over-numbered and signature prints that survived were reclassified into a
    // "Showcase" bucket nothing dealt from. poolOf() (lib/box-ev.ts) classifies on the collector number and variant, not
    // on the rarity column that script overwrites, which is exactly why it can see them.
    where: { setCode, isPromo: false, imageThumbUrl: { not: null } },
    select: {
      id: true, slug: true, name: true, setCode: true, collectorNumber: true, rarity: true,
      variant: true, isOvernumbered: true, isPromo: true,
      type: true, // runes, Legends and Battlefields have slots of their own
      imageThumbUrl: true, imageUrl: true,
      lowestPriceCents: true, lowestPriceCentsUs: true, lowestPriceCentsUk: true, lowestPriceCentsSg: true, lowestPriceCentsCa: true, lowestPriceCentsEu: true,
    },
    take: 2000,
  });
}

export type PackPoolCard = Awaited<ReturnType<typeof read>>[number];

/** A set's pack cards: every non-promo printing we have a picture of. */
export function packPool(setCode: string): Promise<PackPoolCard[]> {
  return cachedOrDirect(() => read(setCode), ["pack-pool", setCode], { revalidate: 86400, tags: [CONTENT_TAG] });
}

/** Can this set's packs be opened in the simulator today? The same answer its picker gives, for a link to it. */
export async function packsOpenHere(setCode: string): Promise<boolean> {
  return (await openableSets(packPool)).some((s) => s.code === setCode);
}

/** One set's TCGplayer US market prices: the Box EV calculator's basis (ordinary printing first, foil only when there is no other). */
function packPrices(setCode: string) {
  return cachedOrDirect(
    async () =>
      preferMarketRows(
        await prisma.retailerPrice.findMany({
          where: { retailer: { in: [...TCG_US_MARKET_READ_KEYS] }, country: "US", card: { setCode } },
          select: { cardId: true, priceCents: true, isFoil: true, retailer: true },
          take: 4000,
        }),
      ).map(({ cardId, priceCents, isFoil }) => ({ cardId, priceCents, isFoil })),
    ["pack-prices-usd", setCode],
    { revalidate: 86400, tags: [CONTENT_TAG] },
  );
}

/**
 * A set's cards by pack slot, each at its US market price (0 = none yet), for the opener to deal from in the browser. Runes have
 * a pool of their own, basic printings only: Riot gives no number for the special ones (lib/pack-deal.ts).
 */
export async function pricedPackPool(setCode: string): Promise<PoolCardOut[]> {
  const [rows, prices] = await Promise.all([packPool(setCode), packPrices(setCode)]);
  const usd = usdByCardFrom(prices);
  return rows.flatMap((c): PoolCardOut[] => {
    const pool = poolOf(c);
    if (!pool || (c.type === "Rune" && pool !== "Common")) return [];
    return [{ id: c.id, slug: c.slug, name: c.name, no: c.collectorNumber, pool: c.type === "Rune" ? "Rune" : pool, img: c.imageThumbUrl!, big: c.imageUrl, usd: usd.get(c.id) ?? 0 }];
  });
}
