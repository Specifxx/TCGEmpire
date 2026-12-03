import { NextResponse } from "next/server";
import { GIVEAWAY_SITES, type GiveawaySite } from "@/lib/giveaway";
import { publicWinners } from "@/lib/giveaway-server";

// The Winners spotlight's data (owner, 2026-12-03): ?site=rift|dex|mtg|ygo|op|tcgprices, or no site for every round. Each closed
// round's winner by the name they chose (nickname, handle, or "Anonymous winner"), country, winning ticket and drand round, plus
// rounds still waiting for their draw. Never an email, id or address. Held six hours by the CDN (the floor for route handlers),
// readable from any origin because it is public.
export const revalidate = 21600;

const SITES = Object.keys(GIVEAWAY_SITES) as GiveawaySite[];

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("site");
  const site = (SITES as string[]).includes(q ?? "") ? (q as GiveawaySite) : null;
  const headers = { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=43200", "Access-Control-Allow-Origin": "*" };
  try {
    return NextResponse.json({ ...(await publicWinners(site)), at: new Date().toISOString() }, { headers });
  } catch (e) {
    console.error("[giveaway] winners failed:", e);
    return NextResponse.json({ winners: [], pending: [] }, { headers: { ...headers, "Cache-Control": "public, s-maxage=300" } });
  }
}
