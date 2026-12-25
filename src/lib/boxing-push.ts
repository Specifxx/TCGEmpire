import { offerPhase } from "@/lib/offer-calendar";

// The Boxing Day push (owner, 2026-12-25: "boxing day deals need to be more fancy and more ads … we dont want to miss it"):
// the home page and the Boxing Day page lead with a bold deals block while it is Boxing Day (24-26 Dec) or Boxing Week (27-31 Dec)
// somewhere our visitors live (UTC+14 to UTC-10), read from the shared offer calendar. Server-side: a cached page may keep it a few
// hours either side, which is harmless. PURE: tests/boxing-push.test.ts.

export type BoxingPush = { label: "Boxing Day" | "Boxing Week"; year: number };

const ZONES = [840, 660, 0, -300, -600];

export function boxingPush(now: number = Date.now()): BoxingPush | null {
  const phases = ZONES.map((o) => offerPhase(now, o));
  const year = new Date(now).getUTCFullYear() - (new Date(now).getUTCMonth() === 0 ? 1 : 0);
  if (phases.includes("boxingDay")) return { label: "Boxing Day", year };
  if (phases.includes("afterChristmas")) return { label: "Boxing Week", year };
  return null;
}
