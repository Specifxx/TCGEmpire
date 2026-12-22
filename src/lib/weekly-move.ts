// WHICH WEEKLY CHANGES ARE PRICE MOVES (2026-12-22, DECISIONS.md "The week's movers are cards whose price moved").
//
// A card's daily series is one number: the cheapest copy in any shop that day. When that one copy sells, the next one up
// becomes the number; when a shop lists a damaged or wrongly named copy, that becomes the number for as long as it stands.
// Neither is the market moving, and both headed the week's lists. On 22 December "Edge of Night" was up 299%: a US$2.63
// copy had sold, and TCGplayer's market price had stood between US$10 and 11 all week.
//
// So a card enters a list of the week's changes only when its change is a move:
//   • made in steps: no single day of the last ten carries more than 60% of it; or
//   • in one step, and TCGplayer's market price (what copies really sold for) says the same thing.
// A card with neither sits out of the lists. Its price, its chart and its page are not touched.
//
// Pure, no imports: prices are any one currency's cents, both series in the same one, oldest first.

export type MovePoint = { t: number; v: number };

/** The price it is measured from (a real recorded one), and the signed change in per cent. */
export type WeeklyMove = { refCents: number; pct: number };

const DAY_MS = 86_400_000;
/** "A week ago" is the middle price of the days four to ten back: seven, and three on either side. */
const WEEK_AGO_FROM = 4;
const WEEK_AGO_TO = 10;
/** The largest part of a move (in logs) one day may carry when nothing else vouches for it. */
const ONE_DAY_SHARE = 0.6;
/** A rise is backed when the market price rose too, by at least this part of it (in logs). */
const MARKET_SHARE = 0.2;
/** Under half the market price is a stray copy, never a price the card had. */
const STRAY_BELOW = 0.5;
/** A price that rises day after day may trail a market that has just jumped, so there only under a third is stray. */
const STRAY_BELOW_IN_STEPS = 1 / 3;
/** Over one and a half times it, nobody was buying there. */
const STRAY_ABOVE = 1.5;
/** A market price older than this says nothing about today. */
const MARKET_FRESH_DAYS = 2;
/** A recent high is a price the card had on at least this many days: one dear listing is not a high. */
const HIGH_DAYS = 3;
/** Fewer days than this are no history to have a high in. */
const HIGH_MIN_POINTS = 5;

const daysBack = (t: number, newest: number) => Math.round((newest - t) / DAY_MS);

/** The lower of the middle values: a price that was really recorded, never an average of two. */
function middle(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[(sorted.length - 1) >> 1];
}

function aroundWeekAgo(points: readonly MovePoint[], newest: number): number | null {
  const week = points.filter((p) => {
    const d = daysBack(p.t, newest);
    return d >= WEEK_AGO_FROM && d <= WEEK_AGO_TO;
  });
  return middle(week.map((p) => p.v));
}

/** No single day carries more than ONE_DAY_SHARE of the change from `from` to `to`. */
function inSteps(points: readonly MovePoint[], from: number, to: number): boolean {
  const whole = Math.log(to / from);
  const sign = whole > 0 ? 1 : -1;
  let biggest = 0;
  for (let i = 1; i < points.length; i++) biggest = Math.max(biggest, sign * Math.log(points[i].v / points[i - 1].v));
  return biggest <= ONE_DAY_SHARE * Math.abs(whole) + 1e-9;
}

/** TCGplayer's market price at both ends of the week, or null when it does not cover them. */
function marketEnds(market: readonly MovePoint[], newest: number): { then: number; now: number } | null {
  const known = market.filter((p) => p.t <= newest && p.v > 0);
  const last = known[known.length - 1];
  if (!last || daysBack(last.t, newest) > MARKET_FRESH_DAYS) return null;
  const then = aroundWeekAgo(known, newest);
  return then == null ? null : { then, now: last.v };
}

/**
 * The card's move over the past week, or null when there is none to show: no price recorded around a week ago, no change,
 * or a change that is one copy coming or going.
 */
export function weeklyMove(points: readonly MovePoint[], market: readonly MovePoint[] = []): WeeklyMove | null {
  const last = points[points.length - 1];
  if (!last || last.v <= 0) return null;
  const refCents = aroundWeekAgo(points, last.t);
  if (refCents == null || refCents <= 0 || refCents === last.v) return null;
  const move: WeeklyMove = { refCents, pct: ((last.v - refCents) / refCents) * 100 };
  const steps = inSteps(points.filter((p) => daysBack(p.t, last.t) <= WEEK_AGO_TO), refCents, last.v);
  const sold = marketEnds(market, last.t);
  if (last.v > refCents) {
    if (steps) return sold && refCents < STRAY_BELOW_IN_STEPS * sold.then ? null : move;
    const backed = !!sold && Math.log(sold.now / sold.then) >= MARKET_SHARE * Math.log(last.v / refCents);
    return backed && refCents >= STRAY_BELOW * sold.then ? move : null;
  }
  // A drop in one step is real when both prices are: a visitor can buy at the new one today.
  const real = !!sold && last.v >= STRAY_BELOW * sold.now && refCents <= STRAY_ABOVE * sold.then;
  return steps || real ? move : null;
}

/**
 * How far the card stands below its recent high, the best-value list, or null. The high is a price it had on at least
 * three days of the window, and the same two checks hold: a high nobody bought at and a stray copy today are not value.
 */
export function belowRecentHigh(points: readonly MovePoint[], market: readonly MovePoint[] = []): { highCents: number; pct: number } | null {
  const last = points[points.length - 1];
  if (!last || last.v <= 0 || points.length < HIGH_MIN_POINTS) return null;
  const highCents = [...points].sort((a, b) => b.v - a.v)[HIGH_DAYS - 1].v;
  if (highCents <= last.v) return null;
  const sold = marketEnds(market, last.t);
  if (sold) {
    if (highCents > STRAY_ABOVE * Math.max(sold.then, sold.now)) return null;
    if (last.v < STRAY_BELOW * sold.now && !inSteps(points, highCents, last.v)) return null;
  } else if (!inSteps(points, highCents, last.v)) {
    return null;
  }
  return { highCents, pct: ((highCents - last.v) / highCents) * 100 };
}
