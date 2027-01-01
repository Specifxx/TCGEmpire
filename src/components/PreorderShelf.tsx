"use client";
// A coming set's case, box, bundle and decks, each with eBay then TCGplayer (owner, 2027-01-01; lib/preorder-shelf.ts). Ads, and labelled
// so: each button has that seller's own price in its own currency, or "See price". The last line opens every store's pre-orders.
import Link from "next/link";
import { affiliateUrl, ebaySealedQuery, ebaySearchUrl } from "@/lib/affiliate";
import { trackEvent } from "@/lib/analytics";
import { productThumb } from "@/lib/card-image-url";
import { COUNTRIES } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { AD_USD_NOTE, adPriceUsd } from "@/lib/fx";
import type { PreorderShelves } from "@/lib/preorder-shelf";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { useCountry } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";

const BTN = "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center rounded-lg px-3 py-1 text-xs font-semibold leading-4 sm:w-32 sm:flex-none";

export function PreorderShelf({ shelves, setName, outOn, moreHref, page, pageType, id, className = "" }: {
  shelves: PreorderShelves;
  setName: string;
  outOn: string;
  /** Every store's pre-orders. Null on that page itself: its table is right there. */
  moreHref: string | null;
  /** The path it stands on, for the affiliate tags. */
  page: string;
  pageType: string;
  id?: string;
  className?: string;
}) {
  const { country } = useCountry();
  const items = shelves[country] ?? [];
  if (!items.length) return null;
  const source = `preorder-shelf-${pageType.replaceAll("_", "-")}`;
  return (
    <aside aria-label={`${setName} pre-orders on eBay and TCGplayer`} id={id} data-ad="preorder-shelf" className={`scroll-mt-header not-prose ${className}`}>
      <div className="card-surface overflow-hidden">
        <div className="flex items-baseline justify-between gap-3 border-b border-ink-800 px-4 py-3">
          <p className="font-bold text-white">Pre-order {setName} on eBay{items.some((i) => i.tcg) ? " and TCGplayer" : ""}</p>
          <p className="shrink-0 text-xs text-slate-400">Ad</p>
        </div>
        <ul className="divide-y divide-ink-800">
          {items.map((item, i) => {
            const ebay = item.ebay ? formatMoney(item.ebay.priceCents, COUNTRIES[country].currency) : null;
            const link = { country, kind: "sealed" as const, pageType, surface: "preorder_shelf" as const, cardId: item.slug, cardName: item.name, positionInList: i + 1 };
            return (
              <li key={item.groupKey} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                {item.img ? <img src={productThumb(item.img)} alt="" aria-hidden="true" width={48} height={48} loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-md bg-[#ffffff] object-contain p-1" /> : null}
                <p className="line-clamp-2 min-w-0 flex-1 basis-40 text-sm font-semibold leading-5 text-white">{item.name}</p>
                <div className="flex w-full gap-2 sm:w-auto">
                  <OutboundLink
                    {...link}
                    href={item.ebay ? affiliateUrl(item.ebay.url, `ebay_${source}`, page) : ebaySearchUrl(country, ebaySealedQuery(item.name, item.productType), source)}
                    retailer={item.ebay ? "ebay" : "ebay_search"}
                    price={item.ebay ? item.ebay.priceCents / 100 : undefined}
                    className={`${BTN} bg-[#0064d2] text-[#ffffff] hover:brightness-110`}
                    aria-label={`${item.name} on eBay${ebay ? `, ${ebay}` : ""}`}
                  >
                    <span>eBay</span>
                    <b className="num text-sm">{ebay ?? "See price"}</b>
                  </OutboundLink>
                  {item.tcg && (
                    <OutboundLink
                      {...link}
                      href={affiliateUrl(item.tcg.url, `tcg_${source}`, page)}
                      retailer="tcgplayer"
                      price={item.tcg.priceCents / 100}
                      className={`${BTN} border border-ink-700 text-white hover:border-[#1f6fe5]`}
                      aria-label={`${item.name} on TCGplayer, ${adPriceUsd(item.tcg.priceCents)}`}
                    >
                      <span>TCGplayer</span>
                      <b className="num text-sm">{adPriceUsd(item.tcg.priceCents)}</b>
                    </OutboundLink>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {moreHref && (
          <Link
            href={moreHref}
            prefetch={false}
            onClick={() => trackEvent("preorder_cta_click", { placement: "shelf", set: setName })}
            className="flex min-h-11 items-center justify-center border-t border-ink-800 px-4 text-center text-sm font-semibold text-brand-400 hover:underline"
          >
            See every store&apos;s {setName} pre-order prices
          </Link>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Pre-orders ship after release, {outOn}.{country !== "US" && items.some((i) => i.tcg) ? ` ${AD_USD_NOTE} Check it ships to you.` : ""}
      </p>
      <AffiliateDisclosure partner="both" tight />
    </aside>
  );
}
