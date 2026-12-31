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
}: {
  offers: SetBoxOffers;
  /** The first price rows per market, on an article's top block only. */
  rows?: SetBoxRows;
  placement: "top" | "section";
  pageType: "article" | "set_hub";
}) {
  const { country } = useCountry();
  const offer = offers[country];
  const price = offer ? formatMoney(offer.priceCents, currencyOf(country)) : null;
  const label = ebayLabel(country);
  const onCompare = () => trackEvent("preorder_cta_click", { placement, has_price: offer != null, entry: readEntrySource(), set: "LGC" });

  const box = rows?.[country];
  if (box) {
    const hasEbay = box.rows.some((r) => r.retailer.startsWith("ebay"));
    const button = "btn-ghost min-h-11 shrink-0 justify-center px-3 text-sm [font-feature-settings:'lnum'_1]";
    return (
      <aside aria-label="Legacy booster box prices" data-legacy-cta={placement} id={placement === "top" ? "legacy-box-prices" : undefined} className="scroll-mt-header not-prose my-6">
        <div className="card-surface overflow-hidden">
          <div className="border-b border-ink-800 px-4 py-3">
            <p className="font-bold text-white">Legacy booster box pre-orders</p>
            <p className="mt-0.5 text-xs text-slate-400">Out 29 January 2027</p>
          </div>
          <ul className="divide-y divide-ink-800">
            {!hasEbay && (
              // No listing of the box in this market today: eBay keeps its place as a search, with no price claimed.
              <li className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0 text-sm text-slate-200">
                  {label} <PaidLinkTag className="ml-1" />
                </span>
                <OutboundLink
                  href={ebaySearchUrl(country, "Riftbound Legacy booster (box,display)", "legacy-guide-rows")}
                  retailer="ebay_search"
                  country={country}
                  kind="sealed"
                  pageType="article"
                  surface="legacy_guide_rows"
                  className={button}
                >
                  Search eBay
                </OutboundLink>
              </li>
            )}
            {box.rows.map((r, i) => (
              <li key={r.retailer} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0 text-sm text-slate-200">
                  <span className="break-words">{r.retailerName}</span>
                  {r.paid && <PaidLinkTag className="ml-1" />}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="num text-sm font-semibold text-white">{formatMoney(r.priceCents, currencyOf(country))}</span>
                  <OutboundLink
                    href={r.href}
                    retailer={r.retailer}
                    country={country}
                    kind="sealed"
                    cardName="Legacy Booster Box"
                    price={r.priceCents / 100}
                    positionInList={i + 1}
                    inStock
                    pageType="article"
                    surface="legacy_guide_rows"
                    className={button}
                  >
                    {r.retailer.startsWith("ebay") ? "View on eBay" : "Pre-order"}
                  </OutboundLink>
                </span>
              </li>
            ))}
          </ul>
          <Link
            href="/legacy-preorders"
            onClick={onCompare}
            className="flex min-h-11 items-center justify-center border-t border-ink-800 px-4 text-sm font-semibold text-brand-400 hover:underline"
          >
            {box.offers > box.rows.length ? `See all ${box.offers} box prices and every Legacy product` : "See every Legacy product"}
          </Link>
        </div>
        <AffiliateDisclosure partner="both" tight />
      </aside>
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
