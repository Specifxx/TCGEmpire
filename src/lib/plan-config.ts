// What the plan page, the Premium menu and the Gold tools say on THIS site (lib/plans.ts holds what every site shares).
// Numbers come from the constants the code enforces, never typed here.
import { DECK_WATCH_LIMIT } from "./alert-limits";
import { FREE_BULK_LINES } from "./deck";
import { FREE_HISTORY_DAYS } from "./history-access";
import { FREE_PLANS_PER_MONTH } from "./basket-meter";
import type { CompareGroup, PlanFeature } from "./plans";

export const PLAN_SITE = {
  key: "rift",
  name: "RiftCompare",
  headline: "Know when to buy, and when to wait",
  subline: "Daily price tools, alerts and buying plans for Riftbound, built from the real prices of independent stores.",
  plansHref: "/premium",
  /** Where the tools live. `region` is only used on sites with the market in the URL. */
  toolHref: (id: string, _region?: string) => `/premium/${id}`,
  dataUrl: (market: string) => `/api/gold/${market}`,
  /** Where a product link goes for the market shown. */
  itemHref: (href: string, _region?: string) => href,
  kinds: ["single", "sealed"] as const,
  silver: [
    { name: "Full Price History", line: "Every price we have on record, not just the last 7 days", icon: "chart", href: "" },
    { name: "Market Insights", line: "Where prices may go next, back-tested", icon: "pulse", href: "/market/insights" },
    { name: "Deal Finder", line: "Every deal below market, not just the top 3", icon: "tag", href: "/tools/deal-finder" },
    { name: "Best Basket", line: "The cheapest delivered order for a whole list", icon: "basket", href: "/tools/best-basket" },
    { name: "Price Alerts", line: "An email when a card or box hits your price", icon: "bell", href: "/alerts" },
    { name: "Rising Cards", line: "The full list of cards on the way up", icon: "chart", href: "/tools/rising" },
    { name: "Demand Finder", line: "What players are searching for this week", icon: "search", href: "/tools/demand" },
  ] satisfies PlanFeature[] as PlanFeature[],
  bullets: {
    bronze: ["Compare prices at every store", "Watch cards and track your binder", "1 target-price alert", "Top rows of every Premium tool"],
    silver: ["Unlimited price and restock alerts", "Best Basket: the cheapest delivered order", "Every deal, riser and insight in full", "Full price history with CSV", "No pop-up ads"],
    gold: ["Everything in Silver", "Every price move, by day, week or month", "What is selling out, and what is at its lowest", "Stores priced well below the rest", "CSV download of every list"],
    diamond: ["Everything in Gold", "Your prices ranked against every rival", "Stock Gaps: what you should be selling", "What buyers search for, week by week", "Verified mark on your store"],
  },
  compare: [
    {
      title: "Prices and alerts",
      rows: [
        { name: "Compare prices at every store", cells: [true, true, true, true] },
        { name: "Watchlist and binder", cells: [true, true, true, true] },
        { name: "Target-price alerts", cells: ["1", "Unlimited", "Unlimited", "Unlimited"] },
        { name: "Sealed restock alerts", cells: ["1", "Unlimited", "Unlimited", "Unlimited"] },
        { name: "Deck price watch", cells: [false, `${DECK_WATCH_LIMIT} decks`, `${DECK_WATCH_LIMIT} decks`, `${DECK_WATCH_LIMIT} decks`] },
        { name: "No pop-up ads", cells: [false, true, true, true] },
      ],
    },
    {
      title: "Buying and tracking",
      rows: [
        { name: "Best Basket plans", cells: [`${FREE_PLANS_PER_MONTH} a month`, "Unlimited", "Unlimited", "Unlimited"] },
        { name: "Bulk price a list", cells: [`${FREE_BULK_LINES} lines`, true, true, true] },
        { name: "Deal Finder, Rising Cards, Demand Finder", cells: ["Top 3", true, true, true] },
        { name: "Market Insights", cells: ["Top 3", true, true, true] },
        { name: "Price history", cells: [`${FREE_HISTORY_DAYS} days`, "All, with CSV", "All, with CSV", "All, with CSV"] },
      ],
    },
  ] as CompareGroup[],
};
