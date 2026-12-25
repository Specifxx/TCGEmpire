"use client";

import { CardQuickLink } from "@/components/CardQuickLink";
import type { CardTileData } from "@/components/CardTile";
import { useCountry } from "@/components/CountryProvider";
import { cardDisplayName } from "@/lib/card-name";
import { heroCards } from "@/lib/hero-cards";
import { cardThumbProps } from "@/lib/card-image-url";

/**
 * The hero's hand of cards (owner, 2026-12-25: "one massive screen … much better scroll animations"): today's most wanted cards, real art,
 * fanned in 3D under the headline, each a link to its price page with the visitor's own cheapest price on it. The hand opens as the page
 * scrolls. All of the motion is CSS (globals.css, `show:start`); this is a client component only for the price's market.
 */
export function HeroCards({ cards }: { cards: CardTileData[] }) {
  const { price, fmt } = useCountry();
  const hand = heroCards(cards);
  if (hand.length < 3) return null;
  const mid = (hand.length - 1) / 2;
  return (
    <ul className="show-hand" aria-label="Most wanted cards today">
      {hand.map((c, n) => {
        const cents = price(c);
        const name = cardDisplayName(c.name, c);
        const img = cardThumbProps(c, "(max-width: 767px) 100px, 200px");
        return (
          <li key={c.id} style={{ "--i": n - mid, "--a": Math.abs(n - mid) } as React.CSSProperties}>
            <CardQuickLink card={c} className="show-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...img} alt={name} width={300} height={419} decoding="async" />
              {cents != null && <span className="show-price num">{fmt(cents)}</span>}
            </CardQuickLink>
          </li>
        );
      })}
    </ul>
  );
}
