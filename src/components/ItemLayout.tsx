import { PremiumLine } from "@/components/plans/PremiumLine";
import type { ReactNode } from "react";
import { RegionLine } from "@/components/RegionLine";

/**
 * The card page's and the sealed page's top (owner, 2026-12-30: "I want that structure for our item pages as well"; DECISIONS.md), in the
 * quick view's order (QuickLayout). Computer (from xl, where the page is wide enough for two columns beside the menu): the photo, the name
 * and TCGplayer's listings on the left; eBay's listings, the price history, then the price rows on the right. Narrower, one column:
 * product, eBay, TCGplayer, history, alerts, rows. No best-price box. A block that draws nothing leaves no gap.
 */
export function ItemLayout({ head, tcg, actions, ebay, history, rows, promo = true }: { head: ReactNode; tcg?: ReactNode; actions?: ReactNode; ebay?: ReactNode; history?: ReactNode; rows: ReactNode; /** The Premium line under the rows; off on the Pokémon pages, whose products the paid tools do not cover. */ promo?: boolean }) {
  return (
    <div data-item-page="" className="flex flex-col gap-5 xl:grid xl:grid-cols-[320px_minmax(0,1fr)] xl:items-start xl:gap-8">
      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
        <div data-item="head" className="order-1 min-w-0">{head}</div>
        <div data-item="tcg" className="order-2 min-w-0 empty:hidden">{tcg}</div>
        <div data-item="actions" className="order-5 min-w-0 empty:hidden">{actions}</div>
      </div>
      <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-6">
        <div data-item="ebay" className="order-3 min-w-0 empty:hidden xl:order-1">{ebay}</div>
        <div data-item="history" className="order-4 min-w-0 scroll-mt-header empty:hidden xl:order-2">{history}</div>
        <div data-item="rows" className="order-6 min-w-0">
          <RegionLine place="prices" className="mb-3" />
          {rows}
          {promo && <PremiumLine at="item" />}
        </div>
      </div>
    </div>
  );
}
