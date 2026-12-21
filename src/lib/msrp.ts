import type { Country } from "@/lib/country";

// Recommended retail price (MSRP) per Riftbound sealed product type, per market.
// Riftbound has had sellout launches with heavily-scalped boxes (£250+), so the
// question buyers actually ask is "where can I still buy this AT retail?" — not
// just "what's the cheapest listing." MSRP is a small, stable, PUBLIC set of
// numbers (Riot / distributor pricing), so it lives here as config rather than
// something to scrape. Values are integer cents in each market's currency and
// are approximate launch RRPs — update as official pricing firms up.
//
// Keyed by productType (the same strings the sealed importer writes). A product
// with no MSRP here simply has no "at MSRP" signal (we never guess).

type MsrpByMarket = Partial<Record<Country, number>>;

const MSRP: Record<string, MsrpByMarket> = {
  "Booster Box": { AU: 22900, US: 14400, UK: 12900 },
  "Booster Case": { AU: 275000, US: 172800, UK: 154800 },
  "Proving Grounds": { AU: 4500, US: 2900, UK: 2500 },
  "Starter Set": { AU: 3500, US: 2200, UK: 1900 },
  "Box Set": { AU: 6500, US: 3900, UK: 3500 },
  "Bundle": { AU: 5500, US: 3500, UK: 2900 },
  // Riftbound × T1 2025 Worlds Champion Collection. US ONLY, deliberately: Riot
  // published the English price in USD and the other two editions in CNY (¥2,025 /
  // ¥399) and KRW (₩500,000 / ₩100,000) — there is no published AUD/GBP RRP to
  // put here, and this table never guesses. The English edition is sold through a
  // Riot Merch Store drawing rather than retail, so "at MSRP" here means "a resale
  // listing at or under what a winner paid", which is exactly the comparison a
  // buyer who missed the drawing wants.
  "T1 Signature Edition": { US: 36000 },
  "T1 Player Bundle": { US: 7000 },
  // Riot's 2026 drawing products (lib/riot-drawings.ts), US only for the same
  // reason: Riot publishes both in USD, plus shipping, and nowhere else.
  "K/DA Couture Collection": { US: 15000 },
  "Worlds 2026 Edition": { US: 8000 },
};

// A set's OWN published list prices (2026-12-21, launch fortnight). A set listed
// here uses ONLY these numbers: a market or product it leaves out has no MSRP for
// that set, never the generic table's figure above (which is an older set's).
// Legacy: the US distributor sheet (PHD Games, 11 Aug 2026; /legacy-preorders):
// Booster Display US$120, Vault Bundle US$34.99. No other market's price, no case
// price and no Champion Deck price is published, so none is here.
const SET_MSRP: Record<string, Record<string, MsrpByMarket>> = {
  LGC: {
    "Booster Box": { US: 12000 },
    Bundle: { US: 3499 },
  },
};

// The MSRP for a product type in a market, or null if we don't publish one.
// `setCode` picks a set's own published prices when SET_MSRP lists the set.
export function msrpCents(productType: string, market: Country, setCode?: string | null): number | null {
  const own = setCode ? SET_MSRP[setCode] : undefined;
  if (own) return own[productType]?.[market] ?? null;
  return MSRP[productType]?.[market] ?? null;
}

// Is a live price at or below MSRP? A small tolerance (2%) absorbs FX / rounding
// so a box a few cents over RRP still reads as "at MSRP".
export function isAtMsrp(priceCents: number, productType: string, market: Country, setCode?: string | null): boolean {
  const rrp = msrpCents(productType, market, setCode);
  return rrp != null && priceCents <= Math.round(rrp * 1.02);
}

// How far over MSRP a price is, as a percentage (positive = above RRP), or null.
export function overMsrpPct(priceCents: number, productType: string, market: Country, setCode?: string | null): number | null {
  const rrp = msrpCents(productType, market, setCode);
  if (rrp == null || rrp <= 0) return null;
  return ((priceCents - rrp) / rrp) * 100;
}
