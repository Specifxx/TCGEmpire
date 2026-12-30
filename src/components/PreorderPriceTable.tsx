import { affiliateUrl, ebayLabel, ebaySealedQuery, ebaySearchUrl, isPaidLink } from "@/lib/affiliate";
import { OutboundLink } from "@/components/OutboundLink";
import { AffiliateDisclosure, PaidLinkTag } from "@/components/AffiliateDisclosure";
import { formatMoney } from "@/lib/format";
import type { SealedGroup } from "@/lib/sealed-import";
import type { Country } from "@/lib/country";
import { CheckedAgo } from "@/components/CheckedAgo";
import { OpenLinkedProduct } from "@/components/OpenLinkedProduct";
import { SealedWatchButton } from "@/components/SealedWatchButton";
import { folds, TOP_STORES } from "@/lib/row-filter";
import {
  headlineOffer,
  offerStock,
  offerStockLabel,
  openStoreCount,
  rankOffers,
  type SealedOffer,
} from "@/lib/sealed-offers";

// Extracted from /radiance-preorders — the per-product, per-store price card
// list, cheapest listing highlighted. Now shared with the Radiance hub
// (/sets/radiance) so a real cross-store table can render there too, rather
// than a second hand-rolled copy of this markup drifting from the original.
//
// Every price here is a PRE-ORDER: nothing has shipped, so the caller is
// expected to have sourced `groups` from getPreorderGroups() (never
// getSealedGroups(), which mixes in in-stock inventory), and the disclosure
// paragraph below says so explicitly.

// ONE LIST, ONE LINE A PRODUCT (2026-12-23; DECISIONS.md "Pre-order pages: one
// line a product"). Every product's whole table used to stand under the last:
// 17 phone screens for Legacy's 15 products, 29 for Radiance. A product is now
// one line (its name, its lowest open price, how many stores and offers; no store named, owner 2026-12-30) that
// opens to the same rows in the same order. The first one, the booster box, is
// open; a list of 13 stores or more shows the cheapest ten first, as a card page
// does (lib/row-filter.ts). Every row is in the HTML, open or closed.

// STOCK STATE (2026-09-24; DECISIONS.md "Sold-out pre-orders ranked as the
// cheapest"). Every offer carries a badge — "Pre-order open", "Sold out" or
// "Unknown" (a row the importer has not re-read inside STORE_ROWS_MAX_AGE_H) —
// and only OPEN offers may be a product's headline price or count as a store
// "taking pre-orders". This table used to take the cheapest row of all of them,
// which put Many Realms' sold-out US$119.99 box at the top of the page.
// lib/sealed-offers.ts holds the rules; this file only draws them.

// eBay FIRST (2026-10-15, owner: "move all the eBay rows to the top, even though
// it is the most expensive, and just say eBay may have a lower price"). This
// REVERSES the 2026-09-26 rule below that "the ranking is untouched": within each
// product, every OPEN eBay row now leads, cheapest eBay first, and the store rows
// follow in their usual price-and-stock order (orderPreorderRows). What did NOT
// change, and is what keeps the reversal honest:
//  - the headline price is still the cheapest OPEN offer from anyone, so pinning
//    a dearer eBay row never moves the number the product is sold on;
//  - the "+N%" over that cheapest offer still shows on the eBay row, so the page
//    never hides that it is dearer;
//  - every pinned row carries its "Paid link" tag (the "Shown first" chip went
//    on 2026-10-30: owner, no wording about the order),
//    and the table's top line says open eBay listings come first — the pin is
//    labelled WHERE IT HAPPENS, not only in the footnote below the last product;
//  - the owner's "eBay may have a lower price" sits on the per-product "Search
//    eBay" line, NOT on the eBay row. The row is already the cheapest valid
//    listing the importer found (searchEbaySealed sorts by delivered cost and
//    keeps the best), so "may be lower than this listing" would have been false
//    there (strictly: it is the best by DELIVERED cost, and the table shows item
//    price, so a lower item price behind dearer postage can exist — the point
//    stands that the row was chosen for being the best). A SEARCH also covers
//    auctions and listings posted since our last check, so "may" is true on it. The row itself says what it is: the listing
//    at our last check, and that eBay prices change often;
//  - the footnote, /editorial-policy, /about, /privacy, /terms, /methodology,
//    and every "cheapest first" description of this page
//    now say this table pins eBay first, instead of promising an order it no
//    longer has.
// A stale or sold-out eBay row is NOT pinned: a greyed "Unknown" at the very top
// of a product would be the worst first impression the table could make.
//
// eBay (2026-09-26, "Pushing eBay clicks" in DECISIONS.md). eBay is the site's
// main affiliate partner and the owner asked for more of its clicks, including
// where a store is cheaper. The ranking was untouched then (see above for what
// changed on 2026-10-15) — and the "+N%" over the cheapest open offer still
// shows on an eBay row. What changed then is presentation, and what sits OUTSIDE
// the ranked list:
//  - an open eBay row reads "View on eBay" in eBay blue at the same ghost weight
//    as its neighbours, so a dearer paid row is never the one filled button;
//  - every paid row (eBay, TCGplayer) carries the "Paid link" tag, as the card
//    table's rows already did;
//  - under each product's list, a "Search eBay for <product>" line — a search,
//    not a ranked result, so it claims no price or stock. It is filled only when
//    no store has an open offer, where eBay sellers are the only route left.

