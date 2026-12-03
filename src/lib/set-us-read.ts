import { offerStock, rankOffers, type SealedOffer } from "./sealed-offers";
import { sealedSlug } from "./sealed-slug";

// A set page's US buyer's read (2026-11-30, DECISIONS.md "Set pages get a US buyer's read"; US growth plan of 19 Nov,
// item 4: "money pages beat the #1 guide"). For a released set, from our own US numbers only: the booster box's cheapest
// open US offer against its published US MSRP, the cheapest US stores with when each was checked, the set's dearest cards
// at their cheapest US price, and one verdict sentence chosen by a fixed rule from those numbers. Never a guess: no MSRP,
// no box or no priced card simply drops that line. Pure.

export interface UsReadStore {
  retailer: string;
  retailerName: string;
  url: string;
  priceCents: number;
  /** Hours since our last read of this row, rounded; null when unknown. */
  checkedHoursAgo: number | null;
}

export interface UsSetRead {
  box: {
    name: string;
    slug: string;
    priceCents: number;
    msrpCents: number | null;
    /** Percent over MSRP (negative = under), whole number; null without an MSRP. */
    overMsrpPct: number | null;
    openStores: number;
  } | null;
  stores: UsReadStore[];
  chase: { id: string; name: string; slug: string | null; priceCents: number; stores: number }[];
  verdict: string;
}

interface Group {
  groupKey: string;
  name: string;
  productType: string;
  setCode: string | null;
  msrpCents: number | null;
  listings: (SealedOffer & { retailer: string; retailerName: string; url: string; lastSeen?: string | null })[];
}

interface GuideRow {
  id: string;
  name: string;
  slug: string | null;
  priceCents: number | null;
  stores: number;
}

const money = (c: number) => `$${(c / 100).toFixed(2)}`;

/** The verdict sentence: a fixed rule over the box's numbers, so it can always be traced to the figures beside it. */
export function usVerdict(setName: string, box: UsSetRead["box"], hasChase: boolean): string {
  const singles = hasChase ? " The chase cards below are priced as singles too." : "";
  if (!box) return `No US store has a ${setName} booster box in stock today, so singles are the way in.${singles}`;
  if (box.overMsrpPct == null)
    return `${setName} has no published US MSRP, so compare the ${box.openStores === 1 ? "store" : `${box.openStores} stores`} below on price alone.${singles}`;
  if (box.overMsrpPct <= 0)
    return `A ${setName} booster box is at or under its US MSRP today (${money(box.priceCents)} against ${money(box.msrpCents!)}): a fair time to buy one.`;
  if (box.overMsrpPct <= 15)
    return `A ${setName} booster box is ${box.overMsrpPct}% over its US MSRP today: fair if you want to open packs; if you want particular cards, buying them as singles is usually cheaper.`;
  return `A ${setName} booster box is ${box.overMsrpPct}% over its US MSRP today: unless you want to open packs, buy the cards you want as singles.${singles}`;
}

/**
 * The read for one set. `groups`: the US market's released sealed groups (getSealedGroups("US")); `guide`: the set's price
 * guide in the US (buildSetView(set, "US").priceGuide). Pure.
 */
export function buildUsSetRead(
  setCode: string,
  setName: string,
  groups: readonly Group[],
  guide: readonly GuideRow[],
  now: number = Date.now(),
): UsSetRead {
  const g = groups.find((x) => x.setCode === setCode && x.productType === "Booster Box");
  const open = g ? rankOffers(g.listings, now).filter((o) => offerStock(o, now) === "open") : [];
  const box =
    g && open.length
      ? {
          name: g.name,
          slug: sealedSlug(g.groupKey),
          priceCents: open[0].priceCents,
          msrpCents: g.msrpCents,
          overMsrpPct: g.msrpCents ? Math.round((open[0].priceCents / g.msrpCents - 1) * 100) : null,
          openStores: new Set(open.map((o) => o.retailer)).size,
        }
      : null;
  const seen = new Set<string>();
  const stores: UsReadStore[] = [];
  for (const o of open) {
    if (seen.has(o.retailer)) continue;
    seen.add(o.retailer);
    const t = o.lastSeen ? Date.parse(o.lastSeen) : NaN;
    stores.push({
      retailer: o.retailer,
      retailerName: o.retailerName,
      url: o.url,
      priceCents: o.priceCents,
      checkedHoursAgo: Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 3600_000)) : null,
    });
    if (stores.length === 5) break;
  }
  const chase = guide
    .filter((r): r is GuideRow & { priceCents: number } => r.priceCents != null)
    .sort((a, b) => b.priceCents - a.priceCents)
    .slice(0, 5)
    .map((r) => ({ id: r.id, name: r.name, slug: r.slug, priceCents: r.priceCents, stores: r.stores }));
  return { box, stores, chase, verdict: usVerdict(setName, box, chase.length > 0) };
}
