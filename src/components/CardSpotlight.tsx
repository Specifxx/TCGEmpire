"use client";

import { useMemo } from "react";
import { useCountry } from "./CountryProvider";
import { StoreSpotlight } from "./advertise/StoreSpotlight";
import { rowStoreUrl, type MarketRow } from "@/lib/market-rows";

// The Store spotlight on a card page (owner, 2026-12-11: free listing + paid Spotlight, now on RiftCompare too). The page
// carries every market's rows; this keeps the visitor's own market's store rows (never eBay) with each store's own product
// URL, and StoreSpotlight draws one Ad-labelled box under the comparison only when a live spotlight store has this card in
// stock there. Nothing changes the table's order; nothing shows and no space is held otherwise.
export function CardSpotlight({ rows }: { rows: MarketRow[] }) {
  const { country } = useCountry();
  const own = useMemo(
    () =>
      rows
        .filter((r) => r.country === country && !r.retailer.startsWith("ebay"))
        .map((r) => ({ url: rowStoreUrl(r) ?? "", inStock: r.inStock }))
        .filter((r) => r.url),
    [rows, country],
  );
  if (!own.length) return null;
  return <StoreSpotlight site="rift" api="" market={country} rows={own} />;
}
