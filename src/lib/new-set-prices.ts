// HOW FAST A NEW SET'S PRICES FALL (2026-12-22). One measured example, read by the box calculator, its page and the
// "Is this box worth it?" card, so nobody buys a box of a set in its first weeks on card prices that won't last.
//
// The rows are Radiance's as they happened, not a forecast. They come from this repository's own daily snapshots
// (data/public at the last commit of each UTC day): every Radiance card's TCGplayer US market price that day, run through
// lib/box-ev.ts exactly as the calculator does, beside the cheapest Radiance Booster Box in stock at an independent US
// store in the same snapshot. Nothing earlier can be measured this way (the snapshots began in October 2026), and a later
// set can replace the rows once it has two months of its own.
import { setByCode, streetDateStartMs } from "./constants";
import { formatMoney } from "./format";
import { convertUsdCents } from "./fx";

export interface NewSetPriceRow {
  /** How long before or after the street date, as the table says it. */
  when: string;
  /** The day the prices were read (UTC). */
  day: string;
  /** The cards of an average box, by the calculator's default model. */
  cardsUsdCents: number;
  /** The cheapest box at an independent US store. */
  boxUsdCents: number;
}

export const NEW_SET_EXAMPLE = {
  setCode: "RAD",
  rows: [
    { when: "Day before release", day: "2026-10-22", cardsUsdCents: 37549, boxUsdCents: 13955 },
    { when: "Release day", day: "2026-10-23", cardsUsdCents: 27967, boxUsdCents: 13859 },
    { when: "Next day", day: "2026-10-24", cardsUsdCents: 15250, boxUsdCents: 11999 },
    { when: "A week later", day: "2026-10-30", cardsUsdCents: 12359, boxUsdCents: 10999 },
    { when: "Two weeks later", day: "2026-11-06", cardsUsdCents: 11082, boxUsdCents: 10199 },
    { when: "A month later", day: "2026-11-22", cardsUsdCents: 9393, boxUsdCents: 9299 },
    { when: "Two months later", day: "2026-12-20", cardsUsdCents: 7998, boxUsdCents: 8495 },
  ] satisfies NewSetPriceRow[],
} as const;

export const EXAMPLE_NAME = setByCode(NEW_SET_EXAMPLE.setCode)?.name ?? "";
const rowFor = (when: (typeof NEW_SET_EXAMPLE.rows)[number]["when"]) => NEW_SET_EXAMPLE.rows.find((r) => r.when === when)!;
const RELEASE_DAY = rowFor("Release day");
const A_WEEK = rowFor("A week later");
const A_MONTH = rowFor("A month later");

/** What the table shows, in one sentence, worked out from the rows so the two can't disagree. */
export function newSetFallInWords(): string {
  const ahead = (r: NewSetPriceRow) => Math.round((r.cardsUsdCents / r.boxUsdCents - 1) * 100);
  const say = (pct: number) => (Math.abs(pct) <= 2 ? "level with it" : pct > 0 ? `${pct}% above it` : `${-pct}% below it`);
  const times = Math.round((RELEASE_DAY.cardsUsdCents / RELEASE_DAY.boxUsdCents) * 10) / 10;
  return `On release day the cards in an average ${EXAMPLE_NAME} box added up to ${times === 2 ? "twice" : `${times} times`} the price of the box. A week later they were ${say(ahead(A_WEEK))}, and after a month ${say(ahead(A_MONTH))}.`;
}

/**
 * A set counts as new for its first 30 days. A Radiance box's cards lost 45% on the day after release and were down two
 * thirds after 30 days; from then on they lost about half a percent a day.
 */
export const NEW_SET_DAYS = 30;

export function isNewSet(setCode: string | null | undefined, now: Date = new Date()): boolean {
  const age = now.getTime() - streetDateStartMs(setCode ? setByCode(setCode)?.releasedOn : null);
  return age >= 0 && age < NEW_SET_DAYS * 86_400_000;
}

/** US cents in one currency, to the whole dollar or pound: "US$280". These are averages, so cents would be false precision. */
export function wholeMoney(usdCents: number, currency: string = "USD"): string {
  return formatMoney(Math.round(convertUsdCents(usdCents, currency) / 100) * 100, currency).replace(/\.00$/, "");
}

/** What stands beside a new set's box value in place of a verdict: the short of it, then why, in the visitor's currency. */
export const NEW_SET_LEAD = "Don't count on this number yet.";
export function newSetWarning(setName: string, currency: string = "USD"): string {
  return `${setName} is new, and a new set's card prices fall fast: the cards in an average ${EXAMPLE_NAME} box went from ${wholeMoney(RELEASE_DAY.cardsUsdCents, currency)} on release day to ${wholeMoney(A_WEEK.cardsUsdCents, currency)} a week later.`;
}
