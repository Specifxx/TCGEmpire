// /sets/legacy/gallery while Legacy is being shown (2026-12-30): every official reveal and every open leak as one list, for the
// page, its title, its structured data and the image sitemap. Server only: it reads the live reveal log.
import type { LaunchCard } from "@/components/launch-gallery/LaunchGallery";
import { cardHref } from "@/lib/card-url";
import { cardImageSrc } from "@/lib/card-image-url";
import { DEFAULT_COUNTRY } from "@/lib/country";
import { getLegacyRevealTiles } from "@/lib/radiance-reveals";
import { LEGACY_LEAK_SOURCE, leakImage, openLeaks, type LegacyLeak } from "@/lib/reveals/legacy-leaks";
import { newestRevealDay, printKind, revealShelves, type RevealItem } from "@/lib/reveals/legacy-items";
import { loadLegacyRevealItems, revealImageSrc } from "@/lib/reveals/legacy-live";
import { rulesParts } from "@/lib/rules-text";
import { LEGACY_SET_CODE, isBeforeLegacyRelease } from "@/lib/sets/legacy";

export const LEGACY_GALLERY_PATH = "/sets/legacy/gallery";
export const LEGACY_LEGENDS_GUIDE = "/guides/riftbound-legacy-legends";

const plain = (text: string | null | undefined) => (text ? rulesParts(text).map((p) => p.text).join("") : undefined);

export function officialCard(i: RevealItem): LaunchCard {
  const { entry, facts, tile } = i;
  const hosted = entry.image.startsWith("/legacy-spoilers/");
  const img = hosted ? revealImageSrc(entry) : (tile && cardImageSrc(tile)) || revealImageSrc(entry, "thumb");
  const kind = printKind(i.collectorNumber);
  const domains = entry.domains ?? (facts?.domain && facts.domain !== "Colorless" ? [facts.domain] : []);
  return {
    id: `lgc-${i.collectorNumber.toLowerCase().replace(/\*/g, "s").replace(/\/.*$/, "")}`,
    name: entry.name,
    number: `${LEGACY_SET_CODE} ${i.collectorNumber}`,
    line: [
      entry.typeLine ?? facts?.type,
      facts?.energyCost != null ? `${facts.energyCost} energy` : null,
      facts?.might != null ? `${facts.might} Might` : null,
      domains.join(" and ") || null,
      facts?.rarity,
    ]
      .filter(Boolean)
      .join(" · "),
    text: plain(facts?.text),
    colours: domains,
    kind: kind === "basic" && !/^R/i.test(i.collectorNumber) ? "Token" : (facts?.type ?? undefined),
    img,
    full: hosted || !tile ? revealImageSrc(entry, "hd") : img,
    ...(tile ? { href: cardHref(tile), hrefLabel: "Card page and every printing" } : {}),
    credit: `Shown by ${entry.shownBy}${entry.imageVia ? `, picture via ${entry.imageVia.name}` : ""}`,
    creditUrl: entry.source.url,
    note: entry.note,
    date: entry.revealedAt.slice(0, 10),
  };
}

export function leakedCard(l: LegacyLeak): LaunchCard {
  return {
    id: `leak-${l.slug}`,
    name: l.name,
    ...(l.collectorNumber ? { number: `${LEGACY_SET_CODE} ${l.collectorNumber}` } : {}),
    line: [l.type, l.domains.join(" and ")].join(" · "),
    text: l.text,
    colours: l.domains,
    kind: l.type,
    leaked: true,
    img: leakImage(l),
    full: leakImage(l, "full"),
    href: LEGACY_LEGENDS_GUIDE,
    hrefLabel: "What this Legend does",
    credit: "Photo of a store display card, seen in Mindwarp's YouTube video",
    creditUrl: LEGACY_LEAK_SOURCE.url,
    note: l.note,
    date: l.seenAt,
  };
}

/** Newest first; on one day the leaks sit after what Riot showed. */
export function legacyGalleryCards(items: RevealItem[]): LaunchCard[] {
  const official = revealShelves(items).flatMap((d) => d.items.map(officialCard));
  const leaks = openLeaks(items.map((i) => i.entry)).map(leakedCard);
  return [...official.map((c) => ({ c, r: 0 })), ...leaks.map((c) => ({ c, r: 1 }))]
    .sort((a, b) => ((a.c.date ?? "") === (b.c.date ?? "") ? a.r - b.r : (a.c.date ?? "") < (b.c.date ?? "") ? 1 : -1))
    .map((x) => x.c);
}

export interface LegacyGallery {
  cards: LaunchCard[];
  official: number;
  leaked: number;
  newest: string | null;
}

/** Null from release day, when the set's ordinary gallery takes the page over. */
export async function getLegacyGallery(): Promise<LegacyGallery | null> {
  const tiles = await getLegacyRevealTiles(DEFAULT_COUNTRY, 86400);
  if (!isBeforeLegacyRelease()) return null;
  // A database that cannot be read costs the card pages' links, never the gallery: the log has the cards.
  const items = await loadLegacyRevealItems(tiles ?? []);
  const cards = legacyGalleryCards(items);
  const leaked = cards.filter((c) => c.leaked).length;
  const day = [newestRevealDay(items), ...cards.filter((c) => c.leaked).map((c) => c.date ?? null)].reduce((a, b) => (!a || (b && b > a) ? b : a), null);
  return { cards, official: cards.length - leaked, leaked, newest: day };
}

export function legacyGalleryTitle({ cards, leaked }: Pick<LegacyGallery, "cards" | "leaked">): string {
  return leaked > 0 ? `Riftbound Legacy Card Gallery: ${cards.length} Reveals & Leaks` : `Riftbound Legacy Card Gallery: All ${cards.length} Cards So Far`;
}

export function legacyGalleryDescription({ official, leaked }: Pick<LegacyGallery, "official" | "leaked">): string {
  return leaked > 0
    ? `Every Riftbound Legacy card so far in large, sharp pictures: ${official} shown by Riot and ${leaked} leaked, each labelled, with full card text.`
    : `Every Riftbound Legacy card shown so far, ${official} in all, in large, sharp pictures with full card text. Filter by domain or type.`;
}
