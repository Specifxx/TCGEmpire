// Which card a list of cards names in its first line, and the words (lib/wanted-card.ts reads the database). Pure.
import {
  CARDMARKET_EU_RETAILER,
  CARDMARKET_RETAILER,
  TCGPLAYER_AU_RETAILER,
  TCGPLAYER_CA_RETAILER,
  TCGPLAYER_EU_RETAILER,
  TCGPLAYER_SG_RETAILER,
  TCGPLAYER_UK_RETAILER,
} from "./constants";
import type { COUNTRIES } from "./country";
import { formatDayUtc, formatMoney } from "./format";
import type { MarketView } from "./market-rows";
import { isAdMarketRow } from "./sealed-answer";

/** How much more the next store may ask before a lone low price is left unsaid (as in lib/sealed-answer.ts). */
const BACKED = 1.2;
/** Fewer priced cards than this and "half of them cost" says nothing. */
const MIN_FOR_MEDIAN = 20;
/** A US or European price turned into the visitor's currency: a row on the page (owner, 2026-10-02), never "a UK store". */
const CONVERTED: ReadonlySet<string> = new Set([
  TCGPLAYER_UK_RETAILER, TCGPLAYER_CA_RETAILER, TCGPLAYER_SG_RETAILER, TCGPLAYER_EU_RETAILER, TCGPLAYER_AU_RETAILER,
  CARDMARKET_RETAILER, CARDMARKET_EU_RETAILER,
]);
const notAStore = (retailer: string) => isAdMarketRow(retailer) || CONVERTED.has(retailer);

export interface WantedCard {
  /** With its printing: "Kai'Sa, Survivor (Alt Art)". */
  name: string;
  slug: string | null;
  priceCents: number;
  store: string;
  /** Stores that have it in stock: eBay, Amazon and converted prices are not counted. */
  stores: number;
  /** When the lowest price was read, ISO. */
  seen: string;
  /** The first of the most searched; false when a more searched one was passed over. */
  first: boolean;
  /** Cards of the list with a live price in this market, and what half of them cost at most. */
  priced: number;
  medianCents: number | null;
}

export interface WantedCandidate {
  name: string;
  slug: string | null;
  view: MarketView;
}

/** The first card, most searched first, whose lowest price is a store's own and has a second store near it. */
export function pickWanted(candidates: readonly WantedCandidate[], prices: readonly number[]): WantedCard | null {
  const sorted = [...prices].sort((a, b) => a - b);
  for (const [i, c] of candidates.entries()) {
    const best = c.view.prices[0];
    if (!best || notAStore(best.retailer) || Number.isNaN(Date.parse(best.lastSeen))) continue;
    const stores = c.view.prices.filter((p) => !notAStore(p.retailer));
    const next = stores.find((p) => p.retailer !== best.retailer);
    if (!next || next.priceCents > best.priceCents * BACKED) continue;
    return {
      name: c.name,
      slug: c.slug,
      priceCents: best.priceCents,
      store: best.retailerName,
      stores: new Set(stores.map((p) => p.retailer)).size,
      seen: best.lastSeen,
      first: i === 0,
      priced: sorted.length,
      medianCents: sorted.length >= MIN_FOR_MEDIAN ? sorted[Math.floor((sorted.length - 1) / 2)] : null,
    };
  }
  return null;
}

/**
 * "Thousand-Tailed Watcher, RiftCompare's most searched Origins card, is US$10.00 at TCGplayer, the lowest of 22 US stores on
 * 22 Dec 2026. Half of the 435 cards in stock cost US$0.20 or less."
 */
export function wantedCardLine(
  w: WantedCard | null,
  market: Pick<(typeof COUNTRIES)[keyof typeof COUNTRIES], "adjective" | "currency">,
  what: string,
  /** False on the price guide, whose own tiles give the median over its own count of cards. */
  half = true,
): string | null {
  if (!w) return null;
  const money = (c: number) => formatMoney(c, market.currency);
  const why = w.first ? `RiftCompare's most searched ${what} card` : `one of RiftCompare's most searched ${what} cards`;
  return (
    `${w.name}, ${why}, is ${money(w.priceCents)} at ${w.store}, the lowest of ${w.stores} ${market.adjective} stores on ` +
    `${formatDayUtc(Date.parse(w.seen), true)}.` +
    (half && w.medianCents != null ? ` Half of the ${w.priced.toLocaleString("en-US")} cards in stock cost ${money(w.medianCents)} or less.` : "")
  );
}
