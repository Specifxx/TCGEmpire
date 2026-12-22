// "Too cheap to be true" guard for store singles (owner, 2026-11-02; docs/store-vetting.md).
//
// A store price far under the card's market price is, in order of likelihood: a
// wrong match (another printing, a proxy, a Japanese copy), a typo, or a shop that
// does not intend to ship. None of those is a deal a buyer should be sent to, so
// the importer drops it rather than headline it as "cheapest". The engine sites
// (Gundam, Lorcana, YGO, Cyberpunk) use the same quarter-of-TCGplayer rule.
//
// Only above a US$2 reference: under it a bulk card's TCGplayer figure is noise
// and a store's 10c price is real. Damaged and heavily played copies are exempt:
// a fair price for one can sit under a quarter of the Near Mint market.
import { USD_TO } from "./fx";

export const TOO_CHEAP_SHARE = 0.25;
export const TOO_CHEAP_MIN_REF_USD_CENTS = 200;

/**
 * What a metal prize card (lib/metal-cards.ts) is taken to be worth while nobody has priced it.
 *
 * TCGplayer has a price for 46 of the 86 metal cards. The other 40 had nothing to
 * be judged against, so a shop's filler price stood on the page of a card worth
 * thousands: 218 rows at US$5 or less on 22 Dec 2026, "Now US$4.55" on the metal
 * Garen. The cheapest metal card TCGplayer prices is US$817, the cheapest real
 * asking price anywhere US$719, and there was nothing at all between US$5 and
 * that. US$600 sits under every real one; the guard drops what is under a quarter
 * of it.
 */
export const METAL_REF_USD_CENTS = 600_00;

/** True when a store price (in `currency` cents) is under a quarter of the TCGplayer US market price. Pure. */
export function implausiblyCheap(priceCents: number, currency: string, tcgUsdCents: number | null | undefined, condition?: string | null): boolean {
  if (!tcgUsdCents || tcgUsdCents < TOO_CHEAP_MIN_REF_USD_CENTS) return false;
  if (condition && /damag|heav|\bhp\b|poor/i.test(condition)) return false;
  const rate = USD_TO[currency];
  if (!rate) return false;
  const usd = priceCents / rate;
  return usd < tcgUsdCents * TOO_CHEAP_SHARE;
}
