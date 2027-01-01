// THE FOUR PLANS, AS EVERY SITE SHOWS THEM (owner, 2026-12-25; DECISIONS.md "Bronze, Silver, Gold, Diamond"). The same file on
// every site; what differs per site (its name, its Silver features, its URLs) is lib/plan-config.ts. Client-safe, no imports
// from the server. The prices are what Stripe bills (TCGEmpire src/lib/plan-level.ts): change both or neither.
import type { ToolId } from "./gold-tools";

export type PlanLevel = "silver" | "gold" | "diamond";
export type Tier = "bronze" | PlanLevel;
export const TIERS: readonly Tier[] = ["bronze", "silver", "gold", "diamond"];
export const TIER_NAME: Record<Tier, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", diamond: "Diamond" };
export const RANK: Record<Tier, number> = { bronze: 0, silver: 1, gold: 2, diamond: 3 };
export const has = (level: PlanLevel | null | undefined, min: PlanLevel) => !!level && RANK[level] >= RANK[min];

/** US dollars. */
export interface TierPrice {
  month: number;
  year: number;
}
export const GOLD_PRICE: TierPrice = { month: 9.99, year: 79.99 };
export const DIAMOND_PRICE: TierPrice = { month: 79.99, year: 799.99 };
/** Free days on a first Silver or Gold plan (owner, 2026-12-30: "7-day trial ... $0 today"). Stripe is told by TCGEmpire src/lib/trial-config.ts. */
export const TRIAL_DAYS = 7;
/** SILVER'S NEXT RISE (owner, 1 January 2027: "We should make it like a 30% price rise", "increasing the price every 3 months"): US$5.99 / 49.99
 *  to US$7.79 / 64.99, and the Month Pass US$6.99 to US$8.99, for new members from 1 March 2027, 00:00 in Sydney. Members keep the price they
 *  joined at. The switch is by the clock, here and at the checkout (RiftCompare lib/premium.ts, OP Compare lib/plans.ts): change both or neither.
 *  The page promises a rise every three months, so the next one (1 June 2027) must be set here before 1 March. */
export const SILVER_NOW: TierPrice = { month: 5.99, year: 49.99 };
export const SILVER_NEXT: TierPrice = { month: 7.79, year: 64.99 };
export const RISE_AT = Date.UTC(2027, 1, 28, 13);
export const RISE_DAY = "1 March 2027";
/** The note about it shows from the day it was decided: what waiting costs is the reason to join now. */
export const RISE_NOTE_FROM = Date.UTC(2026, 11, 31, 13);
export const silverRisen = (now = Date.now()) => now >= RISE_AT;
export const riseNoteOn = (now = Date.now()) => now >= RISE_NOTE_FROM && !silverRisen(now);
/** What a new member pays for Silver now. */
export const silverPrice = (now = Date.now()): TierPrice => (silverRisen(now) ? SILVER_NEXT : SILVER_NOW);
export const passLine = (now = Date.now()) => [
  { id: "day", name: "Day", price: 0.99, days: 1 },
  { id: "week", name: "Week", price: 2.99, days: 7 },
  { id: "month", name: "Month", price: silverRisen(now) ? 8.99 : 6.99, days: 30 },
];

