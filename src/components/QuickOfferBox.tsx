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
    <div className="mt-3 rounded-lg bg-ink-950/50 p-3">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">Lowest item price</div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <strong className="text-2xl font-extrabold text-accent">{fmt(offer.priceCents)}</strong>
        <span className="text-xs text-slate-400">{postageLabel(offer.ship, fmt)}</span>
      </div>
      <div className="truncate text-xs text-slate-300">{offer.retailerName}</div>
      {/* Foil is named only when the listing says foil: a plain row's finish is not always known, so "Non-foil" is never claimed. */}
      {(offer.isFoil || condition) && (
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-400">
          {offer.isFoil && <span className="font-semibold text-gold">✦ Foil</span>}
          {offer.isFoil && condition && <span aria-hidden="true">·</span>}
          {condition && <span>{condition}</span>}
        </div>
      )}
    </div>
  );
}
