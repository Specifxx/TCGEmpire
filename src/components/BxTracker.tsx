"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics";
import { bxSeen } from "@/lib/bx";
import { watchAdPlacements } from "@/lib/ad-seen";

// The boxes and cases programme's counting (lib/bx-boot.ts, lib/ad-seen.ts): the holdout's visit once, and each page view's
// placement impressions (sampled). In the root layout.
export function BxTracker() {
  const pathname = usePathname();
  useEffect(() => {
    bxSeen(trackEvent);
    return watchAdPlacements(trackEvent);
  }, [pathname]);
  return null;
}
