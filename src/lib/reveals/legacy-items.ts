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
import { LEGACY_LEGENDS_CONFIRMED, LEGACY_LEGENDS_TOTAL, LEGACY_TOTAL_CARDS } from "@/lib/sets/legacy";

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

/** The prints people chase, rarest first. */
export type ChaseTier = "signature" | "overnumbered" | "special" | "altart" | "rune";
/** "basic" is a basic rune (R01) or a token (T03): neither one of the 239 numbered cards nor a chase print. */
export type PrintKind = "numbered" | ChaseTier | "basic";

// What a card is, read off its number: "029/239" numbered, "252*/239" a Signature, "252/239" overnumbered, "SP1/006" special,
// "029a/239" an alternate art, "R01A" an alternate-art rune.
export function printKind(collectorNumber: string): PrintKind {
  if (/^R\d+[a-z]/i.test(collectorNumber)) return "rune";
  if (/^SP/i.test(collectorNumber)) return "special";
  if (/^[a-z]/i.test(collectorNumber)) return "basic";
  if (collectorNumber.includes("*")) return "signature";
  if (parseInt(collectorNumber, 10) > LEGACY_TOTAL_CARDS) return "overnumbered";
  return /^\d+[a-z]/i.test(collectorNumber) ? "altart" : "numbered";
}

export const isNumberedCard = (collectorNumber: string) => printKind(collectorNumber) === "numbered";

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const listed = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]);

export type RevealCounts = Record<PrintKind, number> & { total: number };

export function revealCounts(items: Pick<RevealItem, "collectorNumber">[]): RevealCounts {
  const counts: RevealCounts = { total: items.length, numbered: 0, signature: 0, overnumbered: 0, special: 0, altart: 0, rune: 0, basic: 0 };
  for (const i of items) counts[printKind(i.collectorNumber)]++;
  return counts;
}

/** "10 of the 239 numbered cards, 1 Showcase print and 6 alternate-art runes": only the parts there are any of. */
export function revealCountLine(c: RevealCounts): string {
  const showcase = c.signature + c.overnumbered + c.special + c.altart;
  return listed(
    [
      `${c.numbered} of the ${LEGACY_TOTAL_CARDS} numbered cards`,
      showcase ? many(showcase, "Showcase print") : "",
      c.rune ? many(c.rune, "alternate-art rune") : "",
      c.basic ? `${c.basic} basic runes and tokens` : "",
    ].filter(Boolean),
  );
}

// Inside a day, what a reader scans for first: the chase prints, then Legends, then the cards by number, runes and tokens last.
function shelfRank(i: RevealItem): number {
  const kind = printKind(i.collectorNumber);
  if (kind === "rune" || kind === "basic") return 3;
  if (kind !== "numbered") return 0;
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

// ── The Signature page (/blog/riftbound-legacy-signature-cards, 2026-12-22) ──────────────────────────────────────────────
// The same reveal log, read for the prints people chase. Radiance's version of the page took more Google clicks than any other
// on the site in October.

export const LEGACY_SIGNATURES_SLUG = "riftbound-legacy-signature-cards";

const CHASE_ORDER: ChaseTier[] = ["signature", "overnumbered", "special", "altart", "rune"];

/** Every chase print, the rarest tier first and by number inside it. */
export function chaseItems(items: RevealItem[]): RevealItem[] {
  const rank = (i: RevealItem) => (CHASE_ORDER as PrintKind[]).indexOf(printKind(i.collectorNumber));
  return items
    .filter((i) => rank(i) >= 0)
    .sort((a, b) => rank(a) - rank(b) || a.collectorNumber.localeCompare(b.collectorNumber, "en", { numeric: true }));
}

/** "1 overnumbered card and 6 alternate-art runes": the chase prints beside the Signatures, which the sentence before it counts. */
export function otherChaseLine(c: RevealCounts): string | null {
  const parts = [
    c.overnumbered ? many(c.overnumbered, "overnumbered card") : "",
    c.special ? many(c.special, "special card") : "",
    c.altart ? many(c.altart, "alternate art") : "",
    c.rune ? many(c.rune, "alternate-art rune") : "",
  ].filter(Boolean);
  return parts.length ? listed(parts) : null;
}

export interface ChaseRow {
  /** The champion, or the card's own name for one that is not a Legend ("K'Sante, Courageous"). */
  label: string;
  base?: RevealItem;
  overnumbered?: RevealItem;
  signature?: RevealItem;
}

const champion = (name: string) => name.split(",")[0].trim();

/**
 * One row per Legend, then one per other card with an overnumbered or signed print, and how many Legends are still to be named.
 * The Legends Riot has named are there from the start; the rest join as the log names them. A print whose type is not known yet
 * sits with the Legends: beside it, a row that says "Not yet" for the same champion would contradict it.
 */
export function chaseRows(items: RevealItem[]): { rows: ChaseRow[]; unnamed: number } {
  const names = (is: (type: string) => boolean) => new Set(items.filter((i) => i.facts?.type && is(i.facts.type)).map((i) => i.entry.name));
  const legendNames = names((t) => t === "Legend");
  const otherNames = names((t) => t !== "Legend");
  const byName = new Map<string, ChaseRow>();
  for (const i of items) {
    const kind = printKind(i.collectorNumber);
    const slot = kind === "signature" || kind === "overnumbered" ? kind : kind === "numbered" && legendNames.has(i.entry.name) ? "base" : null;
    if (!slot) continue;
    const row = byName.get(i.entry.name) ?? { label: i.entry.name };
    row[slot] ??= i;
    byName.set(i.entry.name, row);
  }
  const byLabel = (a: ChaseRow, b: ChaseRow) => a.label.localeCompare(b.label, "en");
  const shown = [...byName.values()].filter((r) => !otherNames.has(r.label));
  const others = [...byName.values()].filter((r) => otherNames.has(r.label));
  const champions = new Set(shown.map((r) => champion(r.label)));
  const waiting = LEGACY_LEGENDS_CONFIRMED.filter((l) => !champions.has(l.name)).map((l): ChaseRow => ({ label: l.name }));
  return {
    rows: [...[...shown, ...waiting].sort(byLabel), ...others.sort(byLabel)],
    unnamed: Math.max(0, LEGACY_LEGENDS_TOTAL - champions.size - waiting.length),
  };
}

/** The Signature page's <title>: it counts them as soon as there is one to count. */
export function legacySignaturesTitle(signatures: number): string {
  return `Riftbound Legacy Signature Cards: ${signatures > 0 ? `${signatures} Shown So Far` : "List, Dates & Past Prices"}`;
}
