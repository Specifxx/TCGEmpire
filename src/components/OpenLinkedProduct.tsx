"use client";

import { useEffect } from "react";

/** A link to one product of PreorderPriceTable (#p-lgc-booster-box, the launch board's) opens its prices: the products are folded. */
export function OpenLinkedProduct() {
  useEffect(() => {
    const open = () => {
      const id = window.location.hash.slice(1);
      if (!/^p-[a-z0-9-]+$/.test(id)) return;
      // Every match: a set page draws the table once per market.
      document.querySelectorAll<HTMLDetailsElement>(`[id="${id}"] > details`).forEach((d) => {
        d.open = true;
      });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
