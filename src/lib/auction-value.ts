import { prisma } from "./db";
import { cachedOrDirect, sydneyDayKey } from "./price-history";
import { CONTENT_TAG } from "./revalidate-content";
import { TCG_US_MARKET_READ_KEYS } from "./tcg-market-rows";
import { mergeTcgUsRows, belowTcgPct } from "./arbitrage";
import { cardIdentityStages, isChampionStamped, isGradedItem, type EbayCardIdentity } from "./ebay";
import { metalKindOf } from "./metal-cards";
import { usdCentsToCountry } from "./fx";
import { cardHref } from "./card-url";
import type { Country } from "./country";
import type { AuctionRow } from "./ebay-auctions";

// THE AUCTION VALUE COMPARER (Discord #feedback, underscore, 2026-11-28: "add a value comparer to auctions tab like bargaintcg.com has").
//
// Every auction lot gets, when we can be SURE which card it is, the card's TCGplayer US market price (converted into the
// market's currency) and how far the bid sits below or above it. It is read from data we already hold: no eBay call, no new
// request, nothing stored. The auction rows carry no card id on purpose (schema.prisma: "a wrong card link is worse than no card
// link"), so the lot is matched to a card by title with the SAME identity rules the daily eBay price pass and the auction alerts
// use (cardIdentityStages). Rules only refuse:
//   • raw cards only: a graded slab is not comparable to a raw market price and we hold no PSA 10 price, so a slab shows none
//     (never an invented number);
//   • exactly ONE card may match the title, else the lot shows no comparison;
//   • a bid under a quarter of market or over four times it is a wrong match, not a deal, and shows nothing.
// The figure is "bid at last check against TCGplayer's raw market price", and the board says so.

/** Cards with a US market price under this (USD cents) are never candidates: the board's bar is US$500 raw, so a US$30 card is a mismatch. */
export const VALUE_MIN_MARKET_USD_CENTS = 5_000;
const ROW_CAP = 3000;
/** A comparison outside these bounds (price / market) is a wrong match, not a deal. */
const MIN_RATIO = 0.25;
const MAX_RATIO = 4;

export interface ValueRef {
  card: { id: string; slug: string | null; name: string; setCode: string; collectorNumber: string; isPromo: boolean; tags: string | null };
  marketUsdCents: number;
}

export interface AuctionValue {
  cardName: string;
  cardPath: string;
  /** TCGplayer US market price in the market's own currency (cents). */
  marketCents: number;
  /** % the bid sits below market (negative = above). */
  bidBelowPct: number;
  /** Same for the Buy It Now price, when the lot has one. */
  binBelowPct: number | null;
}

export type AuctionRowWithValue = AuctionRow & { value?: AuctionValue };

export function identityOfCard(card: ValueRef["card"]): EbayCardIdentity {
  const [rawNum, total] = card.collectorNumber.split("/");
  return {
    name: card.name,
    setCode: card.setCode,
    number: (rawNum ?? "").replace(/\*/g, ""),
    total: total ?? "",
    isSignature: card.collectorNumber.includes("*"),
    isPromo: card.isPromo,
    metal: metalKindOf(card.tags),
    championStamp: isChampionStamped(card.tags),
  };
}

/** Pure: attach a value comparison to every raw lot that matches exactly one reference card. */
export function attachAuctionValues(rows: readonly AuctionRow[], refs: readonly ValueRef[], market: Country): AuctionRowWithValue[] {
  const prepared = refs.map((r) => ({ r, stages: cardIdentityStages(identityOfCard(r.card), { allowGraded: true }) }));
  return rows.map((row) => {
    if (row.grader || isGradedItem(row)) return row;
    const item = { title: row.title, price: { value: "1" } };
    const hits = prepared.filter((p) => p.stages.every((s) => s.pred(item)));
    if (hits.length !== 1) return row;
    const { r } = hits[0];
    const marketCents = usdCentsToCountry(r.marketUsdCents, market);
    if (!(marketCents > 0)) return row;
    const ratio = row.currentBidCents / marketCents;
    if (ratio < MIN_RATIO || ratio > MAX_RATIO) return row;
    const bidBelowPct = belowTcgPct(row.currentBidCents, marketCents);
    if (bidBelowPct == null) return row;
    const binBelowPct = row.buyItNowCents != null ? belowTcgPct(row.buyItNowCents, marketCents) : null;
    return {
      ...row,
      value: { cardName: r.card.name, cardPath: cardHref(r.card), marketCents, bidBelowPct, binBelowPct },
    };
  });
}

/**
 * The candidate cards and their TCGplayer US market prices. One entry for all markets (converted per request), held six hours;
 * about a hundred cards, well under the cache ceiling. Never called inside another unstable_cache callback (db.ts rule 6).
 * Fails open: an unreadable table means no comparison, never a broken board.
 */
export function getAuctionValueRefs(): Promise<ValueRef[]> {
  return cachedOrDirect(
    async () => {
      const rows = await prisma.retailerPrice
        .findMany({
          where: {
            retailer: { in: [...TCG_US_MARKET_READ_KEYS] },
            country: "US",
            inStock: true,
            priceCents: { gte: VALUE_MIN_MARKET_USD_CENTS },
            OR: [{ derived: null }, { derived: false }],
          },
          select: {
            cardId: true,
            priceCents: true,
            url: true,
            retailer: true,
            card: { select: { id: true, slug: true, name: true, setCode: true, collectorNumber: true, isPromo: true, tags: true } },
          },
          take: ROW_CAP,
        })
        .catch(() => []);
      const cards = new Map(rows.map((r) => [r.cardId, r.card]));
      return mergeTcgUsRows(rows).flatMap((m) => {
        const card = cards.get(m.cardId);
        return card && m.priceCents >= VALUE_MIN_MARKET_USD_CENTS ? [{ card, marketUsdCents: m.priceCents }] : [];
      });
    },
    ["auction-value-refs-v1", sydneyDayKey()],
    { revalidate: 21600, tags: [CONTENT_TAG] },
  );
}
