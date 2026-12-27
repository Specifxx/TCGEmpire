import { formatMoney } from "../format";
import { dailyProfit } from "./daily-profit";

// EACH DAY'S PROFIT OR LOSS IN THE OWNER'S EMAIL (2026-12-26, owner: "We've been making straight losses for the past
// couple days"). The sum is daily-profit.ts, the one the Daily profit tab shows, so the two never disagree.
// PURE: the growth report loads the figures; its log and response never carry them.

const DISPLAY = "AUD";
/** Days listed, today included. */
export const LEDGER_DAYS = 14;

type Input = Parameters<typeof dailyProfit>[0];

/** `unread`: costs that could not be read, so the average is too low and the profit too high. */
export function dailyLedgerText(p: Pick<Input, "sources" | "costs" | "today"> & { unread?: readonly string[] }): string {
  const money = (c: number) => formatMoney(c, DISPLAY);
  const r = dailyProfit({ sources: p.sources, costs: p.costs, today: p.today, display: DISPLAY });
  return [
    "DAY BY DAY (Sydney days: earned less the average daily cost of the last 30 days, every bill included)",
    `  Average cost a day: ${money(r.costPerDay)}`,
    ...(p.unread?.length ? [`  Could not read: ${p.unread.join(", ")}. The real cost is higher, so profit reads too high.`] : []),
    `  Profit a day, ${r.settledWeek.from} to ${r.settledWeek.to}: ${money(r.settledWeek.profitPerDay)}; over all 30 days: ${money(r.profitPerDay)}`,
    ...r.days.slice(-LEDGER_DAYS).map((d) => `  ${d.day}: ${money(d.earned)} - ${money(d.cost)} = ${money(d.profit)}${d.filling ? " (still filling)" : ""}`),
  ].join("\n");
}
