"use client";

import { useCountry } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { formatMoney } from "@/lib/format";
import { CartAddButton } from "@/components/cart/CartAddButton";

// TCGplayer MARKET PRICE in US$, the currency TCGplayer charges, in every market (owner, 2026-12-25: "you can only buy it in USD and
// it ships to Australia. We should keep the USD there"; it was converted before). Shown on every card TCGplayer prices, ESPECIALLY
// the low-data ones with no local store listings yet, with our affiliate deep link. A REFERENCE beside the local stores, never a row.
//
// Client component so it localizes after hydration (identical pattern to
// CardPriceMetrics) without reading cookies server-side — the card page stays ISR.
export function TcgMarketPrice({
  usdCents,
  usdCentsFoil,
  href,
  // Defaults ON — an affiliate link must never render without a visible
  // disclosure beside it. Pass false ONLY where a caller renders its own
  // adjacent disclosure covering this block (see CardMarketSection).
  disclosure = true,
  // Tighter spacing and a smaller headline, for the QuickView popup. The card
  // page block is sized for a full-width section; dropped into a modal whose
  // own panels are p-3 and whose rhythm is mt-3/mt-4, the default mt-6/p-4 and
  // text-2xl read as a different component rather than the same one.
  // Presentation only — the figures, the caveat and the disclosure are
  // identical, because a reference price that says less in the popup than on
  // the page is how the two surfaces start disagreeing.
  compact = false,
  // The cart line (owner, 2026-11-16: TCGplayer is a store row like any other, so it gets "Add to cart" too). Without a title
  // there is nothing to put in the cart and the button is left out.
  cartTitle,
  productUrl,
  image,
}: {
  usdCents: number | null; // standard (non-foil) TCGplayer market price, USD cents
  usdCentsFoil: number | null; // foil market price, USD cents (if the card has a foil)
  href: string | null; // affiliate-wrapped TCGplayer product URL
  disclosure?: boolean;
  compact?: boolean;
  cartTitle?: string;
  productUrl?: string | null;
  image?: string | null;
}) {
  const { country } = useCountry();
  if (usdCents == null && usdCentsFoil == null) return null;

  return (
    <div
      className={`card-surface flex flex-wrap items-center justify-between gap-x-4 gap-y-3 ${
        compact ? "mt-3 p-3" : "mt-6 p-4"
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-white">TCGplayer</span>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {usdCents != null && (
            <span className={`num font-extrabold text-accent ${compact ? "text-xl" : "text-2xl"}`}>{formatMoney(usdCents, "USD")}</span>
          )}
          {usdCentsFoil != null && <span className="num text-sm font-bold text-gold">✦ Foil {formatMoney(usdCentsFoil, "USD")}</span>}
        </div>
        {href && disclosure && <AffiliateDisclosure partner="tcgplayer" tight />}
      </div>
      {href && (
        <div className="flex w-full items-stretch gap-2 sm:w-auto">
          {cartTitle && (
            <CartAddButton
              href={href}
              productUrl={productUrl}
              storeName="TCGplayer"
              title={cartTitle}
              priceCents={usdCents ?? 0}
              currency="USD"
              image={image}
              className="text-slate-300"
            />
          )}
          <OutboundLink
            href={href}
            retailer="tcgplayer"
            country={country}
            className="btn-buy flex-1 justify-center text-sm sm:flex-none"
          >
            Buy on TCGplayer →
          </OutboundLink>
        </div>
      )}
    </div>
  );
}
