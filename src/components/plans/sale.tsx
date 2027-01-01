"use client";

import { useEffect, useState } from "react";
import { SALE, saleOn } from "@/lib/premium-sale";

// The New Year offer on the page (lib/premium-sale.ts). Pages are stored for hours, so the clock is read in the browser: a stored page
// never shows an offer that has ended. The same file on every site.

/** True while the offer runs, known only once the page is in the browser. */
export function useSale(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(saleOn()), []);
  return on;
}

/** Added after a line that gives the normal price. */
export function SaleTail() {
  return useSale() ? <span data-premium-sale=""> {SALE.name}: {SALE.pct}% off your first year until {SALE.endsText}.</span> : null;
}
