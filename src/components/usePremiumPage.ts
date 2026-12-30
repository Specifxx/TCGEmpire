"use client";

import { useCallback } from "react";
import { firePremiumClickBeacon } from "@/lib/analytics";
import { useMe } from "@/lib/use-me";
import { marketFromCookie, trackUpgradeOpen, upgradeContext } from "@/lib/upgrade-intent";

// EVERY LOCK LEADS TO /premium (owner, 2026-12-30: "there's no point having the quick view open for premium, right? We should take them
// directly to the page"). This was PremiumDialog.tsx, a pop-up with its own copy of the plans; the page has the plans, what each feature
// does and the free trial, and it is the same for a lock, a menu or a button. The press is still counted under the surface it came
// from (lib/premium-surface.ts), and that surface still rides into checkout.
export const premiumPageHref = (surface?: string) => (surface ? `/premium?from=${encodeURIComponent(surface)}` : "/premium");

export function usePremiumPage(): { count: (surface?: string) => void; open: (surface?: string) => void } {
  const { user } = useMe();
  const signedIn = !!user;
  const count = useCallback(
    (surface?: string) => {
      trackUpgradeOpen(upgradeContext(surface, marketFromCookie(), signedIn));
      firePremiumClickBeacon(surface ?? "dialog");
    },
    [signedIn],
  );
  const open = useCallback(
    (surface?: string) => {
      count(surface);
      window.location.assign(premiumPageHref(surface));
    },
    [count],
  );
  return { count, open };
}
