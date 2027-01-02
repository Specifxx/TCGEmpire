"use client";

import Link from "next/link";
import { useCountry } from "./CountryProvider";
import { OutboundLink } from "./OutboundLink";
import { AffiliateDisclosure, PaidLinkTag } from "./AffiliateDisclosure";
import { formatMoney } from "@/lib/format";
import { currencyOf } from "@/lib/country";
import { ebayLabel, ebaySearchUrl } from "@/lib/affiliate";
import type { SetBoxRows } from "@/lib/radiance-cta";

// A set's booster box as a few price rows, for a page people come to for something else: Legacy's articles (2026-12-31), its card
// gallery and the pack opener (2027-01-01). TCGplayer, eBay, then stores by price, every row with its own button, and the rest one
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
  const hasEbay = box.rows.some((r) => r.retailer.startsWith("ebay"));
  const button = "btn-ghost min-h-11 shrink-0 justify-center px-3 text-sm [font-feature-settings:'lnum'_1]";
  const title = `${setName} booster box ${outOn ? "pre-orders" : "prices"}`;
  // TCGplayer leads, then eBay, then the stores (owner, 2027-01-02): eBay's search row stands right under TCGplayer's.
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
          className={button}
        >
          {r.retailer.startsWith("ebay") ? "View on eBay" : outOn ? "Pre-order" : "Buy"}
        </OutboundLink>
      </span>
    </li>
  );
  return (
    <aside aria-label={`${setName} booster box prices`} id={id} className="scroll-mt-header not-prose">
      <div className="card-surface overflow-hidden">
        <div className="border-b border-ink-800 px-4 py-3">
          <p className="font-bold text-white">{title}</p>
          {outOn && <p className="mt-0.5 text-xs text-slate-400">Out {outOn}</p>}
        </div>
        <ul className="divide-y divide-ink-800">
          {box.rows.slice(0, lead).map(row)}
          {!hasEbay && (
            // No listing of the box in this market today: eBay keeps its place as a search, with no price claimed.
            <li className="flex items-center justify-between gap-3 px-4 py-2">
              <span className="min-w-0 text-sm text-slate-200">
                {ebayLabel(country)} <PaidLinkTag className="ml-1" />
              </span>
              <OutboundLink
                href={ebaySearchUrl(country, `Riftbound ${setName} booster (box,display)`, surface.replaceAll("_", "-"))}
                retailer="ebay_search"
                country={country}
                kind="sealed"
                pageType={pageType}
                surface={surface}
                className={button}
              >
                Search eBay
              </OutboundLink>
            </li>
          )}
          {box.rows.slice(lead).map((r, i) => row(r, lead + i))}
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
