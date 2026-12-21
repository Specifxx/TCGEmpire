// Card-care picks on Amazon under a card's or a sealed product's price list (owner, 2026-12-14: "we need more amazon clicks
// pls - they terrible rn"). Ported from DexCompare and MTG Compare (CompareEmpire 582, mtgcompare 467). Why it pays: an
// Associates click pays on everything bought on Amazon in the next 24 hours, and 274 of the 290 items our US visitors ordered
// in the 30 days to 9 Dec were not the product we linked. Someone buying a Riftbound single or box needs sleeves, toploaders
// and a binder, so the picks are useful and closely tied to the page (Associates Participation Requirements). RiftCompare
// sent 33 Amazon clicks in the 14 days to 13 Dec out of ~2,550 buy clicks.
//
// Rules (lib/amazon.ts, memory "amazon-associates-rules"): each link is an exact product-name search on the market's own
// Amazon (never a category or a bare keyword), the market's hard-coded tag, ascsubtag rc-<market>-amazon-accessory; rel
// sponsored; a "Paid link" label and the Associates statement; NO price, rating or stock (we have no API price for these).
// Only where Amazon converts for us (US, UK, Canada; Amazon AU converted 2.7% and DE 1% in the 30 days to 9 Dec). Never in an
// uninvited pop-up, a strip or the phone dock. Quick views carry it since 16 Dec (owner: "we need some more amazon links on
// riftcompare quickviews"): a quick view is opened by the visitor for that product, the case Bill accepted for the Amazon row
// on 2026-11-06 (Participation Requirements (o), products closely associated with the page). It has its own sub-tag
// (rc-<market>-amazon-accessory-qv) and surface (amazon_accessory_qv), so its clicks read apart from the page's. Shown from 16 Dec 02:00 UTC, after the MTG and Dex takeover tests that read
// RiftCompare as their control end. Worded as stocking stuffers until 26 Dec. Pure: tests/amazon-accessories.test.ts.
import { amazonFor } from "./amazon";
import type { Country } from "./country";

export interface AccessoryPick {
  /** Stable key, also the click's card id ("accessory:<key>"). */
  key: string;
  /** What the visitor reads. */
  label: string;
  /** The exact product name searched on Amazon. */
  query: string;
}

export const ACCESSORY_PICKS: readonly AccessoryPick[] = [
  { key: "toploaders", label: "Toploaders", query: "Ultra PRO Toploaders 3x4 Regular 25 Count" },
  { key: "penny-sleeves", label: "Penny sleeves", query: "Ultra PRO Penny Sleeves 100 Count" },
  { key: "magnetic-holders", label: "Magnetic holders", query: "Ultra PRO ONE-TOUCH Magnetic Card Holder 35pt" },
  { key: "matte-sleeves", label: "Matte deck sleeves", query: "Dragon Shield Matte Sleeves Standard Size 100" },
  { key: "zip-binder", label: "9-pocket zip binder", query: "Vault X 9 Pocket Exo-Tec Zip Binder" },
  { key: "deck-box", label: "Deck box", query: "Ultimate Guard Boulder Deck Case 100+ Standard Size" },
];

export const ACCESSORY_MARKETS: ReadonlySet<Country> = new Set<Country>(["US", "UK", "CA"]);
export const ACCESSORY_FROM = Date.UTC(2026, 11, 16, 2);
export const ACCESSORY_XMAS_UNTIL = Date.UTC(2026, 11, 26, 13);

export const accessoryEligible = (country: Country | null | undefined, now: number = Date.now()): boolean =>
  !!country && now >= ACCESSORY_FROM && ACCESSORY_MARKETS.has(country) && amazonFor(country) != null;
// SWITCHED OFF (owner, 2026-12-21: "get rid of" what performs badly, it "repels people"): the card-care picks drew ~0
// recorded clicks in the 6-20 Dec read (/ops/non-row-ads-2026-12-20). Set true to restore; nothing else was removed.
export const AMAZON_PICKS_ON: boolean = false;
export const showsAccessories = (country: Country | null | undefined, now: number = Date.now()): boolean => AMAZON_PICKS_ON && accessoryEligible(country, now);
export const accessoryXmas = (now: number = Date.now()): boolean => now < ACCESSORY_XMAS_UNTIL;

export type AccessoryPlacement = "page" | "quickview";

/** The tagged exact-name search for a pick on the market's Amazon, or null where the picks are not shown. */
export function accessoryUrl(country: Country, pick: AccessoryPick, now: number = Date.now(), placement: AccessoryPlacement = "page"): string | null {
  const a = amazonFor(country);
  if (!a || !showsAccessories(country, now)) return null;
  const u = new URL(`https://${a.host}/s`);
  u.searchParams.set("k", pick.query);
  u.searchParams.set("tag", a.tag);
  u.searchParams.set("ascsubtag", `rc-${country.toLowerCase()}-amazon-accessory${placement === "quickview" ? "-qv" : ""}`);
  return u.toString();
}
