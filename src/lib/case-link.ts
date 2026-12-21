// "Buying several? Compare the sealed case" (2026-12-17, eBay/TCGplayer earnings review): the biggest eBay and TCGplayer
// commissions are cases bought after a visit (a 6-box case paid A$60.60 against about A$3 for a box), so a set's Booster
// Box and Bundle pages link that set's case page. The case is the set's own group (`<SET>|Booster Case`,
// `<SET>|Bundle Case`); a set-less product (setCode null) never pairs: a wrong case link is worse than none.
// No unit count is claimed.
const CASE_OF: Readonly<Record<string, string>> = { "Booster Box": "Booster Case", Bundle: "Bundle Case" };

/** The group key of this product's case, or null when the product has no case type or no set. */
/** "Case available" chips on sealed tiles (boxes and cases W7) start 2 Jan 2027, with the case line. */
export const CASE_CHIP_FROM = "2027-01-02T00:00:00Z";
export function caseChipOn(now: number = Date.now()): boolean {
  return now >= Date.parse(CASE_CHIP_FROM);
}

export function caseKeyFor(g: { productType: string; setCode: string | null }): string | null {
  const t = CASE_OF[g.productType];
  return t && g.setCode ? `${g.setCode}|${t}` : null;
}
