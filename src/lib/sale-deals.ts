// The sale pages' ONE deal list: /black-friday and /cyber-monday (owner's review of DexCompare's Black Friday page, 2026-11-24, applied
// to every site: deals above the fold, one list with a toggle, a discount badge on every row, filters and sort, per-row freshness, a
// sparkline) and, since 2026-12-23, /boxing-day, /january-sales and /lunar-new-year. It merges, in the visitor's market, the products
// furthest under their own 30-day price (lib/real-drops.ts) and the sealed deals under the other stores' median or the MSRP
// (lib/black-friday.ts sealedDeals). Each row carries ONE offer (the cheapest a shopper can order now), and all of its discounts are
// measured against that same price, so a product never shows two prices; the toggle picks which one ranks and badges the list.
// Pure and browser-safe: the loader is lib/sale-deals-data.ts, the list components/SaleDeals.tsx.

/** What a saving is measured against. */
export type SaleBasis = "typical" | "median" | "msrp";
/** The toggle: every deal once, or only the deals measured one way. */
export type SaleView = "all" | SaleBasis;

export interface SaleDealRow {
  slug: string;
  name: string;
  productType: string;
  imageUrl: string | null;
  preorder: boolean;
  priceCents: number;
  storeName: string;
  buyHref: string;
  retailer: string;
  ebayHref: string;
  /** When we last read this offer (ISO). */
  checkedAt: string;
  /** Under the median of the 3+ stores that have it open today (10%+ under). */
  median: { pct: number; cents: number } | null;
  /** Under its MSRP in this market (5%+ under). */
  msrp: { pct: number; cents: number } | null;
  /** Under its own 30-day typical price (lib/real-drops.ts rules). */
  typical: { pct: number; cents: number; lowest: boolean; sinceDay: string } | null;
  /** The last 30 recorded days' cheapest in-stock price, oldest first (null: nothing in stock that day). */
  spark: (number | null)[];
  /** Its place in "All deals": the deal the page's first sentence names, then boxes, bundles, cases, the rest (lib/sale-deals-data.ts). */
  place: number;
}

type Savings = Pick<SaleDealRow, SaleBasis>;

export const PRICE_BANDS = [
  { key: "u50", label: "Under 50", min: 0, max: 5000 },
  { key: "50-150", label: "50–150", min: 5000, max: 15000 },
  { key: "150-500", label: "150–500", min: 15000, max: 50000 },
  { key: "500+", label: "500+", min: 50000, max: Infinity },
] as const;
export type PriceBand = (typeof PRICE_BANDS)[number]["key"];

export type SaleSort = "boxes" | "pct" | "price";
export type SaleStock = "all" | "now" | "pre";

export interface SaleFilters {
  basis: SaleView;
  type: string; // "" = every type
  band: PriceBand | "";
  stock: SaleStock;
  sort: SaleSort;
}

export const DEFAULT_FILTERS: SaleFilters = { basis: "all", type: "", band: "", stock: "all", sort: "boxes" };

/** The order a view opens in: every deal with the boxes people look for on top, one way of measuring by its biggest saving. */
export function sortOf(view: SaleView): SaleSort {
  return view === "all" ? "boxes" : "pct";
}

/** The saving a row shows in a view, or null when it has none there. "All deals" shows the one the page's first sentence would say
 *  (lib/deal-line.ts): under the other stores, else under the MSRP, else under its own last 30 days. */
export function basisOn(row: Savings, view: SaleView): SaleBasis | null {
  if (view !== "all") return row[view] ? view : null;
  return (["median", "msrp", "typical"] as const).find((b) => row[b]) ?? null;
}

/** A row's discount in a view, or null when it has none there. */
export function pctOn(row: Savings, view: SaleView): number | null {
  const basis = basisOn(row, view);
  return basis && row[basis]!.pct;
}

/** The rows the filters keep, in the chosen order. A row without a discount in the chosen view is left out. */
export function applyFilters(rows: readonly SaleDealRow[], f: SaleFilters): SaleDealRow[] {
  const band = PRICE_BANDS.find((b) => b.key === f.band);
  const kept = rows.filter((r) => {
    if (pctOn(r, f.basis) == null) return false;
    if (f.type && r.productType !== f.type) return false;
    if (band && (r.priceCents < band.min || r.priceCents >= band.max)) return false;
    if (f.stock === "now" && r.preorder) return false;
    if (f.stock === "pre" && !r.preorder) return false;
    return true;
  });
  const byPct = (a: SaleDealRow, b: SaleDealRow) => (pctOn(b, f.basis) ?? 0) - (pctOn(a, f.basis) ?? 0) || a.priceCents - b.priceCents || a.name.localeCompare(b.name);
  if (f.sort === "price") return kept.sort((a, b) => a.priceCents - b.priceCents || byPct(a, b));
  if (f.sort === "boxes") return kept.sort((a, b) => a.place - b.place);
  return kept.sort(byPct);
}

/** Product types present among the rows with a discount in a view, most common first. */
export function typesOf(rows: readonly SaleDealRow[], view: SaleView): string[] {
  const n = new Map<string, number>();
  for (const r of rows) if (pctOn(r, view) != null) n.set(r.productType, (n.get(r.productType) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

/** An offer read longer ago than this is flagged on its row (owner: "flag anything older than about 12 hours"). */
export const STALE_HOURS = 12;

export function isStale(checkedAt: string, now: number = Date.now()): boolean {
  const t = Date.parse(checkedAt);
  return Number.isFinite(t) && now - t > STALE_HOURS * 3_600_000;
}

/** The sparkline's SVG path for a row's recorded days (width w, height h), or "" when fewer than two days carry a price. */
export function sparkPath(spark: readonly (number | null)[], w: number, h: number): string {
  const pts = spark.map((c, i) => (c == null ? null : { i, c })).filter((p): p is { i: number; c: number } => p != null);
  if (pts.length < 2) return "";
  const lo = Math.min(...pts.map((p) => p.c));
  const hi = Math.max(...pts.map((p) => p.c));
  const span = hi - lo || 1;
  const step = spark.length > 1 ? w / (spark.length - 1) : w;
  return pts.map((p, k) => `${k ? "L" : "M"}${(p.i * step).toFixed(1)},${(h - 1 - ((p.c - lo) / span) * (h - 2)).toFixed(1)}`).join(" ");
}
