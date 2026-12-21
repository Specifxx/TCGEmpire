import { MoverRow } from "@/components/PriceWatch";
import type { EditionCard } from "@/lib/winners";
import { BASIS_CURRENCY } from "@/lib/winners";

/**
 * One side of a winners & losers week (lib/winners.ts) as the movers panels' rows (PriceWatch MoverRow): the card, its price on
 * the Thursday and its % move, a plain click opening the quick view. No sparkline: the week has two points, not a series.
 */
export function WinnersList({ items, up }: { items: EditionCard[]; up: boolean }) {
  return (
    <ul className="divide-y divide-ink-800">
      {items.map(({ card, move }) => (
        <MoverRow key={card.id} m={{ card, points: [], nowCents: move.after, refCents: move.before, pct: move.pct }} up={up} currency={BASIS_CURRENCY} spark={false} buy />
      ))}
    </ul>
  );
}
