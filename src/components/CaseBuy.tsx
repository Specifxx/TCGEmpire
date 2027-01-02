"use client";
// "Buy the case" (owner, 2026-12-31; lib/case-buy.ts): one slim band between a box's price history and its price rows, on its page and in
// its quick view, for everyone. Its name opens our case page, where every store is listed; TCGplayer then eBay (owner, 2027-01-02), each its own price in its
// own currency or "See price". Tagged ads (data-ad / data-tier); never "the cheapest", a store row, JSON-LD or the feed.
import Link from "next/link";
import { affiliateUrl, ebaySearchUrl, riftboundEbayQuery } from "@/lib/affiliate";
import type { CaseBuyData, CasePage } from "@/lib/case-buy";
import { COUNTRIES, type Country } from "@/lib/country";
import { formatMoney } from "@/lib/format";
import { adPriceUsd } from "@/lib/fx";
import { productThumb } from "@/lib/card-image-url";
import { OutboundLink } from "./OutboundLink";

const BTN = "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center rounded-lg px-3 py-1 text-xs font-semibold leading-4 sm:flex-none sm:min-w-[7.5rem]";

export function CaseBuy({ data, country, page, className = "" }: { data: CaseBuyData; country: Country; page: CasePage; className?: string }) {
  const shelf = page === "cases" || page === "set";
  const at = `/sealed/${data.slug}`;
  const href = data.ebay ? affiliateUrl(data.ebay.url, `ebay_case_${page}`, at) : ebaySearchUrl(country, riftboundEbayQuery(data.name), `case-${page}`);
  const price = data.ebay ? formatMoney(data.ebay.priceCents, COUNTRIES[country].currency) : null;
  const link = { country, kind: "sealed" as const, pageType: { item: "sealed_page", quickview: "quickview", cases: "sealed_hub", set: "set_hub" }[page], surface: "case_buy" as const, cardId: data.slug, cardName: data.name };
  return (
    <div data-ad="case-buy" data-tier="case" role="group" aria-label={`Ad: ${data.name}`} className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-ink-700 bg-ink-900 p-3 ${className}`}>
      {shelf && data.img ? <img src={productThumb(data.img)} alt={data.name} width={56} height={56} loading="lazy" decoding="async" className="h-14 w-14 shrink-0 rounded-md bg-[#ffffff] object-contain p-1" /> : null}
      <div className={`min-w-0 flex-1 ${shelf ? "basis-40" : "basis-52"}`}>
        <p className="text-xs text-slate-400">{shelf ? "Ad" : "Ad · Buying several? Get the sealed case"}</p>
        <Link href={at} prefetch={false} data-case-link="" className="line-clamp-2 text-sm font-semibold leading-5 text-white underline-offset-2 hover:underline">
          {data.name}
        </Link>
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
        {data.tcg && (
          <OutboundLink {...link} href={affiliateUrl(data.tcg.url, `tcg_case_${page}`, at)} retailer="tcgplayer" price={data.tcg.priceCents / 100} className={`${BTN} bg-buy text-ink-950 hover:bg-buy-400`} aria-label={`${data.name} on TCGplayer, ${adPriceUsd(data.tcg.priceCents)}`}>
            <span>TCGplayer</span>
            <b className="num text-sm">{adPriceUsd(data.tcg.priceCents)}</b>
          </OutboundLink>
        )}
        <OutboundLink {...link} href={href} retailer="ebay" price={data.ebay ? data.ebay.priceCents / 100 : undefined} className={`${BTN} bg-buy text-ink-950 hover:bg-buy-400`} aria-label={`${data.name} on eBay${price ? `, ${price}` : ""}`}>
          {price ? (
            <>
              <span>eBay</span>
              <b className="num text-sm">{price}</b>
            </>
          ) : (
            <span>Check on eBay</span>
          )}
        </OutboundLink>
      </div>
    </div>
  );
}

/** Cases with their buy buttons at the top of the cases list or a set's page (lib/case-shelf.ts). Nothing to sell: nothing drawn. */
export function CaseShelf({ title, cases, country, page, className = "" }: { title: string; cases: readonly CaseBuyData[] | undefined; country: Country; page: "cases" | "set"; className?: string }) {
  if (!cases?.length) return null;
  return (
    <section aria-label={title} data-case-shelf="" className={className}>
      <h2 className="mb-3 text-lg font-bold text-white">{title}</h2>
      <div className={`grid gap-3 ${cases.length > 1 ? "lg:grid-cols-2" : ""}`}>
        {cases.map((c) => (
          <CaseBuy key={c.slug} data={c} country={country} page={page} />
        ))}
      </div>
    </section>
  );
}

/** The band's space while the quick view waits for its answer, so nothing jumps. */
export const CaseBuyWait = () => <div aria-hidden="true" className="h-[7.75rem] rounded-xl border border-ink-700 bg-ink-900 sm:h-[4.75rem]" />;
