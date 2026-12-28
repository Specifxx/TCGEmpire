import type { prisma } from "./db";
import type { Country } from "./country";
import { ALL_FALLBACK_RETAILERS } from "./constants";
import { ALERT_FRESH_MS, ALERT_LOOKBACK_MS, ALERT_ROWS_PER_PAIR, alertPairKey, alertPriceFromRows, type AlertPriceRow } from "./alert-price";
import { alertConditionRank } from "./condition";
import { withLiveData } from "./public-data/mode";

// "Cheaper on eBay" / "Cheaper on TCGplayer" for a watched card (owner, 2026-12-28: "we can notify them when we see like
// an eBay price that's cheaper, or like a TCG player price that's cheaper, that directly links them to our affiliates").
//
// A SEPARATE signal beside the alert price (lib/alert-price.ts), which still never contains eBay: a watch's baseline,
// target, drop and restock rules are untouched by anything here.
//
//   • eBay: the market's own eBay row must beat EVERYTHING else in stock there, TCGplayer included.
//   • TCGplayer: US only, where its row is a real listing that ships at home. It must be the cheapest copy, and is
//     compared with the cheapest shop that is not TCGplayer.
//   • Both sides are the same finish (foil or not), Near Mint or unstated, seen by an import inside 36 hours.
//   • Stated postage is added to the find and never to the shop, so the saving is never overstated by postage we know.
//   • A gap over CHEAPER_MAX_PCT is a wrong printing or a scam more often than a bargain: nothing is said.

export type CheaperVenue = "ebay" | "tcgplayer";

export interface CheaperFind {
  venue: CheaperVenue;
  retailer: string; // RetailerPrice key: ebay, ebay_us, tcgplayer…
  name: string; // "eBay" | "TCGplayer"
  url: string; // the raw listing URL; the caller adds our tag
  priceCents: number; // the listing's own price
  postageCents: number | null; // stated by the listing, else null
  totalCents: number; // price plus stated postage
  shopCents: number; // the cheapest other copy's item price
  shopName: string;
  saveCents: number;
  savePct: number; // whole %, rounded down
  condition: string | null;
  checkedAt: Date;
}

/** Shown on the watchlist from here… */
export const CHEAPER_MIN_PCT = 10;
export const CHEAPER_MIN_CENTS = 100;
/** …and emailed only when it is clearly cheaper. */
export const CHEAPER_EMAIL_MIN_PCT = 15;
export const CHEAPER_EMAIL_MIN_CENTS = 200;
export const CHEAPER_MAX_PCT = 60;
/** The same card is mentioned again only after this long, or a further CHEAPER_REFIRE_STEP_PCT down. */
export const CHEAPER_REPEAT_MS = 30 * 24 * 60 * 60 * 1000;
export const CHEAPER_REFIRE_STEP_PCT = 10;

const EBAY_ROW: Record<Country, string> = { AU: "ebay", US: "ebay_us", UK: "ebay_uk", SG: "ebay_sg", CA: "ebay_ca", EU: "ebay_eu" };

export interface CheaperRow extends AlertPriceRow {
  isFoil: boolean;
}

/** Pure: the find for one (card, market) from its rows, or null. */
export function cheaperFind(market: Country, rows: readonly CheaperRow[], now: Date): CheaperFind | null {
  // alertPriceFromRows drops eBay itself, and says "unknown" when a cheaper shop's feed is down: then nothing is claimed.
  const overall = alertPriceFromRows(rows, now);
  if (overall.state !== "priced") return null;
  const lead = overall.stores[0]!;
  // The finish of the cheapest copy. Both finishes at that price: the plain one.
  const leadRows = rows.filter((r) => r.retailer === lead.retailer && r.priceCents === lead.priceCents && r.url === lead.url);
  const foil = leadRows.length > 0 && leadRows.every((r) => r.isFoil);
  const same = rows.filter((r) => r.isFoil === foil);

  const ebay = same
    .filter(
      (r) =>
        r.retailer === EBAY_ROW[market] &&
        r.inStock &&
        r.derived !== true &&
        r.priceCents > 0 &&
        alertConditionRank(r.condition) === 0 &&
        now.getTime() - r.lastSeen.getTime() <= ALERT_FRESH_MS,
    )
    .sort((a, b) => a.priceCents + (a.shippingCents ?? 0) - (b.priceCents + (b.shippingCents ?? 0)))[0];
  if (ebay) {
    const hit = score("ebay", "eBay", ebay, lead.priceCents, lead.name);
    if (hit) return hit;
  }

  if (market === "US" && lead.retailer === "tcgplayer") {
    const shop = alertPriceFromRows(same.filter((r) => r.retailer !== "tcgplayer"), now);
    if (shop.state === "priced") return score("tcgplayer", "TCGplayer", lead, shop.priceCents!, shop.stores[0]!.name);
  }
  return null;
}

