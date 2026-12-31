// "See what's moving before you buy" (owner, 2026-12-28; components/home/HomeMoving.tsx): the home page's one section of moving prices,
// six boards of real products. Pure: the page hands in each market's prepared Gold file and its cached top deals, and nothing here reads
// or computes a price. What a visitor without a plan reads in full is what it was: the first rows of the Gold tools (PremiumPeek showed
// two), one biggest saving and one rising card (Today's Top Deals), every price drop.
import type { CardTileData } from "@/components/CardTile";
import { money, previewOf, type GoldFile, type ToolId } from "./gold-tools";
import type { Deal, TopDeals } from "./top-deals";

export const MOVING_ROWS = 4;
/** A board with fewer real products than this is not drawn. */
export const MOVING_MIN = 2;

export type MovingId = "cases" | "movers" | "vanishing-stock" | "price-gaps" | "savings" | "price-drops" | "rising";
export interface MovingRow {
  key: string;
  title: string;
  sub: string | null;
  href: string;
  img: string | null;
  price: string;
  /** What moved, in two or three words: "+34%", "9 → 4 stores", "44% under typical". */
  badge: string;
  tone: "up" | "down" | "warn" | "plain";
  /** A card's own tile, for the quick view on a plain click. */
  card?: CardTileData;
}
export interface MovingBoard {
  id: MovingId;
  label: string;
  line: string;
  /** The plan that shows every row, and how many are readable without it; null = free. */
  plan: "gold" | "silver" | null;
  free: number;
  all: { href: string; text: string };
  rows: MovingRow[];
}

type Meta = Omit<MovingBoard, "rows">;
const GOLD: { tool: ToolId; meta: Meta; row: (cells: string[]) => Pick<MovingRow, "price" | "badge" | "tone"> }[] = [
  {
    tool: "movers",
    meta: { id: "movers", label: "Movers", line: "Up the most in the last 7 days", plan: "gold", free: 2, all: { href: "/movers", text: "All movers" } },
    row: ([now, week]) => ({ price: now, badge: week.replace(/\.\d+%$/, "%"), tone: "up" }),
  },
  {
    tool: "vanishing-stock",
    meta: { id: "vanishing-stock", label: "Vanishing stock", line: "Selling out across stores in the last 14 days", plan: "gold", free: 2, all: { href: "/premium/vanishing-stock", text: "Open Vanishing Stock" } },
    row: ([stores, , now]) => ({ price: now, badge: `${stores} stores`, tone: "warn" }),
  },
  {
    tool: "price-gaps",
    meta: { id: "price-gaps", label: "Price gaps", line: "One store far below all the others", plan: "gold", free: 2, all: { href: "/premium/price-gaps", text: "Open Price Gaps" } },
    row: ([now, , under]) => ({ price: now, badge: `${under} under typical`, tone: "down" }),
  },
];

const DEALS: { of: "savingsVsMarket" | "priceDrops" | "risingCards"; meta: Meta; badge: (d: Deal) => string; tone: MovingRow["tone"] }[] = [
  {
    of: "savingsVsMarket",
    meta: { id: "savings", label: "Biggest savings", line: "Below the TCGplayer market price", plan: "silver", free: 1, all: { href: "/tools/deal-finder", text: "All deals" } },
    badge: (d) => `Save ${d.pctLabel}%`,
    tone: "down",
  },
  {
    of: "priceDrops",
    meta: { id: "price-drops", label: "Price drops", line: "Cheaper than a week ago", plan: null, free: Infinity, all: { href: "/movers", text: "All price drops" } },
    badge: (d) => `−${d.pctLabel}%`,
    tone: "down",
  },
  {
    // The rising figure is a 0-100 score from our signals, never a price change: it says "Score".
    of: "risingCards",
    meta: { id: "rising", label: "Rising cards", line: "Ranked by demand and price-timing signals", plan: "silver", free: 1, all: { href: "/tools/rising", text: "All rising cards" } },
    badge: (d) => `Score ${d.pctLabel}`,
    tone: "up",
  },
];

/** Sealed cases to buy (owner, 2026-12-31: "a big push for big ticket items worth $600+ like cases"), the big ones first (lib/case-shelf.ts). */
export interface CaseRow { slug: string; name: string; img: string | null; cents: number; stores: number }
/** Fewer cases than this make no board. */
const CASES_MIN = 3;
const CASES: Meta = { id: "cases", label: "Cases", line: "Sealed cases, and how many stores have them", plan: null, free: Infinity, all: { href: "/sealed?type=Booster+Case", text: "All booster cases" } };

export function movingBoards(gold: GoldFile | null, deals: TopDeals | undefined, currency: string, cases: readonly CaseRow[] = []): MovingBoard[] {
  const out: MovingBoard[] = [];
  if (cases.length >= CASES_MIN) {
    out.push({ ...CASES, rows: cases.slice(0, MOVING_ROWS).map((c) => ({ key: c.slug, title: c.name, sub: "Booster Case", href: `/sealed/${c.slug}`, img: c.img, price: money(c.cents, currency), badge: `${c.stores} ${c.stores === 1 ? "store" : "stores"}`, tone: "plain" as const })) });
  }
  for (const g of gold ? GOLD : []) {
    const rows = previewOf(g.tool, gold!)
      .rows.filter((r) => r.href)
      .slice(0, MOVING_ROWS)
      .map((r) => ({ key: r.key, title: r.title, sub: r.sub ?? null, href: r.href!, img: r.img ?? null, ...g.row(r.cells.map((c) => c.v)) }));
    out.push({ ...g.meta, rows });
  }
  for (const d of deals ? DEALS : []) {
    const rows = deals![d.of]
      .filter((x) => x.href && x.pctLabel != null)
      .slice(0, MOVING_ROWS)
      .map((x) => ({ key: x.href!, title: x.title, sub: x.subtitle, href: x.href!, img: x.imageUrl, price: money(x.priceCents, currency), badge: d.badge(x), tone: d.tone, ...(x.card ? { card: x.card } : {}) }));
    out.push({ ...d.meta, rows });
  }
  return out.filter((b) => b.rows.length >= MOVING_MIN);
}

/** Which board stands in the middle for how far the section has travelled up the window: 0 as it comes into view, 1 as it leaves. */
export function boardAt(progress: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.floor(progress * count)));
}
