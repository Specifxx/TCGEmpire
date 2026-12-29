"use client";

import { CardQuickLink } from "@/components/CardQuickLink";
import type { CardTileData } from "@/components/CardTile";
import { useCountry } from "@/components/CountryProvider";
import { cardDisplayName } from "@/lib/card-name";
import { heroCards } from "@/lib/hero-cards";
import { cardThumbProps } from "@/lib/card-image-url";

/**
 * The hero's five real cards (owner, 2026-12-28: "cards are falling down and shifting and blurring in and out"): today's most wanted, real
 * art, fallen into place across the whole screen, each a link to its price page with the visitor's own cheapest price on it. All of the
 * motion is CSS (globals.css, `show:start`); this is a client component only for the price's market.
 */
export function HeroCards({ cards }: { cards: CardTileData[] }) {
  const { country, price, fmt } = useCountry();
  const hand = heroCards(cards);
  if (hand.length < 3) return null;
  const mid = (hand.length - 1) / 2;
  return (
    <ul className="show-hand" aria-label="Most wanted cards today">
      {hand.map((c, n) => {
        const cents = price(c);
        const stores = c.storeCounts?.[country] ?? 0;
        const name = cardDisplayName(c.name, c);
        const img = cardThumbProps(c, "(max-width: 767px) 100px, 200px");
        return (
          <li key={c.id} style={{ "--i": n - mid, "--a": Math.abs(n - mid) } as React.CSSProperties}>
            <CardQuickLink card={c} className="show-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...img} alt={name} width={300} height={419} decoding="async" />
              {cents != null && (
                <span className="show-price num">
                  {fmt(cents)}
                  {stores > 0 && (
                    <span className="show-stores">
                      {" "}
                      · {stores} {stores === 1 ? "store" : "stores"}
                    </span>
                  )}
                </span>
              )}
            </CardQuickLink>
          </li>
        );
      })}
    </ul>
  );
}
