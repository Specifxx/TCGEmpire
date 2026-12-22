// The Legacy reveal log joined to the card rows (2026-12-22, moved out of LegacyRevealGallery so the spoilers post's own
// gallery, its card-text list and its <title> count the same cards). Pure: no database, no fetch.
import type { CardTileData } from "@/components/CardTile";
import type { RevealTile } from "@/lib/radiance-reveals";
import {
  LEGACY_REVEALS,
  groupByRevealDay,
  revealDayLabel,
  revealKey,
  type RevealDay,
  type RevealEntry,
} from "@/lib/reveals/legacy";
import { LEGACY_TOTAL_CARDS } from "@/lib/sets/legacy";

/** What is printed on the card, from its database row or, before the release that adds it, from its captured row. */
export interface RevealFacts {
  type: string | null;
  energyCost: number | null;
  might: number | null;
  domain: string | null;
  rarity: string | null;
  text: string | null;
}

/** A prisma/manual-cards.json row, as far as the reveal pages read it. */
export interface CapturedRow extends RevealFacts {
  externalId: string;
}

export interface RevealItem {
  key: string;
  collectorNumber: string;
  revealedAt: string;
  entry: RevealEntry;
  /** The card's database row, once a release has added it: it has a card page then. */
  tile?: CardTileData;
  facts: RevealFacts | null;
}

const OFFICIAL_GALLERY: RevealEntry["source"] = {
  name: "Riot's card gallery",
  url: "https://playriftbound.com/en-us/card-gallery/",
};

function factsOf(tile: RevealTile | undefined, row: CapturedRow | undefined): RevealFacts | null {
  if (tile) {
    return {
      type: tile.type || null,
      energyCost: tile.energyCost ?? null,
      might: tile.might ?? null,
      domain: tile.domain || null,
      rarity: tile.rarity || null,
      text: tile.description ?? row?.text ?? null,
    };
  }
  return row ?? null;
}

// The row as a CardTile takes it: without the two fields only this module reads, which would otherwise ride to the browser.
function tileOf({ createdAt: _createdAt, description: _description, ...tile }: RevealTile): CardTileData {
  return tile;
}

/**
 * Every revealed printing: the log's entries, then any database card the log does not name (Riot's official gallery
 * import, badged Official on its import day). `log` and `rows` are the live copies when the page has them
 * (lib/reveals/legacy-live.ts); without them it is the release's own log.
 */
export function buildRevealItems(tiles: RevealTile[], log: RevealEntry[] = LEGACY_REVEALS, rows: CapturedRow[] = []): RevealItem[] {
  const byKey = new Map(tiles.map((t) => [revealKey(t.setCode, t.collectorNumber), t]));
  const byId = new Map(rows.map((r) => [r.externalId, r]));
  const items: RevealItem[] = log.map((e) => {
    const key = revealKey(e.setCode, e.collectorNumber);
    const tile = byKey.get(key);
    return {
      key,
      collectorNumber: e.collectorNumber,
      revealedAt: e.revealedAt,
      entry: e,
      ...(tile ? { tile: tileOf(tile) } : {}),
      facts: factsOf(tile, byId.get(e.externalId)),
    };
  });
  const logged = new Set(items.map((i) => i.key));
  for (const t of tiles) {
    const key = revealKey(t.setCode, t.collectorNumber);
    if (logged.has(key)) continue;
    const at = t.createdAt ? new Date(t.createdAt).toISOString() : new Date().toISOString();
    items.push({
      key,
      collectorNumber: t.collectorNumber,
      revealedAt: at,
      tile: tileOf(t),
      facts: factsOf(t, undefined),
      entry: {
        externalId: t.id,
        setCode: t.setCode,
        collectorNumber: t.collectorNumber,
        name: t.name,
        revealedAt: at,
        kind: "official",
        shownBy: "Riot Games, in its official card gallery",
        source: OFFICIAL_GALLERY,
        image: t.imageThumbUrl ?? t.imageUrl ?? "",
      },
    });
  }
  return items;
}

const isRune = (n: string) => /^R\d/i.test(n);
/** One of the 239 numbered cards ("029/239"); an alternate art ("029a/239") or a number past the total is not. */
export function isNumberedCard(collectorNumber: string): boolean {
  return /^\d+\/\d+$/.test(collectorNumber) && parseInt(collectorNumber, 10) <= LEGACY_TOTAL_CARDS;
}

export interface RevealCounts {
  total: number;
  numbered: number;
  showcase: number;
  runes: number;
}

export function revealCounts(items: Pick<RevealItem, "collectorNumber">[]): RevealCounts {
  const numbered = items.filter((i) => isNumberedCard(i.collectorNumber)).length;
  const runes = items.filter((i) => isRune(i.collectorNumber)).length;
  return { total: items.length, numbered, runes, showcase: items.length - numbered - runes };
}

/** "10 of the 239 numbered cards, 1 Showcase print and 6 runes" — only the parts there are any of. */
export function revealCountLine(c: RevealCounts): string {
  const parts = [
    `${c.numbered} of the ${LEGACY_TOTAL_CARDS} numbered cards`,
    c.showcase ? `${c.showcase} Showcase ${c.showcase === 1 ? "print" : "prints"}` : "",
    c.runes ? `${c.runes} alternate-art ${c.runes === 1 ? "rune" : "runes"}` : "",
  ].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
}

// Inside a day, what a reader scans for first: the chase prints, then Legends, then the cards by number, runes last.
function shelfRank(i: RevealItem): number {
  if (isRune(i.collectorNumber)) return 3;
  if (!isNumberedCard(i.collectorNumber)) return 0;
  return i.facts?.type === "Legend" ? 1 : 2;
}

/** Newest day first (groupByRevealDay), and each day's cards in the order above. */
export function revealShelves(items: RevealItem[]): RevealDay<RevealItem>[] {
  return groupByRevealDay(items).map((d) => ({ day: d.day, items: [...d.items].sort((a, b) => shelfRank(a) - shelfRank(b)) }));
}

/** The newest reveal day, YYYY-MM-DD. */
export function newestRevealDay(items: Pick<RevealItem, "revealedAt">[]): string | null {
  return items.reduce<string | null>((max, i) => (max && max >= i.revealedAt.slice(0, 10) ? max : i.revealedAt.slice(0, 10)), null);
}

export const LEGACY_SPOILERS_SLUG = "riftbound-legacy-spoilers-set-6";

/** The spoilers post's H1 and <title>: the count is the one its gallery draws. */
export function legacySpoilersTitle(total: number): string {
  return `Riftbound Legacy Spoilers: All ${total} Cards Revealed So Far`;
}

export function legacySpoilersDescription(items: Pick<RevealItem, "revealedAt">[]): string {
  const newest = newestRevealDay(items);
  return `Every Riftbound Legacy card shown so far: ${items.length} cards with pictures and full text, newest first.${
    newest ? ` Latest reveal ${revealDayLabel(newest)}.` : ""
  }`;
}
