// Which cards a set's link picture shows, and what it can say about the set (DECISIONS.md, "A link shows real cards", 2026-12-22).
//
// A set still being shown: the newest cards first, from the same live reveal log as its pages (lib/reveals/legacy-live.ts).
// A set that is out: its dearest cards, one print each, the art people know the set by.
import { prisma } from "@/lib/db";
import { isPreorderSetCode, singlesLive, type SetInfo } from "@/lib/constants";
import type { CardImageUrls } from "@/lib/card-image-url";
import { inlinePhoto, ogArt } from "@/lib/og/kit-og";
import { legacyReveals } from "@/lib/og/reveals-picture";
import { inThisRelease, revealImageSrc } from "@/lib/reveals/legacy-live";
import { printKind, type RevealItem } from "@/lib/reveals/legacy-items";
import { LEGACY_SET_CODE } from "@/lib/sets/legacy";

const RARITIES = ["Epic", "Rare", "Uncommon", "Common"];

// Inside a day: the chase prints, then the Legends, then by rarity.
function rank(i: RevealItem): number {
  if (printKind(i.collectorNumber) !== "numbered") return 0;
  if (i.facts?.type === "Legend") return 1;
  const rarity = RARITIES.indexOf(i.facts?.rarity ?? "");
  return rarity < 0 ? 6 : 2 + rarity;
}

const isRune = (i: RevealItem) => ["rune", "basic"].includes(printKind(i.collectorNumber));

/** One picture per card name; Battlefields are printed sideways, so they are left out. */
function oncePerName<T>(rows: T[], name: (r: T) => string, sideways: (r: T) => boolean): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => !sideways(r) && !seen.has(name(r)) && seen.add(name(r)));
}

/** The revealed cards a picture leads with: the newest day first, runes and tokens after everything else. */
export function leadReveals(items: RevealItem[]): RevealItem[] {
  const day = (i: RevealItem) => i.revealedAt.slice(0, 10);
  const sorted = [...items].sort(
    (a, b) =>
      Number(isRune(a)) - Number(isRune(b)) ||
      day(b).localeCompare(day(a)) ||
      rank(a) - rank(b) ||
      a.collectorNumber.localeCompare(b.collectorNumber, "en", { numeric: true }),
  );
  return oncePerName(sorted, (i) => i.entry.name, (i) => i.facts?.type === "Battlefield");
}

export async function revealArts(items: RevealItem[], n: number): Promise<string[]> {
  const arts = await Promise.all(items.slice(0, n).map((i) => inlinePhoto(revealImageSrc(i.entry))));
  return arts.filter((a): a is string => a !== null);
}

type Print = CardImageUrls & { name: string; collectorNumber: string; type: string; orientation: string | null };

/** The prints a picture leads with, in the order given. 174a* and its like are another version of a signed card, sold in China only. */
export function leadPrints<T extends Omit<Print, keyof CardImageUrls>>(rows: T[]): T[] {
  return oncePerName(
    rows.filter((c) => !/^\d+[a-z]\*/i.test(c.collectorNumber)),
    (c) => c.name,
    (c) => c.orientation === "landscape" || c.type === "Battlefield",
  );
}

export interface SetOg {
  /** Still being shown: no single is on sale yet. */
  preview: boolean;
  /** Cards shown so far (preview) or prints in the set; null when it could not be counted. */
  count: number | null;
  /** Card art as data URLs, the first the most striking. */
  arts: string[];
  /** Some of the cards, or their art, could not be read (OG_RETRY). */
  failed: boolean;
}

/** What the set's picture draws: up to `n` cards. `released` leaves out a Legacy card newer than this release, as the gallery does. */
export async function setOg(set: SetInfo, n: number, { released = false } = {}): Promise<SetOg> {
  const preview = isPreorderSetCode(set.code) && !singlesLive(set);
  if (preview && set.code === LEGACY_SET_CODE) {
    const items = (await legacyReveals()).filter((i) => !released || inThisRelease(i.entry));
    const lead = leadReveals(items).slice(0, n);
    const arts = await revealArts(lead, n);
    return { preview, count: items.length, arts, failed: arts.length < lead.length };
  }
  const where = { setCode: set.code, isPromo: false };
  const [count, rows] = await Promise.all([
    prisma.card.count({ where }).catch(() => null),
    prisma.card
      .findMany({
        where: preview ? where : { ...where, lowestPriceCentsUs: { not: null } },
        orderBy: preview ? { createdAt: "desc" } : { lowestPriceCentsUs: "desc" },
        take: 40,
        select: { name: true, collectorNumber: true, type: true, orientation: true, imageUrl: true, imageThumbUrl: true },
      })
      .catch(() => null),
  ]);
  const lead = leadPrints<Print>(rows ?? []).slice(0, n);
  const arts = (await ogArt(lead)).filter((a): a is string => a !== null);
  return { preview, count, arts, failed: count === null || rows === null || arts.length < lead.length };
}
