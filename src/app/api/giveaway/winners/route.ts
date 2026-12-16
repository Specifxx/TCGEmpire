import { NextResponse } from "next/server";
import { GIVEAWAY_SITES, type GiveawaySite } from "@/lib/giveaway";
import { openRounds, publicWinners } from "@/lib/giveaway-server";
import { publicProofs } from "@/lib/giveaway-proof";

// The Winners spotlight's data (owner, 2026-12-03; the network hub 2026-12-15): ?site=rift|dex|mtg|ygo|op|tcgprices, or no site for
// every round plus the rounds open now on every site. Each closed round's winner by the name they chose once they claimed (nickname,
// first name and initial, or "Anonymous winner"; "Winner drawn" before they claim), winning ticket and drand round, plus rounds still
// waiting for their draw. Never an email, id or address. Held six hours by the CDN (the floor for route handlers), readable from any
// origin because it is public.
export const revalidate = 21600;

const SITES = Object.keys(GIVEAWAY_SITES) as GiveawaySite[];

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("site");
  const site = (SITES as string[]).includes(q ?? "") ? (q as GiveawaySite) : null;
  const headers = { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=43200", "Access-Control-Allow-Origin": "*" };
  try {
    // Approved winner proofs (lib/giveaway-proof.ts): checked by hand, shown only once approved; a failure leaves the list empty.
    const [w, proofs] = await Promise.all([publicWinners(site), publicProofs(site).catch(() => [])]);
    return NextResponse.json({ ...w, proofs, open: site ? [] : openRounds(), at: new Date().toISOString() }, { headers });
  } catch (e) {
    console.error("[giveaway] winners failed:", e);
    return NextResponse.json({ winners: [], pending: [], proofs: [] }, { headers: { ...headers, "Cache-Control": "public, s-maxage=300" } });
  }
}
