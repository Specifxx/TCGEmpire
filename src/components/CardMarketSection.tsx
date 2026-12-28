"use client";

import { StoreVote } from "./StoreVote";
import { buyButtonClass } from "@/lib/buy-button-class";
import { cloneElement, useEffect, useMemo, useState, type ReactElement } from "react";
import { useCountry } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";
import { CardmarketPrice } from "./CardmarketPrice";
import { formatMoney, timeAgo } from "@/lib/format";
import { CartAddButton } from "@/components/cart/CartAddButton";
import { PIN_OUTLINE, computeMarket, rowOutline, rowStoreUrl, pinMarketplaces, stockElsewhere, type ComputedRow, type MarketRow } from "@/lib/market-rows";
import { nativeUsdCents, nativeUsdShip } from "@/lib/native-price";
import { AffiliateDisclosure, PaidLinkTag } from "./AffiliateDisclosure";
import { ReportPriceButton } from "./ReportPriceButton";
import { StoreCodeChip } from "./StoreCodeChip";
import { COUNTRIES, COUNTRY_LIST, DEFAULT_COUNTRY } from "@/lib/country";
import { normaliseCondition, CONDITIONS, cardmarketRetailerFor } from "@/lib/constants";
import { tcgReferenceRows, tcgUsdNote } from "@/lib/tcg-reference";
import { FETCH_PINNED, affiliateUrl, isPaidLink } from "@/lib/affiliate";
import { bestTreatment } from "@/lib/best-price";
import { BestPriceTag, BestPriceNote } from "./BestPriceTag";
import { playedDiscounts, playedDiscountText } from "@/lib/played-discount";
import type { FetchRows } from "@/lib/fetchtcg";
import { applyFilter, folds, openRange } from "@/lib/row-filter";
import { RowFold, RowTools, useAnchor, useRowFilter } from "./RowFilter";
import { lastKnownLabel, lastKnownTitle, type LastKnownPrice } from "@/lib/last-known-price";

// The market-dependent half of the card page. The page itself is ISR-cached with
// the AU baseline (no cookie reads server-side — that's what makes the route
// cacheable for Googlebot); these client components re-derive the visitor's market
// from the FULL serialized row set after hydration, so switching country never
// needs a server round-trip. SSR renders the AU default from CountryProvider, so
// crawlers see a complete, populated price table in the HTML.

// Per-market eBay fallback search, precomputed on the server (affiliate tagging is
// server-only). null = market has live eBay rows or the quota gate doesn't apply.
export type EbaySearchMap = Record<string, { url: string; label: string } | null>;

// ONE green for every retailer CTA, except eBay's (2026-09-26, "Pushing eBay
// clicks" in DECISIONS.md). The UX audit that set one colour found that eBay
// blue / TCGplayer navy / brand green by store read as three different kinds of
// button, and a single primary colour is what makes the #1 row's CTA read as
// the thing to click. The owner then asked for eBay's clicks to be pushed: eBay
// is the site's main affiliate partner and most of its revenue, including on
// cards where a store is cheaper. So an eBay row's button now wears eBay blue
// (`.btn-ebay`) — a familiar marketplace colour the eye picks out in the list.
// What changes is the COLOUR only: the row's POSITION never does. The table
// stays sorted by item price, the cheapest row keeps its "Cheapest" chip and
// accent price, and a dearer eBay row sits exactly where its price puts it.
// The green is `.btn-buy`, not the site's primary: the 2026-10-16 rebrand made
// the primary button orange and kept every purchase button as it was.
// Reuses the shared `.btn` base (layout/sizing) from globals.css. Exported so
// QuickView's compact price list uses the exact same treatment.
// 2026-11-01 (owner): "the ebay and amazon links should blend in and look exactly
// the same as the other price rows": every row, eBay's included, wears the one
// green again. The function stays so the card table, the quick view and the
// mobile buy bar keep sharing one rule.
// 2026-11-12 (owner: "make eBay and TCGplayer links stand out so more people click them"): the two paid marketplaces wear the
// site's one orange filled button, other rows keep the green one. Position and ranking never change.
export { buyButtonClass };

export function buyButtonLabel(retailer: string): string {
  if (retailer.startsWith("ebay")) return "Buy on eBay →";
  if (retailer.startsWith("tcgplayer")) return "Buy on TCGplayer →";
  return "View deal →";
}

