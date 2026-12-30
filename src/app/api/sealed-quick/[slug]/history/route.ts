import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { COUNTRIES, type Country } from "@/lib/country";
import { isPremium } from "@/lib/premium";
import { getSealedProductBySlug } from "@/lib/sealed-import";
import { storeSealedSeries } from "@/lib/store-history";

// A sealed product's WHOLE price history in one market, for members (lib/history-access.ts): the independent stores' own cheapest
// price a day (lib/store-history.ts), never TCGplayer's or eBay's, whose terms do not let their data be sold. Private and uncached:
// the answer depends on who asks.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { slug: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "sign_in" }, { status: 401 });
  if (!isPremium(user)) return NextResponse.json({ error: "plus_required" }, { status: 403 });
  const c = (new URL(req.url).searchParams.get("country") ?? "US").toUpperCase();
  const country = (c in COUNTRIES ? c : "US") as Country;
  const byMarket = await getSealedProductBySlug(params.slug.slice(0, 160));
  const key = (byMarket[country] ?? Object.values(byMarket)[0])?.groupKey;
  if (!key) return NextResponse.json({ points: [] }, { status: 404 });
  return NextResponse.json({ points: storeSealedSeries(key, country), country, full: true }, { headers: { "Cache-Control": "private, no-store" } });
}
