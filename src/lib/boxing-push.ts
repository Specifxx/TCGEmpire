import { offerPhase } from "@/lib/offer-calendar";

// The Boxing Day push (owner, 2026-12-25: "boxing day deals need to be more fancy and more ads … we dont want to miss it"):
// the home page and the Boxing Day page lead with a bold deals block while it is Boxing Day (24-26 Dec)
// somewhere our visitors live (UTC+14 to UTC-10), read from the shared offer calendar. Server-side: a cached page may keep it a few
// hours either side, which is harmless. PURE: tests/boxing-push.test.ts.

export type BoxingPush = { label: "Boxing Day" | "After-Christmas"; year: number };

const ZONES = [840, 660, 0, -300, -600];

export function boxingPush(now: number = Date.now()): BoxingPush | null {
  // Gone the moment Boxing Day is over everywhere: no "Boxing Week" band (owner, 2026-12-27: "go back to default theme").
  if (!ZONES.some((o) => offerPhase(now, o) === "boxingDay")) return null;
  return { label: "Boxing Day", year: new Date(now).getUTCFullYear() };
}

/** The band's name in the US (owner, 2026-12-25: "I'm really focused on the US"): Americans do not shop "Boxing Day", they shop
 * after-Christmas sales. Same dates, same deals, same page; every other market, Canada included, keeps Boxing Day. */
export const US_PUSH_LABEL = "After-Christmas";

export function pushForMarket(push: BoxingPush, market: string): BoxingPush {
  return market.toLowerCase() === "us" ? { ...push, label: US_PUSH_LABEL } : push;
}

/** US time zones by name, so Canada (Toronto, Vancouver, Edmonton...) keeps Boxing Day in the offer bar. */
export function usTimeZone(zone: string | undefined): boolean {
  return /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Detroit|Boise|Anchorage|Juneau|Menominee|Indianapolis|Louisville|Indiana\/|Kentucky\/|North_Dakota\/)|Pacific\/Honolulu|US\/)/.test(zone ?? "");
}
