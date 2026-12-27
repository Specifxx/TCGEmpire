import { addDays, toDisplay, type DayAmount } from "./core";
import { LAG_DAYS } from "./overview";

// DAILY PROFIT (2026-12-27, owner: "averages out all of our costs over the last 30 days and then subtracts like the
// earnings"). DECISIONS.md, "Daily profit is a day's earnings less the 30-day average cost". A bill lands on one day but
// pays for many, so a day's own costs say little; here every day carries the same share of ALL costs of the last 30 days,
// one-off bills included. The 30 days end today, as the overview's "Profit, 30 days" does, so the two always agree.
// Pure: the page and the owner's email pass in what they already loaded, so they can't show two answers for one day.

export const PROFIT_DAYS = 30;

export interface ProfitDay {
  day: string;
  earned: number;
  /** The average daily cost: the same on every day. */
  cost: number;
  profit: number;
  /** The networks are still adding sales to it, so its profit reads low. */
  filling: boolean;
}

export interface DailyProfit {
  /** Oldest first; the last one is today. */
  days: ProfitDay[];
  /** Over the whole 30 days, exact; the per-day figures are these divided by 30. */
  earned: number;
  cost: number;
  earnedPerDay: number;
  costPerDay: number;
  profitPerDay: number;
  /** The newest seven days the networks have finished with. */
  settledWeek: { from: string; to: string; profitPerDay: number };
  /** Finished days that made more than they cost, of all finished days. */
  inProfit: number;
  settled: number;
  /** What the average is made of, largest first. */
  costs: { key: string; label: string; cents: number; perDay: number }[];
}

type Rows = { days: readonly DayAmount[] };

export function dailyProfit(p: { sources: readonly Rows[]; costs: readonly (Rows & { key: string; label: string })[]; today: string; display: string }): DailyProfit {
  const { today, display } = p;
  const from = addDays(today, 1 - PROFIT_DAYS);
  const inWindow = (r: Rows) => r.days.filter((d) => d.day >= from && d.day <= today);
  const cents = (d: DayAmount) => toDisplay(d.cents, d.currency, display);
  const perDay = (total: number) => Math.round(total / PROFIT_DAYS);

  const costs = p.costs
    .map((c) => ({ key: c.key, label: c.label, cents: inWindow(c).reduce((n, d) => n + cents(d), 0) }))
    .filter((c) => c.cents)
    .sort((a, b) => b.cents - a.cents)
    .map((c) => ({ ...c, perDay: perDay(c.cents) }));
  const cost = costs.reduce((n, c) => n + c.cents, 0);
  const costPerDay = perDay(cost);

  const byDay = new Map<string, number>();
  for (const s of p.sources) for (const d of inWindow(s)) byDay.set(d.day, (byDay.get(d.day) ?? 0) + cents(d));
  const settledTo = addDays(today, -LAG_DAYS);
  const days = Array.from({ length: PROFIT_DAYS }, (_, i): ProfitDay => {
    const day = addDays(from, i);
    const earned = byDay.get(day) ?? 0;
    return { day, earned, cost: costPerDay, profit: earned - costPerDay, filling: day > settledTo };
  });
  const earned = days.reduce((n, d) => n + d.earned, 0);
  const settled = days.filter((d) => !d.filling);
  const week = settled.slice(-7);
  return {
    days,
    earned,
    cost,
    earnedPerDay: perDay(earned),
    costPerDay,
    profitPerDay: perDay(earned - cost),
    settledWeek: { from: week[0].day, to: settledTo, profitPerDay: Math.round(week.reduce((n, d) => n + d.profit, 0) / week.length) },
    inProfit: settled.filter((d) => d.profit > 0).length,
    settled: settled.length,
    costs,
  };
}
