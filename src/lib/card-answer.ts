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

import { formatDayUtc, formatMoney } from "./format";
import type { MarketView } from "./market-rows";
import { endStop, isAdMarketRow } from "./sealed-answer";

export function cardAnswer(view: MarketView, opts: { name: string; place: string }): string | null {
  const fmt = (c: number) => formatMoney(c, view.currency);
  const dayOf = (iso: string | null | undefined) => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(t) ? null : formatDayUtc(t, true);
  };
  const open = view.prices.filter((p) => !isAdMarketRow(p.retailer));
  if (open.length) {
    const best = open[0];
    const n = new Set(open.map((p) => p.retailer)).size;
    const day = dayOf(best.lastSeen);
    return (
      `Cheapest in-stock price for ${opts.name} in ${opts.place}${day ? ` (checked ${day})` : ""}: ` +
      `${fmt(best.priceCents)} at ${endStop(best.retailerName)} ` +
      `${n} ${n === 1 ? "store" : "stores"} we track ${n === 1 ? "has" : "have"} it in stock.`
    );
  }
  const gone = view.outOfStock.filter((p) => !isAdMarketRow(p.retailer));
  if (gone.length) {
    const last = gone[0];
    const day = dayOf(last.lastSeen);
    return (
      `No store we track has ${opts.name} in stock in ${opts.place} right now. ` +
      `The last store price we saw was ${fmt(last.priceCents)} at ${day ? `${last.retailerName} on ${day}.` : endStop(last.retailerName)}`
    );
  }
  return null;
}
