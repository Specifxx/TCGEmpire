import { NextResponse } from "next/server";
import { COUNTRIES, type Country } from "@/lib/country";
import { HOME_DEMAND } from "@/lib/home-demand";
import { olderFrom, recentWindow } from "@/lib/history-access";
import { sealedHistoryRows } from "@/lib/price-history-store";
import { storeSealedSeries } from "@/lib/store-history";
import { buildSealedQuick } from "@/lib/sealed-quick";
import { getSealedGroups, getSealedProductBySlug } from "@/lib/sealed-import";

// The sealed quick view's listings and history (lib/sealed-quick.ts). Reads the same per-market cached groups /sealed reads and the
// history files shipped with the release, so it adds no database read of its own; the country is in the URL, and the CDN keeps each
// answer six hours. No eBay call.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { slug: string } }) {
  const c = (new URL(req.url).searchParams.get("country") ?? "US").toUpperCase();
  const country = (c in COUNTRIES ? c : "US") as Country;
  const slug = params.slug.slice(0, 160);
  const byMarket = await getSealedProductBySlug(slug);
  const key = (byMarket[country] ?? Object.values(byMarket)[0])?.groupKey;
  if (!key) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  const [us, local] = await Promise.all([getSealedGroups("US").catch(() => []), country === "US" ? null : getSealedGroups(country).catch(() => [])]);
  // The free week of the series; the rest is a member's, from ./history (lib/history-access.ts).
  const history = recentWindow(
    sealedHistoryRows({ since: new Date(Date.now() - 9 * 86_400_000) })
      .filter((r) => r.groupKey === key && r.country === country)
      .map((r) => ({ t: r.day.getTime(), v: r.lowestPriceCents })),
  );
  return NextResponse.json(buildSealedQuick({ slug, ownUs: byMarket.US, own: byMarket[country], us, mine: local ?? us, demand: HOME_DEMAND, history, olderFrom: olderFrom(storeSealedSeries(key, country)) }), {
    headers: { "X-Robots-Tag": "noindex", "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
  });
}
