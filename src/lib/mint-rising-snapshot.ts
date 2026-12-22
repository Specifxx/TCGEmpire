import { randomBytes } from "node:crypto";
import { prisma } from "./db";
import { SITE_URL } from "./site";
import { getCachedRisingCards, getRisingWeekAgo, type RisePick, type RiseScope } from "./rise-predictor";
import {
  generateRisingTitle,
  toSnapshotData,
  toSnapshotDrops,
  type RisingSnapshotData,
  type SnapshotEbayDeal,
} from "./rising-snapshot";
import { getPriceMovers } from "./price-history";
import { getCheapestOnEbayFor } from "./arbitrage";
import { DEFAULT_COUNTRY, currencyOf, type Country } from "./country";

// Mints a public, frozen copy of the Rising Cards screener (model RisingSnapshot in prisma/schema.prisma says why a snapshot
// rather than a public live page). ONE copy of the logic for its two callers: the admin panel's button
// (/api/admin/rising-snapshot) and the weekly job (/api/cron/hot-40, 2026-12-22).

export interface MintedSnapshot {
  ok: true;
  title: string;
  url: string;
  createdAt: Date;
  data: RisingSnapshotData;
  /** How many picks were cheapest on eBay when it was taken. */
  cheapestOnEbay: number;
}

export type MintRefusal = { ok: false; reason: "failed" | "thin"; picks: number };

export function risingSnapshotUrl(token: string): string {
  return `${SITE_URL}/rising/${token}`;
}

/**
 * Each pick's Cheapest on eBay verdict, frozen into the snapshot (2026-09-28).
 * Checked in the pick's own basis market — the scope, or for GLOBAL the market
 * whose price the row shows — so the eBay price sits beside a price in the same
 * currency. One lookup per market present, each over the day-cached inputs the
 * homepage's Cheapest on eBay row reads (getCheapestOnEbayFor is self-cached:
 * called directly, never wrapped). It never throws; a market it can't check
 * freezes as "not cheapest on eBay".
 */
async function cheapestOnEbayByPick(picks: readonly RisePick[]): Promise<Map<string, SnapshotEbayDeal>> {
  const byMarket = new Map<Country, string[]>();
  for (const p of picks) byMarket.set(p.basisMarket, [...(byMarket.get(p.basisMarket) ?? []), p.id]);
  const out = new Map<string, SnapshotEbayDeal>();
  await Promise.all(
    [...byMarket].map(async ([market, ids]) => {
      for (const [id, r] of await getCheapestOnEbayFor(market, ids)) {
        out.set(id, {
          url: r.url,
          retailer: r.ebayKey,
          market,
          cents: r.ebayCents,
          currency: currencyOf(market),
          postageKnown: r.postageKnown,
          gapCents: r.gapCents,
        });
      }
    }),
  );
  return out;
}

/** Freeze today's ranking into a public link. `minPicks`: refuse ("thin") a run with fewer cards; 0 mints whatever there is. */
export async function mintRisingSnapshot(scope: RiseScope, { minPicks = 0 } = {}): Promise<MintedSnapshot | MintRefusal> {
  // The SAME cached analysis /tools/rising and the admin page read — minting a
  // snapshot must never trigger a second copy of the 400-card × price-history
  // scan under its own cache key (see the egress rules at the top of lib/db.ts,
  // and the nested-cache rule: getCachedRisingCards caches itself, so it is
  // called directly and never wrapped).
  const analysis = await getCachedRisingCards(scope);

  // A FAILED LOAD IS NEVER MINTED (2026-09-25). getCachedRisingCards returns an
  // empty analysis flagged `failed` when a loader threw; frozen, that would be a
  // permanent public page saying nothing ranked "before enough had built up" —
  // a database blip published as a fact about the market. Refuse, and let the
  // caller say why; the failure is not cached, so a retry in a few minutes can succeed.
  if (analysis.failed) return { ok: false, reason: "failed", picks: 0 };
  if (analysis.picks.length < minPicks) return { ok: false, reason: "thin", picks: analysis.picks.length };

  const now = new Date();
  // The same ranking a week ago, for the Billboard-style movement frozen into
  // this one (lib/rising-movement.ts). NEVER a reason not to mint:
  // getRisingWeekAgo returns null when it can't be rebuilt, and the snapshot is
  // minted without movement. It depends on no earlier snapshot.
  //
  // The week's biggest DROPS (owner, 2026-11-20: every snapshot thumbnail is half rises, half drops), frozen beside the
  // picks: /movers' own plummeting list in the scope's market (GLOBAL: the default market), read through
  // getPriceMovers, which caches itself and is called directly, never wrapped. Its failure is an empty list, never a
  // reason not to mint.
  const dropsMarket: Country = scope === "GLOBAL" ? DEFAULT_COUNTRY : scope;
  const [weekAgo, ebay, movers] = await Promise.all([
    getRisingWeekAgo(scope),
    cheapestOnEbayByPick(analysis.picks),
    getPriceMovers(dropsMarket, 5).catch(() => null),
  ]);
  const drops = { market: dropsMarket, rows: toSnapshotDrops(movers?.plummeting ?? [], currencyOf(dropsMarket)) };
  const data = toSnapshotData(analysis, scope, now, weekAgo, ebay, drops);

  // With no `minPicks`, an empty run is still mintable, deliberately. A market with no searched,
  // priced cards legitimately has nothing to rank, and a link that says so
  // honestly is more useful than a 400 that leaves the admin guessing whether
  // the feature broke. generateRisingTitle has a branch for exactly this.
  const snapshot = await prisma.risingSnapshot.create({
    data: {
      token: randomBytes(24).toString("base64url"),
      scope,
      title: generateRisingTitle(data, now),
      data: data as unknown as object,
    },
  });

  return {
    ok: true,
    title: snapshot.title,
    url: risingSnapshotUrl(snapshot.token),
    createdAt: snapshot.createdAt,
    data,
    cheapestOnEbay: ebay.size,
  };
}
