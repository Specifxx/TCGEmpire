// COLLECTOR 2026 WRAPPED, RiftCompare's numbers (lib/wrapped-card.ts draws them). One member's own binder and pull logs,
// read per request, uncached and select-limited, called only from the signed-in /portfolio/wrapped page for the member
// who is signed in: never another member's rows, never a public page, never cached (the egress rules in lib/db.ts).
import { prisma } from "@/lib/db";
import { pickPrice, type Country } from "@/lib/country";
import { CONDITION_MULTIPLIER } from "@/lib/constants";
import { investedCents } from "@/lib/collection-cost";
import { cardImageSrc } from "@/lib/card-image-url";
import { WRAPPED_YEAR, type WrappedStats } from "@/lib/wrapped-card";

const PRICE_SELECT = {
  lowestPriceCents: true,
  lowestPriceCentsUs: true,
  lowestPriceCentsUk: true,
  lowestPriceCentsSg: true,
  lowestPriceCentsCa: true,
  lowestPriceCentsEu: true,
} as const;

export interface WrappedRow {
  quantity: number;
  condition: string;
  createdAt: Date;
  costBasisCents: number | null;
  costBasisIsTotal: boolean;
  name: string;
  setCode: string;
  setName: string | null;
  image: string | null;
  /** one copy's market price in the member's market, condition applied, or null */
  unitCents: number | null;
}

export interface WrappedPull {
  packs: number;
  hits: { name: string; cents: number | null }[];
}

const yearStart = Date.UTC(WRAPPED_YEAR, 0, 1);
const yearEnd = Date.UTC(WRAPPED_YEAR + 1, 0, 1);
const inYear = (d: Date) => d.getTime() >= yearStart && d.getTime() < yearEnd;

/** Pure: the year's stats from the rows. Exported for tests/wrapped.test.ts. */
export function riftWrappedStats(rows: WrappedRow[], pulls: WrappedPull[], currency: string): WrappedStats {
  let units = 0;
  let added = 0;
  let value = 0;
  let invested = 0;
  let costedValue = 0;
  const bySet = new Map<string, { name: string; units: number }>();
  const byMonth = new Array<number>(12).fill(0);
  let top: WrappedStats["top"] = null;
  let riser: WrappedStats["riser"] = null;
  for (const r of rows) {
    units += r.quantity;
    if (inYear(r.createdAt)) {
      added += r.quantity;
      byMonth[r.createdAt.getUTCMonth()] += r.quantity;
    }
    const s = bySet.get(r.setCode) ?? { name: r.setName || r.setCode, units: 0 };
    s.units += r.quantity;
    bySet.set(r.setCode, s);
    if (r.unitCents == null) continue;
    const rowValue = r.unitCents * r.quantity;
    value += rowValue;
    if (!top || r.unitCents > top.cents) top = { name: r.name, cents: r.unitCents, image: r.image };
    const paid = investedCents(r);
    if (paid != null && paid > 0) {
      invested += paid;
      costedValue += rowValue;
      const pct = ((rowValue - paid) / paid) * 100;
      if (pct > 0 && rowValue >= 100 && (!riser || pct > riser.pct)) riser = { name: r.name, pct };
    }
  }
  const fav = [...bySet.values()].sort((a, b) => b.units - a.units)[0];
  const maxMonth = Math.max(...byMonth);
  let packs = 0;
  let best: { name: string; cents: number } | null = null;
  for (const p of pulls) {
    packs += p.packs;
    for (const h of p.hits) if (h.cents != null && (!best || h.cents > best.cents)) best = { name: h.name, cents: h.cents };
  }
  return {
    noun: "cards",
    units,
    addedThisYear: added,
    valueCents: value,
    currency,
    top,
    riser,
    sincePct: invested > 0 ? Math.round(((costedValue - invested) / invested) * 1000) / 10 : null,
    favourite: fav && bySet.size > 1 ? { label: "set", name: fav.name } : null,
    spread: bySet.size,
    sealedShare: null,
    packs,
    bestPull: best?.name ?? null,
    busiestMonth: added >= 3 && maxMonth > 0 ? byMonth.indexOf(maxMonth) : null,
  };
}

/** The signed-in member's own Wrapped numbers, or null when the database can't answer (the page then says so). */
export async function getRiftWrapped(userId: string, country: Country, currency: string): Promise<WrappedStats | null> {
  try {
    const rows = await prisma.collectionCard.findMany({
      where: { userId },
      take: 5000,
      select: {
        quantity: true,
        condition: true,
        createdAt: true,
        costBasisCents: true,
        costBasisIsTotal: true,
        card: { select: { name: true, setCode: true, setName: true, imageUrl: true, imageThumbUrl: true, ...PRICE_SELECT } },
      },
    });
    const logs = await prisma.pullLog.findMany({
      where: { userId, createdAt: { gte: new Date(yearStart), lt: new Date(yearEnd) } },
      take: 1000,
      select: { packs: true, hits: { select: { cardId: true }, take: 50 } },
    });
    const hitIds = [...new Set(logs.flatMap((l) => l.hits.map((h) => h.cardId)))].slice(0, 500);
    const hitCards = hitIds.length
      ? await prisma.card.findMany({ where: { id: { in: hitIds } }, select: { id: true, name: true, ...PRICE_SELECT } })
      : [];
    const hitById = new Map(hitCards.map((c) => [c.id, c]));
    const wrappedRows: WrappedRow[] = rows
      .filter((r) => r.card != null)
      .map((r) => {
        const market = pickPrice(r.card, country);
        return {
          quantity: r.quantity,
          condition: r.condition,
          createdAt: r.createdAt,
          costBasisCents: r.costBasisCents,
          costBasisIsTotal: r.costBasisIsTotal,
          name: r.card.name,
          setCode: r.card.setCode,
          setName: r.card.setName,
          image: cardImageSrc(r.card),
          unitCents: market != null ? Math.round(market * (CONDITION_MULTIPLIER[r.condition] ?? 1)) : null,
        };
      });
    const pulls: WrappedPull[] = logs.map((l) => ({
      packs: l.packs,
      hits: l.hits.map((h) => {
        const c = hitById.get(h.cardId);
        return { name: c?.name ?? "", cents: c ? pickPrice(c, country) : null };
      }),
    }));
    return riftWrappedStats(wrappedRows, pulls, currency);
  } catch {
    return null;
  }
}
