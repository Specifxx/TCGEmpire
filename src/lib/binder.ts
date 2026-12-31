// THE BINDER (owner, 2026-12-31: "for the collection as well, I kind of want it to feel like a binder … click on a button and it opens it
// as a binder"). The page arithmetic behind components/binder/Binder.tsx: which card sits in which pocket, which pages lie open, and where
// a set starts. The same file in every Compare Empire site with a collection; port fixes by hand.
//
// Pure: no window, no React. Every figure is one the collection page already shows; the binder prices nothing itself.

export interface BinderItem {
  id: string;
  name: string;
  /** The line under the name: set, number, printing. */
  sub?: string;
  image?: string | null;
  /** A larger copy of the picture, for the cover and the close-up, when `largePhoto` cannot work it out. */
  photo?: string | null;
  /** The divider it is filed under: a set, or a kind of sealed product. */
  group: string;
  kind: "card" | "sealed";
  qty: number;
  foil?: boolean;
  /** Today's price of one, already formatted; null when there is none. */
  value: string | null;
  /** The same price as a number, for "Most valuable first" only. */
  cents: number | null;
  /** The market it is priced in. Different currencies are never ranked against each other. */
  market?: string;
  links: { label: string; href: string; paid?: boolean }[];
}

export type BinderSort = "set" | "value" | "name" | "added";
export const BINDER_SORTS: { key: BinderSort; label: string }[] = [
  { key: "set", label: "By set" },
  { key: "value", label: "Most valuable" },
  { key: "name", label: "A to Z" },
  { key: "added", label: "Newest first" },
];

/** Pockets on a page: nine for cards, four larger ones for boxes and packs. */
export const POCKETS = { card: 9, sealed: 4 } as const;

export interface BinderPage {
  kind: "card" | "sealed";
  items: BinderItem[];
}

const byName = (a: BinderItem, b: BinderItem) => a.name.localeCompare(b.name, "en", { numeric: true });

/** Cards first, then sealed (their pockets differ), each in the order asked for. "added" keeps the list's own order, newest first. */
export function sortBinder(items: readonly BinderItem[], sort: BinderSort): BinderItem[] {
  const units = new Map<string, number>();
  for (const i of items) units.set(i.market ?? "", (units.get(i.market ?? "") ?? 0) + i.qty);
  const cmp = (a: BinderItem, b: BinderItem): number => {
    if (sort === "name") return byName(a, b);
    if (sort === "set") return a.group.localeCompare(b.group, "en", { numeric: true }) || byName(a, b);
    if (sort === "value") {
      const [ma, mb] = [a.market ?? "", b.market ?? ""];
      if (ma !== mb) return (units.get(mb) ?? 0) - (units.get(ma) ?? 0) || ma.localeCompare(mb);
      return (b.cents ?? -1) - (a.cents ?? -1) || byName(a, b);
    }
    return 0;
  };
  const list = [...items].sort(cmp); // Array.prototype.sort is stable, so "added" is untouched
  return [...list.filter((i) => i.kind === "card"), ...list.filter((i) => i.kind === "sealed")];
}

export function binderPages(sorted: readonly BinderItem[]): BinderPage[] {
  const out: BinderPage[] = [];
  for (const kind of ["card", "sealed"] as const) {
    const mine = sorted.filter((i) => i.kind === kind);
    for (let n = 0; n < mine.length; n += POCKETS[kind]) out.push({ kind, items: mine.slice(n, n + POCKETS[kind]) });
  }
  return out;
}

/** Each divider and the page (from 1) it starts on, in page order. */
export function binderGroups(pages: readonly BinderPage[]): { name: string; page: number; count: number }[] {
  const out = new Map<string, { name: string; page: number; count: number }>();
  pages.forEach((p, n) =>
    p.items.forEach((i) => {
      const g = out.get(i.group);
      if (g) g.count += 1;
      else out.set(i.group, { name: i.group, page: n + 1, count: 1 });
    }),
  );
  return [...out.values()];
}

// A place in the binder ("at"): 0 is the closed cover. Two pages lie open on a wide screen (the inside of the cover faces page 1), one on a phone.

export const lastAt = (pages: number, two: boolean) => (two ? Math.floor(pages / 2) + 1 : pages);
export const atForPage = (page: number, two: boolean) => (two ? Math.floor(page / 2) + 1 : page);
/** How many sheets are bound in it, the cover not counted. */
export const sheets = (pages: number, two: boolean) => (two ? Math.ceil(pages / 2) : pages);

/** The page numbers in view (from 1); none when only the cover shows. */
export function pagesAt(at: number, pages: number, two: boolean): number[] {
  if (at <= 0) return [];
  return (two ? [2 * at - 2, 2 * at - 1] : [at]).filter((p) => p >= 1 && p <= pages);
}

/** The next stop on the way to a far page: big jumps riffle through in a few steps instead of cutting straight there. */
export function stepToward(at: number, to: number): number {
  const gap = to - at;
  return gap === 0 ? at : at + Math.sign(gap) * Math.max(1, Math.ceil(Math.abs(gap) / 5));
}

/** A sealed product's divider, from its own name. */
export function sealedGroup(name: string): string {
  const n = name.toLowerCase();
  if (/\bcase\b/.test(n)) return "Cases";
  if (/\b1\/\d{2,3}\b|\bmodel kit\b/.test(n)) return "Model kits";
  if (/elite trainer|\betb\b/.test(n)) return "Trainer boxes";
  if (/bundle|gift box|trove|fat pack/.test(n)) return "Bundles";
  if (/\bdecks?\b/.test(n)) return "Decks";
  if (/\btins?\b/.test(n)) return "Tins";
  if (/booster box|\bdisplay\b|\bbox\b/.test(n)) return "Boxes";
  if (/\bpacks?\b|blister|\bbooster\b/.test(n)) return "Packs";
  return "More";
}

/** TCGplayer's larger photo of the same product, for the close-up; any other shop's photo as it is. */
export const largePhoto = (url: string): string => url.replace(/^(https:\/\/tcgplayer-cdn\.tcgplayer\.com\/product\/\d+)_\d+w\.jpg$/, "$1_in_1000x1000.jpg");
