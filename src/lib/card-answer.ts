// THE ANSWER LINE OF A CARD PAGE (2026-12-16, DECISIONS.md "Card pages answer in one sentence"). The card twin of
// lib/sealed-answer.ts. AI answers (ChatGPT, Perplexity, Google's AI Overviews) quote the first plain sentence that
// states a price, a place, a store and a date. A card page carried those facts only in tiles and buttons ("Cheapest
// US$14,000.00 at TCGplayer · Buy →") and in the FAQ near the bottom; Rift is the least-cited site of the family
// (ChatGPT sent Rift 20 visitors in the week to 16 Dec against Dex's 188). So the server HTML now says it in one
// sentence under the h1, for the baseline market the cached page renders (DEFAULT_COUNTRY), with the day the price
// was read.
//
// STORE ROWS ONLY: eBay and Amazon are never "the cheapest" (owner's standing rule); their rows are left out. The rows
// come from computeMarket(), which already drops converted reference rows. Nothing is invented: no store row, no
// sentence (null). Pure.

import { COUNTRIES } from "./country";
import { formatDayUtc, formatMoney } from "./format";
import type { MarketView } from "./market-rows";
import { isAdMarketRow } from "./sealed-answer";

export function cardAnswer(view: MarketView, opts: { name: string }): string | null {
  const fmt = (c: number) => formatMoney(c, view.currency);
  const dayOf = (iso: string | null | undefined) => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(t) ? null : formatDayUtc(t, true);
  };
  const { adjective } = COUNTRIES[view.market];
  // The price before the name (2026-12-22): the name, its printing and its set stand right above, and said again first they pushed the
  // price past the 200 characters or so an assistant's index keeps, on 457 of 1,789 cards.
  const open = view.prices.filter((p) => !isAdMarketRow(p.retailer));
  if (open.length) {
    const best = open[0];
    const n = new Set(open.map((p) => p.retailer)).size;
    const day = dayOf(best.lastSeen);
    return (
      `${day ? `As of ${day}: ` : ""}${fmt(best.priceCents)} at ${best.retailerName} is the cheapest in-stock price in ${adjective} stores for ${opts.name}. ` +
      `${n} ${n === 1 ? "store" : "stores"} we track ${n === 1 ? "has" : "have"} it in stock.`
    );
  }
  const gone = view.outOfStock.filter((p) => !isAdMarketRow(p.retailer));
  if (gone.length) {
    const last = gone[0];
    const day = dayOf(last.lastSeen);
    return (
      `${fmt(last.priceCents)} at ${last.retailerName}${day ? ` on ${day}` : ""} was the last ${adjective} store price we saw for ${opts.name}. ` +
      `No ${adjective} store we track has it in stock right now.`
    );
  }
  return null;
}
