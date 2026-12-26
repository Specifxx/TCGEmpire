import { formatMoney } from "../format";
import { addDays, toDisplay, type CostEntry, type DayAmount, type SourceResult } from "./core";

// EACH DAY'S PROFIT OR LOSS (2026-12-26, owner: "We've been making straight losses for the past couple days").
// The dashboard's cost of a day holds whatever bill landed on it, so a yearly domain or the monthly AI plan makes
// one day look terrible and the others too good. Here a day carries what the business really costs to run: that
// day's Vercel usage, plus every monthly and yearly entry spread over its period. A bill logged as one-off whose
// label names its own period ("Claude plan invoice 2026-12 (Ultra, 21 Dec to 21 Jan; ...)") is spread over it too:
// the AI plan is logged that way each month, and leaving it out hid about a third of a day's cost. Other one-off
// bills are listed apart.
//
// PURE: the growth report loads the figures; its log and response never carry them.

const DISPLAY = "AUD";
const MONTH = 365 / 12;
/** Networks still add sales to a day for up to two days after it. */
export const FILLING_DAYS = 2;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The days a label's own period covers ("21 Dec to 21 Jan", last day not included), counted from the year the bill
 *  is dated in; null when the label names none. */
export function labelPeriod(label: string, billed: string): { from: string; to: string; days: number } | null {
  const m = label.match(/\b(\d{1,2}) ([A-Z][a-z]{2}) to (\d{1,2}) ([A-Z][a-z]{2})\b/);
  if (!m) return null;
  const [a, b] = [MONTHS.indexOf(m[2]), MONTHS.indexOf(m[4])];
  if (a < 0 || b < 0) return null;
  const year = Number(billed.slice(0, 4));
  const day = (y: number, month: number, d: string) => `${y}-${String(month + 1).padStart(2, "0")}-${d.padStart(2, "0")}`;
  const from = day(year, a, m[1]);
  const to = day(year, b, m[3]) > from ? day(year, b, m[3]) : day(year + 1, b, m[3]);
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  return days > 0 ? { from, to, days } : null;
}

export interface LedgerCost {
  key: string;
  days: readonly DayAmount[];
  entry?: Pick<CostEntry, "label" | "amountCents" | "currency" | "startDay" | "endDay" | "recurrence">;
}

export interface LedgerDay {
  day: string;
  earned: number;
  usage: number;
  /** False when the hosting bill has no line for the day yet, so its cost is still to come. */
  usageIn: boolean;
  /** Monthly and yearly entries, and bills that name their period, spread evenly over it. */
  plans: number;
  net: number;
  /** The networks are still adding to it. */
  filling: boolean;
  /** One-off bills dated that day: shown beside the running result, never in it. */
  oneOff: { label: string; cents: number }[];
}

export function dailyLedger(sources: readonly Pick<SourceResult, "days">[], costs: readonly LedgerCost[], today: string, n = 14): LedgerDay[] {
  const on = (rows: readonly DayAmount[], day: string) => rows.reduce((t, d) => t + (d.day === day ? toDisplay(d.cents, d.currency, DISPLAY) : 0), 0);
  const automatic = costs.filter((c) => !c.entry);
  // An entry the billing API replaced (a "Vercel invoice") has no days left in the window, so it is not spread either.
  const entries = costs.filter((c) => c.entry).map((c) => ({ ...c.entry!, days: c.days }));
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, i - n);
    const earned = sources.reduce((t, s) => t + on(s.days, day), 0);
    const usage = automatic.reduce((t, c) => t + on(c.days, day), 0);
    const usageIn = automatic.some((c) => c.days.some((d) => d.day === day));
    let plans = 0;
    const oneOff: LedgerDay["oneOff"] = [];
    for (const e of entries) {
      if (e.recurrence === "once") {
        const period = labelPeriod(e.label, e.startDay);
        if (period) {
          if (day >= period.from && day < period.to) plans += toDisplay(e.amountCents, e.currency, DISPLAY) / period.days;
          continue;
        }
        const cents = on(e.days, day);
        if (cents) oneOff.push({ label: e.label, cents });
        continue;
      }
      const span = e.recurrence === "yearly" ? 365 : MONTH;
      const charge = e.days.filter((d) => d.day <= day).pop();
      // Running while its last charge still covers the day: an ended plan is paid to the end of its period.
      if (charge && day < addDays(charge.day, Math.ceil(span))) plans += toDisplay(charge.cents, charge.currency, DISPLAY) / span;
    }
    plans = Math.round(plans);
    return { day, earned, usage, usageIn, plans, net: earned - usage - plans, filling: i >= n - FILLING_DAYS, oneOff };
  });
}

export function dailyLedgerText(rows: readonly LedgerDay[]): string {
  const money = (c: number) => formatMoney(c, DISPLAY);
  return [
    `DAY BY DAY (Sydney days: earned - usage - plans spread per day = net; the last ${FILLING_DAYS} are still filling)`,
    ...rows.map((r) => {
      const bills = r.oneOff.length ? ` | one-off bills: ${r.oneOff.map((o) => `${o.label} ${money(o.cents)}`).join(", ")}` : "";
      return `  ${r.day}: ${money(r.earned)} - ${money(r.usage)} - ${money(r.plans)} = ${money(r.net)}${r.filling ? " (still filling)" : ""}${r.usageIn ? "" : " (hosting not in yet)"}${bills}`;
    }),
  ].join("\n");
}
