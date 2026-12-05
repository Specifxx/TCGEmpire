// The one buy-button colour rule, in a module with no "use client" so server components can call it. A function
// exported from a client module cannot be called on the server (Next throws), which is what made /sets/<set> return
// 500 for US visitors on 1 Dec 2026 (#767). CardMarketSection re-exports it for the client callers.
// Owner, 2026-12-05: paid rows blend in as ordinary price rows; eBay and TCGplayer wear the store's own button, never a brand colour.
export function buyButtonClass(_retailer: string): string {
  return "btn-buy";
}
