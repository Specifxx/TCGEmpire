"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { InlineAds } from "./InlineAds";
import { adBlockAllowed, inlineAdsAllowed } from "@/lib/ad-routes";

// The two ad banners, at the end of main (below the page's content since 2026-11-19), on pages that do not place them themselves (owner, 2026-11-13: one subtle block per page; the footer leaderboard pair
// is gone). InlineAds carries its own "Ad" label and affiliate line, so nothing else renders here. Policy, trust, arcade and plans
// routes get nothing. Premium members see the banners like everyone (owner, 2026-12-02: Premium sees all ads). The id is load-bearing: FeedbackWidget hides its launcher while this zone is on
// screen so the launcher never covers an ad (docs/adsense-remediation.md).
export function InlineAdsZone() {
  const pathname = usePathname();
  // A page with the strip under its title has no second one below its content (owner, 2026-12-30: "higher up").
  const [lead, setLead] = useState<boolean | null>(null);
  useEffect(() => setLead(!!document.querySelector(".phone-tcg-top")), [pathname]);
  if (!adBlockAllowed(pathname) || !inlineAdsAllowed(pathname)) return null;
  return (
    <div id="rc-ad-zone" data-ad="" className="pt-8">
      <InlineAds pageType={`footer-${pathname?.split("/")[1] || "home"}`} className="w-full" at={lead ? "bottom" : undefined} />
    </div>
  );
}
