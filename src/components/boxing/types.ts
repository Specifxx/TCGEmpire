// The Boxing Day landing page's data (owner, 2026-12-26). src/content/boxing-day.json holds it: products whose cheapest in-stock shop
// was read on the shop's own page on 26 December, beside the lowest price we recorded over Black Friday weekend. PURE.
export const BOXING_REGIONS = ["US", "CA", "UK", "EU", "AU", "NZ"] as const;
export type BoxingRegion = (typeof BOXING_REGIONS)[number];
/** Price today, the shop asking it, the Black Friday low (null: none recorded, or one that looked like a mistake). */
export type BoxingPrice = [price: number, shop: string | null, blackFriday: number | null];
export interface BoxingItem {
  /** The cut-out photo: /bd26/<id>.webp. */
  id: number;
  name: string;
  slug: string;
  /** The game, on a page that covers several. */
  game?: string;
  r: Partial<Record<BoxingRegion, BoxingPrice>>;
}

export const REGION_NAME: Record<BoxingRegion, string> = { US: "United States", CA: "Canada", UK: "United Kingdom", EU: "Europe", AU: "Australia", NZ: "New Zealand" };
export const REGION_SHORT: Record<BoxingRegion, string> = { US: "US", CA: "Canada", UK: "UK", EU: "Europe", AU: "Australia", NZ: "New Zealand" };
export const REGION_FLAG: Record<BoxingRegion, string> = { US: "🇺🇸", CA: "🇨🇦", UK: "🇬🇧", EU: "🇪🇺", AU: "🇦🇺", NZ: "🇳🇿" };
const SIGN: Record<BoxingRegion, string> = { US: "$", CA: "C$", UK: "£", EU: "€", AU: "A$", NZ: "NZ$" };

/** "C$54.95", "£70": the region's own currency, never converted. */
export const boxingMoney = (r: BoxingRegion, n: number): string => SIGN[r] + (Math.abs(n - Math.round(n)) < 0.005 ? n.toFixed(0) : n.toFixed(2));

export type BoxingVerdict = "down" | "same" | "up" | "new";
/** Against Black Friday: within 1% is the same price. */
export function boxingVerdict([price, , bf]: BoxingPrice): BoxingVerdict {
  if (bf == null) return "new";
  return price < bf * 0.99 ? "down" : price > bf * 1.01 ? "up" : "same";
}
export const boxingPct = ([price, , bf]: BoxingPrice): number => (bf ? Math.round(100 * (1 - price / bf)) : 0);

const RANK: Record<BoxingVerdict, number> = { down: 0, same: 1, new: 2, up: 3 };
/** One region's products, the biggest drop since Black Friday first. */
export function boxingRows(items: readonly BoxingItem[], r: BoxingRegion): { item: BoxingItem; price: BoxingPrice; verdict: BoxingVerdict }[] {
  return items
    .flatMap((item) => (item.r[r] ? [{ item, price: item.r[r]!, verdict: boxingVerdict(item.r[r]!) }] : []))
    .sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || boxingPct(b.price) - boxingPct(a.price));
}

/** The regions with prices, and how the whole page counts up. */
export const boxingRegions = (items: readonly BoxingItem[]): BoxingRegion[] => BOXING_REGIONS.filter((r) => items.some((i) => i.r[r]));
export function boxingCount(items: readonly BoxingItem[]): { all: number; down: number; same: number } {
  const v = items.flatMap((i) => Object.values(i.r).map((p) => boxingVerdict(p)));
  return { all: v.length, down: v.filter((x) => x === "down").length, same: v.filter((x) => x === "same").length };
}

/** The live price stands in for the checked one from this moment on (the checked prices are a day old by then). */
export const LIVE_FROM = Date.parse("2026-12-27T06:00:00Z");
/** Today's price from the site's own data. One more than 30% away from what we read on the shop's page is more likely a wrong listing: the row keeps out. */
export function withLivePrices(items: readonly BoxingItem[], live: (slug: string, r: BoxingRegion) => number | null, now = Date.now()): BoxingItem[] {
  if (now < LIVE_FROM) return [...items];
  return items
    .map((i) => ({
      ...i,
      r: Object.fromEntries(
        Object.entries(i.r).flatMap(([r, [price, shop, bf]]) => {
          const today = live(i.slug, r as BoxingRegion);
          if (today == null || today < price * 0.7 || today > price * 1.5) return [];
          return [[r, [today, Math.abs(today - price) < 0.01 ? shop : null, bf]]];
        }),
      ) as BoxingItem["r"],
    }))
    .filter((i) => Object.keys(i.r).length > 0);
}
