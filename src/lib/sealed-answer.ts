// THE ANSWER LINE AND PRODUCT DATA OF A SEALED PAGE (2026-12-14, DECISIONS.md "Sealed pages answer in one sentence").
// AI answers and search snippets quote whoever states the cheapest store first, in a plain sentence and a plain table:
// on 14 Dec ChatGPT read /sealed/unl-booster-box and took only its MSRP, and took the cheapest store from a rival page
// whose first line under the heading was "Lowest in-stock price today: $83.00 at Trinity Hobby". So the page now says it
// in the server HTML under the h1, for the baseline market (the US; the first market that lists it otherwise), with
// the day the price was read, and carries Product + AggregateOffer JSON-LD built from the same rows.
//
// NO STORE IS NAMED (owner, 2026-12-30): the sentence says the price and how many stores have it; the rows name the stores.
//
// STORE ROWS ONLY. eBay and Amazon are never "the cheapest" (owner's standing rule): their rows are left out of the
// sentence, the table and the JSON-LD. Only open offers (in stock, read inside OFFER_STALE_H) count, exactly as the
// price card's headline does. Nothing is invented: no offer, no price in the sentence and no Product node. Pure.

import { CARDMARKET_RETAILER } from "./constants";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "./country";
import { formatDayUtc, formatMoney, withThe } from "./format";
import { isMarketplaceRow, offerStock, rankOffers } from "./sealed-offers";
import type { SealedGroup } from "./sealed-import";

export interface SealedAnswer {
  market: Country;
  currency: string;
  /** The sentence under the h1. */
  sentence: string;
  /** Open store offers, cheapest first (the plain table). */
  rows: { store: string; priceCents: number; price: string }[];
  /** Open offers' lowest and highest price, and how many, for the AggregateOffer; null with no open offer. */
  aggregate: { lowCents: number; highCents: number; count: number } | null;
}

/** True for a row that may never be the cheapest: eBay or Amazon. */
export function isAdMarketRow(retailer: string): boolean {
  return retailer.startsWith("ebay") || retailer.startsWith("amazon");
}

/** True for a shop's own row: never eBay or Amazon, and never TCGplayer or Cardmarket, which are markets of many sellers. */
export function isStoreRow(retailer: string): boolean {
  return !isAdMarketRow(retailer) && !isMarketplaceRow({ retailer }) && !retailer.startsWith(CARDMARKET_RETAILER);
}

export function sealedAnswer(
  byMarket: Partial<Record<Country, SealedGroup>>,
  opts: { preorder: boolean; now?: number },
): SealedAnswer | null {
  const market: Country | undefined = byMarket[DEFAULT_COUNTRY] ? DEFAULT_COUNTRY : (Object.keys(byMarket) as Country[])[0];
  const g = market ? byMarket[market] : undefined;
  if (!market || !g) return null;
  const now = opts.now ?? Date.now();
  const currency = COUNTRIES[market].currency;
  const place = COUNTRIES[market].place;
  const stores = g.listings.filter((l) => !isAdMarketRow(l.retailer));
  const open = rankOffers(stores.filter((l) => offerStock(l, now) === "open"), now);
  const total = new Set(stores.map((l) => l.retailer)).size;
  const fmt = (c: number) => formatMoney(c, currency);
  const best = open[0] ?? null;
  const newest = stores.reduce<string | null>((nw, l) => (l.lastSeen && (!nw || l.lastSeen > nw) ? l.lastSeen : nw), null);
  const dayOf = (iso: string | null | undefined) => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(t) ? null : formatDayUtc(t, true);
  };
  let sentence: string;
  if (best) {
    const day = dayOf(best.lastSeen);
    const n = new Set(open.map((l) => l.retailer)).size;
    const verb = opts.preorder ? "taking pre-orders" : "in stock";
    sentence =
      `${withThe(g.name).replace(/^./, (c) => c.toUpperCase())} costs from ${fmt(best.priceCents)} in ${place}${opts.preorder ? " to pre-order" : ""}${day ? ` (checked ${day})` : ""}. ` +
      `${n} of the ${total} ${total === 1 ? "store" : "stores"} we track ${n === 1 ? "has it" : "have it"} ${verb}.` +
      (g.msrpCents != null && !opts.preorder ? ` MSRP ${fmt(g.msrpCents)}.` : "");
  } else {
    const day = dayOf(newest);
    sentence = total
      ? `No store we track has ${withThe(g.name)} ${opts.preorder ? "open for pre-order" : "in stock"} in ${place} right now${day ? ` (checked ${day})` : ""}. ${total} ${total === 1 ? "store lists" : "stores list"} it; the table below shows when it was last seen.`
      : `No store we track lists ${withThe(g.name)} in ${place} right now.`;
  }
  return {
    market,
    currency,
    sentence,
    rows: open.slice(0, 10).map((l) => ({ store: l.retailerName, priceCents: l.priceCents, price: fmt(l.priceCents) })),
    aggregate: open.length
      ? { lowCents: open[0].priceCents, highCents: Math.max(...open.map((l) => l.priceCents)), count: open.length }
      : null,
  };
}

