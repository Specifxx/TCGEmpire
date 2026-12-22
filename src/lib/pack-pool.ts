// The cards one set's packs are dealt from (the simulator's page and /api/games/pack). Server only.
//
// One entry per set, held a day and purged with every release (CONTENT_TAG): the catalogue and its prices only change with
// one. It was read again every ten minutes, for the same rows.
import { prisma } from "./db";
import { openableSets } from "./pack-deal";
import { cachedOrDirect } from "./price-history";
import { CONTENT_TAG } from "./revalidate-content";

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
      imageThumbUrl: true,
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