function Metric({
  label,
  value,
  highlight,
  muted,
  sub,
  title,
  className,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  /** A figure that is NOT a live price (the last known price): the secondary
   *  text colour, never the price accent. Wins over `highlight`. */
  muted?: boolean;
  sub?: string;
  title?: string;
  className?: string;
}) {
  return (
    <div className={`pp-fact min-w-0 ${className ?? ""}`} title={title}>
      <div className="whitespace-nowrap text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      {/* text-base until 2xl (was text-lg, 2026-09-23): 18px JetBrains Mono is
          ~10.8px a character, so "US$3,297.87" (≈116px) cannot fit the ~110px
          content box of a 4-up tile at 1280–~1310. 16px fits at every width,
          and from 1536 the tiles have at least 175px of content. */}
      <div className={`num text-base font-bold 2xl:text-lg ${muted ? "text-slate-400" : highlight ? "text-accent" : "text-white"}`}>{value}</div>
      {sub && <div className="num text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

// Out-of-stock stores, closed by default behind a native <details> disclosure.
// A store's last-listed price (the "$19 ghost anchor under a $20 live price")
// trained visitors to wait for a price that isn't actually available — so the
// list, and every price/name in it, is not rendered into the DOM at all until
// a visitor opens it (not just visually hidden: `open &&` below unmounts the
// content, it isn't CSS display:none over text that's still there to read).
// A real <details>/<summary> rather than a styled button+state pair: native
// keyboard toggling and an `open` attribute for free, no ARIA to hand-roll.
//
// Module-scope, not declared inside CardPriceComparison's render body: a
// component defined inline in a parent's render gets a new identity every
// render, forcing React to unmount/remount it — which would silently reset
// this disclosure's own `open` state back to closed on every re-render of
// the parent (country switch, `mounted` flip, anything).
function OutOfStockDisclosure({
  oosList,
  country,
  displayName,
  fmt,
  mounted,
}: {
  oosList: ComputedRow[];
  country: string;
  displayName: string;
  fmt: (cents: number) => string;
  mounted: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (oosList.length === 0) return null;
  // DISTINCT retailers, not row count — rows are unique per
  // [retailer, condition, isFoil], so one store listing both an NM and a foil
  // copy contributes two rows and would otherwise be announced as "2
  // out-of-stock stores". Same rule (and same reason) as computeMarket's own
  // storeCount for the in-stock side; these two counts sit a few hundred
  // pixels apart on the page and must be counted the same way.
  const storeCount = new Set(oosList.map((p) => p.retailer)).size;
  return (
    <details className="group border-t border-ink-800" onToggle={(e) => setOpen(e.currentTarget.open)}>
      {/* 48px on a coarse pointer only (2026-09-23; it measured 32px on a
          phone). Not a plain min-h-11: the touch floor in globals.css is
          touch-only by design ("a mouse sees no change at all"), so the mouse
          summary stays 32px. */}
      <summary className="flex cursor-pointer list-none items-center justify-between bg-ink-900/40 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 marker:content-none hover:text-slate-300 [@media(pointer:coarse)]:min-h-12">
        <span>
          {storeCount} out-of-stock {storeCount === 1 ? "store" : "stores"}
        </span>
        {/* group-open:, not open: — Tailwind's `open:` variant compiles to
            `&[open]`, which only ever matches the element carrying the
            attribute. [open] lands on the <details>, never on this <span>, so
            `open:rotate-90` here silently never fired and the chevron sat
            still whether the list was open or shut. Every other disclosure on
            the site already does it the working way (group on the <details>,
            group-open: on the marker). */}
        <span aria-hidden className="text-slate-600 transition-transform group-open:rotate-90">▸</span>
      </summary>
      {open && (
        <ul className="divide-y divide-ink-800">
          {oosList.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 opacity-60 sm:flex-nowrap sm:p-4">
              <div className="w-5 shrink-0 text-center text-slate-600 sm:w-6">—</div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-2"><span className="truncate font-semibold text-slate-300">{p.retailerName}</span><StoreVote url={rowStoreUrl(p)} name={p.retailerName} className="shrink-0 text-slate-400" /></div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  {(() => {
                    const grade = normaliseCondition(p.condition);
                    return grade ? (
                      <span className="chip bg-ink-800 text-slate-400" title={`Store listed as "${p.condition}"`}>
                        {CONDITIONS[grade].label}
                      </span>
                    ) : (
                      p.condition && <span className="chip bg-ink-800 text-slate-400">{p.condition}</span>
                    );
                  })()}
                  <span className="text-slate-500">● Out of stock</span>
                  {mounted && <span>last seen {timeAgo(p.lastSeen)}</span>}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="num text-lg font-bold text-slate-400 line-through">{fmt(p.priceCents)}</div>
              </div>
              {/* Plain text link, not a button — an out-of-stock row isn't a
                  primary CTA (see the WS1 CTA-hierarchy note above); this is
                  the site's only non-btn OutboundLink usage, deliberately. */}
              <OutboundLink
                href={p.buyHref}
                retailer={p.retailer}
                country={country}
                cardName={displayName}
                price={p.priceCents / 100}
                pageType="card_detail"
                inStock={false}
                variant={p.isFoil ? "foil" : "nonfoil"}
                condition={p.condition}
                surface="out_of_stock"
                className="order-last w-full basis-full text-center text-xs font-semibold text-slate-400 underline decoration-dotted underline-offset-2 hover:text-slate-200 sm:order-none sm:w-auto sm:basis-auto"
              >
                Check →
              </OutboundLink>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

// Headline metrics under the card title: cheapest price, store count, and the
// card's play stats. One cheapest figure, not a standard/foil pair — see the
// note on the first Metric below.
export function CardPriceMetrics({
  rows,
  energyCost,
  might,
  power,
  lastKnown = null,
}: {
  rows: MarketRow[];
  energyCost: number | null;
  might: number | null;
  power: number | null;
  /** The newest recorded price from the card's history, in DEFAULT_COUNTRY's
   *  currency, already gated by the server (lib/last-known-price.ts
   *  cardHeadlineLastKnown). Shown only where the tile would read "—". */
  lastKnown?: LastKnownPrice | null;
}) {
  // PINNED TO DEFAULT_COUNTRY — never useCountry()'s live, visitor-following
  // country. This is the headline stat block directly under the H1: the one
  // figure a crawler, an AI answer engine, or a visitor skimming the top of
  // the page treats as "the price of this card." The page's <title>, meta
  // description and Product JSON-LD (see card/[id]/page.tsx's `baseline`) are
  // ALL computed server-side from this same DEFAULT_COUNTRY baseline — this
  // block used to instead read useCountry() and silently relabel itself
  // "Cheapest price · Australia" in A$ for any visitor with a stored non-US
  // preference, so a cookie-less crawl and a live AU session disagreed about
  // the one number both were supposed to answer identically, with nothing on
  // the URL, title or canonical to explain why.
  //
  // Per-market pricing still belongs on this page — it's the whole point of
  // the site — it just belongs in a CLEARLY LABELED comparison instead of
  // silently overwriting the headline: CardMarketsTable's "price by market"
  // table names every row's own market explicitly, and the price-comparison
  // list right below this block does too (see its own "· place" heading) —
  // both are genuinely comparative displays, not a single claim of record.
  // This tile is the claim of record, so it stays fixed to what the record says.
  const place = COUNTRIES[DEFAULT_COUNTRY].place;
  const fmt = (cents: number) => formatMoney(cents, COUNTRIES[DEFAULT_COUNTRY].currency);
  const m = useMemo(() => computeMarket(rows, DEFAULT_COUNTRY), [rows]);

  // Stocked somewhere else but not here: the single most useful thing to say to
  // a visitor staring at "0 stores", and computable for free — `rows` already
  // carries every market's listings.
  const elsewhere = useMemo(
    () => (m.storeCount > 0 ? null : stockElsewhere(rows, DEFAULT_COUNTRY, COUNTRY_LIST)),
    [rows, m.storeCount],
  );

  // LAST KNOWN PRICE (2026-10-18): only where this tile would otherwise read
  // "—" (no live price and no "last seen" listing), and the server only sends
  // one while no market has the card in stock. Muted, never the accent, and the
  // words under it say what it is: a recorded price, not one to pay today.
  const known = m.lowest == null && m.lastSeen == null ? lastKnown : null;

  // The column count follows the card page's DETAILS column, not the viewport
  // (2026-09-23; was grid-cols-3 → sm:grid-cols-4, which clipped the price by
  // 53px at 320 and 69px at 1024). The price gets its own full row where that
  // column is narrow: phones, 640–767px, and 1024–1279px, where the 17rem rail
  // plus the 160px art column leave the details column about 520px, so the
  // strip is ≈478px. It sits in a single 4-up row at md (the single-column
  // page, strip ≈678px) and from xl (details column ≥616px). The value is 16px
  // until 2xl — see Metric.
  return (
    // A WRAPPING ROW OF TILES AS WIDE AS THEIR OWN LABEL (2026-11-14). It was a 3- or 4-column grid of equal tiles, and
    // a label that names the market ("In stock at · the United States") is wider than a third of a phone or a quarter of
    // the desktop column: it broke over three lines on a phone and two on a desktop, beside empty space. Each tile now
    // takes the width its one-line label needs and the row wraps; the price tile still leads.
    <div className="pp-facts mt-4 flex flex-wrap gap-y-3">
      {/* ONE cheapest-price figure, pinned to DEFAULT_COUNTRY (see the note
          above `place`) — this used to split into "Standard from" + a
          separate "✦ Foil from" tile whenever the card had any foil listing,
          which became an outright contradiction once the table below stopped
          splitting by finish: on a card whose cheapest copy IS the foil, the
          header read "Standard from US$12.00" directly above a table whose #1
          row was badged "Cheapest" at US$5.00. The foil premium is still
          spelled out — in the generated About prose, which has room to
          explain it, and on each foil row's own ✦ chip.
          No `sub` reference conversion here (unlike the price table's own
          rows): that only ever applies to a live UK-market-shown-as-EUR
          session, and this tile never shows a market other than the fixed
          US baseline. */}
      {/* A SOLD-OUT CARD SHOWS ITS LAST PRICE, not an em dash. The listing is
          still there and still priced; filtering out-of-stock rows out of the
          summary and rendering nothing threw away the only figure the page had.
          It matters more now that card pages are always indexable (see
          lib/card-price-state.ts) — a blank is what a crawler arrives to.
          Labelled "last seen" because it is not a price anyone can pay today and
          must never be mistaken for one.

          NO timeAgo() IN THIS TILE. The component has no `mounted` guard — the
          one further down belongs to CardPriceComparison — and the page is ISR
          with revalidate=86400, so a relative time baked into HTML up to a day
          old and recomputed at hydration is a mismatch waiting to happen. The
          exact date is already on the out-of-stock row lower down, which IS
          guarded. */}
      {known ? (
        <Metric
          label={`No live price · ${place}`}
          value={fmt(known.cents)}
          sub={lastKnownLabel(known.day)}
          title={lastKnownTitle(known.day)}
          muted
          className="max-sm:w-full"
        />
      ) : (
        <Metric
          label={m.lowest == null && m.lastSeen ? `Last seen · ${place}` : `Cheapest price · ${place}`}
          value={m.lowest != null ? fmt(m.lowest) : m.lastSeen ? fmt(m.lastSeen.priceCents) : "—"}
          sub={m.lowest == null && m.lastSeen ? "out of stock" : undefined}
          highlight
          className="max-sm:w-full"
        />
      )}
      <Metric
        label={`In stock at · ${place}`}
        value={`${m.storeCount} ${m.storeCount === 1 ? "store" : "stores"}`}
        sub={
          elsewhere
            ? `${elsewhere.stores} ${elsewhere.stores === 1 ? "store" : "stores"} in ${elsewhere.markets === 1 ? elsewhere.first : "other markets"}`
            : undefined
        }
      />
      {/* No longer gated on "does this card have a foil" — that condition only
          existed to free up a grid slot for the removed ✦ Foil tile, which
          meant a card's own Might/Power silently vanished from the strip the
          day a store listed a foil of it. */}
      {energyCost != null && <Metric label="Energy" value={String(energyCost)} />}
      {might != null && <Metric label="Might" value={String(might)} />}
      {might == null && power != null && <Metric label="Power" value={String(power)} />}
    </div>
  );
}

// The price-comparison table + out-of-stock list + eBay fallback + the two
// contextual affiliate banners — everything that varies with the visitor's market.
export function CardPriceComparison({
  rows,
  cardId,
  displayName,
  ebaySearch,
  preRelease = false,
  emptyState,
  image = null,
  fetchRows = null,
}: {
  rows: MarketRow[];
  /** The card's picture, for the cart list's line (components/cart). */
  image?: string | null;
  cardId: string;
  /** Replaces the "No prices found yet" panel when this market has no listing
   *  at all — a Radiance card page passes its release-alert signup (2026-09-26). */
  emptyState?: React.ReactNode;
  displayName: string;
  ebaySearch: EbaySearchMap;
  /** The card's set has not released (isPreorderSetCode): the eBay fallback
   *  says nothing ships before release instead of implying copies are out
   *  there now. Computed by the ISR page, which re-renders daily. */
  preRelease?: boolean;
  /** Fetch TCG's own price of this printing in Australia (lib/fetchtcg.ts), a paid row (Ad tag) closing the pinned block since 2026-12-14:
   *  AU only, never a store, never ranked, never the cheapest. */
  fetchRows?: FetchRows | null;
}) {
  const { country, fmt, secondaryFmt } = useCountry();
  const m = useMemo(() => computeMarket(rows, country), [rows, country]);
  const { prices, outOfStock } = m;
  // One entry per STORE, from this market's rows — in-stock and out-of-stock
  // alike. Deduped because a store can appear on several rows (condition and
  // foil are part of RetailerPrice's key), and the report picker asks "which
  // store", not "which row": a visitor can see a wrong price, not a row id.
  const reportable = useMemo(() => {
    const byRetailer = new Map<string, { listingId: string; retailer: string; retailerName: string }>();
    for (const r of [...prices, ...outOfStock]) {
      if (!byRetailer.has(r.retailer)) {
        byRetailer.set(r.retailer, { listingId: r.id, retailer: r.retailer, retailerName: r.retailerName });
      }
    }
    return [...byRetailer.values()];
  }, [prices, outOfStock]);
  const ebay = m.hasEbay ? null : ebaySearch[country] ?? null;
  // Last-known eBay price (owner, 2026-12-02): with no eBay listing in stock
  // in this market, the cheapest out-of-stock eBay row is still a real price a
  // real seller published, with the date we last saw it. It stands in the
  // marketplace block with its last-checked time instead of the empty search
  // row. Never the best price: it is not in `prices`, so no cheapest mark.
  const lastEbay = m.hasEbay ? null : outOfStock.find((p) => p.retailer.startsWith("ebay")) ?? null;
  // TCGplayer's tagged search for this card: the pinned TCGplayer row when the market has no TCGplayer row or reference (2026-11-19).
  const tcgSearchHref = affiliateUrl(`https://www.tcgplayer.com/search/riftbound-league-of-legends-trading-card-game/product?q=${encodeURIComponent(displayName)}`, "tcgplayer", "/card");
  const pin = useMemo(() => pinMarketplaces(prices), [prices]);
  const rest = pin.rest;
  // Long price lists (owner, 2026-12-09; lib/row-filter.ts): from FOLD_FROM in-stock store rows, the pinned eBay and TCGplayer rows
  // stay as they are, then a tools bar (find a store, free shipping), the cheapest TOP_STORES rows and "Show all N". Every row stays
  // in the server HTML; the folded ones carry `hidden`, so the page's content and Product markup are unchanged.
  const { filter, setFilter, expanded, setExpanded } = useRowFilter();
  const anchor = useAnchor();
  const view = folds(rest.length)
    ? applyFilter(rest.map((p) => ({ p, name: p.retailerName, host: p.retailer, open: true, ship: p.ship != null ? { max: p.ship } : null, cents: p.priceCents, price: fmt(p.priceCents) })), filter, expanded)
    : null;
  const visible = view ? new Set(view.shown.map((r) => r.p)) : null;
  // A folded row is drawn but not shown: the `hidden` utility (display: none) wins over the row's `flex`, and the row stays in the HTML.
  const fold = (el: ReactElement<{ className?: string }>) => cloneElement(el, { className: `${el.props.className ?? ""} hidden` });
  const range = view ? openRange(rest.map((p) => ({ open: true, cents: p.priceCents, price: fmt(p.priceCents) }))) : null;
  // "LP · 22% under the cheapest NM here" on each played in-stock row that has
  // an NM copy of the same finish in this market (lib/played-discount.ts). What
  // was worth keeping from the retired Condition Impact Calculator, from this
  // card's own listings: the rows already in `prices`, so no new query.
  const played = useMemo(() => playedDiscounts(prices), [prices]);
  // ONE combined, price-ranked list — foil and non-foil listings are NOT split
  // into separate views. A [Standard][Foil][Graded] toggle briefly lived here
  // on a like-for-like-comparison argument; it was removed because the cost
  // outweighed it on every card. This table's job is "here is the cheapest
  // way to get this card, ranked" — splitting it hid the genuinely cheapest
  // listing behind a tab on any card with mixed printings, made two stores'
  // prices impossible to compare side by side, and imposed tab chrome on
  // every card page to serve a distinction the per-row "✦ Foil" chip
  // already makes inline, without hiding anything. Graded (slabbed) copies
  // stay where they've always been: the separate eBay panel below, which is
  // the right home for a listing type no tracked store carries.
  // TCGplayer publishes ONE USD market price; its US row is serialized onto every
  // card page (market-neutral — no country filter server-side). Convert it to the
  // visitor's currency and surface it as a reference — but ONLY in markets where
  // TCGplayer isn't already in the buyable table (US shows the native USD row, UK the
  // GBP `tcgplayer_uk` row), so it's purely additive for AU and never duplicates an
  // existing row. It's a reference figure regardless: it never feeds `prices`/
  // `storeCount`/the cheapest metrics (those come only from computeMarket).
  const tcg = useMemo(() => {
    // The suppression rule and the row choice now live in lib/tcg-reference.ts,
    // because the QuickView popup needs the identical decision and a second copy
    // of this predicate is how it broke the first time: it was a hand-listed
    // "tcgplayer | tcgplayer_uk | tcgplayer_sg", which hid the block from UK and
    // SG visitors even though their converted row is never rendered. Read that
    // file's header before changing the behaviour here.
    const ref = tcgReferenceRows(rows, country);
    if (!ref) return null;
    const src = ref.std ?? ref.foil;
    if (!src) return null;
    return {
      usdCents: ref.std?.priceCents ?? null,
      usdCentsFoil: ref.foil?.priceCents ?? null,
      // MarketRow arrives with its outbound link already affiliate-wrapped;
      // the QuickView wraps a raw url itself. That difference is why the shared
      // helper returns rows rather than a finished block.
      href: src.buyHref,
      productUrl: rowStoreUrl(src),
      note: tcgUsdNote(src, country),
    };
  }, [rows, country]);
  // Cardmarket reference price — same shape as the TCGplayer block above, but
  // UK/EU only, and no currency conversion (the UK row is already GBP-converted
  // and the EU row is already native EUR at write time — see lib/cardmarket.ts).
  // Cardmarket is ALWAYS a fallback retailer (never natively shown in the table
  // above), unlike TCGplayer, so there's no "already shown natively" suppression
  // to check here.
  const cardmarket = useMemo(() => {
    const retailer = cardmarketRetailerFor(country);
    if (!retailer) return null;
    const row = rows.find((r) => r.retailer === retailer && r.country === country);
    if (!row) return null;
    return { priceCents: row.priceCents, href: row.buyHref, isEu: country === "EU" };
  }, [rows, country]);
  // Fetch TCG pays us now (owner, 2026-12-14: "because we can now make money from fetch we should move it higher"; referral
  // code BCOMPARE, lib/affiliate.ts fetchAffiliateUrl): in Australia its rows close the pinned paid block (under eBay and
  // TCGplayer), with the small Ad tag, outside the price order and never the cheapest badge; "+N% vs cheapest" when dearer.
  const renderFetchRow = (r: NonNullable<typeof fetchRows>["rows"][number]) => {
    const href = affiliateUrl(r.url, "fetchtcg", "/card");
    const cheapestCents = prices[0]?.priceCents ?? 0;
    return (
                <li key={`fetchtcg-${r.finish}`} className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:flex-nowrap sm:p-4`}>
                  <div className="w-5 shrink-0 sm:w-6" />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 truncate font-semibold text-white">Fetch TCG</span>
                      <span className="chip shrink-0 bg-ink-800 text-[10px] text-slate-400">Ad</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      {r.finish === "Foil" && <span className="chip bg-gold/15 font-semibold text-gold">✦ Foil</span>}
                      <span className="chip bg-ink-800 text-slate-300">{normaliseCondition(r.condition) ? CONDITIONS[normaliseCondition(r.condition)!].label : r.condition}</span>
                      <span className="text-up">● In stock</span>
                      <span>postage at checkout</span>
                      <span>price on {new Date(fetchRows!.at).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Sydney" })}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="num text-lg font-bold text-white">{fmt(r.priceCents)}</div>
                    {cheapestCents > 0 && r.priceCents > cheapestCents && (
                      <div className="num text-[11px] text-slate-500">+{Math.max(1, Math.round(((r.priceCents - cheapestCents) / cheapestCents) * 100))}% vs cheapest</div>
                    )}
                  </div>
                  <div className="order-last flex w-full basis-full items-stretch gap-2 sm:order-none sm:w-auto sm:basis-auto">
                  <CartAddButton
                    href={href}
                    productUrl={r.url}
                    storeName="Fetch TCG"
                    title={displayName}
                    detail={[r.condition, r.finish === "Foil" ? "Foil" : null].filter(Boolean).join(" · ") || null}
                    priceCents={r.priceCents}
                    currency="AUD"
                    image={image}
                    className="text-slate-300"
                  />
                  <OutboundLink
                    href={href}
                    retailer="fetchtcg"
                    country={country}
                    cardId={cardId}
                    cardName={displayName}
                    price={r.priceCents / 100}
                    pageType="card_detail"
                    inStock
                    variant={r.finish === "Foil" ? "foil" : "nonfoil"}
                    condition={r.condition}
                    surface={FETCH_PINNED ? "table_pinned" : "table"}
                    className="btn-buy flex-1 justify-center sm:flex-none xl:min-w-[11.25rem]"
                  >
                    View on Fetch TCG →
                  </OutboundLink>
                  </div>
                </li>
    );
  };
  const fetchItems = country === "AU" && fetchRows ? fetchRows.rows.map((r) => ({ price: r.priceCents, node: renderFetchRow(r) })) : [];

  // eBay and TCGplayer lead the list (owner, 2026-10-27; see pinMarketplaces in
  // lib/market-rows.ts). Every row keeps its PRICE rank in the number column,
  // the "Cheapest" chip stays on the real cheapest, and a pinned row that costs
  // more says by how much.
  const renderRow = (p: ComputedRow, pinned: boolean) => {
    const i = prices.indexOf(p);
    // TCGplayer charges US$ in every market: its converted row reads in US$ (owner, 2026-12-25), with the figure it is ranked by under it.
    const usd = nativeUsdCents(p, rows);
    const usdShip = usd == null ? null : nativeUsdShip(p, p.ship);
    // Owner, 2026-11-18: the cheapest mark is loud only on a paid row; a plain store gets a small neutral tag and a note.
    const best = bestTreatment(i === 0 && prices.length > 1, { ebay: p.retailer.startsWith("ebay"), source: p.retailer, paid: isPaidLink(p.buyHref) });
    return (
              <li
                key={p.id}
                className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-3 hover:bg-ink-900/50 sm:flex-nowrap sm:p-4 ${rowOutline({ cheapest: best === "loud", ebay: pinned && p.retailer.startsWith("ebay") })}`}
              >
                <div className="w-5 shrink-0 text-center text-sm font-bold text-slate-500 sm:w-6">{i + 1}</div>
                <div className="min-w-0 flex-1">
                  <div className={pinned ? "flex min-w-0 items-center gap-2" : "flex min-w-0 flex-wrap items-center gap-x-2"}>
                    {/* A store's name is never cut short (2026-11-14): on a phone "Stomping Grounds TCG" read
                        "Stomping Ground…" beside room to wrap. The pinned marketplace rows keep their markup. */}
                    <span className={pinned ? "min-w-0 truncate font-semibold text-white" : "min-w-0 max-w-full font-semibold text-white [overflow-wrap:anywhere]"}>{p.retailerName}</span>
                    <StoreVote url={rowStoreUrl(p)} name={p.retailerName} className="shrink-0 text-slate-400" />
                    {/* The cheapest row is the one visitors should click — a small
                        badge draws the eye there, the same way a highlighted price
                        naturally pulls clicks. */}
                    {best === "loud" && (
                      <span className="chip shrink-0 bg-buy/20 text-[10px] font-bold uppercase tracking-wide text-brand-300">
                        Cheapest
                      </span>
                    )}
                    {best === "plain" && <BestPriceTag className="shrink-0" />}
                  </div>
                  {best === "plain" && <BestPriceNote has={{ ebay: Boolean(pin.ebay || ebay), tcgplayer: Boolean(pin.tcgplayer || tcg) }} className="mt-0.5" />}
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    {/* Foil is a per-row BADGE, never a filter: a foil listing
                        ranks in this one combined list on its price like any
                        other, and says what it is right here. */}
                    {p.isFoil && <span className="chip bg-gold/15 font-semibold text-gold">✦ Foil</span>}
                    {/* Native grade (the store's own wording — a Shopify variant
                        title, TCGplayer's blanket "NM", eBay's raw-card scale) PLUS
                        our normalised grade, side by side, rather than showing only
                        one. Four marketplaces use four incompatible scales with no
                        official cross-marketplace mapping, so silently picking one
                        interpretation and calling it "the condition" compares
                        apples to oranges; showing both lets a buyer see exactly
                        what was translated from what (mapping published at
                        /methodology). */}
                    {(() => {
                      const grade = normaliseCondition(p.condition);
                      return grade ? (
                        <span className="chip bg-ink-800 text-slate-300" title={`Store listed as "${p.condition}"`}>
                          {CONDITIONS[grade].label}
                        </span>
                      ) : (
                        p.condition && <span className="chip bg-ink-800 text-slate-300">{p.condition}</span>
                      );
                    })()}
                    {(() => {
                      const d = played.get(p.id);
                      return d ? (
                        <span
                          className={d.pctUnder > 0 ? "text-slate-300" : "text-gold"}
                          title={`Compared with the cheapest in-stock Near Mint${p.isFoil ? " foil" : ""} copy in this list (${fmt(d.cheapestNmCents)}).`}
                        >
                          {playedDiscountText(d)}
                        </span>
                      ) : null;
                    })()}
                    <span className="text-up">● In stock</span>
                    <span>
                      {p.ship == null ? "postage at checkout" : p.ship === 0 ? "free postage" : `+ ${usdShip ? formatMoney(usdShip, "USD") : fmt(p.ship)} postage`}
                    </span>
                    {p.ship == null && p.policyUrl && (
                      <a
                        href={p.policyUrl}
                        target="_blank"
                        rel="sponsored nofollow noopener noreferrer"
                        className="text-slate-400 underline decoration-dotted underline-offset-2 hover:text-slate-200"
                      >
                        shipping policy ↗
                      </a>
                    )}
                    {/* Per-row freshness — was only shown once for the whole panel
                        (see the header note above), using the CHEAPEST row's
                        timestamp for every row regardless of how stale that
                        specific listing actually was. */}
                    {mounted && <span>updated {timeAgo(p.lastSeen)}</span>}
                    {isPaidLink(p.buyHref) && <PaidLinkTag />}
                    <StoreCodeChip href={p.buyHref} />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`num text-lg font-bold ${best === "loud" ? "text-accent" : "text-white"}`}>
                    {usd != null ? formatMoney(usd, "USD") : fmt(p.priceCents)}
                  </div>
                  {usd != null && <div className="num text-[11px] text-slate-500">≈ {fmt(p.priceCents)}</div>}
                  {pinned && i > 0 && prices[0].priceCents > 0 && (
                    <div className="num text-[11px] text-slate-500">
                      {/* Under 1% the rounded figure read "+0%" on a dearer row (2026-12-11), so a small gap shows the money. */}
                      {Math.round(((p.priceCents - prices[0].priceCents) / prices[0].priceCents) * 100) >= 1
                        ? `+${Math.round(((p.priceCents - prices[0].priceCents) / prices[0].priceCents) * 100)}% vs cheapest`
                        : p.priceCents > prices[0].priceCents
                          ? `+${fmt(p.priceCents - prices[0].priceCents)} vs cheapest`
                          : "same as cheapest"}
                    </div>
                  )}
                  {usd == null && secondaryFmt(p.priceCents) && (
                    <div className="num text-[11px] text-slate-500">≈ {secondaryFmt(p.priceCents)}</div>
                  )}
                  {p.ship != null && (
                    <div className="num text-[11px] text-slate-400">≈ {usd != null && usdShip != null ? formatMoney(usd + usdShip, "USD") : fmt(p.delivered)} delivered</div>
                  )}
                </div>
                {/* Full-width below the row on phones; inline button on sm+.
                    xl:min-w-[11.25rem] (2026-09-23): the buttons were as wide as
                    their labels, so the row prices ended at x=1252/1269/1210 at
                    1440 — a 59px ragged edge where a column should be. 180px
                    clears the widest label ("Buy on TCGplayer →", 177px). A
                    min-width, not a fixed width, so a wider fallback font grows
                    the button instead of wrapping its label. */}
                {/* The cart list (components/cart, owner 2026-11-06): add this row,
                    then check out store by store from /cart. Beside the buy button,
                    on its line on phones. */}
                <div className="order-last flex w-full basis-full items-stretch gap-2 sm:order-none sm:w-auto sm:basis-auto">
                <CartAddButton
                  href={p.buyHref}
                  productUrl={rowStoreUrl(p)}
                  storeName={p.retailerName}
                  title={displayName}
                  detail={[p.condition, p.isFoil ? "Foil" : null].filter(Boolean).join(" · ") || null}
                  priceCents={usd ?? p.priceCents}
                  currency={usd != null ? "USD" : m.currency}
                  image={image}
                  className="text-slate-300"
                />
                <OutboundLink
                  href={p.buyHref}
                  retailer={p.retailer}
                  country={country}
                  cardName={displayName}
                  price={p.priceCents / 100}
                  positionInList={i + 1}
                  cheapestPrice={prices[0].priceCents / 100}
                  pageType="card_detail"
                  inStock
                  variant={p.isFoil ? "foil" : "nonfoil"}
                  condition={p.condition}
                  surface={pinned ? "table_pinned" : "table"}
                  className={`${buyButtonClass(p.retailer)} flex-1 justify-center sm:flex-none xl:min-w-[11.25rem]`}
                >
                  {buyButtonLabel(p.retailer)}
                </OutboundLink>
                </div>
              </li>
    );
  };
  // Wall-clock-relative text ("updated 47m ago") is frozen in the ISR-cached HTML
  // and almost never matches the string recomputed at hydration — render it
  // client-only so it can't throw a hydration mismatch on every page view.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // A stale/out-of-stock eBay row, kept visible with its last price and
  // last-checked time (owner, 2026-12-02). The price is the last one we
  // recorded, never a price you can pay today: no Cheapest mark, and no strike
  // — the row is still the listing, still linked, just last checked a while ago.
  const renderLastKnownRow = (p: ComputedRow) => (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:flex-nowrap sm:p-4 ${PIN_OUTLINE.ebay}`}>
      <div className="w-5 shrink-0 sm:w-6" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-semibold text-white">{p.retailerName}</span>
          <StoreVote url={rowStoreUrl(p)} name={p.retailerName} className="shrink-0 text-slate-400" />
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          Last known price{mounted ? ` · checked ${timeAgo(p.lastSeen)}` : ""}. Search eBay&apos;s current listings. <PaidLinkTag />
        </p>
      </div>
      <div className="shrink-0 text-right">
        <div className="num text-lg font-bold text-white">{fmt(p.priceCents)}</div>
      </div>
      <div className="order-last flex w-full basis-full items-stretch gap-2 sm:order-none sm:w-auto sm:basis-auto">
        <CartAddButton
          href={p.buyHref}
          productUrl={rowStoreUrl(p)}
          storeName={p.retailerName}
          title={displayName}
          detail="Last known listing"
          priceCents={p.priceCents}
          currency={m.currency}
          image={image}
          className="text-slate-300"
        />
        <OutboundLink
          href={p.buyHref}
          retailer={p.retailer}
          country={country}
          cardId={cardId}
          cardName={displayName}
          pageType="card_detail"
          surface="ebay_last_known"
          className="btn-primary flex-1 justify-center sm:flex-none xl:min-w-[11.25rem]"
        >
          View on eBay →
        </OutboundLink>
      </div>
    </li>
  );

  return (
    <>
      <div id="price-comparison" className="card-surface mt-4 scroll-mt-header overflow-hidden sm:mt-6">
        {/* flex-wrap + a nowrap stamp (2026-09-23): the stamp used to squeeze
            beside the H2 as three lines 76px wide at 320 and forced the H2
            onto two lines at 390. Now the stamp drops to its own single line
            when both don't fit. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-ink-700 p-3 sm:p-4">
          {/* Named by market, unlike before: this list follows the VISITOR's
              own market (useCountry()) rather than the page's fixed baseline
              — deliberately, since showing a shopper their own real, buyable
              local stores is the entire point of the table (see the file
              header). That is a different thing from CardPriceMetrics'
              headline tile above, which is pinned to one fixed market because
              it stands in for the page's own metadata claim — but naming
              this list's market too means the two can never read as silently
              contradicting each other just because neither says which
              market it's showing. */}
          <h2 className="font-bold text-white">
            Price comparison <span className="text-slate-500">({prices.length})</span>{" "}
            <span className="text-sm font-normal text-slate-500">· {COUNTRIES[country].place}</span>
          </h2>
          {/* Oldest row in the table, not the cheapest row's timestamp — a single
              "updated Xh ago" over the whole panel used the freshest row's stamp to
              describe every row, including ones seen far longer ago. Each row now
              also carries its own timestamp below (see the per-row meta line), so
              this header line is the panel's worst case, not its best. */}
          {mounted && prices.length > 0 && (
            <span className="whitespace-nowrap text-xs text-slate-500">
              prices checked {timeAgo(prices.reduce((nw, p) => (p.lastSeen > nw ? p.lastSeen : nw), prices[0].lastSeen))} · oldest listing{" "}
              {timeAgo(prices.reduce((old, p) => (p.lastSeen < old ? p.lastSeen : old), prices[0].lastSeen))}
            </span>
          )}
        </div>


        {/* MARKETPLACES FIRST (owner, 2026-12-02: "eBay and TCGplayer should behave exactly like the other store prices … except they have an
            extra best price tag, are always shown on top, and have coloured buttons"). This reverses the 2026-11-24 "marketplaces in a labelled
            block below the stores" (UX review P1 10): the rows are the first rows of the one table, with no separate label, in the store rows'
            layout. Each row keeps its price rank number, so a marketplace that is the cheapest still says 1 and wears the Cheapest mark.
            eBay and TCGplayer (owner, 2026-10-27), the cheaper of the two on top (tcgFirst): the cheapest listing of each when this market
            has one, else eBay's search and, outside the US, TCGplayer's US market price as a labelled reference. Stores follow, ranked by price. */}
        {/* Always drawn (2026-11-19, "a row that is always there beats a perfect row that is often missing"): with no TCGplayer row
            or reference for this market, a tagged TCGplayer search (tcgSearchHref) stands in, as eBay's search does for eBay. */}
        {(pin.ebay || ebay || pin.tcgplayer || tcg || tcgSearchHref) && (
          <ul className="divide-y divide-ink-800" aria-label="Marketplaces, paid links" data-marketplaces>
            {pin.tcgFirst && pin.tcgplayer && renderRow(pin.tcgplayer, true)}
            {pin.ebay
              ? renderRow(pin.ebay, true)
              : lastEbay
                ? renderLastKnownRow(lastEbay)
                : ebay && (
                  <li className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:flex-nowrap sm:p-4 ${PIN_OUTLINE.ebay}`}>
                    <div className="w-5 shrink-0 sm:w-6" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0 truncate font-semibold text-white">{ebay.label}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {preRelease
                          ? "Not released yet: eBay sellers set their own dispatch dates, so check each listing."
                          : "No eBay price on file for this card. Search eBay's current listings."}{" "}
                        <PaidLinkTag />
                      </p>
                    </div>
                    {/* Every price row has an Add to cart (owner, 2026-11-17), a search row too: the line opens this tagged search and says "See today's price". */}
                    <div className="order-last flex w-full basis-full items-stretch gap-2 sm:order-none sm:w-auto sm:basis-auto">
                    <CartAddButton
                      href={ebay.url}
                      productUrl={ebay.url}
                      storeName={ebay.label}
                      title={displayName}
                      detail="Search results"
                      priceCents={0}
                      currency={COUNTRIES[country].currency}
                      image={image}
                      className="text-slate-300"
                    />
                    <OutboundLink
                      href={ebay.url}
                      retailer="ebay_no_listing"
                      country={country}
                      cardId={cardId}
                      cardName={displayName}
                      pageType="card_detail"
                      surface="ebay_fallback"
                      className="btn-primary flex-1 justify-center sm:flex-none xl:min-w-[11.25rem]"
                    >
                      Search {ebay.label} →
                    </OutboundLink>
                    </div>
                  </li>
                )}
            {pin.tcgFirst
              ? null
              : pin.tcgplayer
              ? renderRow(pin.tcgplayer, true)
              : !tcg?.href ? (
                  <li className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:flex-nowrap sm:p-4">
                    <div className="w-5 shrink-0 sm:w-6" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0 truncate font-semibold text-white">TCGplayer</span>
                        <StoreVote url="https://www.tcgplayer.com" name="TCGplayer" className="shrink-0 text-slate-400" />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        No TCGplayer price on file for this card. Search TCGplayer&apos;s listings. <PaidLinkTag />
                      </p>
                    </div>
                    <div className="order-last flex w-full basis-full items-stretch gap-2 sm:order-none sm:w-auto sm:basis-auto">
                    <CartAddButton
                      href={tcgSearchHref}
                      productUrl={tcgSearchHref}
                      storeName="TCGplayer"
                      title={displayName}
                      detail="Search results"
                      priceCents={0}
                      currency={COUNTRIES[country].currency}
                      image={image}
                      className="text-slate-300"
                    />
                    <OutboundLink
                      href={tcgSearchHref}
                      retailer="tcgplayer"
                      country={country}
                      cardId={cardId}
                      cardName={displayName}
                      pageType="card_detail"
                      surface="tcg_fallback"
                      className="btn-buy flex-1 justify-center sm:flex-none xl:min-w-[11.25rem]"
                    >
                      Search TCGplayer →
                    </OutboundLink>
                    </div>
                  </li>
                ) : (
                  <li className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:flex-nowrap sm:p-4">
                    <div className="w-5 shrink-0 sm:w-6" />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0 truncate font-semibold text-white">TCGplayer</span>
                        <StoreVote url="https://www.tcgplayer.com" name="TCGplayer" className="shrink-0 text-slate-400" />
                      </div>
                      {/* Display only: TCGplayer's own US$ price, never ranked or the best price (constants.ts, THE RULE, 2026-12-28). */}
                      <p className="mt-0.5 text-xs text-slate-500">
                        {tcg.note}{" "}
                        {isPaidLink(tcg.href) && <PaidLinkTag />}
                      </p>
                    </div>
                    {(tcg.usdCents ?? tcg.usdCentsFoil) != null && (
                      <div className="shrink-0 text-right">
                        <div className="num text-lg font-bold text-white">
                          {formatMoney((tcg.usdCents ?? tcg.usdCentsFoil)!, "USD")}
                        </div>
                      </div>
                    )}
                    {tcg.href && (
                      <div className="order-last flex w-full basis-full items-stretch gap-2 sm:order-none sm:w-auto sm:basis-auto">
                      <CartAddButton
                        href={tcg.href}
                        productUrl={tcg.productUrl}
                        storeName="TCGplayer"
                        title={displayName}
                        detail={(tcg.usdCents ?? tcg.usdCentsFoil) == null ? "Search results" : tcg.usdCents == null ? "Foil" : null}
                        priceCents={tcg.usdCents ?? tcg.usdCentsFoil ?? 0}
                        currency="USD"
                        image={image}
                        className="text-slate-300"
                      />
                      <OutboundLink
                        href={tcg.href}
                        retailer="tcgplayer"
                        country={country}
                        cardId={cardId}
                        cardName={displayName}
                        pageType="card_detail"
                        surface="table_pinned"
                        className="btn-buy flex-1 justify-center sm:flex-none xl:min-w-[11.25rem]"
                      >
                        Buy on TCGplayer →
                      </OutboundLink>
                      </div>
                    )}
                  </li>
                )}
            {FETCH_PINNED && fetchItems.map((x) => x.node)}
          </ul>
        )}
        {(FETCH_PINNED ? !(pin.ebay || ebay || pin.tcgplayer || tcg || tcgSearchHref) : prices.length === 0) && fetchItems.length > 0 && (
          <ul className="divide-y divide-ink-800" data-fetch-pinned>{fetchItems.map((x) => x.node)}</ul>
        )}

        {prices.length === 0 && fetchItems.length > 0 ? null : prices.length === 0 && outOfStock.length === 0 && emptyState ? (
          <div className="p-3 sm:p-4">{emptyState}</div>
        ) : prices.length === 0 && outOfStock.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            <p className="font-semibold text-white">No prices found yet</p>
            <p className="mt-1">
              We haven&apos;t matched this card to a store listing in this market. Check back soon —
              our price feeds refresh regularly.
            </p>
          </div>
        ) : prices.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">
            <p className="font-semibold text-white">Currently sold out everywhere</p>
            {/* Distinct retailers, matching the disclosure's own count (see the
                note in OutOfStockDisclosure). And "expand … below" rather than
                the old "see them below": the list underneath is a
                closed-by-default disclosure, so there is nothing to see until
                the reader opens it — the copy has to name the action. */}
            <p className="mt-1">
              {(() => {
                const n = new Set(outOfStock.map((p) => p.retailer)).size;
                return `${n} ${n === 1 ? "store has" : "stores have"}`;
              })()}{" "}
              listed this card but it&apos;s out of stock right now — expand the list below to see
              their last known prices.
            </p>
          </div>
        ) : (
          <>
          {view && (
            <div ref={anchor} className="border-t border-ink-800">
              <RowTools filter={filter} setFilter={setFilter} view={view} total={rest.length} preorder={false} range={range} stockChip={false} />
            </div>
          )}
          <ul className="divide-y divide-ink-800">
            {rest.flatMap((p) => [
              // Unpinned Fetch rows (FETCH_PINNED false, owner 2026-12-16): before the first store that costs more.
              ...(FETCH_PINNED ? [] : fetchItems.filter((f) => rest.find((r) => r.priceCents > f.price) === p).map((f) => f.node)),
              visible && !visible.has(p) ? fold(renderRow(p, false) as ReactElement<{ className?: string }>) : renderRow(p, false),
            ])}
            {!FETCH_PINNED && fetchItems.filter((f) => !rest.some((r) => r.priceCents > f.price)).map((f) => f.node)}
          </ul>
          {view && <div className="border-t border-ink-800"><RowFold view={view} filter={filter} setFilter={setFilter} expanded={expanded} setExpanded={setExpanded} preorder={false} anchor={anchor} /></div>}
          </>
        )}


        {/* Renders nothing when there are no out-of-stock rows, so it's safe to
            place once here rather than inside each branch above. */}
        <OutOfStockDisclosure oosList={outOfStock} country={country} displayName={displayName} fmt={fmt} mounted={mounted} />

        {/* Disclosure sits INSIDE the comparison panel, directly under the buy
            buttons it describes — not in the page footer. Wording names both
            partners explicitly and uses slate-400 for legibility (the old
            slate-600 "may earn a commission on some links" line was both vague
            and below contrast guidance).
            This is the ONE canonical disclosure for the whole price-comparison
            + TCGplayer-reference + ad-banner cluster below — TcgMarketPrice,
            the card page's one InlineAds block follow in immediate succession
            after this (2026-11-13: the eBay and TCGplayer banners that sat
            here are gone) and the block carries its own affiliate line. (The separate eBay
            listings/graded panel further down the page keeps its own — it's a
            genuinely distinct affiliate surface, not adjacent to this one.) */}
        <div className="border-t border-ink-800 p-3 text-center">
          <p className="text-[11px] text-slate-500">
            Prices are collected from public store listings and may change.
          </p>
          {/* Directly under the sentence that admits these prices are scraped and
              can be wrong — which is the moment a visitor looking at a number
              that doesn't match the shop wants somewhere to say so. Out-of-stock
              rows are reportable too: "you list it as available and it isn't" is
              one of the issue types, and those rows are exactly where it
              happens.
              tap-link, not inline-block (2026-09-23): the button measured
              190x16. tap-link gives it the 24px WCAG 2.2 minimum on every
              pointer and 48px on a coarse one; the dotted underline survives
              inline-flex. */}
          <ReportPriceButton
            className="mt-1 tap-link"
            subject={{ kind: "card", cardId, name: displayName }}
            listings={reportable}
          />
          <AffiliateDisclosure partner="both" tight />
        </div>
      </div>

      {/* Cardmarket reference price (UK/EU only) — see the `cardmarket` memo above.
          Not an affiliate link, so no AffiliateDisclosure prop to suppress here.

          FIRST of the two reference blocks, ABOVE TCGplayer, and only in the two
          markets it renders in at all. From a user, 2026-09-19: "I'd use the app
          to check faster on CardMarket prices, so I would like to have it not as
          a last option, but between the first ones." They are right about the
          ordering, and the reason is market-specific rather than a preference —
          European singles trade on Cardmarket, which is why the EU has eleven
          tracked shop websites for a whole continent (see the Cardmarket block
          in lib/price-import.ts). To a UK or EU visitor, a USD market price run
          through an FX rate is the less relevant of the two, so it should not be
          the one they reach first.

          What does NOT change is that this is a reference, below the buyable
          comparison, never a row in it — Cardmarket's figure is a marketplace
          LOW across every seller of the print, not one verified listing. That is
          THE RULE in lib/constants.ts, and it outranks ordering. */}
      {cardmarket && (
        <CardmarketPrice
          priceCents={cardmarket.priceCents}
          currency={COUNTRIES[country].currency}
          href={cardmarket.href}
          isEu={cardmarket.isEu}
        />
      )}
    </>
  );
}
