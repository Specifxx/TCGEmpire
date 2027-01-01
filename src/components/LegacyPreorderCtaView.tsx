"use client";

import Link from "next/link";
import { useCountry } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";
import { BoxRows, type BoxRowsSurface } from "./BoxRows";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { ReleaseAlertSignup } from "./ReleaseAlertSignup";
import { formatMoney } from "@/lib/format";
import { currencyOf } from "@/lib/country";
import { ebayLabel, ebaySearchUrl } from "@/lib/affiliate";
import { trackEvent } from "@/lib/analytics";
import { readEntrySource } from "@/lib/entry-source";
import type { SetBoxOffers, SetBoxRows } from "@/lib/radiance-cta";

// Client half of LegacyPreorderCta: the VISITOR's market's cheapest open box
// pre-order, from offers the server read for every market (the posts are cached
// pages with no market on the server). A market with no open box pre-order gets
// the comparison link without a number, never another market's. It opens the price rows and names no store (owner, 2026-12-30).
export function LegacyPreorderCtaView({
  offers,
  rows,
  placement,
  pageType,
  surface = "legacy_guide_rows",
}: {
  offers: SetBoxOffers;
  /** The first price rows per market, on an article's or the gallery's top block only. */
  rows?: SetBoxRows;
  placement: "top" | "section";
  pageType: "article" | "set_hub" | "gallery";
  /** Which page's rows these are, for the click counts. */
  surface?: BoxRowsSurface;
}) {
  const { country } = useCountry();
  const offer = offers[country];
  const price = offer ? formatMoney(offer.priceCents, currencyOf(country)) : null;
  const label = ebayLabel(country);
  const onCompare = () => trackEvent("preorder_cta_click", { placement, has_price: offer != null, entry: readEntrySource(), set: "LGC" });

  const box = rows?.[country];
  if (box) {
    return (
      <div data-legacy-cta={placement} className="my-6">
        <BoxRows
          id={placement === "top" ? "legacy-box-prices" : undefined}
          box={box}
          setName="Legacy"
          outOn="29 January 2027"
          surface={surface}
          pageType={pageType}
          moreHref="/legacy-preorders"
          onMore={onCompare}
        />
      </div>
    );
  }

  return (
    <aside aria-label="Legacy pre-orders" data-legacy-cta={placement} id={placement === "top" ? "legacy-box-prices" : undefined} className={pageType === "article" ? "scroll-mt-header not-prose my-6" : ""}>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-slate-200 [font-feature-settings:'lnum'_1]">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-gold">Legacy booster box pre-order</p>
          {offer ? (
            <p className="mt-0.5">
              from <strong className="num text-lg text-white">{price}</strong>
              {offer.stores > 1 ? ` · ${offer.stores} stores taking pre-orders` : ""}
            </p>
          ) : null}
          <p className="mt-0.5 text-xs text-slate-400">Releases 29 Jan 2027</p>
        </div>
        <Link href="/legacy-preorders" onClick={onCompare} className="btn-primary shrink-0 justify-center">
          Compare prices
        </Link>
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