type Listing = SealedGroup["listings"][number];

/** The newest day any of these open offers was read, "22 Dec 2026"; null when none is open. */
export function lastChecked(listings: readonly Listing[], now = Date.now()): string | null {
  const days = listings.filter((l) => l.lastSeen && offerStock(l, now) === "open").map((l) => Date.parse(String(l.lastSeen)));
  const t = Math.max(...days);
  return days.length && !Number.isNaN(t) ? formatDayUtc(t, true) : null;
}

/** How much more the next store may ask before a lone low price is left unsaid. */
const BACKED = 1.2;

/**
 * The first line of a page about one box (the home pages, /sealed, a set's price page; AI answers, 2026-12-22): "Radiance booster box
 * in US stores on 22 Dec 2026: from US$84.95, 12 stores in stock." Free ChatGPT reads a page's title and about 200 characters from the h1 on,
 * so price, country and day stand in one sentence. Stores only: never eBay, Amazon, TCGplayer or Cardmarket. A price no second
 * store comes near is the likeliest misread, so it is not said.
 */
export function boxLine(what: string, listings: readonly Listing[] | undefined, country: Country, now = Date.now()): string | null {
  const stores = (listings ?? []).filter((l) => isStoreRow(l.retailer));
  const open = rankOffers(stores.filter((l) => offerStock(l, now) === "open"), now);
  const best = open[0];
  const next = open.find((l) => l.retailer !== best?.retailer);
  const day = best ? lastChecked([best], now) : null;
  if (!best || !day || !next || next.priceCents > best.priceCents * BACKED) return null;
  const { adjective, currency } = COUNTRIES[country];
  const n = new Set(open.map((l) => l.retailer)).size;
  return `${what} in ${adjective} stores on ${day}: from ${formatMoney(best.priceCents, currency)}, ${n} stores with it.`;
}

/**
 * The questions a sealed page answers under its price list (GEO, Bill 18 Dec 2026: "set up for GEO properly"), shown as
 * plain <details> and sent as FAQPage JSON-LD. Built only from the answer above: same store rows, same rules (never eBay
 * or Amazon as the cheapest), and a question with no data behind it is left out. Pure.
 */
export function sealedFaq(name: string, a: SealedAnswer | null, opts: { preorder: boolean; msrpCents?: number | null }): { q: string; a: string }[] {
  if (!a) return [];
  const place = COUNTRIES[a.market].place;
  const fmt = (c: number) => formatMoney(c, a.currency);
  const out: { q: string; a: string }[] = [
    { q: `How much is ${withThe(name)} right now?`, a: a.sentence },
  ];
  if (a.aggregate && a.aggregate.count > 1) {
    out.push({
      q: `How far apart are stores' prices for ${withThe(name)}?`,
      a: `From ${fmt(a.aggregate.lowCents)} to ${fmt(a.aggregate.highCents)} across ${a.aggregate.count} ${opts.preorder ? "pre-order" : "in-stock"} offers at the stores we track in ${place}.`,
    });
  }
  // Only a list price somebody published for this product in this market (lib/msrp.ts); none, no question.
  if (opts.msrpCents != null) {
    out.push({
      q: `What is the MSRP of ${withThe(name)}?`,
      a: `${fmt(opts.msrpCents)} is the published list price in ${place}.${a.aggregate ? ` Stores we track ask from ${fmt(a.aggregate.lowCents)} today.` : ""} Stores set their own prices.`,
    });
  }
  out.push({
    q: "Do these prices include shipping?",
    a: `No. Each price is the store's own item price in ${a.currency}; postage is added at the store's checkout. eBay and Amazon rows are labelled ads and are never counted as the cheapest.`,
  });
  return out;
}
