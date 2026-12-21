// QUICK VIEW HEADLINE OFFER (owner's recovery brief, 2026-12-20): the card quick view's "Cheapest price" box named a
// price with no way to act on it, and Rift's mobile share of visitors clicking Buy fell from 21.4% to 15.9% in the week
// to 19 Dec. The box now names the ONE offer behind the lowest item price in this market and links straight to it.
//
// Pure, so it is tested without a browser (tests/quick-offer.test.ts). The rules:
// - Candidates are the modal's own `inStock` rows (this market, in stock, converted reference prices already removed)
//   plus, in Australia only, Fetch TCG's live rows (the caller passes [] elsewhere).
// - Lowest ITEM price wins, the comparison's own rule. A tie goes to the row with known postage, lower first; unknown
//   postage is never read as free, so it ranks after any known figure. A remaining tie keeps the comparison's order,
//   and a comparison row beats a Fetch row (whose postage is never known).
// - A row is a candidate only with a positive, finite item price and an absolute http(s) destination: a "#" from
//   affiliateUrl's empty-url guard, or anything relative, is never a buy button.
// - The returned destination is the row's own buyHref (already affiliate-wrapped by the caller, the same string the row's
//   button and Paid-link tag test), so the headline can never link a different offer than the one it prices.
import type { FetchRow } from "./fetchtcg";

export interface QuickOfferRow {
  retailer: string;
  retailerName: string;
  priceCents: number;
  /** Postage in cents: 0 = known free, null = unknown. */
  ship: number | null;
  condition: string | null;
  isFoil: boolean;
  buyHref: string;
}

export interface QuickOffer extends QuickOfferRow {
  source: "comparison" | "fetch";
}

export function validOfferHref(href: unknown): href is string {
  if (typeof href !== "string" || href.length === 0) return false;
  try {
    const u = new URL(href);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export const validPriceCents = (p: unknown): p is number => typeof p === "number" && Number.isFinite(p) && p > 0;

const validShip = (s: unknown): number | null => (typeof s === "number" && Number.isFinite(s) && s >= 0 ? s : null);

/** Negative when `a` should headline before `b`. */
function compareOffers(a: QuickOffer, b: QuickOffer): number {
  if (a.priceCents !== b.priceCents) return a.priceCents - b.priceCents;
  if (a.ship != null && b.ship != null && a.ship !== b.ship) return a.ship - b.ship;
  if (a.ship != null && b.ship == null) return -1;
  if (a.ship == null && b.ship != null) return 1;
  return 0;
}

export function quickOffer(
  rows: readonly QuickOfferRow[],
  localFetch: readonly FetchRow[],
  fetchLink: (url: string) => string,
): QuickOffer | null {
  const candidates: QuickOffer[] = [];
  for (const r of rows) {
    if (!validPriceCents(r.priceCents) || !validOfferHref(r.buyHref)) continue;
    candidates.push({ ...r, ship: validShip(r.ship), source: "comparison" });
  }
  for (const f of localFetch) {
    if (!validPriceCents(f.priceCents) || !f.url) continue;
    const buyHref = fetchLink(f.url);
    if (!validOfferHref(buyHref)) continue;
    candidates.push({
      retailer: "fetchtcg",
      retailerName: "Fetch TCG",
      priceCents: f.priceCents,
      ship: null,
      condition: f.condition ?? null,
      isFoil: f.finish === "Foil",
      buyHref,
      source: "fetch",
    });
  }
  let best: QuickOffer | null = null;
  // Strictly-better replaces, so equal offers keep their first (comparison) position.
  for (const c of candidates) if (!best || compareOffers(c, best) < 0) best = c;
  return best;
}

/** The postage line under the headline price, in words. Unknown postage is never called free. */
export function postageLabel(ship: number | null, fmt: (cents: number) => string): string {
  if (ship == null) return "+ postage at checkout";
  if (ship === 0) return "Free postage";
  return `+ ${fmt(ship)} postage`;
}
