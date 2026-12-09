import { NextResponse } from "next/server";
import { liveSpotlights } from "@/lib/sister-ads/server";
import { isSpotlightSite } from "@/lib/sister-ads/spotlight";

export const dynamic = "force-dynamic";

// The Store spotlights one site may draw (lib/sister-ads/spotlight.ts): public fields only, no email, no money. Its own feed,
// so the featured box and advertisers' box already deployed on every site never see a spotlight. The CDN holds it six hours like the ad feed (a
// new spotlight shows within six hours, without a release); each box filters by its own start and end, so it comes down on time.
export async function GET(_req: Request, { params }: { params: { site: string } }) {
  if (!isSpotlightSite(params.site)) return NextResponse.json({ spotlights: [] }, { status: 404, headers: { "Access-Control-Allow-Origin": "*" } });
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
    "Vercel-CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
  };
  try {
    return NextResponse.json({ spotlights: await liveSpotlights(params.site) }, { headers });
  } catch {
    return NextResponse.json({ spotlights: [] }, { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, s-maxage=60" } });
  }
}
