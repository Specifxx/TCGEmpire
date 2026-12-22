import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cardImageSrc } from "@/lib/card-image-url";
import { INTL_ENABLED } from "@/lib/country";
import { getCountry } from "@/lib/get-country";
import { fetchRowsFor } from "@/lib/fetchtcg";

// Card detail (incl. live retailer prices) for the quick-view modal. Resolves by
// slug or legacy id. Cached at the CDN for six hours, a day stale (cost,
// 2026-11-05): prices change with the twice-daily import, and the release
// that follows the morning one empties the CDN anyway.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  // While intl is off, hard-filter to AU so no non-AU rows ever reach the client
  // (the client still filters by country, but this is defence-in-depth). When
  // intl is on we return all markets and let the client switch without a re-fetch.
  const priceWhere = INTL_ENABLED ? undefined : { country: getCountry() };
  const card = await prisma.card.findFirst({
    where: { OR: [{ slug: params.id }, { id: params.id }] },
    select: {
      id: true,
      slug: true,
      name: true,
      setName: true,
      setCode: true,
      collectorNumber: true,
      domain: true,
      type: true,
      rarity: true,
      variant: true,
      isPromo: true,
      energyCost: true,
      might: true,
      power: true,
      imageUrl: true,
      imageThumbUrl: true,
      blurDataUrl: true,
      orientation: true,
      artSeed: true,
      lowestPriceCents: true,
      lowestPriceCentsUs: true,
      lowestPriceCentsUk: true,
      lowestPriceCentsSg: true,
      lowestPriceCentsCa: true,
      lowestPriceCentsEu: true,
      // Last time the eBay pass reached this card — drives the "search eBay" fallback.
      ebayCheckedAt: true,
      retailerPrices: {
        where: priceWhere,
        orderBy: { priceCents: "asc" },
        // country is returned so the client can show just the selected market's
        // listings (keeps this response cacheable regardless of the viewer's country).
        select: { id: true, retailer: true, retailerName: true, priceCents: true, shippingCents: true, condition: true, url: true, inStock: true, country: true, isFoil: true, lastSeen: true },
      },
      // Cached eBay Ad carousel listings (same data the full card page shows) —
      // a handful of rows per market, so returning every country here is cheap
      // and keeps this response cacheable regardless of the viewer's market.
      ebayAdListings: {
        orderBy: [{ country: "asc" }, { rank: "asc" }],
        select: { country: true, rank: true, priceCents: true, shippingCents: true, currency: true, url: true, title: true, imageUrl: true },
      },
      // Graded slabs for the quick-view's eBay tabs. Chase-tier only, so for
      // most cards this comes back empty and the modal renders exactly the
      // single carousel it always did.
      //
      // Filtered HERE rather than in the client: a slab that stopped refreshing
      // must never reach the browser with an affiliate link on it. The renderer
      // checks again — two independent layers, because a pass runs on a
      // schedule and listings end continuously.
      ebayGradedListings: {
        where: { updatedAt: { gte: new Date(Date.now() - 72 * 3600 * 1000) } },
        orderBy: [{ grade: "desc" }, { priceCents: "asc" }],
        take: 36, // six per market (price-import.ts GRADED_PER_CARD), six markets
        select: {
          itemId: true, cardId: true, country: true, priceCents: true, shippingCents: true,
          currency: true, url: true, title: true, imageUrl: true, grader: true, grade: true,
        },
      },
    },
  });

  if (!card) return NextResponse.json({ error: "not found" }, { status: 404 });

  // Normalise the two art URLs on the way out (lib/card-image-url.ts): the
  // column still holds the CDN's dead `originals/` path, and this response is a
  // documented public endpoint — third parties get the URL that resolves, the
  // same one the site itself renders.
  // Fetch TCG's own AU listing of this printing, the same rows the full card page draws (lib/fetchtcg.ts; null without the
  // build-time file). The quick view read only retailerPrices and so said "nothing in stock" where the page showed Fetch.
  const fetchRows = fetchRowsFor(card);
  const body = { ...card, fetchRows, imageUrl: cardImageSrc(card, { full: true, absolute: true }), imageThumbUrl: cardImageSrc(card, { absolute: true }) };

  return NextResponse.json(body, {
    headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" },
  });
}
