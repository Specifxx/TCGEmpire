// The product page's long price lists (owner, 2026-12-09: "some items have 100+ price rows … optimise and allow users to filter whilst
// keeping our eBay, Amazon and TCGplayer ones visible"; DECISIONS.md "Long price lists: the cheapest ten, then the tools").
//
// Ported from DexCompare (Specifxx/CompareEmpire, same name and date), where it was measured: 88% of buy clicks were on products
// with 50+ store rows in a market. Here the card page's CardPriceComparison folds its in-stock store rows; every row stays in the server
// HTML (hidden, not removed) so the page's content and Product markup are unchanged for search engines.
//
// The rules (pure, so the server HTML and the browser draw the same rows):
//   • The pinned rows (eBay, TCGplayer, Amazon) are never filtered or folded: they are slots above the stores, outside this module.
//   • A table with FOLD_FROM or more store rows folds: the cheapest TOP_STORES stores you can buy from show, in the ranking the visitor
//     chose (Price or Price + shipping), then "Show all N in-stock stores". Sold-out and not-checked stores are a second step.
//   • The tools: find a store by name, in stock only (on by default), free shipping only (only where a store measured free shipping).
//     A search or the free-shipping filter shows every match (no fold): a filter that hid matches would lie.
//   • Shorter tables are drawn whole, as before, with no tools.
//   • Order, badges and wording are untouched: the filter only takes rows away, never re-ranks one.

/** Store rows shown before "Show all" on a folded table. */
export const TOP_STORES = 10;
/** A table folds (and shows its tools) from this many store rows: "Show all 12" for 2 hidden rows would be noise. */
export const FOLD_FROM = TOP_STORES + 3;

export interface RowFilter {
  /** Find a store: matched against its name and host, accents and punctuation ignored. */
  q: string;
  /** In stock (or taking pre-orders) and checked recently only. */
  stock: boolean;
  /** Free shipping only (measured by the store's own checkout). */
  free: boolean;
  maxCents?: number;
}

export const DEFAULT_FILTER: RowFilter = { q: "", stock: true, free: false };

/** What a row needs for the filter: the StoreRowData fields it reads. */
export interface FilterableRow {
  name: string;
  host: string;
  open: boolean;
  ship?: { max: number } | null;
  /** The item price, to keep the cheapest open store in a folded list (review, 2026-12-09). */
  cents?: number;
  price?: string;
  currency?: string;
}

export const folds = (stores: number): boolean => stores >= FOLD_FROM;

