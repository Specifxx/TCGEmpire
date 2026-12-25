import type { CardTileData } from "@/components/CardTile";

/** How many cards the hero deals: an odd number, so one card stands in the middle. */
export const HERO_CARDS = 5;

/** The cards the hero can show: a portrait card with a picture. Pure, for the tests. */
export function heroCards<T extends Pick<CardTileData, "imageUrl" | "imageThumbUrl" | "orientation">>(cards: T[]): T[] {
  const ok = cards.filter((c) => (c.imageUrl || c.imageThumbUrl) && c.orientation !== "landscape").slice(0, HERO_CARDS);
  // An even hand has no middle card: one fewer keeps it centred.
  return ok.length % 2 === 0 ? ok.slice(0, -1) : ok;
}
