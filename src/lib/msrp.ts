import type { Country } from "@/lib/country";

// The list price (MSRP; RRP in the UK) of a Riftbound sealed product, in integer
// cents of the market's own currency. Buyers ask "is this a fair price?", so a
// wrong number here is worse than none. RULE: a number goes in only when somebody
// PUBLISHED it for THAT product in THAT market, with the source below. A product
// with no number here simply has no "at MSRP" signal: never guess, never convert,
// never lend one set's price to another.
//
// Until 2026-12-23 this was one table by product type of "approximate launch
// RRPs" with no source. A case counted twelve boxes (it holds six), so every US
// case read "47% to 71% below MSRP"; a US box was US$144 (it is US$120), so an
// Origins box 8% over its list price read "In stock at MSRP"; the Gift of the Rift
// Bundle (US$109) was held against a Vault's US$35 and read "171% over MSRP" at a
// price under its own; and Australia had figures nobody had published.
//
// SOURCES, all read 2026-12-23:
//   US  UVS Games, the publisher's sell sheets (Origins, Unleashed, Vendetta) and
//       PHD Games, a distributor (Spiritforged, Radiance, Legacy): 24-pack Booster
//       Display US$120, Vault US$34.99. Proving Grounds US$39.99 since the reprint
//       (PHD Games; Riot, January 2026: "will now be $40 going forward").
//       Riot Games: Gift of the Rift US$109, Worlds Bundle 2025 US$99.99, Arcane
//       Box Set US$69.99, and its drawings.
//   UK  Asmodee UK, the distributor: 24 packs at £4.99, Vault £34.99, Proving
//       Grounds £39.99, Gift of the Rift £99.99.
// No list price is published for Australia, Canada, Singapore or the EU, and none
// for a case in any market (the sheets only say six displays to a case).

type MsrpByMarket = Partial<Record<Country, number>>;

const BOX: MsrpByMarket = { US: 12000, UK: 24 * 499 };
const VAULT: MsrpByMarket = { US: 3499, UK: 3499 };

// By set, then by productType (the same strings the sealed importer writes). A new
// set has no list price until its own sheet is out and its line is added here.
const SET_MSRP: Record<string, Record<string, MsrpByMarket>> = {
  OGN: { "Booster Box": BOX },
  OGS: { "Proving Grounds": { US: 3999, UK: 3999 } },
  SFD: { "Booster Box": BOX },
  UNL: { "Booster Box": BOX, Bundle: VAULT },
  VEN: { "Booster Box": BOX, Bundle: VAULT },
  RAD: { "Booster Box": BOX, Bundle: VAULT },
  // Legacy: US only. Its sign-up (/legacy-preorders, MsrpAlertSignup) tells every
  // other market "when it is in stock", and lib/release-alerts.ts mails by that.
  LGC: { "Booster Box": { US: 12000 }, Bundle: { US: 3499 } },
};

// One product of its own, no set's: by the group key the importer files it under.
const PRODUCT_MSRP: Record<string, MsrpByMarket> = {
  giftoftheriftbundle: { US: 10900, UK: 9999 },
  riftboundworldsbundle2025: { US: 9999 },
  riftboundleagueoflegendsarcaneboxset: { US: 6999 },
};

// Riot's drawing products: the type is the product. US ONLY, deliberately: Riot
// publishes the English price in USD plus shipping and nowhere else (the other T1
// editions are priced in CNY and KRW). They are sold through a Riot Merch Store
// drawing rather than retail, so "at MSRP" here means "a resale listing at or under
// what a winner paid", the comparison a buyer who missed the drawing wants.
const TYPE_MSRP: Record<string, MsrpByMarket> = {
  "T1 Signature Edition": { US: 36000 },
  "T1 Player Bundle": { US: 7000 },
  "K/DA Couture Collection": { US: 15000 },
  "Worlds 2026 Edition": { US: 8000 },
};

/** The published list price of a product in a market, or null when none is published. */
export function msrpCents(productType: string, market: Country, setCode?: string | null, groupKey?: string | null): number | null {
  const own = (groupKey ? PRODUCT_MSRP[groupKey] : undefined) ?? (setCode ? SET_MSRP[setCode]?.[productType] : undefined) ?? TYPE_MSRP[productType];
  return own?.[market] ?? null;
}

// Is a live price at or below MSRP? A small tolerance (2%) absorbs FX / rounding
// so a box a few cents over RRP still reads as "at MSRP".
export function isAtMsrp(priceCents: number, productType: string, market: Country, setCode?: string | null, groupKey?: string | null): boolean {
  const rrp = msrpCents(productType, market, setCode, groupKey);
  return rrp != null && priceCents <= Math.round(rrp * 1.02);
}

// How far over MSRP a price is, as a percentage (positive = above RRP), or null.
export function overMsrpPct(priceCents: number, productType: string, market: Country, setCode?: string | null, groupKey?: string | null): number | null {
  const rrp = msrpCents(productType, market, setCode, groupKey);
  if (rrp == null || rrp <= 0) return null;
  return ((priceCents - rrp) / rrp) * 100;
}

// NEVER SHOWN. What a product of this type has listed at in the US so far, any set
// (a box US$120, a case six of them, a Vault US$34.99): the last yardstick for an
// eBay row when no store in any market has the product (trustedRef, sealed-import.ts),
// which only refuses a listing far too cheap to be it.
const USUAL_US_LIST: Record<string, number> = { "Booster Box": 12000, "Booster Case": 6 * 12000, Bundle: 3499, "Proving Grounds": 3999 };

export function usualUsListCents(productType: string, groupKey?: string | null): number | null {
  return msrpCents(productType, "US", null, groupKey) ?? USUAL_US_LIST[productType] ?? null;
}
