// Keep the exact printing for the visible comparison link. Never present a
// unit's price as a Legend price or a sum of printings as a deck cost.
export function championPrices<T extends { type: string | null }>(
  cards: readonly T[], price: (card: T) => number | null | undefined,
) {
  return (["Legend", "Unit"] as const).flatMap(type => {
    const candidates = cards.flatMap(card => {
      const cents = price(card);
      return card.type === type && cents != null && Number.isSafeInteger(cents) && cents > 0 ? [{ card, cents, type }] : [];
    });
    return candidates.sort((a, b) => a.cents - b.cents).slice(0, 1);
  });
}
