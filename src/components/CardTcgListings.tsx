"use client";

import { useMemo } from "react";
import { affiliateUrl } from "@/lib/affiliate";
import { TCGPLAYER_MARKET_RETAILER } from "@/lib/constants";
import type { MarketRow } from "@/lib/market-rows";
import { useCountry } from "./CountryProvider";
import { QuickTcgListings, useSetTcgPicks, type QuickTcgTile } from "./QuickAds";

/** TCGplayer's listings under the card's photo (owner, 2026-12-30), the quick view's own list: this card's US price first, then its set's sealed products. */
export function CardTcgListings({ rows, card, path }: { rows: MarketRow[]; card: { key: string; name: string; imageUrl: string | null; setCode: string; setName: string }; path: string }) {
  const { country } = useCountry();
  const picks = useSetTcgPicks(card.setCode);
  const own = useMemo(() => {
    const us = rows.filter((p) => p.country === "US" && p.priceCents > 0 && p.inStock);
    const pick = (retailer: string) => us.filter((p) => p.retailer === retailer).sort((a, b) => Number(a.isFoil) - Number(b.isFoil) || a.priceCents - b.priceCents)[0];
    return pick("tcgplayer") ?? pick(TCGPLAYER_MARKET_RETAILER) ?? null;
  }, [rows]);
  const tiles: QuickTcgTile[] = [
    ...(own ? [{ key: card.key, name: `${card.name}${own.isFoil ? " (foil)" : ""}`, imageUrl: card.imageUrl, priceCents: own.priceCents, href: own.buyHref, market: own.retailer !== "tcgplayer" }] : []),
    ...(picks ?? []).map((p) => ({ key: p.cardId, name: p.name, imageUrl: p.imageUrl, priceCents: p.priceCents, href: affiliateUrl(p.url, "tcg_item", path), market: p.market, sealed: true })),
  ];
  return (
    <QuickTcgListings
      tiles={tiles}
      loading={picks === null}
      seeAllHref={affiliateUrl(`https://www.tcgplayer.com/search/riftbound-league-of-legends-trading-card-game/product?q=${encodeURIComponent(card.setName)}`, "tcg_item", path)}
      country={country}
      pageType="card_detail"
    />
  );
}
