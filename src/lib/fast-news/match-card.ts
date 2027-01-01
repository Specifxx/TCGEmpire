// Riot's spelling of a card to our card page. Exact names only (either apostrophe, with or without a leading "The"): a name that is not
// in the catalogue, or is two different cards, is refused.
import { nameKey, NotUnderstood } from "@/lib/fast-news/parse-ban";
import { stripEditionSuffix } from "@/lib/legend-name";

export interface CatalogueRow {
  slug: string | null;
  name: string;
  setCode: string;
  setName: string;
  collectorNumber: string;
  isPromo: boolean;
  variant: string | null;
  type: string | null;
  rarity: string | null;
  domain: string | null;
  imageUrl: string | null;
}

/** "043/167": a plain numbered card of its set, not an alternate art, Signature, overnumbered card or promo. */
function isBase(r: CatalogueRow): boolean {
  const m = /^(\d+)\/(\d+)$/.exec(r.collectorNumber);
  return !!m && Number(m[1]) <= Number(m[2]) && !r.isPromo && !r.variant && !!r.slug;
}

/** `order`: set codes, oldest first. A reprinted card is its first printing. */
export function matchCard(name: string, rows: CatalogueRow[], order: string[]): { name: string; row: CatalogueRow } {
  const named = rows.filter((r) => nameKey(stripEditionSuffix(r.name)) === nameKey(name));
  if (!named.length) throw new NotUnderstood(`no card of ours is called "${name}"`);
  const age = (r: CatalogueRow) => (order.includes(r.setCode) ? order.indexOf(r.setCode) : order.length);
  const prints = named.some(isBase)
    ? named.filter(isBase)
    : // Only promos carry the name: the numbered card they are a printing of.
      rows.filter((r) => isBase(r) && named.some((n) => n.setCode === r.setCode && n.collectorNumber === r.collectorNumber));
  const row = prints.sort((a, b) => age(a) - age(b) || a.collectorNumber.localeCompare(b.collectorNumber))[0];
  if (!row) throw new NotUnderstood(`no card page for "${name}"`);
  return { name: stripEditionSuffix(named[0].name), row };
}
