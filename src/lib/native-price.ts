import { COUNTRIES, type Country } from "./country";
import { USD_TO } from "./fx";

// A seller's own currency (owner, 2026-12-25: "you can only buy it in USD and it ships to Australia. We should keep the USD there. Like
// we should indicate it like in the native currency"). TCGplayer charges US$ everywhere, but its UK, SG, CA and EU rows are stored
// converted (lib/tcgplayer.ts), so that they can be ranked among local stores. The row still ranks by that figure; what the visitor
// reads, and what goes in the cart, is the US$ price. Client-safe: no env read of its own, no database.

export interface NativeRow {
  retailer: string;
  country: string;
  priceCents: number;
  isFoil: boolean;
}

/**
 * TCGplayer's US$ cents behind a converted row, or null when the row is not one (or its US$ price can't be told to the cent, and the row
 * then reads as before). Taken from the card's own US row when that converts to exactly this figure, else worked back through the rate.
 */
export function nativeUsdCents(p: NativeRow, rows: readonly NativeRow[]): number | null {
  if (!p.retailer.startsWith("tcgplayer") || !(p.priceCents > 0)) return null;
  const currency = COUNTRIES[p.country as Country]?.currency;
  const fx = currency && currency !== "USD" ? USD_TO[currency] : undefined;
  if (!fx) return null;
  const us = rows.find((r) => r.retailer === "tcgplayer" && r.country === "US" && r.isFoil === p.isFoil && Math.round(r.priceCents * fx) === p.priceCents);
  if (us) return us.priceCents;
  const guess = Math.round(p.priceCents / fx);
  const fits = [guess - 1, guess, guess + 1].filter((c) => Math.round(c * fx) === p.priceCents);
  return fits.length === 1 ? fits[0] : null;
}

/** A converted row's own US$ postage: the same rate, to the cent it was rounded from, or null when that can't be told. */
export function nativeUsdShip(p: NativeRow, shipCents: number | null): number | null {
  if (!shipCents) return shipCents;
  return nativeUsdCents({ ...p, priceCents: shipCents }, []);
}
