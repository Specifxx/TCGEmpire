// TCG PRICES DATA (owner, 2026-12-17; DECISIONS.md "TCG Prices Data: a paid data product, one-month test").
// Pure plan facts shared by the checkout, the key claim and the admin page. The product itself (pages, API, reports)
// lives on tcgprices.app (Specifxx/tcgcompare, lib/data-product/); this site only takes the money and signs the keys,
// because it holds the live Stripe account and the Ed25519 key the sisters already trust.
//
// What is sold is ONLY data we collected ourselves from stores' public pages, and what we derive from it: never an
// eBay, TCGplayer, Amazon, Cardmarket or partner-feed figure, and never anything about a member (licensing audit,
// /mnt/project-files/data-product/licensing-audit-2026-12-17.md).

export const DATA_KIND = "data_api";
export const DATA_REPORT_KIND = "data_report";
export const DATA_SITE_URL = "https://tcgprices.app";
export const DATA_KEY_AUDIENCE = "https://tcgprices.app/data";

export type DataTier = "analyst" | "pro";

/** Owner's card, 17 Dec 2026: Free / US$19 Analyst / US$79 Pro, one-off reports US$15. Changing a price is the owner's call. */
export const DATA_PLANS: Record<DataTier, { name: string; usdCents: number; dailyCalls: number; blurb: string }> = {
  analyst: { name: "Analyst", usdCents: 1900, dailyCalls: 5000, blurb: "Daily store-price history, CSV exports, 5,000 API calls a day" },
  pro: { name: "Pro", usdCents: 7900, dailyCalls: 50000, blurb: "Everything in Analyst, bulk history files, 50,000 calls a day, commercial use" },
};
export const DATA_REPORT_USD_CENTS = 1500;

export function dataTier(v: unknown): DataTier | null {
  return v === "analyst" || v === "pro" ? v : null;
}

/** A report id is `<game slug>-<yyyy>-<mm>` (or `all-<yyyy>-<mm>`); tcgprices.app decides which exist. */
export function dataReportId(v: unknown): string | null {
  return typeof v === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*-\d{4}-(0[1-9]|1[0-2])$/.test(v) && v.length <= 60 ? v : null;
}

/** True for a Stripe subscription (or session) this product created: Premium code must skip these. */
export function isDataSubscription(sub: unknown): boolean {
  const meta = (sub as { metadata?: Record<string, string> } | null)?.metadata;
  return meta?.kind === DATA_KIND;
}
