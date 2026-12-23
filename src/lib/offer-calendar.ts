// The offer calendar (owner, 2026-11-28: "how do we continue this after that promotion ends … keep the banners going and the
// pop-ups going"). The Cyber Weekend bar and TCGplayer's sale card earned a record day, so once TCGplayer's sale ends
// (BF_MODE.end) the same bar and the same card keep running all year, carrying whatever is TRUE at the time: the season
// (Christmas, last orders, after Christmas, the new year, then everyday deals), an event a site names itself (a set's
// previews or release, with its own dates and page), and a standing offer of the partner's own. Never an invented
// discount, code, countdown or "ends soon": a line here states only what the partner's own help pages say, and only
// while it is true. Every date is checked against the clock in the browser too, so a page the CDN kept switches on time
// with no build. The same file in every site: change one, change all. PURE: tests/offer-calendar.test.ts.

import { BF_MODE } from "./bf-mode";

export type OfferPhase =
  | "christmas"
  | "greenMonday"
  | "lastOrders"
  | "boxingDay"
  | "afterChristmas"
  | "newYear"
  | "lunarNewYear"
  | "valentines"
  | "singlesDay"
  | "blackFriday"
  | "cyberMonday"
  | "everyday";

export const OFFER_PHASE_LABEL: Record<OfferPhase, string> = {
  christmas: "Merry Christmas",
  greenMonday: "Green Monday",
  lastOrders: "Last orders for Christmas",
  boxingDay: "Boxing Day sales",
  afterChristmas: "Boxing Week",
  newYear: "New Year",
  lunarNewYear: "Lunar New Year",
  valentines: "Valentine's Day",
  singlesDay: "Singles Day 11.11",
  blackFriday: "Black Friday",
  cyberMonday: "Cyber Monday",
  everyday: "Deals",
};

/** Short chip text for phones. */
export const OFFER_PHASE_SHORT: Record<OfferPhase, string> = {
  christmas: "Merry Christmas",
  greenMonday: "Green Monday",
  lastOrders: "Last orders",
  boxingDay: "Boxing Day",
  afterChristmas: "Boxing Week",
  newYear: "New Year",
  lunarNewYear: "Lunar New Year",
  valentines: "Valentine's",
  singlesDay: "11.11",
  blackFriday: "Black Friday",
  cyberMonday: "Cyber Monday",
  everyday: "Deals",
};

/** The calendar runs once Black Friday mode has ended; before that the sale bar and card have the slot. */
export function offerCalendarOn(now: number): boolean {
  return now >= BF_MODE.end;
}

