"use client";

import Link from "next/link";
import { useCountry } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";
import { AffiliateDisclosure, PaidLinkTag } from "./AffiliateDisclosure";
import { ReleaseAlertSignup } from "./ReleaseAlertSignup";
import { formatMoney } from "@/lib/format";
import { currencyOf } from "@/lib/country";
import { ebayLabel, ebaySearchUrl } from "@/lib/affiliate";
import { trackEvent } from "@/lib/analytics";
import { readEntrySource } from "@/lib/entry-source";
import { buyButtonClass } from "@/lib/buy-button-class";
import type { SetBoxOffers } from "@/lib/radiance-cta";

// Client half of LegacyPreorderCta: the VISITOR's market's cheapest open box
// pre-order, from offers the server read for every market (the posts are cached
// pages with no market on the server). A market with no open box pre-order gets
// the comparison link without a number, never another market's.
export function LegacyPreorderCtaView({
  offers,
  placement,
  pageType,
}: {
  offers: SetBoxOffers;
  placement: "top" | "section";
  pageType: "article" | "set_hub";
}) {
  const { country } = useCountry();
  const offer = offers[country];
  const price = offer ? formatMoney(offer.priceCents, currencyOf(country)) : null;
  const label = ebayLabel(country);
  const onCompare = () => trackEvent("preorder_cta_click", { placement, has_price: offer != null, entry: readEntrySource(), set: "LGC" });

  return (
    <aside aria-label="Legacy pre-orders" data-legacy-cta={placement} className={pageType === "article" ? "not-prose my-6" : ""}>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-slate-200 [font-feature-settings:'lnum'_1]">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-gold">Legacy booster box pre-order</p>
          {offer ? (
            <p className="mt-0.5">
              from <strong className="num text-lg text-white">{price}</strong> at {offer.retailerName}
              {offer.paid && <PaidLinkTag className="ml-1.5" />}
            </p>
          ) : null}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
            <span>Releases 29 Jan 2027</span>
            <Link href="/legacy-preorders" onClick={onCompare} className="tap-link font-semibold text-gold underline-offset-2 hover:underline">
              {offer && offer.stores > 1 ? `Compare ${offer.stores} stores` : "Compare every store"} →
            </Link>
          </p>
        </div>
        {offer && (
          <OutboundLink
            href={offer.href}
            retailer={offer.retailer}
            country={country}
            kind="sealed"
            cardName="Legacy Booster Box"
            price={offer.priceCents / 100}
            cheapestPrice={offer.priceCents / 100}
            pageType={pageType}
            surface="preorder_cta_box"
            inStock
            className={`${buyButtonClass(offer.retailer)} shrink-0 justify-center`}
          >
            Pre-order ↗
          </OutboundLink>
        )}
      </div>
      {/* The top placement is the one line (it sits above the TL;DR); the
          section placement adds the eBay line and the release alert. */}
      {placement === "section" && (
        <>
          <div className="mt-1">
            <OutboundLink
              href={ebaySearchUrl(country, "Riftbound Legacy", "legacy-preorder-cta")}
              retailer="ebay_search"
              country={country}
              pageType="article"
              surface="preorder_cta_ebay"
              className="tap-link min-h-11 text-sm text-sky-300 underline-offset-2 hover:underline"
            >
              Or search {label} for Legacy sealed →
            </OutboundLink>
            <AffiliateDisclosure partner="ebay" tight />
          </div>
          <ReleaseAlertSignup setCode="LGC" setName="Legacy" source="article" className="mt-3 max-w-lg" />
        </>
      )}
    </aside>
  );
}
