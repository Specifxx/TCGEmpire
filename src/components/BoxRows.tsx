"use client";

import { buyButtonClass, buyButtonLabel, checkButtonLabel } from "@/lib/buy-button-class";
import Link from "next/link";
import { useCountry } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";
import { AffiliateDisclosure, PaidLinkTag } from "./AffiliateDisclosure";
import { formatMoney } from "@/lib/format";
import { currencyOf } from "@/lib/country";
import { affiliateUrl, ebayLabel, ebaySearchUrl } from "@/lib/affiliate";
import { amazonFor, amazonSearchUrl } from "@/lib/amazon";
import type { SetBoxRows } from "@/lib/radiance-cta";

// A set's booster box as a few price rows, for a page people come to for something else: Legacy's articles (2026-12-31), its card
// gallery and the pack opener (2027-01-01). TCGplayer, eBay, Amazon, then stores by price, every row with its own button, and the rest one
// link away. No row is called the cheapest (owner, 2026-12-30).

export type BoxRowsSurface = "legacy_guide_rows" | "gallery_box_rows" | "pack_sim_box_rows";

export function BoxRows({
  box,
  setName,
  outOn,
  surface,
  pageType,
  moreHref,
  onMore,
  id,
}: {
  /** The visitor's market's rows (lib/radiance-cta.ts getSetBoxRows). */
  box: NonNullable<SetBoxRows[keyof SetBoxRows]>;
  setName: string;
  /** A set that is not out yet: its date. Its rows are pre-orders. */
  outOn?: string | null;
  surface: BoxRowsSurface;
  pageType: string;
  moreHref: string;
  onMore?: () => void;
  id?: string;
}) {
  const { country } = useCountry();
  const button = (retailer: string) => `${buyButtonClass(retailer)} min-h-11 shrink-0 justify-center px-3 text-sm`;
  const title = `${setName} booster box ${outOn ? "pre-orders" : "prices"}`;
  // TCGplayer, eBay and Amazon lead, then the stores (owner, 2027-01-02).
  const lead = box.rows.filter((r) => r.retailer.startsWith("tcgplayer")).length;
  const row = (r: (typeof box.rows)[number], i: number) => (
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
          cardName={`${setName} Booster Box`}
          price={r.priceCents / 100}
          positionInList={i + 1}
          inStock
          pageType={pageType}
          surface={surface}
          className={button(r.retailer)}
        >
          {buyButtonLabel(r.retailer)}
        </OutboundLink>
      </span>
    </li>
  );
  // A marketplace with no price of this box today keeps its place as a tagged search, no price claimed (owner, 2027-01-02).
  const check = (shop: "tcgplayer" | "ebay" | "amazon", label: string, href: string) => (
    <li key={`check-${shop}`} className="flex items-center justify-between gap-3 px-4 py-2">
      <span className="min-w-0 text-sm text-slate-200">
        {label} <PaidLinkTag className="ml-1" />
      </span>
      <OutboundLink href={href} retailer={shop === "ebay" ? "ebay_search" : shop === "amazon" ? "amazon_sealed" : shop} country={country} kind="sealed" pageType={pageType} surface={surface} className={button(shop)}>
        {checkButtonLabel(shop)}
      </OutboundLink>
    </li>
  );
  const search = `Riftbound ${setName} booster box`;
  const amazonStore = amazonFor(country);
  const amazonHref = amazonStore ? amazonSearchUrl(country, search, surface.replaceAll("_", "-")) : null;
  const ebayRows = box.rows.slice(lead).filter((r) => r.retailer.startsWith("ebay"));
  const stores = box.rows.slice(lead).filter((r) => !r.retailer.startsWith("ebay"));
  return (
    <aside aria-label={`${setName} booster box prices`} id={id} className="scroll-mt-header not-prose">
      <div className="card-surface overflow-hidden">
        <div className="border-b border-ink-800 px-4 py-3">
          <p className="font-bold text-white">{title}</p>
          {outOn && <p className="mt-0.5 text-xs text-slate-400">Out {outOn}</p>}
        </div>
        <ul className="divide-y divide-ink-800">
          {lead ? box.rows.slice(0, lead).map(row) : check("tcgplayer", "TCGplayer", affiliateUrl(`https://www.tcgplayer.com/search/riftbound-league-of-legends-trading-card-game/product?q=${encodeURIComponent(`${setName} booster box`)}`, "tcgplayer", "/sealed"))}
          {ebayRows.length ? ebayRows.map((r, i) => row(r, lead + i)) : check("ebay", ebayLabel(country), ebaySearchUrl(country, `Riftbound ${setName} booster (box,display)`, surface.replaceAll("_", "-")))}
          {amazonStore && amazonHref && check("amazon", amazonStore.label, amazonHref)}
          {stores.map((r, i) => row(r, lead + ebayRows.length + i))}
        </ul>
        <Link
          href={moreHref}
          prefetch={false}
          onClick={onMore}
          className="flex min-h-11 items-center justify-center border-t border-ink-800 px-4 text-center text-sm font-semibold text-brand-400 hover:underline"
        >
          {box.offers > box.rows.length ? `See all ${box.offers} box prices and every ${setName} product` : `See every ${setName} product`}
        </Link>
      </div>
      <AffiliateDisclosure partner="both" tight />
    </aside>
  );
}
