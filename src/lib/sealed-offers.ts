// One definition of "can you actually buy this sealed offer right now?", shared
// by /radiance-preorders, /sets/radiance, /sealed's quick view and the pre-order
// CTA. DECISIONS.md, "Sold-out pre-orders ranked as the cheapest", 2026-09-24.
//
// THE BUG THIS EXISTS FOR: PreorderPriceTable took `rows[0]` of every listing,
// sold-out or not, as the "cheapest" and counted every row as "taking
// pre-orders". The stored data was right — Many Realms' US$119.99 Radiance box
// was stored inStock=false — but the table never looked. So the headline price
// on the page we were about to promote was a box nobody could order.
//
// Three states, not two, because a stored row can also simply be OLD: a store
// whose scrape failed keeps yesterday's rows (sealed-import.ts only replaces a
// store's rows after a successful read), and some EU rows were a month stale.
// Past STORE_ROWS_MAX_AGE_H (the same threshold the singles importer expires
// rows at) we no longer know, and say "Unknown" rather than "open".
//
// Pure and dependency-free so it can be imported from client components (the
// sealed quick view) and unit-tested without a database. That is why the 72h is
// restated here rather than imported from the 2,400-line retailers.ts;
// tests/sealed-offers.test.ts pins the two together.
export const OFFER_STALE_H = 72;

export type OfferStock = "open" | "soldout" | "unknown";

export interface SealedOffer {
  priceCents: number;
  inStock: boolean;
  /** ISO timestamp of the importer's last successful read of this row. */
  lastSeen?: string | null;
}

export const OFFER_STALE_MS = OFFER_STALE_H * 3600_000;

export function offerStock(o: SealedOffer, now: number = Date.now()): OfferStock {
  const seen = o.lastSeen ? Date.parse(o.lastSeen) : NaN;
  // A row without a timestamp predates this field (an old cache entry): trust
  // the stored flag rather than blanking every price until the cache turns over.
  if (Number.isFinite(seen) && now - seen > OFFER_STALE_MS) return "unknown";
  return o.inStock ? "open" : "soldout";
}

const STATE_RANK: Record<OfferStock, number> = { open: 0, unknown: 1, soldout: 2 };

/** Open offers first (cheapest first), then unknown, then sold out. Stable, non-mutating. */
export function rankOffers<T extends SealedOffer>(offers: readonly T[], now: number = Date.now()): T[] {
  return [...offers].sort(
    (a, b) => STATE_RANK[offerStock(a, now)] - STATE_RANK[offerStock(b, now)] || a.priceCents - b.priceCents,
  );
}

/** The cheapest offer you can actually place an order at, or null. Never a sold-out or stale row. */
export function headlineOffer<T extends SealedOffer>(offers: readonly T[], now: number = Date.now()): T | null {
  let best: T | null = null;
  for (const o of offers) {
    if (offerStock(o, now) !== "open") continue;
    if (!best || o.priceCents < best.priceCents) best = o;
  }
  return best;
}

// ─── Stale marketplace fallback (owner, 2026-12-02) ─────────────────────────
// When eBay or TCGplayer have no FRESH price (their row is past OFFER_STALE_H,
// so offerStock calls it "unknown"), the row must not vanish into an empty row
// or a Search button: the last price we have is still the best answer we can
// give, labelled with when we last checked it. The fallback rows are DISPLAY
// ONLY: they never count as the best price (headlineOffer stays fresh-only),
// never feed a sort, a header, JSON-LD or an alert. SealedQuickView renders
// them with their price and last-checked time; CardMarketSection does the same
// for singles from computeMarket's out-of-stock rows.

/** True when the row is a marketplace row (eBay or TCGplayer). */
export function isMarketplaceRow(r: { retailer: string }): boolean {
  return r.retailer.startsWith("ebay") || r.retailer.startsWith("tcgplayer");
}

/** True when the row is a STALE marketplace row: priced, but not read inside OFFER_STALE_H. */
export function isStaleMarketplaceRow<T extends SealedOffer & { retailer: string }>(o: T, now: number = Date.now()): boolean {
  return isMarketplaceRow(o) && offerStock(o, now) === "unknown";
}

/**
 * The stale marketplace rows to keep showing, cheapest first: eBay/TCGplayer
 * rows whose last read is past OFFER_STALE_H but which still carry a price.
 * Empty when every marketplace row is fresh (or there is none): then the live
 * rows speak for themselves and no fallback is needed. Non-mutating.
 */
export function staleMarketplaceFallbacks<T extends SealedOffer & { retailer: string }>(offers: readonly T[], now: number = Date.now()): T[] {
  return [...offers].filter((o) => isStaleMarketplaceRow(o, now)).sort((a, b) => a.priceCents - b.priceCents);
}

/** Distinct stores with an open offer — what "N stores taking pre-orders" may count. */
export function openStoreCount(offers: readonly (SealedOffer & { retailer: string })[], now: number = Date.now()): number {
  return new Set(offers.filter((o) => offerStock(o, now) === "open").map((o) => o.retailer)).size;
}

/** Badge text. A pre-order that is open is "Pre-order open"; shipped stock is "In stock". */
export function offerStockLabel(state: OfferStock, preorder: boolean): string {
  if (state === "open") return preorder ? "Pre-order open" : "In stock";
  if (state === "soldout") return "Sold out";
  return "Unknown";
}

/**
 * True when EVERY store we track lists this product and says it is sold out,
 * on a fresh read: /sealed's "Sold out at every store we track" badge.
 *
 * Stricter than "no open offer": a row we haven't read inside OFFER_STALE_H is
 * "unknown", not sold out, so one stale store keeps the badge off. That is what
 * lets the badge say "every store" and mean it. No listings at all is not "sold
 * out everywhere" either: it is "we don't track it here".
 */
export function soldOutEverywhere(offers: readonly SealedOffer[], now: number = Date.now()): boolean {
  return offers.length > 0 && offers.every((o) => offerStock(o, now) === "soldout");
}
