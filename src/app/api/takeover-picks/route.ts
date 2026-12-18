import { NextResponse } from "next/server";
import { COUNTRIES, type Country } from "@/lib/country";
import { HOME_DEMAND } from "@/lib/home-demand";
import { getSealedGroups } from "@/lib/sealed-import";
import { ebaySealedTiles, tcgSealedTiles } from "@/lib/takeover-sealed";

// The takeover pop-up's tiles (components/SiteTakeover.tsx): SEALED product only, cases first (owner, 2026-12-18;
// lib/takeover-sealed.ts). TCGplayer's tiles come from the US groups (TCGplayer's own US listing), eBay's from the visitor's
// market. Reads the same cached sealed loader as /sealed and /api/mini-picks; the CDN keeps each market's answer six hours.
export const dynamic = "force-dynamic";

const LIMIT = 12;
const SIX_H = "public, s-maxage=21600, stale-while-revalidate=86400";

export async function GET(req: Request) {
  const c = (new URL(req.url).searchParams.get("c") ?? "US").toUpperCase();
  const country = (c in COUNTRIES ? c : "US") as Country;
  const [us, mine] = await Promise.all([
    getSealedGroups("US").catch(() => []),
    country === "US" ? null : getSealedGroups(country).catch(() => []),
  ]);
  return NextResponse.json(
    { country, tcg: tcgSealedTiles(us, HOME_DEMAND, LIMIT), ebay: ebaySealedTiles(mine ?? us, HOME_DEMAND, LIMIT) },
    { headers: { "X-Robots-Tag": "noindex", "Cache-Control": SIX_H } },
  );
}
