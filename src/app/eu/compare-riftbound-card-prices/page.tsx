import type { Metadata } from "next";
import { CompareRiftboundPricesPage } from "@/components/CompareRiftboundPrices";
import { comparePricesMetadata } from "@/lib/compare-prices-metadata";

// Per-region compare landing page — Europe (EU). Same 6h cadence as the region
// home page (see lib/home-stats.ts); no US head page exists by design (see
// lib/compare-prices.ts).
export const revalidate = 21600;

export function generateMetadata(): Promise<Metadata> {
  return comparePricesMetadata("EU");
}

export default function EuCompareRiftboundPricesPage() {
  return <CompareRiftboundPricesPage region="EU" />;
}
