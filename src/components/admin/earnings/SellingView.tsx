import Link from "next/link";
import { AdSalesPanel } from "@/components/admin/AdSalesPanel";
import { WhatsSelling } from "@/components/admin/WhatsSelling";
import type { AmazonStoredProducts } from "@/lib/earnings/amazon";
import { readStored } from "@/lib/earnings/stored";
import { loadTopClicks } from "@/lib/earnings/top-clicks";
import { AMAZON_PRODUCT_KEYS, allItems, itemCoverage, topClickedOverall, topProducts, topSets } from "@/lib/earnings/top-items";
import { RangeTabs, rangeLabel, shortDay, wholeMoney, type EarningsCtx } from "./ui";

// What sold and what was clicked, item by item (/admin/earnings?view=selling; 2026-11-25, owner). lib/earnings/top-items.ts.
export async function SellingView({ ctx }: { ctx: EarningsCtx }) {
  const { sources, today, display, range } = ctx;
  const [stored, topClicks] = await Promise.all([readStored<AmazonStoredProducts>(AMAZON_PRODUCT_KEYS), loadTopClicks().catch(() => null)]);
  const amazonProducts = [...stored.values()];
  const items = allItems(sources, amazonProducts);
  return (
    <>
      <div className="mt-3">
        <RangeTabs ctx={ctx} />
      </div>
      <Link href={ctx.productsHref} prefetch={false} className="card-surface mt-3 flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-ink-700 px-3 text-sm font-bold text-white sm:px-4">
        MTG Compare and DexCompare, product by product <span aria-hidden>›</span>
      </Link>
      <WhatsSelling
        rangeLabel={rangeLabel(range)}
        products={topProducts(items, range, today, display)}
        sets={topSets(items, range, today, display)}
        coverage={itemCoverage(sources, amazonProducts)}
        amazonNote={
          amazonProducts.length
            ? `Amazon's products are 30-day totals from the Chrome read (${amazonProducts.map((a) => `${a.store.toUpperCase()} ${shortDay(a.from)} to ${shortDay(a.to)}`).join(", ")}), so they show only in the 30-day and longer views.`
            : "Amazon names no products at our size."
        }
        clicked={topClickedOverall(topClicks)}
        clicks={topClicks}
        money={wholeMoney(display)}
      />
      <AdSalesPanel />
    </>
  );
}
