import { NextResponse } from "next/server";
import { stripeEnabled } from "@/lib/stripe";
import { activeDataKeys } from "@/lib/data-api/server";

export const dynamic = "force-dynamic";

// Which TCG Prices Data keys are live: { v, at, keys: { <subscription hash>: tier } }. Read by tcgprices.app's API (its
// own cache holds it an hour); the CDN holds it six hours (the site-wide floor, tests/page-ttl-floor.test.ts), so a cancelled plan stops within about seven hours of
// Stripe ending it. Hashes only: no subscription id, email or amount leaves this site.
export async function GET() {
  if (!stripeEnabled()) return NextResponse.json({ v: 1, at: new Date().toISOString(), keys: {} }, { headers: { "Cache-Control": "no-store" } });
  try {
    const keys = await activeDataKeys();
    return NextResponse.json(
      { v: 1, at: new Date().toISOString(), keys },
      { headers: { "Cache-Control": "public, max-age=0", "CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=3600", "Vercel-CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=3600" } },
    );
  } catch (e) {
    console.error("data-api active list failed:", e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
