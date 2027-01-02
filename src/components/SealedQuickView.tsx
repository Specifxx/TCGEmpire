"use client";

import { useLooked } from "@/components/LastLookedBar";
import { CartAddButton } from "@/components/cart/CartAddButton";
import { StoreVote } from "./StoreVote";
import { CaseBuy, CaseBuyWait } from "./CaseBuy";
import { caseKeyFor } from "@/lib/case-link";
import { cloneElement, createContext, useCallback, useContext, useEffect, useRef, useState, type ReactElement } from "react";
import { trackEvent } from "@/lib/analytics";
import { f1Opened, f1Seen } from "@/lib/fold-test";
import type { SealedGroup } from "@/lib/sealed-import";
import { OutboundLink } from "./OutboundLink";
import { StoreCodeChip } from "./StoreCodeChip";
import { ReportPriceButton } from "./ReportPriceButton";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { useCountry } from "./CountryProvider";
import { buyButtonClass, buyButtonLabel } from "@/lib/buy-button-class";
import { MarketCheckRow } from "./MarketCheckRow";
import { affiliateUrl, ebayLabel, ebaySearchUrl, isPaidLink, riftboundEbayQuery } from "@/lib/affiliate";
import { bestTreatment } from "@/lib/best-price";
import { BestPriceTag, BestPriceNote } from "./BestPriceTag";
import { formatMoney } from "@/lib/format";
import { sealedImageAlt } from "@/lib/image-alt";
import { Dialog } from "./ui/Dialog";
import { CheckedAgo } from "./CheckedAgo";
import { headlineOffer, offerStock, offerStockLabel, rankOffers, staleMarketplaceFallbacks, openStoreCount } from "@/lib/sealed-offers";
import { TCGPLAYER_AU_NOTE, isPreorderSetCode } from "@/lib/constants";
import { COUNTRIES } from "@/lib/country";
import { EMPTY_SEALED_QUICK, type SealedQuick, type SealedTcgUsd } from "@/lib/sealed-quick";
import { QuickEbayListings, QuickTcgListings, ebaySearchTiles, type QuickEbayTile, type QuickTcgTile } from "./QuickAds";
import { QuickHistory } from "./QuickHistory";
import { QuickCheapest, QuickHead, QuickLayout } from "./QuickLayout";
import { SealedWatchButton } from "./SealedWatchButton";
import { PaidLinkTag } from "./AffiliateDisclosure";
import { PIN_OUTLINE, pinMarketplaces } from "@/lib/market-rows";
import { isCheckoutLink } from "@/lib/checkout-link";
import { amazonFor, amazonSearchUrl, amazonSellsSealed } from "@/lib/amazon";
import { sealedPath, sealedSlug } from "@/lib/sealed-slug";
import { AmazonLiveSlot } from "./AmazonLiveSlot";
import { AmazonCheckRow } from "./AmazonCheckRow";
import { AmazonAccessories } from "./AmazonAccessories";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { qv0Seen, qv0Skips } from "@/lib/qv-holdout";
import { TcgSaleChip } from "@/components/TcgSaleChip";
import { applyFilter, folds, openRange } from "@/lib/row-filter";
import { RowFold, RowTools, useAnchor, useRowFilter } from "./RowFilter";
import { visitStep } from "@/lib/visit-signals";
import { RegionLine } from "./RegionLine";

// Quick-view popup for sealed products — the sealed twin of QuickView.tsx (cards).
// Clicking a SealedTile opens this instead of expanding the whole /sealed page, so
// the full price board appears instantly, in place: the price rows are already on the
// SealedGroup the tile holds. The listings around them and the history come from
// /api/sealed-quick (2026-12-28). Since 2026-11-03
// each product also has its own page, /sealed/<slug> (app/sealed/[slug]), which
// draws the same board (SealedOffers below) plus the Amazon row; the modal links to
// it. No history push: the tile is a real link to that page, so a new tab still works.
type OpenArg = { group: SealedGroup; currency: string };

const Ctx = createContext<{ open: (group: SealedGroup, currency: string) => void }>({ open: () => {} });
export const useSealedQuickView = () => useContext(Ctx);

// The eBay search goes through lib/affiliate.ts's ebaySearchUrl — the one
// per-market map (2026-09-26). This file used to keep its own AU/US/UK copy, so
// every Singapore, Canada and EU visitor who opened a sealed product was sent
// to ebay.com.au: a marketplace that ships to them poorly, in the wrong
// currency, on an EPN rotation that credits the wrong program. affiliate.ts
// warns about exactly this drift; its map already knew all six markets.

