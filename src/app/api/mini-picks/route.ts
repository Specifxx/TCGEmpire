import { cachedEbayPicks, defaultPicksSet } from "@/components/EbayPicks";
import { setByCode } from "@/lib/constants";
import { ebaySetOrder, ebayWithTopUp } from "@/lib/ebay-top-up";
import { HOME_DEMAND } from "@/lib/home-demand";
import { getSealedGroups } from "@/lib/sealed-import";
import { sealedTcgPicks } from "@/lib/sealed-tcg-picks";

// The small eBay + TCGplayer pair (components/InlineAds.tsx, the side rails and the phone dock): a set's chase
// cards with their cheapest eBay listing per market, and SEALED products on TCGplayer, most popular first
// (owner, 2026-12-08; lib/sealed-tcg-picks.ts; buyable today, so no pre-orders: getSealedGroups), from the same caches as EbayPicks and /sealed. The
// client fetches it so the card page, the quick views and the footer stay
// free of new server reads; the CDN keeps each set's answer six hours.
export const dynamic = "force-dynamic";

const LIMIT = 10;

export async function GET(req: Request) {
  const asked = new URL(req.url).searchParams.get("set") ?? "";
  const code = setByCode(asked) ? asked : defaultPicksSet();
  const [ebay, tcg] = await Promise.all([
    // A set with too few eBay listings (Legacy before release) is topped up from other sets, so eBay keeps its place (lib/ebay-top-up.ts).
    ebayWithTopUp(ebaySetOrder(code, defaultPicksSet()), (c) => cachedEbayPicks(c, LIMIT)),
    getSealedGroups("US")
      // An asked set is the page's own: its case and box lead the TCGplayer tiles (boxes and cases plan W4, 2026-12-18).
      .then((groups) => sealedTcgPicks(groups, HOME_DEMAND, LIMIT, undefined, undefined, asked && setByCode(asked) ? asked : null))
      .catch(() => []),
  ]);
  return Response.json(
    { set: code, ebay, tcg },
    {
      headers: {
        "X-Robots-Tag": "noindex",
        "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
      },
    },
  );
}
