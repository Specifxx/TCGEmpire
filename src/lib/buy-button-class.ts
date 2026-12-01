// The one buy-button colour rule, in a module with no "use client" so server components can call it. A function
// exported from a client module cannot be called on the server (Next throws), which is what made /sets/<set> return
// 500 for US visitors on 1 Dec 2026 (#767). CardMarketSection re-exports it for the client callers.
export function buyButtonClass(retailer: string): string {
  if (retailer === "tcgplayer") return "btn-tcg";
  return retailer.startsWith("ebay") ? "btn-primary" : "btn-buy";
}