/** Groups with an OPEN offer — what may be priced in structured data or a CTA. */
export function pricedPreorderGroups(groups: SealedGroup[]): SealedGroup[] {
  return sortByCheapestOpen(groups.filter((g) => g.lowestPriceCents != null && g.listings.length > 0));
}

/**
 * Every group with at least one listing, cheapest OPEN offer first; products
 * no store is currently taking orders on go last rather than vanishing — "sold
 * out everywhere" is itself worth knowing before release day.
 */
export function preorderTableGroups(groups: SealedGroup[]): SealedGroup[] {
  return sortByCheapestOpen(groups.filter((g) => g.listings.length > 0));
}

// The products most people come for lead the page (owner, 2026-10-15: "move the
// booster box, the booster packs up to the very top because they're the main
// ones"). Every other product follows, cheapest open offer first. Within a
// product, open eBay rows lead (orderPreorderRows, below) and the stores follow,
// ranked purely by price and stock.
export const LEAD_PRODUCT_TYPES = ["Booster Box", "Booster Pack"] as const;

function leadRank(g: SealedGroup): number {
  const i = (LEAD_PRODUCT_TYPES as readonly string[]).indexOf(g.productType);
  return i < 0 ? LEAD_PRODUCT_TYPES.length : i;
}

function sortByCheapestOpen(groups: SealedGroup[]): SealedGroup[] {
  return [...groups].sort(
    (a, b) => leadRank(a) - leadRank(b) || (a.lowestPriceCents ?? Infinity) - (b.lowestPriceCents ?? Infinity),
  );
}

const isEbayRetailer = (retailer: string) => retailer.startsWith("ebay");
// TCGplayer stands with eBay above the stores (owner, 2026-12-30: "eBay and TCG Play at the very top").
const isTcgRetailer = (retailer: string) => retailer.startsWith("tcgplayer");

/**
 * The order a product's rows are drawn in: every OPEN eBay row first (cheapest
 * eBay first), then an open TCGplayer row, then everything else in rankOffers' order — open cheapest first,
 * then unknown, then sold out. See the 2026-10-15 note at the top of this file.
 */
export function orderPreorderRows<T extends SealedOffer & { retailer: string }>(
  rows: readonly T[],
  now: number = Date.now(),
): T[] {
  const ranked = rankOffers(rows, now);
  const open = ranked.filter((r) => offerStock(r, now) === "open");
  const pinned = [...open.filter((r) => isEbayRetailer(r.retailer)), ...open.filter((r) => isTcgRetailer(r.retailer))];
  return [...pinned, ...ranked.filter((r) => !pinned.includes(r))];
}

