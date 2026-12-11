import { NextResponse } from "next/server";
import { publicPassOffers } from "@/lib/premium-pass";

// The one-off passes on sale (lib/premium-pass.ts), for a sister's /premium page when nobody is signed in: the visitor sees
// the Day, Week and Month passes and signs in to buy. The same answer for everyone, so the CDN holds it a day; signed-in
// members get their own list from /api/sister-premium/status. Nothing about the visitor is read.
export const dynamic = "force-static";
export const revalidate = 86400;

export async function GET() {
  // Any premium site may read it: the list is public, the same on every site, and holds no account data.
  return NextResponse.json(
    { ok: true, passes: publicPassOffers() },
    { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400" } },
  );
}
