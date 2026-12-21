import { getSealedGroups } from "@/lib/sealed-import";
import { COUNTRY_LIST, DEFAULT_COUNTRY } from "@/lib/country";
import { boxPrices } from "@/lib/box-prices";
import { boxWidget } from "@/lib/box-widget";

// Booster box prices widget: a chrome-free HTML doc for publishers' iframes, like
// the other /embed/* routes. It reads ?market, so the CDN header is its only cache
// (six hours, the sealed board's own refresh). Links carry campaign tags, never an
// affiliate URL. DECISIONS.md, 2026-12-21.
export const revalidate = 21600;

export async function GET(req: Request) {
  const code = (new URL(req.url).searchParams.get("market") ?? DEFAULT_COUNTRY).toUpperCase();
  const market = COUNTRY_LIST.find((c) => c.code === code)?.code;
  const headers = { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" };
  if (!market) return new Response("Unknown market", { status: 400, headers });
  try {
    const groups = await getSealedGroups(market);
    return new Response(boxWidget(boxPrices(groups), market), {
      headers: { ...headers, "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
    });
  } catch {
    return new Response("Prices temporarily unavailable", {
      status: 503, headers: { ...headers, "Cache-Control": "no-store" },
    });
  }
}
