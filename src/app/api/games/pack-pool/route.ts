import { NextResponse } from "next/server";
import { cheapestBoxOffers } from "@/lib/box-ev";
import { COUNTRY_LIST } from "@/lib/country";
import { openableSets } from "@/lib/pack-deal";
import { packPool, pricedPackPool } from "@/lib/pack-pool";
import { getSetBoxRows } from "@/lib/radiance-cta";
import { getSealedGroups } from "@/lib/sealed-import";

// Everything the pack opener needs for one set: its cards by pack slot with US market prices, and each market's lowest open
// booster box price and price rows. The browser deals from it (components/rip), so a visit is ONE read however many packs are opened. The
// same answer for everyone: no cookie, no country, held by the CDN.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const code = (new URL(req.url).searchParams.get("set") ?? "").toUpperCase();
  try {
    const set = (await openableSets(packPool)).find((s) => s.code === code);
    if (!set) return NextResponse.json({ error: "No packs for this set." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    const [cards, boxRows, boxes] = await Promise.all([
      pricedPackPool(set.code),
      getSetBoxRows(set.code, "/games/pack-sim").catch(() => ({})),
      // getSealedGroups caches itself: never call it inside another cache (egress rule 6, lib/db.ts).
      Promise.all(COUNTRY_LIST.map(async ({ code: market }) => [market, cheapestBoxOffers(await getSealedGroups(market).catch(() => []), new Set([set.code])).get(set.code)?.priceCents] as const)),
    ]);
    if (!cards.length) throw new Error("empty pool");
    return NextResponse.json(
      { code: set.code, name: set.name, cards, box: Object.fromEntries(boxes.filter(([, cents]) => cents != null)), boxRows },
      { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } },
    );
  } catch {
    return NextResponse.json({ error: "Couldn't load this set. Try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
