import { getSealedGroups } from "@/lib/sealed-import";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "@/lib/country";
import { publicSealedGroups } from "@/lib/public-sealed";

// Public sealed-product groups (booster boxes, packs, bundles, ...) for one
// market — thin serialization of the same getSealedGroups() the /sealed page
// itself renders from. Every link in it opens OUR product page, never a bare
// store link (lib/public-sealed.ts, 19 Dec 2026).
export const revalidate = 21600;

function parseMarket(v: string | null): Country {
  const up = (v ?? "").toUpperCase();
  return up in COUNTRIES ? (up as Country) : DEFAULT_COUNTRY;
}

export async function GET(req: Request) {
  const market = parseMarket(new URL(req.url).searchParams.get("market"));
  const groups = await getSealedGroups(market).catch(() => []);

  return Response.json(
    {
      market,
      currency: COUNTRIES[market].currency,
      generatedAt: new Date().toISOString(),
      groups: publicSealedGroups(groups),
    },
    {
      headers: {
        "X-Robots-Tag": "noindex",
        "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=43200",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