export function SealedQuickViewProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<OpenArg | null>(null);
  // Kept around through a close so the panel still has content to render
  // while Dialog's exit transition plays — same shape as QuickView's own
  // lastCardRef.
  const lastStateRef = useRef<OpenArg | null>(null);
  if (state) lastStateRef.current = state;
  const displayState = state ?? lastStateRef.current;

  const router = useRouter();
  const open = useCallback((group: SealedGroup, currency: string) => {
    // qv0 (lib/qv-holdout-boot.ts): counted in both arms; the "off" arm goes to the product's own page instead of the pop-up.
    qv0Seen();
    if (qv0Skips()) {
      router.push(sealedPath(group.groupKey));
      return;
    }
    setState({ group, currency });
    // Sealed twin of QuickView's quickview_open — same event name, so the two
    // surfaces roll up into one engagement metric rather than splitting it.
    trackEvent("quickview_open", { card: group.groupKey });
    visitStep("qv");
  }, [router]);
  const close = useCallback(() => setState(null), []);

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <Dialog open={!!state} onClose={close} size="4xl" z="overlay" labelledBy="sealed-quickview-title">
        {displayState && (
          <SealedQuickViewModal key={displayState.group.groupKey} group={displayState.group} currency={displayState.currency} onClose={close} />
        )}
      </Dialog>
    </Ctx.Provider>
  );
}

