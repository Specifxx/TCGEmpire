"use client";

import { Analytics } from "@vercel/analytics/react";
import { useConsent } from "@/lib/use-consent";
import { isAutomatedBrowser } from "@/lib/automated-browser";

// A scripted browser (navigator.webdriver, or a UA naming itself a bot) sends no page view or event: each one is billed, and
// scraper fleets run real Chrome (lib/automated-browser.ts). People are never filtered; links and affiliate tags are untouched.
const dropScripted = <T,>(event: T): T | null => (isAutomatedBrowser() ? null : event);

// Vercel Analytics, gated on the SAME consent signal as every
// other tag on the site. The decision logic lives in lib/use-consent.ts so the
// Meta Pixel can't drift onto a different rule — see that file's header.
//
// Analytics needs only the measurement grant, not the advertising one: Vercel
// Analytics is cookieless and does not fingerprint, so TCF purpose 1 is the
// right bar for it. The Meta Pixel asks for the stricter `ad` grant.
export function ConsentGatedAnalytics() {
  const { analytics } = useConsent();
  if (!analytics) return null;
  return (
    <>
      <Analytics beforeSend={dropScripted} />
      {/* Speed Insights was removed on 2026-10-16: billed per event and read by
          no one (DECISIONS.md, "Nothing paid that nobody uses"). */}
    </>
  );
}
