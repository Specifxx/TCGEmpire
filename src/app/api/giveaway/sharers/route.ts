import { NextResponse } from "next/server";
import { isGiveawayTeamEmail } from "@/lib/admin-emails";
import { SHARER_PRIZE } from "@/lib/giveaway";
import { topSharers } from "@/lib/giveaway-server";

// The month's top sharers (lib/giveaway.ts SHARER_PRIZE, owner 2026-12-18): the top five by new members who joined through their
// invite link and confirmed their email, as a short public name (or "Anonymous entrant") and a count. Never an email or an id.
// Read by the Discord giveaways board (scripts/discord-giveaways.ts). Held six hours by the CDN; reads no cookie.
export const revalidate = 21600;

export async function GET() {
  const headers = { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=43200", "Access-Control-Allow-Origin": "*" };
  try {
    const t = await topSharers(isGiveawayTeamEmail);
    return NextResponse.json({ ...t, prize: SHARER_PRIZE, at: new Date().toISOString() }, { headers });
  } catch (e) {
    console.error("[giveaway] sharers failed:", e);
    return NextResponse.json({ top: [], prize: SHARER_PRIZE, error: "unavailable" }, { headers });
  }
}