function SealedQuickViewModal({ group, currency, onClose }: { group: SealedGroup; currency: string; onClose: () => void }) {
  const { country } = useCountry();
  const fmt = (cents: number) => formatMoney(cents, currency);
  const slug = sealedSlug(group.groupKey);
  const page = sealedPath(group.groupKey);

  // What the tile does not carry (TCGplayer's US$ price, the set's other products, eBay's other listings, the history):
  // /api/sealed-quick/<slug>, one CDN-held answer per market. The price rows never wait for it.
  const [extra, setExtra] = useState<SealedQuick | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    let alive = true;
    setExtra(null);
    fetch(`/api/sealed-quick/${encodeURIComponent(slug)}?country=${country}`, { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: SealedQuick) => alive && setExtra({ ...EMPTY_SEALED_QUICK, ...d }))
      .catch(() => alive && setExtra(EMPTY_SEALED_QUICK))
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
      ac.abort();
    };
  }, [slug, country]);

  // The tab's title and description follow the product while its quick view is open (Fiverr review F8, 2026-11-17: the tab kept the list's
  // title); both go back on close. Only the browser's document is touched, never the server's HTML.
  useEffect(() => {
    if (!group.name) return;
    const prevTitle = document.title;
    const suffix = prevTitle.includes(" | ") ? prevTitle.slice(prevTitle.lastIndexOf(" | ")) : "";
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const prevDesc = meta?.content;
    document.title = `${group.name} prices${suffix}`;
    if (meta) meta.content = `Compare every store's price for ${group.name}, cheapest first.`;
    return () => {
      document.title = prevTitle;
      if (meta && prevDesc != null) meta.content = prevDesc;
    };
  }, [group.name]);

  // The header's cheapest price is the board's own best row, live: the baked
  // group.lowestPriceCents can name a row that has since gone stale (its 72 h
  // window crossed after the import), so the header and the board's BEST PRICE
  // mark would disagree. headlineOffer is fresh-only, like the board; null
  // when nothing is orderable right now.
  const best = headlineOffer(rankOffers(group.listings));
  const lowest = best?.priceCents ?? null;

  // eBay: this product's own stored listing first, then other sealed products' (the page's set first).
  const ownEbay = rankOffers(group.listings).find((l) => l.retailer.startsWith("ebay") && offerStock(l) === "open") ?? null;
  const ebayTiles: QuickEbayTile[] = [
    ...(ownEbay ? [{ key: slug, title: group.name, imageUrl: group.imageUrl, priceCents: ownEbay.priceCents, currency, shippingCents: null, href: affiliateUrl(ownEbay.url, ownEbay.retailer, page) }] : []),
    ...(extra?.ebay ?? []).map((l) => ({ key: l.slug, title: l.name, imageUrl: l.imageUrl, priceCents: l.priceCents, currency: COUNTRIES[country].currency, shippingCents: null, href: affiliateUrl(l.url, "ebay", page) })),
  ];
  // No stored listing: tagged searches of this product and its set's others, with no price (owner, 2027-01-02).
  if (extra && ebayTiles.length === 0) ebayTiles.push(...ebaySearchTiles({ name: group.name, query: group.name, image: group.imageUrl, more: extra.more, country, source: "sealed-qv-tile" }));
  useLooked(
    extra && { key: slug, name: group.name, image: group.imageUrl, page, kind: "sealed", country, ebay: ownEbay, ebayQuery: riftboundEbayQuery(group.name), tcg: extra.tcg },
  );
  const tcgTiles: QuickTcgTile[] = extra
    ? [
        ...(extra.tcg ? [{ key: slug, name: group.name, imageUrl: group.imageUrl, priceCents: extra.tcg.priceCents, href: affiliateUrl(extra.tcg.url, "tcg_quickview", page), sealed: true }] : []),
        ...extra.more.map((p) => ({ key: p.cardId, name: p.name, imageUrl: p.imageUrl, priceCents: p.priceCents, href: affiliateUrl(p.url, "tcg_quickview", page), sealed: true })),
      ]
    : [];

  return (
    <QuickLayout
      onClose={onClose}
      head={
        <QuickHead
          photo={
            <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-lg border border-ink-800 bg-white p-2">
              {group.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={group.imageUrl} alt={sealedImageAlt(group.name)} className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="px-1 text-center text-xs font-bold text-slate-600">{group.productType}</span>
              )}
            </div>
          }
        >
          <h2 id="sealed-quickview-title" className="break-words text-base font-extrabold leading-tight text-white lg:text-lg">{group.name}</h2>
          {lowest != null ? (
            <QuickCheapest price={fmt(lowest)} store={`· ${openStoreCount(group.listings)} store${openStoreCount(group.listings) === 1 ? "" : "s"}`} />
          ) : (
            <p className="mt-1.5 text-sm font-extrabold text-down">Currently unavailable</p>
          )}
          {/* Availability-at-MSRP signal (A4). */}
          {lowest != null && group.msrpCents != null && (group.atMsrp || (group.overMsrpPct ?? 0) > 0) && (
            <p className={`text-xs font-semibold ${group.atMsrp ? "text-up" : "text-down"}`}>
              {group.atMsrp ? "In stock at MSRP" : `${Math.round(group.overMsrpPct!)}% over MSRP`} ({fmt(group.msrpCents)})
            </p>
          )}
          <Link href={page} prefetch={false} onClick={onClose} data-quickview-fullpage className="btn-primary mt-2 min-h-11 w-full text-center text-xs">
            <span className="sm:hidden">See full page →</span>
            <span className="hidden sm:inline">See full page: price history and details →</span>
          </Link>
        </QuickHead>
      }
      ebay={
        extra === null || ebayTiles.length > 0 ? (
          <>
            <QuickEbayListings
              tiles={ebayTiles}
              loading={extra === null}
              searchHref={ebaySearchUrl(country, riftboundEbayQuery(group.name), "sealed-quickview")}
              country={country}
              pageType="quickview"
              kind="sealed"
            />
            <AffiliateDisclosure partner="ebay" tight />
          </>
        ) : null
      }
      tcg={
        <QuickTcgListings
          tiles={tcgTiles}
          loading={extra === null}
          seeAllHref={affiliateUrl(TCG_SEALED_SEARCH, "tcg_quickview", page)}
          country={country}
          pageType="quickview"
        />
      }
      history={<QuickHistory points={extra ? extra.history : null} where={country} currency={COUNTRIES[country].currency} nowOverrideCents={lowest} older={extra?.olderFrom ?? null} fullSrc={`/api/sealed-quick/${encodeURIComponent(slug)}/history?country=${country}`} />}
      rows={
        <>
          {/* The same set's sealed case, right above the rows (owner, 2026-12-31). */}
          {extra?.kase ? <CaseBuy data={extra.kase} country={country} page="quickview" className="mb-3" /> : extra === null && caseKeyFor(group) ? <div className="mb-3"><CaseBuyWait /></div> : null}
          <RegionLine place="quickview" className="mb-3" />
          <SealedOffers group={group} currency={currency} amazon tcgUsd={country === "AU" ? extra?.tcg ?? null : null} />
        </>
      }
      rest={
        <>
          {/* Watch it (Plus/Premium, 2026-09-29): restock, at-RRP, target and drop emails from lib/sealed-watch.ts. */}
          <SealedWatchButton groupKey={group.groupKey} name={group.name} market={country} />
          {/* Card-care picks on Amazon, under everything else (owner, 2026-12-16), as on the sealed page: never a pre-order. */}
          {!isPreorderSetCode(group.setCode) && <AmazonAccessories pageType="quickview" kind="sealed" placement="quickview" className="mt-4" />}
        </>
      }
    />
  );
}

