// What the sealed quick view adds round its price rows (owner, 2026-12-28): TCGplayer's own US$ price for the product, the set's other
// products on TCGplayer, eBay's listings of other sealed products in the visitor's market, and the price history. Pure, client-safe;
// app/api/sealed-quick/[slug] feeds it the sealed loader's cached groups. Nothing here enters a ranking, a best price or an alert.
import type { TcgPick } from "@/components/TcgplayerPicksLive";
import type { CaseBuyData } from "./case-buy";
import type { DemandFile } from "./home-rank";
import { offerStock } from "./sealed-offers";
import { sealedTcgPicks } from "./sealed-tcg-picks";
import { sealedSlug } from "./sealed-slug";
import { ebaySealedTiles, type TakeoverSealedGroup } from "./takeover-sealed";

/** TCGplayer's US listing of a product, in US cents. Display only outside the US (constants.ts, THE RULE). */
export interface SealedTcgUsd {
  priceCents: number;
  url: string;
}

export interface SealedQuick {
  tcg: SealedTcgUsd | null;
  more: TcgPick[];
  /** The visitor's market, its own currency. */
  ebay: { slug: string; name: string; imageUrl: string; priceCents: number; url: string }[];
  /** The free week (lib/history-access.ts). */
  history: { t: number; v: number }[];
  /** When the shops' own series past that week starts (members read it from ./history), or null. */
  olderFrom: number | null;
  /** The same set's sealed case (lib/case-buy.ts), on a box or bundle. */
  kase: CaseBuyData | null;
}

export const EMPTY_SEALED_QUICK: SealedQuick = { tcg: null, more: [], ebay: [], history: [], olderFrom: null, kase: null };

type Listing = { retailer: string; priceCents: number; url: string; inStock: boolean; lastSeen: string };
type Group = Omit<TakeoverSealedGroup, "listings"> & { listings: Listing[] };

/** The US group's own open TCGplayer row, or null. */
export function sealedTcgUsd(us: { listings: Listing[] } | null | undefined, now: number = Date.now()): SealedTcgUsd | null {
  const r = us?.listings.find((l) => l.retailer === "tcgplayer" && l.priceCents > 0 && !!l.url && offerStock(l, now) === "open");
  return r ? { priceCents: r.priceCents, url: r.url } : null;
}

const MORE = 6;
const EBAY = 7;

export function buildSealedQuick(opts: {
  slug: string;
  /** This product's own groups (a pre-order's too). */
  ownUs: Group | null | undefined;
  own: Group | null | undefined;
  /** The other products to draw from: what is buyable today (never pre-orders). */
  us: readonly Group[];
  mine: readonly Group[];
  demand: DemandFile | null | undefined;
  history: SealedQuick["history"];
  olderFrom?: number | null;
  kase?: CaseBuyData | null;
  now?: number;
}): SealedQuick {
  const now = opts.now ?? Date.now();
  // Only rows a buyer can use today: a listing not read for 72 hours is not a live listing.
  const live = (groups: readonly Group[]) => groups.map((g) => ({ ...g, listings: g.listings.filter((l) => offerStock(l, now) === "open") }));
  const is = (g: Group) => sealedSlug(g.groupKey) === opts.slug;
  const set = (opts.own ?? opts.ownUs)?.setCode ?? null;
  const setOf = new Map(opts.mine.map((g) => [sealedSlug(g.groupKey), g.setCode]));
  const ebay = ebaySealedTiles(live(opts.mine), opts.demand, 400)
    .filter((t) => t.key !== opts.slug && t.url && t.priceCents != null)
    .map((t, i) => ({ t, i, same: set != null && setOf.get(t.key) === set ? 0 : 1 }))
    .sort((a, b) => a.same - b.same || a.i - b.i)
    .slice(0, EBAY)
    .map(({ t }) => ({ slug: t.key, name: t.name, imageUrl: t.imageUrl, priceCents: t.priceCents!, url: t.url! }));
  return {
    tcg: sealedTcgUsd(opts.ownUs, now),
    more: sealedTcgPicks(live(opts.us).filter((g) => !is(g)), opts.demand, MORE, undefined, undefined, set),
    ebay,
    history: opts.history,
    olderFrom: opts.olderFrom ?? null,
    kase: opts.kase ?? null,
  };
}
