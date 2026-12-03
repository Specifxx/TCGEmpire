// The window event OutboundLink fires after a buy click that names a card, so an in-page
// component (BuyFollowUp on the card page) can follow up without any server read.
// A sealed link carries no card id: it announces kind "sealed" (SealedBuyFollowUp, 2026-12-03).
export const BUY_CLICK_EVENT = "rc:buy-click";
export interface BuyClickDetail {
  cardId?: string;
  kind?: "single" | "sealed";
}
export function announceBuyClick(cardId: string | undefined, kind?: "single" | "sealed"): void {
  if ((!cardId && kind !== "sealed") || typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent<BuyClickDetail>(BUY_CLICK_EVENT, { detail: { cardId, kind } }));
  } catch {
    /* best effort */
  }
}