/** Lower case, no accents, letters and digits only: "Pokémon Center" and "pokemoncenter.com" both match "pokemon center". */
export function norm(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

const freeShip = (r: FilterableRow): boolean => r.ship != null && r.ship.max === 0;

export interface PriceStep { cents: number; price: string; count: number }

// Snap to real in-stock prices. Only compare like currencies, never delivery estimates.
export function priceSteps(rows: readonly FilterableRow[]): PriceStep[] {
  const live = rows.filter(r => r.open && r.cents && r.cents > 0);
  if (live.length < 3 || new Set(live.map(r => r.currency)).size > 1) return [];
  const steps = new Map<number, PriceStep>();
  for (const r of live) {
    if (!r.price || !r.cents) return [];
    const step = steps.get(r.cents) ?? { cents: r.cents, price: r.price, count: 0 };
    step.count++;
    steps.set(r.cents, step);
  }
  return steps.size > 1 ? [...steps.values()].sort((a,b) => a.cents - b.cents) : [];
}

export interface Shown<T> {
  steps?: PriceStep[];
  /** The store rows drawn, in the given (ranked) order. */
  shown: T[];
  /** Matching rows behind "Show all" (0 when unfolded or nothing hidden). */
  hidden: number;
  /** Rows that pass every filter (what "Show all N" counts). */
  matches: number;
  /** Stores you can buy from now, of all the rows. */
  open: number;
  /** Sold-out or not-checked stores the in-stock filter is hiding (0 when it is off). */
  closedHidden: number;
  /** Any store with measured free shipping: the free-shipping chip is offered only then. */
  anyFree: boolean;
  /** The filter as applied: in stock is ignored while no store has it in stock (the list would be empty). */
  applied: RowFilter;
}

/**
 * The first `n` rows in the given (ranked) order, always including the open row with the lowest item price: under "Price + shipping"
 * a store whose shipping is unknown ranks after every measured one, and the lowest price the title, the meta and the count line state
 * must never be folded away (Fable review, 2026-12-09: 102 of 2,084 folded Dex tables hid it). It takes the last place, order kept.
 */
export function withCheapest<T extends FilterableRow>(rows: readonly T[], n: number): T[] {
  const head = rows.slice(0, n);
  let low: T | null = null;
  for (const r of rows) if (r.open && r.cents != null && r.cents > 0 && (low == null || r.cents < (low.cents as number))) low = r;
  if (!low || head.includes(low) || n < 1) return head;
  return [...head.slice(0, n - 1), low];
}

/** The rows the table draws for a filter, given the rows in their ranked order. */
export function applyFilter<T extends FilterableRow>(rows: readonly T[], f: RowFilter, expanded: boolean): Shown<T> {
  const open = rows.filter((r) => r.open).length;
  const anyFree = rows.some(freeShip);
  const applied: RowFilter = { q: f.q, stock: f.stock && open > 0, free: f.free && anyFree };
  const steps = priceSteps(rows);
  if (steps.some(s => s.cents === f.maxCents)) applied.maxCents = f.maxCents;
  const q = norm(applied.q);
  const matching = rows.filter((r) => (!applied.maxCents || (r.cents != null && r.cents > 0 && r.cents <= applied.maxCents)) && (!applied.stock || r.open) && (!applied.free || freeShip(r)) && (!q || norm(r.name).includes(q) || norm(r.host).includes(q)));
  const closedHidden = applied.stock ? rows.length - open : 0;
  // A search or a free-shipping filter shows every match; the plain list folds at TOP_STORES.
  const narrowed = q !== "" || applied.free || !!applied.maxCents;
  const fold = folds(rows.length) && !expanded && !narrowed;
  const shown = fold ? withCheapest(matching, TOP_STORES) : matching;
  return { ...(steps.length ? { steps } : {}), shown, hidden: matching.length - shown.length, matches: matching.length, open, closedHidden, anyFree, applied };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The fold's button: "Show all 56 in-stock stores" (or "Show all 133 stores" with the in-stock filter off). */
export function showAllLabel(matches: number, stock: boolean, preorder: boolean): string {
  return `Show all ${matches} ${stock ? (preorder ? "available " : "in-stock ") : ""}${matches === 1 ? "store" : "stores"}`;
}

/** The line under the stores while the in-stock filter hides some: "77 stores sold out or not checked". */
export function closedLabel(n: number): string {
  return `${plural(n, "store")} sold out or not checked`;
}

/**
 * The tools' count line: "34 in stock · $159.00 to $420.00" (the offers you can buy from now, TCGplayer's comparable offer included, and
 * their price range: the same figures as the page's Product markup, so its offerCount, lowPrice and highPrice stay on the page while
 * the dearer rows are folded); "12 matches" while a search or filter narrows the list.
 */
export function countLabel(s: Pick<Shown<unknown>, "matches" | "applied">, preorder: boolean, range: OpenRange | null): string {
  if (norm(s.applied.q) || s.applied.free || s.applied.maxCents) return `${plural(s.matches, "match", "matches")}`;
  if (!range) return preorder ? "None available now" : "None in stock now";
  return `${range.n} ${preorder ? "available" : "in stock"} · ${range.n === 1 ? range.low : `${range.low} to ${range.high}`}`;
}

export interface OpenRange {
  n: number;
  low: string;
  high: string;
}

/** The open offers' count and price range, from rows priced in cents with their formatted price. Null when none is open. */
export function openRange(rows: readonly { open: boolean; cents: number; price: string }[]): OpenRange | null {
  const open = rows.filter((r) => r.open && r.price);
  if (!open.length) return null;
  let lo = open[0];
  let hi = open[0];
  for (const r of open) {
    if (r.cents < lo.cents) lo = r;
    if (r.cents > hi.cents) hi = r;
  }
  return { n: open.length, low: lo.price, high: hi.price };
}

// The visitor's In stock choice, kept between pages. Never the search words or Free shipping: they narrow one product's list, and a
// remembered Free shipping opened the next product at 2 of 76 stores (Fable review, 2026-12-09).
export const FILTER_STORE = "rowfilter1";

export function parseStored(raw: string | null): Pick<RowFilter, "stock" | "free"> | null {
  if (!raw) return null;
  const m = /^s([01])f([01])$/.exec(raw);
  return m ? { stock: m[1] === "1", free: false } : null;
}

export const serialise = (f: Pick<RowFilter, "stock" | "free">): string => `s${f.stock ? 1 : 0}f0`;
