"use client";

import type { ReactNode } from "react";
import { useMe } from "@/lib/use-me";

/**
 * Premium members never get a pop-up ad (owner, 2026-12-13): the takeovers, the sale / eBay pop-up card, the deals pop-up and the
 * floating phone dock render only once this browser knows the visitor is NOT a member (signed out or free). Passes, lifetime and
 * granted Premium all count. Ordinary price rows (eBay, Amazon, partners) and the in-content ad block still show to everyone.
 */
export function NoPopupsForPremium({ children }: { children: ReactNode }) {
  const me = useMe();
  return me.loaded && !me.premium && !me.tier ? <>{children}</> : null;
}