function score(
  venue: CheaperVenue,
  name: string,
  row: { retailer: string; url: string; priceCents: number; shippingCents: number | null; condition: string | null; lastSeen: Date },
  shopCents: number,
  shopName: string,
): CheaperFind | null {
  const totalCents = row.priceCents + (row.shippingCents ?? 0);
  const saveCents = shopCents - totalCents;
  const pct = (saveCents / shopCents) * 100;
  if (!row.url || saveCents < CHEAPER_MIN_CENTS || pct < CHEAPER_MIN_PCT || pct > CHEAPER_MAX_PCT) return null;
  return {
    venue,
    retailer: row.retailer,
    name,
    url: row.url,
    priceCents: row.priceCents,
    postageCents: row.shippingCents,
    totalCents,
    shopCents,
    shopName,
    saveCents,
    savePct: Math.floor(pct),
    condition: row.condition,
    checkedAt: row.lastSeen,
  };
}

/** Is this find worth an email, given what we last told this watch? An eBay copy with unknown postage never is. */
export function shouldEmailCheaper(opts: {
  find: CheaperFind | null | undefined;
  cheaperNotifiedAt: Date | null | undefined;
  cheaperNotifiedCents: number | null | undefined;
  now: Date;
}): boolean {
  const { find, cheaperNotifiedAt, cheaperNotifiedCents, now } = opts;
  if (!find || find.savePct < CHEAPER_EMAIL_MIN_PCT || find.saveCents < CHEAPER_EMAIL_MIN_CENTS) return false;
  if (find.venue === "ebay" && find.postageCents == null) return false;
  if (cheaperNotifiedAt == null || cheaperNotifiedCents == null) return true;
  if (now.getTime() - cheaperNotifiedAt.getTime() >= CHEAPER_REPEAT_MS) return true;
  return find.totalCents <= Math.floor((cheaperNotifiedCents * (100 - CHEAPER_REFIRE_STEP_PCT)) / 100);
}

/** The finds for many watched pairs, in ONE bounded read of the live listings. Keyed by alertPairKey. */
export function findCheaper(
  db: Pick<typeof prisma, "retailerPrice">,
  pairs: readonly { cardId: string; market: Country }[],
  now: Date = new Date(),
): Promise<Map<string, CheaperFind>> {
  return withLiveData(async () => {
    const out = new Map<string, CheaperFind>();
    const byMarket = new Map<Country, Set<string>>();
    for (const p of pairs) byMarket.set(p.market, (byMarket.get(p.market) ?? new Set<string>()).add(p.cardId));
    if (!byMarket.size) return out;
    const count = [...byMarket.values()].reduce((n, s) => n + s.size, 0);
    const rows = await db.retailerPrice.findMany({
      where: {
        inStock: true,
        lastSeen: { gte: new Date(now.getTime() - ALERT_LOOKBACK_MS) },
        retailer: { notIn: [...ALL_FALLBACK_RETAILERS] },
        OR: [...byMarket].map(([country, ids]) => ({ country, cardId: { in: [...ids] } })),
      },
      select: {
        cardId: true,
        country: true,
        retailer: true,
        retailerName: true,
        priceCents: true,
        shippingCents: true,
        condition: true,
        url: true,
        inStock: true,
        lastSeen: true,
        derived: true,
        isFoil: true,
      },
      orderBy: { priceCents: "asc" },
      take: count * ALERT_ROWS_PER_PAIR,
    });
    const grouped = new Map<string, CheaperRow[]>();
    for (const r of rows) {
      const k = alertPairKey(r.country, r.cardId);
      const list = grouped.get(k);
      if (list) list.push(r);
      else grouped.set(k, [r]);
    }
    for (const [market, ids] of byMarket) {
      for (const id of ids) {
        const k = alertPairKey(market, id);
        const find = cheaperFind(market, grouped.get(k) ?? [], now);
        if (find) out.set(k, find);
      }
    }
    return out;
  });
}