/** The in-page anchor for a product's section, for the page's jump links. */
export function productAnchor(g: Pick<SealedGroup, "groupKey">): string {
  return `p-${g.groupKey.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

export function PreorderPriceTable({
  groups,
  country,
  currency,
  page = "/radiance-preorders",
  now = Date.now(),
  released = false,
}: {
  groups: SealedGroup[];
  country: Country;
  currency: string;
  /** The path this table renders on. It reaches the affiliate sub-id (EPN's
   *  customid) and buy_click's page_type: without it every click from this
   *  table — eBay included — reported as the HOMEPAGE ("<retailer>-home"),
   *  which hid the pre-order page's earnings inside the homepage's. */
  page?: "/radiance-preorders" | "/sets/radiance" | "/sets/legacy" | "/sets/the-reckoning" | "/legacy-preorders" | "/black-friday" | "/cyber-monday" | "/boxing-day" | "/january-sales" | "/lunar-new-year" | `/preorders/${string}`;
  /** Injected for tests; the page renders at request/ISR time. */
  now?: number;
  /** After the set's street date (2026-10-24): the same rows, but an open row
   *  is an IN-STOCK offer, not a pre-order, and the copy says so. */
  released?: boolean;
}) {
  const taking = released ? "in stock" : "taking pre-orders";
  // /legacy-preorders (2026-10-25) reports as its own page; the EPN customid
  // already separates it (affiliateUrl takes the path's first segment).
  const pageType =
    page === "/sets/radiance" || page === "/sets/legacy" || page === "/sets/the-reckoning"
      ? "set_hub"
      : page === "/legacy-preorders"
        ? "legacy_preorders"
        : page === "/black-friday"
          ? "black_friday"
          : page === "/cyber-monday" || page === "/boxing-day" || page === "/january-sales" || page === "/lunar-new-year"
            ? page.slice(1).replace(/-/g, "_") // the seasonal sale pages (2026-11-02)
            : page?.startsWith("/preorders/")
              ? "preorders" // the automatic pages (2026-11-02); EPN's customid already carries the path
              : "radiance_preorders";
  // EPN customid segment for the per-product search line, one per page.
  const searchSource = page === "/sets/radiance" || page === "/sets/legacy" || page === "/sets/the-reckoning" ? "set-hub-product" : page === "/black-friday" ? "black-friday-product" : page === "/cyber-monday" || page === "/boxing-day" || page === "/january-sales" || page === "/lunar-new-year" ? `${page.slice(1)}-product` : "preorders-product";
  const label = ebayLabel(country);
  const shown = preorderTableGroups(groups);
  if (shown.length === 0) return null;

  const storeCount = openStoreCount(shown.flatMap((g) => g.listings), now);

  return (
    <div>
      <p className="text-xs text-slate-500">
        {shown.length} product{shown.length === 1 ? "" : "s"} · {storeCount} store{storeCount === 1 ? "" : "s"} {taking}
        {" "}· open a product for every price · in each, an eBay search, then open eBay and TCGplayer listings (paid links),
        then stores {taking} cheapest first
      </p>

      <OpenLinkedProduct />
      <div className="card-surface mt-4 divide-y divide-ink-800 overflow-hidden">
        {shown.map((g, i) => {
          // OPEN OFFERS ONLY (2026-10-19, owner: "some of the other stores might
          // be out of stock so make sure they're removed"). A sold-out or
          // unconfirmed row is no longer drawn; the product's count says how
          // many were left out.
          const rows = orderPreorderRows(g.listings, now).filter((l) => offerStock(l, now) === "open");
          const hidden = g.listings.length - rows.length;
          // The cheapest OPEN offer from anyone, read from the UNPINNED ranking:
          // headlineOffer keeps the first of equal prices, so reading the pinned
          // list would have handed every price tie to eBay (final review,
          // 2026-10-15). Ties resolve exactly as they did before the pin.
          const headline = headlineOffer(rankOffers(g.listings, now), now);
          const open = openStoreCount(rows, now);
          const none = released ? "No store has it in stock right now" : "No store is taking pre-orders right now";
          // The pinned eBay rows are never folded away; the stores after them are, past the cheapest ten.
          const pins = rows.filter((l) => isEbayRetailer(l.retailer) || isTcgRetailer(l.retailer)).length;
          const cut = folds(rows.length - pins) ? pins + TOP_STORES : rows.length;
          const row = (l: (typeof rows)[number], rank: number) => {
            const overPct =
              headline && headline.priceCents > 0
                ? Math.round(((l.priceCents - headline.priceCents) / headline.priceCents) * 100)
                : 0;
            const isEbay = isEbayRetailer(l.retailer);
            const paid = isPaidLink(affiliateUrl(l.url, l.retailer, page));
            return (
              <li
                key={`${g.groupKey}-${l.retailer}`}
                data-stock="open"
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-slate-300">{l.retailerName}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
                    <span className="rounded bg-emerald-500/15 px-1.5 py-px font-semibold text-emerald-300">
                      {offerStockLabel("open", !released)}
                    </span>
                    <CheckedAgo iso={l.lastSeen} className="text-slate-500" />
                    {paid && <PaidLinkTag />}
                  </span>
                  {isEbay && (
                    // What the row IS. Not "may be lower than this": it is
                    // already the cheapest valid listing the importer found.
                    // On a phone it stood six lines high beside the price; the blue row above says the same there.
                    <span data-ebay-note className="mt-0.5 block text-[11px] text-slate-500 max-sm:hidden">
                      eBay listing at our last check — eBay prices change often
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {/* On a phone the "+N%" stands under the price, so the store's name keeps its room. */}
                  <span className="flex flex-col-reverse items-end sm:flex-row sm:items-center sm:gap-3">
                    {overPct > 0 && <span className="num text-[11px] text-slate-500">+{overPct}%</span>}
                    <span className="num text-sm font-semibold text-white">{formatMoney(l.priceCents, currency)}</span>
                  </span>
                  <OutboundLink
                    href={affiliateUrl(l.url, l.retailer, page)}
                    retailer={l.retailer}
                    country={country}
                    kind="sealed"
                    cardName={g.name}
                    price={l.priceCents / 100}
                    positionInList={rank + 1}
                    inStock
                    pageType={pageType}
                    surface="table"
                    // lnum only: tabular figures widen Inter's hyphen ('Pre -order').
                    // An open eBay row is the same button as every store (owner,
                    // 2026-11-01: "blend in").
                    className="btn-ghost px-2.5 py-1 text-xs [font-feature-settings:'lnum'_1]"
                  >
                    {isEbay ? "View on eBay" : released ? "Buy" : "Pre-order"}
                  </OutboundLink>
                </span>
              </li>
            );
          };
          return (
            <section key={g.groupKey} id={productAnchor(g)} className="scroll-mt-header" data-group={g.groupKey}>
              <details className="group/product" open={i === 0 && rows.length > 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-ink-800/40 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <h3 className="font-bold leading-snug text-white">{g.name}</h3>
                    <span className={`mt-0.5 block truncate text-xs text-slate-400 ${headline ? "" : "max-sm:hidden"}`}>
                      {headline ? open > 0 ? `${open} store${open === 1 ? "" : "s"} ${taking}` : "open on eBay" : none}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {headline ? (
                      <span className="num block font-extrabold leading-6 text-brand-400 sm:text-lg" data-headline>
                        {formatMoney(headline.priceCents, currency)}
                      </span>
                    ) : (
                      <span className="block text-sm font-bold text-slate-400">Sold out everywhere</span>
                    )}
                    <span className="mt-0.5 flex items-center justify-end gap-1.5 text-xs font-semibold text-slate-300">
                      {rows.length > 0 ? `${rows.length} offer${rows.length === 1 ? "" : "s"}` : "Details"}
                      <span aria-hidden className="text-base leading-none text-brand-400 transition-transform group-open/product:rotate-90">
                        ›
                      </span>
                    </span>
                  </span>
                </summary>
                {/* THE eBAY SEARCH, FIRST (2026-10-19, owner: "have the ebay link at
                    the very top of the price rows and make it look similar to a
                    price row except different colour. And get rid of the Paid
                    link"). Shaped like a row, tinted eBay blue, and still a SEARCH:
                    it names no price, so it never reads as a ranked offer. The
                    commission disclosure is the paragraph under the table. */}
                <div data-ebay-search className="flex items-center justify-between gap-3 border-y border-ink-800 bg-sky-500/10 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-sky-200">
                      Search {label} for {g.name}
                    </span>
                    <span data-ebay-lower className="mt-0.5 block text-[11px] text-sky-300/80">
                      eBay may have a lower price — listings change between our checks
                    </span>
                  </span>
                  <OutboundLink
                    href={ebaySearchUrl(country, ebaySealedQuery(g.name, g.productType), searchSource)}
                    retailer="ebay_search"
                    country={country}
                    kind="sealed"
                    cardName={g.name}
                    pageType={pageType}
                    surface="ebay_search"
                    className="btn-ebay-ghost shrink-0 px-2.5 py-1 text-xs"
                  >
                    Search eBay
                  </OutboundLink>
                </div>
                <ul className="divide-y divide-ink-800">{rows.slice(0, cut).map(row)}</ul>
                {cut < rows.length && (
                  <details className="group/more border-t border-ink-800">
                    <summary className="cursor-pointer list-none px-4 py-3 text-center text-sm font-semibold text-brand-400 transition-colors hover:bg-ink-800/40 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
                      <span className="group-open/more:hidden">Show all {rows.length} offers</span>
                      <span className="hidden group-open/more:inline">Show the cheapest {TOP_STORES}</span>
                    </summary>
                    <ul className="divide-y divide-ink-800 border-t border-ink-800">{rows.slice(cut).map((l, n) => row(l, cut + n))}</ul>
                  </details>
                )}
                <div className="flex items-center justify-between gap-3 border-t border-ink-800 px-4 py-2 text-xs text-slate-500">
                  <p>
                    {open > 0 ? `${open} store${open === 1 ? "" : "s"} ${taking}` : none}
                    {hidden > 0 ? ` · ${hidden} sold out or unconfirmed, not shown` : ""}
                  </p>
                  {/* Watch it (Plus/Premium, 2026-09-29): a restock or at-RRP
                      email for a pre-order that sells out — lib/sealed-watch.ts. */}
                  <SealedWatchButton groupKey={g.groupKey} name={g.name} market={country} compact className="shrink-0" />
                </div>
              </details>
            </section>
          );
        })}
      </div>

      {released ? (
        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Every price above is a store&apos;s listed item price for stock it showed as{" "}
          <strong className="text-slate-300">in stock</strong> at our last check. A store that was sold out then, or
          that we have not been able to re-read for three days, is left out. Prices and postage differ, so confirm
          both at checkout.
        </p>
      ) : (
        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Every price above is a <strong className="text-slate-300">pre-order</strong> — the store is taking payment
          or a deposit now for stock that ships after release. A store that was sold out at our last check, or that
          we have not been able to re-read for three days, is left out. Pre-order prices move before release, and store terms
          differ, so confirm both at checkout.
        </p>
      )}
      {/* The per-link half of the disclosure is the "Paid link" tag on each paid
          row and search line; this is the plain-language half, then the network
          disclosure for the eBay and TCGplayer links (2026-09-26). It also says
          what the eBay search lines are, since they sit inside each product. */}
      <p className="mt-2 text-[11px] leading-snug text-slate-400">
        Links marked &ldquo;Paid link&rdquo;, and the blue &ldquo;Search eBay&rdquo; row at the top of each product,
        earn us a commission if you buy through them, at no extra cost to you.
        Open eBay and TCGplayer listings are shown first in each product. They are paid links
        and are often not the cheapest, so compare the price beside each one. Every other row is sorted purely by
        price, whether it pays us or not, and only offers open at our last check are listed. The &ldquo;Search
        eBay&rdquo; rows are searches of eBay, not ranked results.
      </p>
      <AffiliateDisclosure partner="both" tight />
    </div>
  );
}
