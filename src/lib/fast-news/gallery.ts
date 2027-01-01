// Legacy cards in Riot's own card gallery, as the watcher keeps them (docs/fast-news.md). Pure. set-reveals.yml imports the same
// gallery into the database twice a day and its cards wait for the next release; this is the same cards within minutes, for the
// spoiler pages only. Nothing is guessed: a card without a number, name or picture is left out.
import { pickLegendChampion, withChampion } from "@/lib/legend-name";
import type { RevealEntry } from "@/lib/reveals/legacy";
import type { CapturedRow } from "@/lib/reveals/legacy-items";

export interface GalleryCard {
  // "029/239", "252* of 239" with its slash, "T01": Riot's public code without the set.
  collectorNumber: string;
  name: string;
  type: string | null;
  domains: string[];
  rarity: string | null;
  energyCost: number | null;
  might: number | null;
  text: string | null;
  image: string;
  /** When the watcher first saw it in the gallery (ISO). */
  seenAt: string;
}

const IMAGE = /^https:\/\/cmsassets\.rgpub\.io\/sanity\/images\/[a-z0-9]+\/game_data_live\/[a-f0-9]+-\d+x\d+\.(png|jpg|jpeg|webp)/;
const NUMBER = /^[A-Z]{0,2}\d+[a-z]?\*?(\/\d+)?$/i;
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
function cardOf(o: any, setCode: string, seenAt: string): GalleryCard | null {
  if (String(o?.set?.value?.id ?? "").toUpperCase() !== setCode) return null;
  const code = str(o.publicCode);
  const title = str(o.name);
  const image = str(o.cardImage?.url);
  if (!code || !title || !image || !IMAGE.test(image) || /coming soon/i.test(title)) return null;
  const collectorNumber = code.replace(new RegExp(`^${setCode}-`, "i"), "");
  if (!NUMBER.test(collectorNumber)) return null;
  const type = str(o.cardType?.type?.[0]?.label);
  const subtitle = str(o.subtitle);
  const name = type === "Legend" ? withChampion(title, pickLegendChampion(o.tags?.tags)) : subtitle && !title.includes(subtitle) ? `${title}, ${subtitle}` : title;
  const num = (v: any) => (typeof v?.value?.id === "number" ? v.value.id : null);
  // "Riftbound Unit: Name. rules": the rules in the letters the rest of the site uses ([S] for Might).
  const alt = str(o.cardImage?.accessibilityText) ?? "";
  const rules = /^Riftbound [^:]+: .+?\. ([\s\S]+)$/.exec(alt)?.[1]?.trim() ?? null;
  return {
    collectorNumber,
    name,
    type,
    domains: (Array.isArray(o.domain?.values) ? o.domain.values : []).map((v: any) => str(v?.label)).filter((d: string | null): d is string => !!d && d !== "Colorless"),
    rarity: str(o.rarity?.value?.label),
    energyCost: num(o.energy),
    might: num(o.might),
    text: rules && !/^\[NO TEXT\]$/i.test(rules) ? rules : null,
    image,
    seenAt,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const keyOf = (c: Pick<GalleryCard, "collectorNumber">) => c.collectorNumber.toUpperCase();

/** What we hold, with the gallery's cards of this set: new ones stamped `now`, known ones corrected, none ever dropped. */
export function mergeGallery(held: GalleryCard[], gallery: unknown[], setCode: string, now: string): GalleryCard[] {
  const byKey = new Map(held.map((c) => [keyOf(c), c]));
  for (const o of gallery) {
    const c = cardOf(o, setCode, now);
    if (c) byKey.set(keyOf(c), { ...c, seenAt: byKey.get(keyOf(c))?.seenAt ?? now });
  }
  return [...byKey.values()].sort((a, b) => a.seenAt.localeCompare(b.seenAt) || a.collectorNumber.localeCompare(b.collectorNumber, "en", { numeric: true }));
}

export function parseGallery(json: unknown): GalleryCard[] {
  const cards = (json as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(cards)) throw new Error("legacy-gallery.json has no cards");
  return (cards as GalleryCard[]).filter(
    (c) => !!c && NUMBER.test(String(c.collectorNumber)) && !!str(c.name) && IMAGE.test(String(c.image)) && /^\d{4}-\d{2}-\d{2}T/.test(String(c.seenAt)) && Array.isArray(c.domains),
  );
}

const idOf = (c: GalleryCard, setCode: string) => `riot-${setCode}-${c.collectorNumber}`.toLowerCase().replace(/\*/g, "s").replace(/[^a-z0-9]+/g, "-");

export function galleryEntry(c: GalleryCard, setCode: string): RevealEntry {
  return {
    externalId: idOf(c, setCode),
    setCode,
    collectorNumber: c.collectorNumber,
    name: c.name,
    ...(c.domains.length > 1 ? { domains: c.domains } : {}),
    revealedAt: c.seenAt,
    kind: "official",
    shownBy: "Riot Games, in its official card gallery",
    source: { name: "Riot's card gallery", url: "https://playriftbound.com/en-us/card-gallery/" },
    image: c.image,
  };
}

export function galleryRow(c: GalleryCard, setCode: string): CapturedRow {
  return {
    externalId: idOf(c, setCode),
    type: c.type,
    energyCost: c.energyCost,
    might: c.might,
    domain: c.domains[0] ?? null,
    rarity: c.rarity,
    text: c.text,
  };
}
