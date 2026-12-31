"use client";

// The button on /portfolio that opens the member's cards as a binder (Binder.tsx, the same file on every card site). The page's server
// render hands it the holdings it already shows, so its prices and total are the page's own.
import { trackEvent } from "@/lib/analytics";
import type { BinderItem } from "@/lib/binder";
import { BinderButton } from "./Binder";

export function PortfolioBinder({ items, total, site }: { items: BinderItem[]; total: string | null; site: string }) {
  return <BinderButton items={items} totals={total ? [total] : []} site={site} dated={false} onOpen={(n) => trackEvent("binder_open", { items: n })} />;
}
