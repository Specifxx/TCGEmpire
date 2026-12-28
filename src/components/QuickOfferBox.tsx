"use client";

// The card quick view's headline: the lowest item price in this market, its store and postage (lib/quick-offer.ts picks it).
// Text only. A "View deal at <store>" button sat here 20 to 22 Dec 2026 (placement "quickview_top"); the owner took it out
// (2026-12-22): it took too much space and pulled buyers past the eBay and TCGplayer rows. The comparison below has every button.
import { CONDITIONS, normaliseCondition } from "@/lib/constants";
import { postageLabel, type QuickOffer } from "@/lib/quick-offer";

export function QuickOfferBox({
  offer,
  fmt,
}: {
  offer: QuickOffer;
  fmt: (cents: number) => string;
}) {
  const grade = normaliseCondition(offer.condition);
  const condition = offer.condition ? (grade ? CONDITIONS[grade].label : offer.condition) : null;
  return (
    <div data-quick-cheapest className="mt-1.5 text-xs text-slate-400">
      {/* One slim line (owner, 2026-12-28): the listings and the rows get the room. The store is the row the table crowns. */}
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <span>Cheapest price</span>
        <strong className="num text-lg font-extrabold leading-6 text-accent">{fmt(offer.priceCents)}</strong>
        <div className="min-w-0 max-w-full text-slate-300 [overflow-wrap:anywhere]">{offer.retailerName}</div>
      </div>
      <div className="flex flex-wrap items-center gap-x-1.5">
        <span>{postageLabel(offer.ship, fmt)}</span>
        {/* Foil is named only when the listing says foil: a plain row's finish is not always known, so "Non-foil" is never claimed. */}
        {offer.isFoil && <span className="font-semibold text-gold">✦ Foil</span>}
        {condition && <span>{condition}</span>}
      </div>
    </div>
  );
}
