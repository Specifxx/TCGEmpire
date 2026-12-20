"use client";

// The card quick view's headline: the lowest item price in this market AND a button to that exact offer (owner's recovery
// brief, 2026-12-20; lib/quick-offer.ts picks it). Same OutboundLink as every price row, so it fires the one buy_click a
// row does, with placement "quickview_top" (from data-place), surface "modal" and page_type "quickview": a click here
// is told apart from the same store's row further down, and total Buy clicks show whether it added clicks or only
// moved them. The full comparison under it is unchanged.
import { OutboundLink } from "./OutboundLink";
import { PaidLinkTag } from "./AffiliateDisclosure";
import { buyButtonClass } from "@/lib/buy-button-class";
import { isPaidLink } from "@/lib/affiliate";
import { CONDITIONS, normaliseCondition } from "@/lib/constants";
import { postageLabel, type QuickOffer } from "@/lib/quick-offer";

export function QuickOfferBox({
  offer,
  country,
  cardId,
  cardName,
  fmt,
}: {
  offer: QuickOffer;
  country: string;
  cardId: string;
  cardName: string;
  fmt: (cents: number) => string;
}) {
  const grade = normaliseCondition(offer.condition);
  const condition = offer.condition ? (grade ? CONDITIONS[grade].label : offer.condition) : null;
  return (
    <div data-place="quickview_top" className="mt-3 rounded-lg bg-ink-950/50 p-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide text-slate-500">
        <span>Lowest item price</span>
        {isPaidLink(offer.buyHref) && <PaidLinkTag className="normal-case tracking-normal" />}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <strong className="text-2xl font-extrabold text-accent">{fmt(offer.priceCents)}</strong>
        <span className="text-xs text-slate-400">{postageLabel(offer.ship, fmt)}</span>
      </div>
      {/* Foil is named only when the listing says foil: a plain row's finish is not always known, so "Non-foil" is never claimed. */}
      {(offer.isFoil || condition) && (
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-400">
          {offer.isFoil && <span className="font-semibold text-gold">✦ Foil</span>}
          {offer.isFoil && condition && <span aria-hidden="true">·</span>}
          {condition && <span>{condition}</span>}
        </div>
      )}
      <OutboundLink
        href={offer.buyHref}
        retailer={offer.retailer}
        country={country}
        cardId={cardId}
        cardName={cardName}
        price={offer.priceCents / 100}
        cheapestPrice={offer.priceCents / 100}
        positionInList={1}
        pageType="quickview"
        inStock
        variant={offer.isFoil ? "foil" : "nonfoil"}
        condition={offer.condition}
        surface="modal"
        className={`${buyButtonClass(offer.retailer)} mt-2 flex min-h-11 w-full justify-center text-sm`}
      >
        <span className="truncate">View deal at {offer.retailerName} ↗</span>
      </OutboundLink>
    </div>
  );
}