export const TCG_SEALED_SEARCH = "https://www.tcgplayer.com/search/riftbound-league-of-legends-trading-card-game/product?ProductTypeName=Sealed+Products";

/**
 * A sealed product's price comparison: every tracked store, cheapest in-stock first. The quick view and the product
 * page, /sealed/<slug> (2026-11-03), share this one order (mobile test BUG-02, 2026-12-02): the cheapest row leads,
 * whoever it is, then the other stores in price order, and eBay, TCGplayer and Amazon sit under a labelled
 * "Sponsored" block below them — never above the cheapest store. The quick view used to pin eBay and TCGplayer
 * first; that read is now done and the pinned order is gone. `amazon` adds a tagged search of the visitor's Amazon
 * in the Sponsored block (owner, 2026-11-03), with Amazon's own price from the Creators API where the store's
 * account has access (AmazonLiveSlot, 2026-11-05): never ranked or the best price. The quick view carries the same
 * tagged link (owner, 2026-11-06), but never Amazon's price.
 *
 * Prices here are the item price, and the list is sorted by that same price (mobile test BUG-05, 2026-12-02): the
 * number a row shows is the number it is ranked by. Sealed offers carry no shipping figure, so there is no
 * delivered total to rank by instead; the heading says so.
 *
 * Release 2026-12-02: mobile bug fixes live (BUG-01 product-page links, BUG-02 cheapest-first Sponsored board,
 * BUG-05 sort label, BUG-07 bigger labels and tap targets, BUG-08 "as of" stock).
 */