/** The anchor of a feature on the Premium dashboard; the header's list leads a visitor to it. */
export const featureId = (name: string) => `pf-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
export const usd = (n: number) => `$${n.toFixed(2)}`;

/** The rise, in the same words everywhere it is said. Every figure is worked out from the two prices above. */
export const RISE_HEADLINE = `Silver goes up ${Math.round((SILVER_NEXT.month / SILVER_NOW.month - 1) * 100)}% on ${RISE_DAY}.`;
export const RISE_LINE = `It is US${usd(SILVER_NOW.month)} a month today and US${usd(SILVER_NEXT.month)} from then, so waiting costs US${usd((SILVER_NEXT.month - SILVER_NOW.month) * 12)} more a year. The yearly plan goes from US${usd(SILVER_NOW.year)} to US${usd(SILVER_NEXT.year)}. The price for new members goes up every three months; yours stays the same for as long as you stay.`;
export const perMonth = (p: TierPrice) => Math.floor((p.year / 12) * 100) / 100;
export const yearSaving = (p: TierPrice) => Math.round((p.month * 12 - p.year) * 100) / 100;
export const savingPct = (p: TierPrice) => Math.round((yearSaving(p) / (p.month * 12)) * 100);

export type IconName =
  | "bars" | "gauge" | "steps" | "coin" | "box" | "gap" | "floor" | "flame" | "versus" | "report" | "shelf"
  | "bell" | "basket" | "chart" | "list" | "search" | "shield" | "eye" | "deck" | "star" | "book" | "pulse" | "tag";

export interface GoldTool {
  id: ToolId;
  tier: "gold" | "diamond";
  name: string;
  icon: IconName;
  /** One short line for menus and cards. */
  line: string;
  /** Under the page title. */
  intro: string;
  /** "How this is worked out". */
  how: string;
}

// Our own names and words (owner, 2026-12-25: rename whatever we take the idea of).
export const GOLD_TOOLS: readonly GoldTool[] = [
  {
    id: "movers", tier: "gold", name: "Movers Board", icon: "bars",
    line: "Every price that moved, by day, week or month",
    intro: "Everything that went up or down, over a day, a week or a month.",
    how: "We take the cheapest price at independent stores every day. The week and month compare the middle price of the last 7 days with the same 7 days before. Products with fewer than 3 stores in stock are left out, and so are jumps too big to be the market: those are usually one changed listing.",
  },
  {
    id: "momentum", tier: "gold", name: "Momentum Score", icon: "gauge",
    line: "One number from 0 to 100 for where a price is heading",
    intro: "One score from 0 to 100. Over 50 means prices are rising or stores are running out.",
    how: "70% of the score is the price move over 7 and 30 days, 30% is how many stores sold out in the last 14 days. 50 is flat. It describes what has happened, it is not a promise about what comes next.",
  },
  {
    id: "steady-climbers", tier: "gold", name: "Steady Climbers", icon: "steps",
    line: "Up week after week, not a one-day spike",
    intro: "Prices that rose in at least 3 of the last 4 weeks. Slow and steady, not one lucky day.",
    how: "Each week's middle price is compared with the week before. A product needs 3 rising weeks out of 4 and to be at least 3% up over the month.",
  },
  {
    id: "budget-risers", tier: "gold", name: "Budget Risers", icon: "coin",
    line: "Cheap picks that have started to climb",
    intro: "Low-priced products that gained 4% or more this week.",
    how: "Singles up to 5.00 and sealed up to 40.00 in your market's currency, in stock at 3 or more stores, with this week's middle price at least 4% over last week's.",
  },
  {
    id: "vanishing-stock", tier: "gold", name: "Vanishing Stock", icon: "box",
    line: "Selling out across stores right now",
    intro: "Fewer stores have these than two weeks ago. Stock usually goes before the price does.",
    how: "We count the independent stores with it in stock today and 14 days ago. A product shows when at least a quarter of them, and 2 or more, have sold out.",
  },
  {
    id: "price-gaps", tier: "gold", name: "Price Gaps", icon: "gap",
    line: "One store far below all the others",
    intro: "The cheapest store is at least 15% under the middle store. Worth a look before it is fixed.",
    how: "Today's cheapest price against the middle price of every store that has it, with 4 or more stores. Gaps over 45% are left out: those are usually a different version. Always check the listing and postage.",
  },
  {
    id: "floor-finder", tier: "gold", name: "Floor Finder", icon: "floor",
    line: "At or near the lowest price we have seen",
    intro: "Today's price is within 3% of the lowest we have on record.",
    how: "The lowest and highest daily price since we started recording this market, for products with at least 21 priced days and a real range between the two.",
  },
  {
    id: "set-heat", tier: "gold", name: "Set Heat", icon: "flame",
    line: "Which sets are warming up or cooling down",
    intro: "Every set's average move this week and this month, and how many of its products are rising.",
    how: "The plain average of the moves of each set's products we track, for sets with at least 3 of them.",
  },
  {
    id: "store-match-up", tier: "gold", name: "Store Match-up", icon: "versus",
    line: "Two stores head to head, product by product",
    intro: "Pick two stores and see who is cheaper on everything they both have.",
    how: "Only products both stores have in stock today. Postage is not included.",
  },
  {
    id: "store-report", tier: "diamond", name: "Store Pricing Report", icon: "report",
    line: "Your prices against every rival, ranked",
    intro: "Pick your store and see where you are cheapest, where you are close, and where you are losing the sale.",
    how: "Your in-stock price against every other store in the same market, refreshed after each import. Only public prices from each store's own site are used.",
  },
  {
    id: "stock-gaps", tier: "diamond", name: "Stock Gaps", icon: "shelf",
    line: "What rivals are selling that you don't stock",
    intro: "Products 3 or more other stores have in stock and yours doesn't, the widest-stocked first.",
    how: "Compared against what we read on your own store today. If something is missing, tell us and we fix how your store is read.",
  },
];

export const toolById = (id: string): GoldTool | undefined => GOLD_TOOLS.find((t) => t.id === id);

/** One line of a site's own (Silver) list: a page that already exists. */
export interface PlanFeature {
  name: string;
  line: string;
  icon: IconName;
  href: string;
  isNew?: boolean;
}
export type CompareCell = string | boolean;
export interface CompareGroup {
  title: string;
  rows: { name: string; cells: readonly [CompareCell, CompareCell, CompareCell, CompareCell] }[];
}

/** The rows every site shares, under its own Bronze and Silver rows. */
export const TOOL_COMPARE: CompareGroup[] = [
  { title: "Market tools", rows: GOLD_TOOLS.filter((t) => t.tier === "gold").map((t) => ({ name: t.name, cells: ["Top 5", "Top 5", true, true] as const })) },
  {
    title: "For game stores",
    rows: [
      ...GOLD_TOOLS.filter((t) => t.tier === "diamond").map((t) => ({ name: t.name, cells: [false, false, false, true] as const })),
      { name: "Verified mark on your store", cells: [false, false, false, true] as const },
    ],
  },
];
