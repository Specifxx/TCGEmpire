// The one buy-button rule, colour and words, in a module with no "use client" so server components can call it. A function
// exported from a client module cannot be called on the server (Next throws), which is what made /sets/<set> return
// 500 for US visitors on 1 Dec 2026 (#767). CardMarketSection re-exports it for the client callers.
// Owner, 2027-01-02: "CAN WE MAKE THE BUTTON THE SAME - View Deal … ALL OTHER VIEW DEALS SHOULD BE GREY - BUT THE EBAY AND TCG PLAYER AND
// AMAZON ONES ARE GREEN … IF THERE IS NO PRICE JUST MAKE THE BUTTON SAY "CHECK ON XXX"". Replaces the one green for every store.
const PARTNERS = [["tcgplayer", "TCGplayer"], ["ebay", "eBay"], ["amazon", "Amazon"]] as const;

/** Is this row TCGplayer's, eBay's or Amazon's? */
export const isPartnerRow = (retailer: string): boolean => PARTNERS.some(([key]) => retailer.startsWith(key));

/** Green for TCGplayer, eBay and Amazon; grey for every other store. */
export function buyButtonClass(retailer: string): string {
  return isPartnerRow(retailer) ? "btn-buy" : "btn-store";
}

/** A row with a price. */
export const DEAL_LABEL = "View deal →";
export function buyButtonLabel(_retailer?: string): string {
  return DEAL_LABEL;
}

/** A row with no price. */
export function checkButtonLabel(retailer: string): string {
  return `Check on ${PARTNERS.find(([key]) => retailer.startsWith(key))?.[1] ?? "store"} →`;
}
