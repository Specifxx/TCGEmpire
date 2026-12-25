import { CardImage } from "../CardImage";
import type { BrowseTile } from "@/lib/browse-view";

/** The first cards of the list, held as a hand beside the title (desktop only). The same pictures as their tiles below, so no extra download. */
export function DatabaseFan({ cards }: { cards: BrowseTile[] }) {
  const hand = cards.filter((c) => c.imageUrl && c.orientation !== "landscape").slice(0, 5);
  if (hand.length < 5) return null;
  return (
    <div aria-hidden className="db-fan">
      {hand.map((c) => (
        <span key={c.id}>
          <CardImage card={c} />
        </span>
      ))}
    </div>
  );
}