export function SealedOffers({ group, currency, amazon = false, source = "sealed-quickview", tcgUsd = null }: { group: SealedGroup; currency: string; amazon?: boolean; source?: "sealed-quickview" | "sealed-page"; /** Australia only: TCGplayer's US$ listing, drawn as a pinned row and nothing else. */ tcgUsd?: SealedTcgUsd | null }) {
  const { country } = useCountry();
  const { filter, setFilter, expanded, setExpanded } = useRowFilter();
  const anchor = useAnchor();
  const fmt = (cents: number) => formatMoney(cents, currency);
  // Open offers first, then unconfirmed, then sold out (lib/sealed-offers.ts) —
  // the same order and the same three states as /radiance-preorders.
  const listings = rankOffers(group.listings);
  const best = headlineOffer(listings);
  const preorder = isPreorderSetCode(group.setCode);
  // One entry per STORE, in-stock and out-of-stock alike ("you list it as
  // available and it isn't" is one of the issue types). Deduped defensively —
  // grouping should already give one row per retailer, but the picker must never
  // show the same store twice.
  const reportable = [
    ...new Map(listings.map((l) => [l.retailer, { retailer: l.retailer, retailerName: l.retailerName }])).values(),
  ];
  // "Riftbound" exactly once (2026-09-26): a bare product name like "Radiance
  // Booster Box" also matched Pokémon's Astral Radiance on eBay.
  const ebayQuery = riftboundEbayQuery(group.name);
  const ebayHref = source === "sealed-page" ? ebaySearchUrl(country, ebayQuery, "sealed-page") : ebaySearchUrl(country, ebayQuery, "sealed-quickview");
  // TCGplayer first, then eBay, as on every card list (owner,
  // 2027-01-02; pinMarketplaces). Open rows only: a sold-out marketplace row is
  // not worth the top slot. With no open eBay row, eBay's search takes its place instead
  // of sitting under the list. Display only: "Best price" stays on `best`.
  const pin = pinMarketplaces(listings.filter((l) => offerStock(l) === "open"));
  // Stale marketplace fallback (owner, 2026-12-02): when eBay or TCGplayer have
  // no fresh row, keep showing the last price we have, with its last-checked
  // time, instead of the empty search row. Never the best price: headlineOffer
  // is fresh-only, so a stale row can never carry the mark.
  const fallbacks = staleMarketplaceFallbacks(listings);
  const fallbackEbay = fallbacks.find((l) => l.retailer.startsWith("ebay")) ?? null;
  const fallbackTcgplayer = fallbacks.find((l) => l.retailer.startsWith("tcgplayer")) ?? null;
  // A fallback rendered on its own must not also render as a struck "Unknown"
  // row in the ranked list below.
  const shownFallbacks = [fallbackEbay, fallbackTcgplayer].filter((l): l is (typeof listings)[number] => l != null);
  const lead = (pin.tcgFirst ? [pin.tcgplayer, pin.ebay] : [pin.ebay, pin.tcgplayer]).filter((l): l is (typeof listings)[number] => l != null);

  const amazonStore = amazon ? amazonFor(country) : null;
  // Amazon's own price is asked for only where it sells the product; every other product still has the row, as a search (owner, 2027-01-02).
  const amazonPriced = source === "sealed-page" && amazonSellsSealed(group);
  const amazonHref = amazonStore ? amazonSearchUrl(country, riftboundEbayQuery(group.name), `${source}-amazon`) : null;
  const amazonRow =
    amazonStore && amazonHref && amazonPriced ? (
      <li key="amazon" data-amazon-row className={`-mx-2 flex items-center gap-3 px-2 py-2.5 empty:hidden ${PIN_OUTLINE.amazon}`}>
        {/* Amazon's own price from the Creators API where this store's account has access (owner, 2026-11-05). */}
        <AmazonLiveSlot country={country} slug={sealedSlug(group.groupKey)} label={amazonStore.label} searchHref={amazonHref} cart={{ title: group.name, currency, image: group.imageUrl }} priced />
      </li>
    ) : null;

  // Its "Check on Amazon" row until (and unless) there is a live price.
  const checkRow = amazonStore && amazonHref ? (
    <AmazonCheckRow key="amazon-check" country={country} slug={sealedSlug(group.groupKey)} name={group.name} label={amazonStore.label} href={amazonHref} lookup={amazonPriced} image={group.imageUrl} />
  ) : null;

  const isMarketplace = (l: (typeof listings)[number]) => l.retailer.startsWith("ebay") || l.retailer.startsWith("tcgplayer");
  const storeRows = listings.filter((l) => !isMarketplace(l));
  const marketRest = listings.filter((l) => isMarketplace(l) && !lead.includes(l) && !shownFallbacks.includes(l));
  // Long price lists (owner, 2026-12-09; lib/row-filter.ts), on the product page: from FOLD_FROM store rows a tools bar (find a store,
  // In stock), the cheapest TOP_STORES open stores and "Show all N". eBay, TCGplayer and Amazon above are untouched. Every row stays in
  // the server HTML; a folded one carries the `hidden` utility, so the page's content and Product markup are unchanged.
  const view = source === "sealed-page" && folds(storeRows.length)
    ? applyFilter(storeRows.map((l) => ({ l, name: l.retailerName, host: l.retailer, open: offerStock(l) === "open", ship: null, cents: l.priceCents, price: fmt(l.priceCents) })), filter, expanded)
    : null;
  const visible = view ? new Set(view.shown.map((r) => r.l)) : null;
  const range = view ? openRange(storeRows.filter((l) => offerStock(l) === "open").map((l) => ({ open: true, cents: l.priceCents, price: fmt(l.priceCents) }))) : null;
  const foldRow = (el: ReactElement<{ className?: string }>) => cloneElement(el, { className: `${el.props.className ?? ""} hidden` });
  // f1, the store fold A/B (lib/fold-test.ts, 18 Dec 2026 to 1 Jan 2027): the lead store is the first you can buy from (the
  // cheapest); in the "fold" arm every store under it waits behind one button. CSS does the hiding, so both arms are one tree.
  const f1LeadAt = storeRows.findIndex((l) => offerStock(l) === "open");
  const f1LeadEnd = f1LeadAt >= 0 ? f1LeadAt + 1 : Math.min(1, storeRows.length);
  const f1Others = storeRows.filter((l) => offerStock(l) === "open").length - (f1LeadAt >= 0 ? 1 : 0);
  const f1Foldable = storeRows.length > f1LeadEnd;
  const [f1Open, setF1Open] = useState(false);
  useEffect(() => {
    if (f1Foldable) f1Seen();
  }, [f1Foldable]);
  const f1MoreRow = (
    <li key="f1-more" className="f1-more list-none py-1.5">
      <button
        type="button"
        aria-expanded={false}
        className="btn-ghost min-h-11 w-full justify-center rounded-lg border border-ink-700 text-sm font-semibold text-slate-200"
        onClick={() => {
          setF1Open(true);
          f1Opened();
        }}
      >
        {f1Others > 0 ? `Compare ${f1Others} more ${preorder ? "" : "in-stock "}${f1Others === 1 ? "store" : "stores"}` : `Show ${storeRows.length - f1LeadEnd} more ${storeRows.length - f1LeadEnd === 1 ? "store" : "stores"}`} ▾
      </button>
    </li>
  );
  // The three top rows are always drawn, TCGplayer, eBay, Amazon (owner, 2027-01-02): a missing price leaves a tagged "Check on …" search.
  const checkProps = { country, title: group.name, image: group.imageUrl, sealed: true, pageType: "sealed" } as const;
  const ebaySearchRow = <MarketCheckRow key="ebay-check" {...checkProps} shop="ebay" label={ebayLabel(country)} note="See what eBay sellers ask now." href={ebayHref} surface="ebay_pinned" retailer="ebay_sealed_search" />;
  const tcgSearchRow = (
    <MarketCheckRow
      key="tcg-check"
      {...checkProps}
      shop="tcgplayer"
      label="TCGplayer"
      note="See TCGplayer's listings."
      href={affiliateUrl(`https://www.tcgplayer.com/search/riftbound-league-of-legends-trading-card-game/product?q=${encodeURIComponent(group.name)}`, "tcgplayer", "/sealed")}
      surface="tcg_fallback"
      retailer="tcgplayer"
    />
  );

  // A stale marketplace row, kept visible with its last price and last-checked
  // time (owner, 2026-12-02). The price is the last one we recorded, never a
  // price you can pay today: no Best price mark, and no strike — the row is
  // still the listing, still linked, just last checked a while ago.
  const fallbackRow = (l: (typeof listings)[number], label: string) => {
    // Product page, not checkout (mobile test BUG-01, 2026-12-02): same as
    // renderRow below. eBay/TCGplayer links are never checkout links, so
    // this is a no-op for them today; the label logic stays so a checkout
    // URL can never pass as a plain "View".
    const href = affiliateUrl(l.url, l.retailer, "/sealed", { checkout: false });
    const checkout = isCheckoutLink(href);
    return (
    <li key={`stale-${l.retailer}`} data-stale-marketplace className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-white">{label}</span>
          {l.retailer.startsWith("tcgplayer") ? <TcgSaleChip /> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
          <span>Last known price</span>
          <CheckedAgo iso={l.lastSeen} className="text-slate-500" />
          <PaidLinkTag />
        </div>
      </div>
      <div className="num text-right text-lg font-extrabold text-white">{fmt(l.priceCents)}</div>
      <OutboundLink
        href={href}
        retailer={l.retailer}
        country={country}
        kind="sealed"
        pageType="sealed"
        surface="sealed_stale"
        className="btn-buy px-3 py-1.5 text-xs"
      >
        {checkout ? "Go to checkout" : buyButtonLabel(l.retailer)}
      </OutboundLink>
    </li>
    );
  };

  // Australia's TCGplayer row (owner, 2026-12-28: "It should be in the price rows"), right after eBay, in TCGplayer's own US$.
  // DISPLAY ONLY (constants.ts, THE RULE): it never joins `listings`, so it is never the best price, a store or a saving.
  const tcgUsdRow = tcgUsd ? (
    <li key="tcgplayer-usd" data-tcg-usd-row className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 sm:flex-nowrap">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-white">TCGplayer</span>
          <StoreVote url="https://www.tcgplayer.com" name="TCGplayer" className="shrink-0 text-slate-400" />
        </div>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
          <span>{TCGPLAYER_AU_NOTE}</span>
          <PaidLinkTag />
        </div>
      </div>
      <div className="num text-right text-sm font-bold text-white">{formatMoney(tcgUsd.priceCents, "USD")}</div>
      <CartAddButton href={affiliateUrl(tcgUsd.url, "tcgplayer", "/sealed")} productUrl={tcgUsd.url} storeName="TCGplayer" title={group.name} priceCents={tcgUsd.priceCents} currency="USD" image={group.imageUrl} className="hidden text-slate-300 sm:inline-flex" />
      <OutboundLink href={affiliateUrl(tcgUsd.url, "tcgplayer", "/sealed")} retailer="tcgplayer" country={country} kind="sealed" pageType="sealed" surface="sealed_pinned" className="btn-buy px-3 py-1.5 text-xs">
        {buyButtonLabel("tcgplayer")}
      </OutboundLink>
    </li>
  ) : null;

  // One store row. The link goes to the store's PRODUCT page, not its
  // checkout (mobile test BUG-01, 2026-12-02): affiliateUrl() used to turn a
  // Shopify product URL into a cart permalink that opens checkout with the
  // item already in it, so a visitor landed on a payment form for a store
  // they had never seen, without seeing the product first. Sealed rows opt
  // out of that ({ checkout: false }); if the URL still IS a checkout URL,
  // the button says so ("Go to checkout") instead of "View". The link opens
  // in a new tab (OutboundLink, target _blank), so Back returns here.
  const renderRow = (l: (typeof listings)[number]) => {
          const state = offerStock(l);
          const isOpen = state === "open";
          const isBest = l === best;
          const pinned = lead.includes(l);
          // Owner, 2026-11-18: loud only on a paid cheapest row; a plain store gets a neutral tag and a note.
          const bt = bestTreatment(isBest, { ebay: l.retailer.startsWith("ebay"), source: l.retailer, paid: isPaidLink(l.url) });
          // Bigger quick-view rows (owner, 2026-12-02): a pinned marketplace row, and the best row, are the ads the
          // visitor decides on — larger row, larger price, larger CTA — so they read at a glance on phone and desktop.
          // Every other row keeps the compact size, so the board stays scannable and the best row stays the most prominent.
          const big = false; // every row is the same size as a store row (owner, 2026-12-05)
          const noteHas = { ebay: true, tcgplayer: Boolean(pin.tcgplayer) };
          // The one href for this row: product page, affiliate-tagged.
          const href = affiliateUrl(l.url, l.retailer, "/sealed", { checkout: false });
          const checkout = isCheckoutLink(href);
          return (
            <li key={`${l.retailer}|${l.url}`} data-stock={state} className={`flex items-center gap-3 ${big ? "py-3.5" : "py-2.5"}`}>
              <div className="min-w-0 flex-1">
                <div className={pinned ? "flex min-w-0 items-center gap-1.5" : "flex min-w-0 flex-wrap items-center gap-x-1.5"}>
                  {/* A store's name wraps instead of being cut ("Miniature…", "Sweets a…" on a phone, 2026-11-14), and the
                      thumbs drop under a name that needs the row. A sold-out row is told by its grey name, its struck
                      price and "Sold out", no longer by fading the whole row to 55% (2.4:1). The pinned marketplace
                      rows keep their markup. */}
                  <span className={pinned ? "truncate text-sm font-semibold text-white" : `min-w-0 max-w-full text-sm font-semibold [overflow-wrap:anywhere] ${isOpen ? "text-white" : "text-slate-400"}`}>{l.retailerName}</span>
                  {l.retailer.startsWith("tcgplayer") ? <TcgSaleChip /> : null}
                  <StoreVote url={l.url} name={l.retailerName} className="shrink-0 text-slate-400" />
                </div>
                {bt === "plain" && <BestPriceNote has={noteHas} />}
                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                  <span className={isOpen ? "text-up" : "text-slate-500"}>● {offerStockLabel(state, preorder)}</span>
                  {isBest && bt !== "plain" && <span className="font-semibold text-gold sm:hidden">Best price</span>}
                  {bt === "plain" && <BestPriceTag className="sm:hidden" />}
                  <CheckedAgo iso={l.lastSeen} className="text-slate-500" />
                  {isOpen && <StoreCodeChip href={l.url} className="text-xs" />}
                  {isOpen && (
                    <CartAddButton
                      inline
                      href={href}
                      productUrl={l.url}
                      storeName={l.retailerName}
                      title={group.name}
                      priceCents={l.priceCents}
                      currency={currency}
                      image={group.imageUrl}
                      className="sm:hidden"
                    />
                  )}
                </div>
              </div>
              {/* On a phone the chip squeezed the store's name to three letters: the label moves under it there. */}
              {isBest && bt !== "plain" && <span className="chip hidden shrink-0 bg-gold/20 text-gold sm:inline-flex">Best price</span>}
              {bt === "plain" && <BestPriceTag className="hidden shrink-0 sm:inline-flex" />}
              <div className={`num text-right ${big ? "text-lg font-extrabold" : "text-sm font-bold"} text-white ${!isOpen ? "!text-slate-500 line-through" : ""}`}>
                {fmt(l.priceCents)}
              </div>
              {isOpen && (
                <CartAddButton
                  href={href}
                  productUrl={l.url}
                  storeName={l.retailerName}
                  title={group.name}
                  priceCents={l.priceCents}
                  currency={currency}
                  image={group.imageUrl}
                  className="hidden text-slate-300 sm:inline-flex"
                />
              )}
              <OutboundLink
                href={href}
                retailer={l.retailer}
                country={country}
                kind="sealed"
                pageType="sealed"
                surface={pinned ? "sealed_pinned" : "sealed_row"}
                className={
                  isOpen
                    ? `${big ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs"} ${buyButtonClass(l.retailer)}`
                    : "px-3 py-1.5 text-xs text-slate-500 underline-offset-2 hover:underline"
                }
              >
                {checkout ? "Go to checkout" : buyButtonLabel(l.retailer)}
              </OutboundLink>
            </li>
          );
  };

  return (
    <>
    <div className="mb-1 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Price comparison · Sorted by price, cheapest first</div>
    {listings.length === 0 ? (
      <div className="p-4 text-center text-sm text-slate-400">
        <p>No store is listing this right now.</p>
        <ul className="mt-3 divide-y divide-ink-800 border-t border-ink-800 text-left">{tcgUsdRow ?? tcgSearchRow}{ebaySearchRow}{amazonRow}{checkRow}</ul>
      </div>
    ) : (
      <ul className="divide-y divide-ink-800">
        {/* One order on both surfaces (owner, 2026-12-02: "eBay and TCGplayer should behave exactly like the other store prices … except
            they have an extra best price tag, are always shown on top, and have coloured buttons"): TCGplayer, then eBay (owner, 2027-01-02),
            then Amazon, then every store in price order, in one list with no separate label. This reverses the BUG-02 order
            (stores first, a "Sponsored" block below). "Best price" stays on the cheapest row, whoever it is. */}
        {tcgUsdRow}
        {!pin.tcgplayer && (fallbackTcgplayer ? fallbackRow(fallbackTcgplayer, "TCGplayer") : !tcgUsdRow && tcgSearchRow)}
        {lead.map((l) => renderRow(l))}
        {!pin.ebay && fallbackEbay ? fallbackRow(fallbackEbay, "eBay") : !pin.ebay && ebaySearchRow}
        {amazonRow}
        {checkRow}
        {marketRest.map((l) => renderRow(l))}
        {view && (
          <li className="f1-rest -mx-2 list-none p-0" data-open={f1Open || undefined}>
            <div ref={anchor}>
              <RowTools filter={filter} setFilter={setFilter} view={view} total={storeRows.length} preorder={preorder} range={range} />
            </div>
          </li>
        )}
        {storeRows.map((l, i) => {
          const row = (visible && !visible.has(l) ? foldRow(renderRow(l) as ReactElement<{ className?: string }>) : renderRow(l)) as ReactElement<{ className?: string; "data-open"?: true }>;
          // f1 (lib/fold-test.ts): the lead store (the first you can buy from, the cheapest) always shows; the rest fold in its arm.
          if (i < f1LeadEnd) return row;
          const folded = cloneElement(row, { className: `${row.props.className ?? ""} f1-rest`, "data-open": f1Open || undefined });
          return i === f1LeadEnd && f1Foldable && !f1Open ? [f1MoreRow, folded] : folded;
        })}
      </ul>
    )}
    {view && (
      <div className="f1-rest" data-open={f1Open || undefined}>
        <RowFold view={view} filter={filter} setFilter={setFilter} expanded={expanded} setExpanded={setExpanded} preorder={preorder} anchor={anchor} />
      </div>
    )}

    {listings.length > 0 && (
      <p className="mt-2 border-t border-ink-800 pt-2 text-right text-xs">
        <OutboundLink href={ebayHref} retailer="ebay_sealed_search" country={country} kind="sealed" pageType="sealed" surface="ebay_search" className="font-semibold text-brand-400 hover:underline">
          Search eBay for more listings →
        </OutboundLink>
      </p>
    )}
    {/* Sealed's report surface (the quick view and, since 2026-11-03, the
        product page): the /sealed tiles show a cheapest price without naming
        the store, so this board is where a visitor can see which store's
        number is wrong. Sealed listings carry no id of their own, so the
        report identifies them by groupKey + retailer + market — which is
        what the API looks them up by. */}
    {reportable.length > 0 && (
      <div className="mt-2 text-center">
        <ReportPriceButton
          compact
          subject={{ kind: "sealed", groupKey: group.groupKey, name: group.name }}
          listings={reportable}
        />
      </div>
    )}
    {/* This modal carries affiliate-tagged store + eBay links exactly like
        the singles quick-view, so it needs its own in-popup disclosure. */}
    <AffiliateDisclosure partner="both" />
    {amazonRow && <AffiliateDisclosure partner="amazon" />}
    </>
  );
}
