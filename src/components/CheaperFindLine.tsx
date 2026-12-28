"use client";

import { OutboundLink } from "./OutboundLink";
import { formatMoney } from "@/lib/format";

/** What /api/alerts/watchlist sends for a watched card with a cheaper eBay or TCGplayer copy (lib/cheaper-watch.ts). */
export interface CheaperLine {
  retailer: string;
  name: string;
  href: string;
  totalCents: number;
  postageKnown: boolean;
  shopName: string;
  shopCents: number;
  savePct: number;
  currency: string;
}

/** "A$20.00 on eBay with postage · 33% under the cheapest shop": one tagged, labelled line under a watched card. */
export function CheaperFindLine({
  find,
  market,
  cardId,
  cardName,
  className = "",
}: {
  find: CheaperLine | null | undefined;
  market: string;
  cardId: string;
  cardName: string;
  className?: string;
}) {
  if (!find) return null;
  const total = formatMoney(find.totalCents, find.currency);
  return (
    <OutboundLink
      href={find.href}
      retailer={find.retailer}
      country={market}
      cardId={cardId}
      cardName={cardName}
      price={find.totalCents / 100}
      pageType="watchlist"
      surface="watch_cheaper"
      inStock
      className={`block min-h-11 rounded-lg border border-ink-700 bg-ink-900/60 px-2.5 py-2 text-xs leading-snug text-slate-300 hover:border-ink-600 hover:text-white ${className}`}
    >
      <span className="num font-semibold text-white">{total}</span> on {find.name}
      {find.postageKnown ? " with postage" : ", plus postage"}
      <span className="block text-slate-400">
        {find.savePct}% under the cheapest shop ({formatMoney(find.shopCents, find.currency)} at {find.shopName}){" "}
        <span className="text-[10px] text-slate-500">Ad</span>
      </span>
    </OutboundLink>
  );
}
