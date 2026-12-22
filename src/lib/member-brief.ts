import { prisma } from "./db";
import { alertPairKey, computeAlertPrices } from "./alert-price";
import { defaultTcgBuyKeys, getArbitrageVsTcgplayer, type ArbItem } from "./arbitrage";
import { cardDisplayName } from "./card-name";
import type { Country } from "./country";
import { BRIEF_ROWS, watchDrops, type WatchDrop } from "./member-brief-pick";

// "FOUND FOR YOU" (Premium, /dashboard; 2026-12-22, DECISIONS.md "Found for you"): what Premium has turned up on the member's
// own cards since they last looked, with nothing to set up.
//
//   • Watched cards that cost less than when the member started watching (the alert price, never eBay, per lib/alert-price.ts).
//   • Watched cards on the Deal Finder's list; for a member who watches nothing, or none of whose cards is on it, today's
//     top deals in their market instead, and the page says which of the two it is showing.
//
// Per member, per visit to a private page: one capped select of their watches in the market they are viewing, the alert run's
// own bounded price read for those cards, one name lookup of at most BRIEF_ROWS cards, and the Deal Finder's day-cached
// ranking. Nothing is cached per user, and a part that fails is left out rather than failing the page.

const WATCH_CAP = 500;

export interface BriefDrop extends WatchDrop {
  name: string;
  slug: string | null;
  storeName: string | null;
}
export interface MemberBrief {
  drops: BriefDrop[];
  deals: ArbItem[];
  /** true: `deals` are cards this member watches. false: today's top deals for anyone. */
  dealsAreMine: boolean;
}

export async function getMemberBrief(userId: string, country: Country): Promise<MemberBrief> {
  const watches = await prisma.priceAlert
    .findMany({
      where: { userId, market: country },
      orderBy: { createdAt: "desc" },
      take: WATCH_CAP,
      select: { cardId: true, startPriceCents: true },
    })
    .catch(() => []);

  const [drops, deals] = await Promise.all([
    findDrops(watches, country).catch(() => []),
    findDeals(new Set(watches.map((w) => w.cardId)), country).catch(() => ({ deals: [], dealsAreMine: false })),
  ]);
  return { drops, ...deals };
}

async function findDrops(watches: { cardId: string; startPriceCents: number | null }[], country: Country): Promise<BriefDrop[]> {
  const started = watches.filter((w) => w.startPriceCents != null);
  if (!started.length) return [];
  const prices = await computeAlertPrices(
    prisma,
    started.map((w) => ({ cardId: w.cardId, market: country })),
    new Date(),
    { slim: true },
  );
  const at = (cardId: string) => {
    const p = prices.get(alertPairKey(country, cardId));
    return p?.state === "priced" ? p : null;
  };
  const picked = watchDrops(started.map((w) => ({ cardId: w.cardId, startCents: w.startPriceCents, nowCents: at(w.cardId)?.priceCents ?? null })));
  if (!picked.length) return [];
  const cards = await prisma.card.findMany({
    where: { id: { in: picked.map((d) => d.cardId) } },
    select: { id: true, name: true, slug: true, variant: true, isPromo: true, rarity: true, collectorNumber: true, tags: true },
    take: BRIEF_ROWS,
  });
  const byId = new Map(cards.map((c) => [c.id, c]));
  return picked.flatMap((d) => {
    const c = byId.get(d.cardId);
    return c ? [{ ...d, name: cardDisplayName(c.name, c), slug: c.slug, storeName: at(d.cardId)?.stores[0]?.name ?? null }] : [];
  });
}

async function findDeals(mine: ReadonlySet<string>, country: Country): Promise<Pick<MemberBrief, "deals" | "dealsAreMine">> {
  const opts = { buy: defaultTcgBuyKeys(country), sort: "saving", pageSize: BRIEF_ROWS } as const;
  if (mine.size) {
    const own = await getArbitrageVsTcgplayer(country, { ...opts, onlyCardIds: mine });
    if (own.items.length) return { deals: own.items, dealsAreMine: true };
  }
  return { deals: (await getArbitrageVsTcgplayer(country, opts)).items, dealsAreMine: false };
}
