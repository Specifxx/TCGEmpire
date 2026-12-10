// Canonical approximate foreign-exchange rates — the single source of truth for the
// site's reference-price currency conversions. These are indicative ONLY: real
// checkout is always billed in the store's own currency, and any figure converted
// through here is a reference/market price, never a quote. Kept deliberately crude
// and hand-refreshed (exact FX doesn't matter for a comparison anchor).
//
// USD is the base. Override any rate WITHOUT a deploy via the matching env var.
// The vars are NEXT_PUBLIC_ so client components (which show converted TCGplayer
// market prices) get the same values the server/import code uses — one rate table,
// no drift. NOTE: Next only inlines statically-referenced process.env.NEXT_PUBLIC_*
// for the browser bundle, so each var is read by its literal name below (not via a
// computed key).

import { currencyOf, type Country } from "./country";
import { formatMoney } from "./format";

const rate = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

// USD → {ISO currency} multipliers. USD is 1 by definition.
export const USD_TO: Record<string, number> = {
  USD: 1,
  AUD: rate(process.env.NEXT_PUBLIC_USD_TO_AUD, 1.5),
  GBP: rate(process.env.NEXT_PUBLIC_USD_TO_GBP, 0.79),
  SGD: rate(process.env.NEXT_PUBLIC_USD_TO_SGD, 1.35),
  CAD: rate(process.env.NEXT_PUBLIC_USD_TO_CAD, 1.37),
  // The EU market's REAL currency since 2026-08-23 — eurozone stores and eBay ES
  // both price natively in EUR, so this is a market rate like AUD/GBP/SGD/CAD
  // above, not a display convenience. Germany (DE) briefly held that role on
  // 2026-08-20 before the eurozone-wide market replaced the single-country one
  // (see country.ts's header note).
  //
  // It still ALSO backs gbpCentsToEur below, which is now a narrower thing than
  // it was: an EU visitor no longer lands on the UK market by geo, so that
  // conversion only runs for someone who deliberately switched to UK stores and
  // wants the GBP figure shown in Euro.
  EUR: rate(process.env.NEXT_PUBLIC_USD_TO_EUR, 0.92),
};

// Convert integer USD cents into integer cents of `currency` (ISO 4217). Unknown
// currencies pass through unchanged (multiplier 1).
export function convertUsdCents(usdCents: number, currency: string): number {
  return Math.round(usdCents * (USD_TO[currency] ?? 1));
}

// Convert integer USD cents into the given market's native currency cents.
export function usdCentsToCountry(usdCents: number, country: Country): number {
  return convertUsdCents(usdCents, currencyOf(country));
}

// Convert integer cents between any two currencies in USD_TO, via USD as the
// common base (e.g. GBP -> EUR). Reference-only, like every other rate here.
export function convertCents(cents: number, from: string, to: string): number {
  if (from === to) return cents;
  const usdCents = cents / (USD_TO[from] ?? 1);
  return Math.round(usdCents * (USD_TO[to] ?? 1));
}

// A GBP price shown as an approximate Euro equivalent — for European shoppers
// browsing the UK market (there's no separate EU store/eBay market; this is
// purely a reference conversion of the real GBP price, not a live quote).
export function gbpCentsToEur(gbpCents: number): number {
  return convertCents(gbpCents, "GBP", "EUR");
}

// A TCGplayer (US$) price on an ad tile, in the visitor's own currency (owner, 2026-12-10: "the TCG banner ad prices are in usd
// but must change [with the] region switch"). TCGplayer sells in US$, so outside the US the figure is our conversion at the rates
// above, marked "≈" and never a quote; the tile's note says it is converted. The click event still carries the real US$ price.
export function adPriceFromUsd(usdCents: number, currency: string): string {
  if (currency === "USD") return formatMoney(usdCents, "USD");
  return `≈${formatMoney(convertUsdCents(usdCents, currency), currency)}`;
}

// The line under an ad block that shows TCGplayer prices: empty in the US.
export const AD_FX_NOTE = "Prices ≈ converted from TCGplayer's US$ price.";