/** Lunar New Year's day (New York date), from the published calendar; add the next years before they run out. */
export const LUNAR_NEW_YEAR: Record<number, string> = { 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03" };

/** The day of the month of the `n`th `weekday` (0 = Sunday) of `month` (1-12). */
function nthWeekday(year: number, month: number, weekday: number, n: number): number {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
}

/** New York's offset from UTC in winter, in minutes: the server's calendar (TCGplayer's own clock). */
export const NY_OFFSET_MINUTES = -300;

/**
 * The visitor's own offset from UTC in minutes, east positive (Sydney +660 in summer), read in the browser; New York's on the
 * server or when the browser will not say. Boxing Day starts at the visitor's own midnight (owner, 2026-12-13: "geared up for
 * Boxing Day sales"): read in New York time, Australia's Boxing Day bar only arrived at 4pm on the 26th.
 */
export function visitorOffset(): number {
  try {
    if (typeof window === "undefined") return NY_OFFSET_MINUTES;
    const o = -new Date().getTimezoneOffset();
    return Number.isFinite(o) && Math.abs(o) <= 14 * 60 ? o : NY_OFFSET_MINUTES;
  } catch {
    return NY_OFFSET_MINUTES;
  }
}

/**
 * The season, every year, read in New York time (TCGplayer's own clock; UTC-5 in winter) on the server, and in the visitor's
 * own time zone in the browser (pass visitorOffset()), so a named day starts at the visitor's own midnight. Only shopping days everyone
 * knows by name, each with a fixed rule, so nothing here needs a date to be announced first:
 * - Black Friday (the day after US Thanksgiving, the fourth Thursday of November) through the weekend, then Cyber Monday;
 *   in a year TCGplayer runs its own sale, BF_MODE has the slot first and this is only the fallback.
 * - Christmas from 1 December; Green Monday (the second Monday of December); last orders from 14 December (standard US
 *   delivery gets slow after mid-December); Boxing Day sales from the 24th to the 26th (owner, 2026-12-23: "leverage as much
 *   Boxing Day promotions as possible"; Amazon AU and many AU/UK shops open their Boxing Day sale on Christmas Eve), Boxing
 *   Week the 27th to the 31st; the new year (January sales) 1 to 7 January.
 * - Lunar New Year's day and the two after it (LUNAR_NEW_YEAR), Valentine's Day 9 to 14 February, Singles Day on 11 November.
 * - Everyday deals the rest of the year.
 * A sale whose dates its organiser announces each year (Prime Day, Click Frenzy, EOFY, a partner's own sale) is never
 * guessed here: it goes in as a site's OfferEvent, or BF_MODE, once the organiser has published it.
 */
export function offerPhase(now: number, offsetMinutes: number = NY_OFFSET_MINUTES): OfferPhase {
  const ny = new Date(now + offsetMinutes * 60_000);
  const y = ny.getUTCFullYear();
  const m = ny.getUTCMonth() + 1;
  const d = ny.getUTCDate();
  if (m === 11) {
    const friday = nthWeekday(y, 11, 4, 4) + 1;
    // The year BF_MODE ran TCGplayer's own sale, its end hands straight to Christmas (no second "Cyber Monday" chip).
    if (y <= new Date(BF_MODE.end).getUTCFullYear()) return d >= friday ? "christmas" : d === 11 ? "singlesDay" : "everyday";
    if (d >= friday && d < friday + 3) return "blackFriday";
    if (d === friday + 3) return "cyberMonday";
    if (d > friday + 3) return "christmas"; // after Cyber Monday, before New York's 1 December
    if (d === 11) return "singlesDay";
    return "everyday";
  }
  if (m === 12) {
    if (d >= 24 && d <= 26) return "boxingDay";
    if (d > 26) return "afterChristmas";
    if (d === nthWeekday(y, 12, 1, 2)) return "greenMonday";
    if (d >= 14) return "lastOrders";
    return "christmas";
  }
  const lny = LUNAR_NEW_YEAR[y];
  if (lny) {
    const start = Date.UTC(y, Number(lny.slice(0, 2)) - 1, Number(lny.slice(3)));
    const day = Date.UTC(y, m - 1, d);
    if (day >= start && day < start + 3 * 86400_000) return "lunarNewYear";
  }
  if (m === 1 && d <= 7) return "newYear";
  if (m === 2 && d >= 9 && d <= 14) return "valentines";
  return "everyday";
}

/** A site's own dated event (a set's previews, a release): it takes the chip and the bar while it runs. */
export type OfferEvent = {
  /** ISO times; the event shows from `from` (inclusive) to `to` (exclusive). */
  from: string;
  to: string;
  /** Chip text, e.g. "Legacy previews". */
  label: string;
  /** The bar's words, e.g. "Legacy preview season: pre-order prices across stores". */
  title: string;
  /** Our own page for it. */
  href: string;
};

export function activeEvent(events: readonly OfferEvent[] | undefined, now: number): OfferEvent | null {
  for (const e of events ?? []) if (now >= Date.parse(e.from) && now < Date.parse(e.to)) return e;
  return null;
}

/**
 * TCGplayer's standing offers, worded as TCGplayer's own help pages state them (checked 2026-11-28):
 * - "If your Direct package is over $50 (before taxes and fees), and you are in the United States, your entire order ships
 *   for free with TCGplayer Direct" (help.tcgplayer.com, "Buying from TCGplayer Direct").
 * Change a line only after reading the page again, and remove it the day the page stops saying it.
 */
export const TCGPLAYER_STANDING = {
  short: "Free US shipping over $50 with TCGplayer Direct",
  long: "TCGplayer Direct ships free in the US on orders over $50.",
};

/** The card's headline and line for each season, around TCGplayer's standing offer. Warm, never pushy (owner, 2026-12-02:
 * "make sites and ads a little more welcoming now that black friday is over and Christmas is coming up"). */
export const TCG_OFFER_COPY: Record<OfferPhase, { head: string; line: string }> = {
  christmas: { head: "Merry Christmas from all of us", line: `${TCGPLAYER_STANDING.long} A few gift ideas to get you started:` },
  greenMonday: { head: "Christmas gift ideas", line: `${TCGPLAYER_STANDING.long} A few gift ideas to get you started:` },
  lastOrders: { head: "Still shopping for Christmas?", line: `Check delivery times before you buy. ${TCGPLAYER_STANDING.long} A few ideas:` },
  boxingDay: { head: "Boxing Day sales", line: `Compare before you spend those gift cards. ${TCGPLAYER_STANDING.long} A few ideas:` },
  afterChristmas: { head: "Boxing Week sales", line: `Gift cards to spend? Compare first. ${TCGPLAYER_STANDING.long} A few ideas:` },
  newYear: { head: "Happy New Year", line: `${TCGPLAYER_STANDING.long} A few ideas to start the year:` },
  lunarNewYear: { head: "Happy Lunar New Year", line: `${TCGPLAYER_STANDING.long} A few ideas:` },
  valentines: { head: "A Valentine's gift they'll open", line: `${TCGPLAYER_STANDING.long} A few ideas:` },
  singlesDay: { head: "Shopping on 11.11?", line: `Compare first. ${TCGPLAYER_STANDING.long} A few ideas:` },
  blackFriday: { head: "Black Friday on TCGplayer", line: `Compare first. ${TCGPLAYER_STANDING.long} A few ideas:` },
  cyberMonday: { head: "Cyber Monday on TCGplayer", line: `Compare first. ${TCGPLAYER_STANDING.long} A few ideas:` },
  everyday: { head: "Free US shipping over $50", line: "On TCGplayer Direct orders. A few ideas:" },
};

/** A friendly heading for each season, for the deals card on the sites without TCGplayer. */
export const OFFER_WELCOME: Record<OfferPhase, string> = {
  christmas: "Christmas gift ideas, at today's prices",
  greenMonday: "Christmas gift ideas, at today's prices",
  lastOrders: "Still shopping for Christmas?",
  boxingDay: "Boxing Day sales, at today's prices",
  afterChristmas: "Boxing Week sales, at today's prices",
  newYear: "Happy New Year",
  lunarNewYear: "Happy Lunar New Year",
  valentines: "A little something for Valentine's Day",
  singlesDay: "Shopping on 11.11?",
  blackFriday: "Black Friday picks",
  cyberMonday: "Cyber Monday picks",
  everyday: "A few picks for you today",
};

/**
 * TCGplayer's recommended order-by date for US Christmas delivery on TCGplayer Direct: 11 December 2026 (TCGplayer's partner
 * contact, 2 Dec 2026). Held to the end of that day in New York. Set it again each year only from TCGplayer's own word.
 */
export const TCGPLAYER_XMAS_ORDER_BY = Date.UTC(2026, 11, 12, 5);
const XMAS_PHASES: readonly OfferPhase[] = ["christmas", "greenMonday", "lastOrders"];
const sameYear = (now: number) => new Date(now).getUTCFullYear() === new Date(TCGPLAYER_XMAS_ORDER_BY - 1).getUTCFullYear();

/** The bar's note on the card sites while TCGplayer's order-by date is ahead; null otherwise. */
export function tcgOrderByNote(phase: OfferPhase, now: number): string | null {
  if (!XMAS_PHASES.includes(phase) || !sameYear(now) || now >= TCGPLAYER_XMAS_ORDER_BY) return null;
  return "Order on TCGplayer Direct by Thu 11 Dec for US Christmas delivery";
}

/**
 * When the offer bar shows at all (owner, 2026-12-04, after the 3 Dec read: outside the sale the bar's paid button drew about one
 * click per 1,000 visitors and A$0 in 30 days; its value was sending people to the deals page while a sale was on). The bar
 * shows only while something dated is true: the site's own event, a named sale day (Black Friday, Cyber Monday, Boxing Day from
 * Christmas Eve, Boxing Week and the January sales' first week: owner, 2026-12-23),
 * or, on a TCGplayer site, TCGplayer's Christmas order-by date still ahead. Any other day there is no bar. PURE.
 */
export const OFFER_BAR_PHASES: readonly OfferPhase[] = ["blackFriday", "cyberMonday", "boxingDay", "afterChristmas", "newYear"];

export function offerBarDue(phase: OfferPhase, hasEvent: boolean, tcgplayer: boolean, now: number): boolean {
  return hasEvent || OFFER_BAR_PHASES.includes(phase) || (tcgplayer && tcgOrderByNote(phase, now) !== null);
}

/** The partner's paid button rides the bar only beside TCGplayer's order-by date (a dated reason to click), never on its own. */
export function offerBarPaid(phase: OfferPhase, hasEvent: boolean, tcgplayer: boolean, now: number): boolean {
  return tcgplayer && !hasEvent && tcgOrderByNote(phase, now) !== null;
}

/** The card's copy for a season, with TCGplayer's order-by date around Christmas. */
export function tcgOfferCopy(phase: OfferPhase, now: number): { head: string; line: string } {
  const base = TCG_OFFER_COPY[phase];
  if (!XMAS_PHASES.includes(phase) || !sameYear(now)) return base;
  if (now < TCGPLAYER_XMAS_ORDER_BY)
    return { head: base.head, line: `TCGplayer recommends ordering from TCGplayer Direct by Thursday 11 December for US Christmas delivery. ${TCGPLAYER_STANDING.long} A few gift ideas:` };
  return { head: "Still shopping for Christmas?", line: `TCGplayer's recommended US order date for Christmas (11 December) has passed, so check delivery times before you buy. ${TCGPLAYER_STANDING.long} A few ideas:` };
}

/** How long the card's ✕ keeps it away once the sale is over: a week, then once a visit again. */
export const OFFER_CLOSE_DAYS = 7;
