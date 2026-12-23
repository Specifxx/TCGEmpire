// THE MOST SEARCHED CARD, AS THE FIRST LINE OF A LIST OF CARDS (2026-12-23, DECISIONS.md "Rift's lists open with a price").
//
// A set page, the price guide, the card list, the A-Z index and the five compare pages opened by saying what they are ("The complete
// Riftbound Origins card list, all 452 cards, sortable and filterable ..."). A free ChatGPT answer is written from a page's title and
// the first 200 characters or so from its h1 on, so none of them could answer "what do Origins cards cost?". They now open with one
// price a shopper asks for: the card visitors search most, its lowest store price, the store, how many stores have it, the day.
//
// WHY THE MOST SEARCHED CARD and not the dearest: the dearest cards are lone asks (a US$14,000 signature promo in one shop), a price
// nobody checks. The cheapest is a common at two cents. The one people look for is the useful one.
//
// THE SAME ANSWER AS THE CARD'S OWN PAGE (lib/card-answer.ts): rows go through computeMarket(), eBay and Amazon are never "the lowest"
// (owner's standing rule), and a card is passed over when eBay asks less than every store, because its own page would show the lower
// price, and when no second store comes near the lowest price, because a lone low price is the likeliest misread.
//
// Outside the US TCGplayer's row is its US price converted (a row on the page, owner 2026-10-02): a card it leads is passed over too,
// so the store named is one that charges in the reader's own currency.
//
// EGRESS: one cached entry per market and list, purged by the price import. A dozen cards (forty for the whole game), their open
// listings in one market, and one integer a card for the median. It caches itself: never call it inside another unstable_cache
// (tests/nested-cache.test.ts).
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { cardDisplayName } from "./card-name";
import { buildCardWhere } from "./cards";
import { COUNTRIES, priceField, type Country } from "./country";
import { effectiveShippingCents } from "./retailers";
import { SHELF_MARKETS } from "./home-box-load";
import { cachedOrDirect } from "./price-history";
import { computeMarket, type MarketRow } from "./market-rows";
import { CONTENT_TAG } from "./revalidate-content";
import { pickWanted, wantedCardLine, type WantedCard } from "./wanted-card-line";

/** How many of the most searched cards are tried before a list goes without a line: a set's, and the whole game's. */
const CANDIDATES = 12;
const CANDIDATES_ALL = 40;

async function computeWantedCard(country: Country, setCode?: string): Promise<WantedCard | null> {
  const field = priceField(country);
  const where = buildCardWhere({ set: setCode, priced: "1" }, country);
  const [cards, priced] = await Promise.all([
    prisma.card.findMany({
      where,
      // The order of the "Most popular" rows (getPopularCards), so the card named here is the first one shown there.
      orderBy: [
        { searchCount: "desc" },
        { [field]: { sort: "desc", nulls: "last" } } as Prisma.CardOrderByWithRelationInput,
        { viewCount: "desc" },
      ],
      take: setCode ? CANDIDATES : CANDIDATES_ALL,
      select: { id: true, slug: true, name: true, rarity: true, collectorNumber: true, variant: true, isPromo: true },
    }),
    prisma.card.findMany({ where, select: { [field]: true } as Prisma.CardSelect }) as unknown as Promise<Record<string, number | null>[]>,
  ]);
  if (!cards.length) return null;
  const listings = await prisma.retailerPrice.findMany({
    where: { cardId: { in: cards.map((c) => c.id) }, country, inStock: true },
    select: {
      id: true, cardId: true, country: true, retailer: true, retailerName: true, priceCents: true,
      shippingCents: true, condition: true, isFoil: true, lastSeen: true,
    },
  });
  const rows = new Map<string, MarketRow[]>();
  for (const l of listings) {
    const row: MarketRow = {
      id: l.id, country: l.country, retailer: l.retailer, retailerName: l.retailerName, priceCents: l.priceCents,
      ship: effectiveShippingCents(l.shippingCents), condition: l.condition, isFoil: l.isFoil, inStock: true,
      lastSeen: new Date(l.lastSeen).toISOString(), buyHref: "", policyUrl: null,
    };
    rows.set(l.cardId, [...(rows.get(l.cardId) ?? []), row]);
  }
  return pickWanted(
    cards.map((c) => ({ name: cardDisplayName(c.name, c), slug: c.slug, view: computeMarket(rows.get(c.id) ?? [], country) })),
    priced.map((p) => p[field]).filter((c): c is number => typeof c === "number"),
  );
}

/** The most searched card of a set (or of the game) that has a price worth quoting in this market; null when none has. Never throws. */
export async function getWantedCard(country: Country, setCode?: string): Promise<WantedCard | null> {
  return cachedOrDirect(() => computeWantedCard(country, setCode), ["wanted-card-v1", country, setCode ?? "all"], {
    revalidate: 172800,
    tags: [CONTENT_TAG],
  }).catch((e) => {
    // A line is worth less than the page.
    console.error(`wanted-card: ${setCode ?? "all"} in ${country} failed, the page renders without its line:`, e);
    return null;
  });
}

/** The line for one market: "Origins" names the set, nothing means the whole game. */
export async function getWantedLine(country: Country, set?: { code: string; name: string }, half = true): Promise<string | null> {
  return wantedCardLine(await getWantedCard(country, set?.code), COUNTRIES[country], set?.name ?? "Riftbound", half);
}

/** Every market's line, for a page that is one CDN copy (components/MarketSlots.tsx shows the visitor's). */
export async function getWantedLines(set?: { code: string; name: string }, half = true): Promise<Partial<Record<Country, string | null>>> {
  return Object.fromEntries(await Promise.all(SHELF_MARKETS.map(async (c) => [c, await getWantedLine(c, set, half)] as const)));
}
