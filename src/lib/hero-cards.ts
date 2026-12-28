import type { CardTileData } from "@/components/CardTile";

/** How many cards the hero deals: an odd number, so one card stands in the middle. */
export const HERO_CARDS = 5;

/** The cards that fall out of focus around them (decoration): two large in front, the rest small behind. */
export const HERO_DRIFT = 7;

type Art = Pick<CardTileData, "imageUrl" | "imageThumbUrl" | "orientation">;
const portrait = <T extends Art>(cards: T[]) => cards.filter((c) => (c.imageUrl || c.imageThumbUrl) && c.orientation !== "landscape");

/** The cards the hero can show: a portrait card with a picture. Pure, for the tests. */
export function heroCards<T extends Art>(cards: T[]): T[] {
  const ok = portrait(cards).slice(0, HERO_CARDS);
  // An even hand has no middle card: one fewer keeps it centred.
  return ok.length % 2 === 0 ? ok.slice(0, -1) : ok;
}

/** The next cards after the five, for the falling background; none when the list is short. */
export function heroDrift<T extends Art>(cards: T[]): T[] {
  return portrait(cards).slice(HERO_CARDS, HERO_CARDS + HERO_DRIFT);
}
