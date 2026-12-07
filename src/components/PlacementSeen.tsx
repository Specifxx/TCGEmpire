"use client";

import { useEffect, useRef } from "react";
import { trackEvent } from "@/lib/analytics";

/** placement_seen {surface, page_type}: the exposure of an ad placement, once per mount.
 *  Mounted only where the placement's tiles actually render, so it counts what was shown.
 *  GA4 only (analytics.ts GA4_ONLY_EVENTS): impressions are too many for Vercel's event quota. */
export function PlacementSeen({ surface, pageType }: { surface: string; pageType?: string }) {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    trackEvent("placement_seen", { surface, page_type: pageType ?? "" });
  }, [surface, pageType]);
  return null;
}
