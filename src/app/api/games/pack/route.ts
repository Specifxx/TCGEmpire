import { NextResponse } from "next/server";
import { getCountry } from "@/lib/get-country";
import { COUNTRIES, pickPrice } from "@/lib/country";
import { canFillPack, dealPack, openableSets } from "@/lib/pack-deal";
import { packPool } from "@/lib/pack-pool";

export const dynamic = "force-dynamic";

// Pack-opening simulator data: ONE virtual Riftbound pack from the real cards of
// a set. The deal itself (slots, odds, no repeats) is lib/pack-deal.ts; which
// sets can be opened is openableSets() there, the same list the page's picker
// shows. Prices are live and public on the site already, so shipping them is
// fine (it's a toy, not a contest). A card with no listing in the visitor's
// market comes through with priceCents = null.

type PackCard = {
  id: string;
  slug: string | null;
  name: string;
  setCode: string;
  collectorNumber: string;
  img: string;
  rarity: string;
  type: string;
  priceCents: number | null;
};

export async function GET(req: Request) {
  const requested = (new URL(req.url).searchParams.get("set") ?? "").toUpperCase();
  const country = getCountry();

  try {
    const sets = await openableSets(packPool);
    // The set asked for, then every other one newest first: a set whose cards
    // can't fill a pack yet hands over to the current set, never to Origins.
    const order = [...sets.filter((s) => s.code === requested), ...sets.filter((s) => s.code !== requested)];
    for (const set of order) {
      const rows = await packPool(set.code);
      if (!canFillPack(rows, set.code)) continue;
      const { cards, runeSlotDealt } = dealPack(rows, set.code);
      return NextResponse.json(
        {
          currency: COUNTRIES[country].currency,
          setCode: set.code,
          setName: set.name,
          cards: cards.map(
            (c): PackCard => ({
              id: c.id,
              slug: c.slug,
              name: c.name,
              setCode: c.setCode,
              collectorNumber: c.collectorNumber,
              img: c.imageThumbUrl!,
              rarity: c.rarity,
              type: c.type,
              priceCents: pickPrice(c, country),
            }),
          ),
          // False when the set has no basic rune catalogued, so the pack is 13
          // cards rather than the 14 Riot describes. The page says so.
          runeSlotDealt,
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return NextResponse.json({ error: "No pack data for this set yet." }, { status: 503 });
  } catch {
    return NextResponse.json({ error: "Couldn't open the pack — try again." }, { status: 503 });
  }
}
