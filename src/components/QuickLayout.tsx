"use client";

import type { ReactNode } from "react";

/**
 * The one shell of the card, sealed and Pokémon quick views (owner, 2026-12-28; DECISIONS.md "Quick views: the listings first").
 * Computer: the photo, the name, the cheapest price and TCGplayer's listings on the left; eBay's listings, the price history, the
 * price rows and then the rest on the right. Below 1024px one column: the same blocks in the order photo and price, eBay, TCGplayer, history,
 * rows, the rest. A block that draws nothing leaves no gap (`empty:hidden`).
 */
export function QuickLayout({
  onClose,
  head,
  ebay,
  tcg,
  history,
  rows,
  rest,
}: {
  onClose: () => void;
  head: ReactNode;
  ebay?: ReactNode;
  tcg?: ReactNode;
  history?: ReactNode;
  rows: ReactNode;
  rest?: ReactNode;
}) {
  return (
    <div className="max-h-[88vh] overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl">
      <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-20 tap-icon rounded-full bg-ink-950/80 text-slate-300 hover:text-white">
        ✕
      </button>
      <div className="max-h-[88vh] overflow-y-auto">
        <div className="flex flex-col gap-4 p-4 lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-6 lg:p-5">
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
            <div data-qv="head" className="order-1 min-w-0">{head}</div>
            <div data-qv="tcg" className="order-2 min-w-0 empty:hidden">{tcg}</div>
          </div>
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-5">
            <div data-qv="ebay" className="order-3 min-w-0 empty:hidden lg:order-1">{ebay}</div>
            <div data-qv="history" className="order-4 min-w-0 empty:hidden">{history}</div>
            <div data-qv="rows" className="order-5 min-w-0">{rows}</div>
            <div data-qv="rest" className="order-6 min-w-0 empty:hidden">{rest}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The left column's top: the photo beside the text on a phone, above it on a computer. */
export function QuickHead({ photo, children }: { photo: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3 pr-10 lg:flex-col lg:pr-0">
      <div className="w-20 shrink-0 sm:w-28 lg:mx-auto lg:w-44">{photo}</div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** "From $X · N stores" on one slim line. Never a store's name (owner, 2026-12-30): the rows show every store. */
export function QuickCheapest({ label = "From", price, store, muted = false, title }: { label?: string; price: string; store?: string | null; muted?: boolean; title?: string }) {
  return (
    <p className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 text-xs text-slate-400" title={title} data-quick-cheapest>
      <span>{label}</span>
      <strong className={`num text-lg font-extrabold leading-6 ${muted ? "text-slate-400" : "text-accent"}`}>{price}</strong>
      {store && <span className="min-w-0 max-w-full text-slate-300 [overflow-wrap:anywhere]">{store}</span>}
    </p>
  );
}
