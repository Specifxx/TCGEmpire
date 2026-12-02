// Per-region "Compare Riftbound Card Prices" landing pages.
//
// One page per non-US market: /au, /uk, /sg, /ca, /eu + /compare-riftbound-card-prices.
// There is deliberately NO US (/compare-riftbound-card-prices) page: the head
// phrase is pinned to "/" and the region homepages by docs/seo-keyword-map.md
// and tests/keyword-ownership.test.ts, and a US head page would cannibalise
// the homepage. These five pages are the differentiated, region-locked angle:
// each shows only its own market's stores, prices and counts.
//
// Pure helpers only (no database imports) so tests can import this file with
// no server and no database, matching tests/seo-landing-pages.test.ts.
import { COUNTRIES, type Country } from "./country";
import { EU_HREFLANG_COUNTRIES } from "./seo";
import { SITE_URL } from "./site";

/** The five non-US markets. US is the default market and has no page here. */
export type CompareRegion = Exclude<Country, "US">;

export const COMPARE_REGIONS: CompareRegion[] = ["AU", "UK", "SG", "CA", "EU"];

/** Short place name for titles: "Australia", "UK", "Singapore", "Canada", "Europe". */
export const COMPARE_PLACE: Record<CompareRegion, string> = {
  AU: "Australia",
  UK: "UK",
  SG: "Singapore",
  CA: "Canada",
  EU: "Europe",
};

export function comparePricesPath(region: CompareRegion): string {
  return `/${region.toLowerCase()}/compare-riftbound-card-prices`;
}

/** Title, kept inside the site's 60-character budget (see lib/seo.ts TITLE_MAX). */
export function comparePricesTitle(region: CompareRegion): string {
  return `Compare Riftbound Card Prices in ${COMPARE_PLACE[region]}`;
}

/**
 * Meta description. Counts are live figures passed in by the metadata builder;
 * null/zero falls back to count-free wording rather than printing 0.
 * Kept inside 160 characters at any plausible count.
 */
export function comparePricesDescription(
  region: CompareRegion,
  cards: number | null | undefined,
  liveStores: number | null | undefined,
): string {
  const info = COUNTRIES[region];
  const place = COMPARE_PLACE[region];
  if (cards && cards > 0 && liveStores && liveStores > 0) {
    return `Compare Riftbound card prices in ${place}: ${cards.toLocaleString("en-US")} cards across ${liveStores} ${info.adjective} stores + eBay, cheapest first. Updated daily.`;
  }
  if (liveStores && liveStores > 0) {
    return `Compare Riftbound card prices in ${place} across ${liveStores} ${info.adjective} stores + eBay, cheapest first by item price. Updated daily.`;
  }
  return `Compare Riftbound card prices in ${place} across ${info.adjective} stores + eBay, cheapest first by item price. Updated daily.`;
}

/**
 * hreflang for the five region compare pages, one tag per market (the EU page
 * carries the EU member-state tags, mirroring lib/seo.ts's regionHomeHreflang).
 * Deliberately NO x-default and NO en-US tag: there is no US compare page for
 * either to point at, and inventing one would be fabricated markup.
 */
export function comparePricesHreflang(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const region of COMPARE_REGIONS) {
    const url = `${SITE_URL}${comparePricesPath(region)}`;
    if (region === "EU") {
      for (const c of EU_HREFLANG_COUNTRIES) map[`en-${c}`] = url;
    } else if (region === "UK") {
      map["en-GB"] = url;
    } else {
      map[`en-${region}`] = url;
    }
  }
  return map;
}
