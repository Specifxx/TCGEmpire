import { prisma } from "@/lib/db";

// The alert-to-Premium funnel by day, for /admin/premium (owner's Premium prompt, 2 Dec 2026, item 6). Admin-only, uncached, three
// GROUP BY reads over a bounded window; nothing is pulled row by row. RiftCompare's own database only: DexCompare and MTG Compare keep
// no accounts, so they have no alert rows here (their alerts are RiftCompare's shared service, counted under their own site key elsewhere).
//
//   set        watches created that day, and how many distinct addresses made them
//   emailed    watches whose LATEST alert email went out that day (PriceAlert.lastNotifiedAt keeps only the latest, so a watch that fired
//              on two days counts on the later one: a floor, never an overcount)
//   checkout   Premium checkouts started that day (PremiumClick source "checkout")
export interface AlertFunnelDay {
  day: string; // YYYY-MM-DD, UTC
  set: number;
  addresses: number;
  emailed: number;
  checkouts: number;
}

export const ALERT_FUNNEL_DAYS = 14;

/** The last `days` UTC days, newest first, zero-filled. PURE (the reads only supply the counts). */
export function foldAlertFunnel(
  now: Date,
  days: number,
  set: readonly { d: string; n: number; e: number }[],
  emailed: readonly { d: string; n: number }[],
  checkouts: readonly { d: string; n: number }[],
): AlertFunnelDay[] {
  const out: AlertFunnelDay[] = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    const s = set.find((r) => r.d === day);
    out.push({ day, set: s?.n ?? 0, addresses: s?.e ?? 0, emailed: emailed.find((r) => r.d === day)?.n ?? 0, checkouts: checkouts.find((r) => r.d === day)?.n ?? 0 });
  }
  return out;
}

export async function alertFunnelByDay(now = new Date(), days = ALERT_FUNNEL_DAYS): Promise<AlertFunnelDay[]> {
  const since = new Date(now.getTime() - days * 86_400_000);
  const [set, emailed, checkouts] = await Promise.all([
    prisma.$queryRaw<{ d: string; n: number; e: number }[]>`
      SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d, count(*)::int AS n, count(DISTINCT email)::int AS e
      FROM "PriceAlert" WHERE "createdAt" >= ${since} GROUP BY 1`,
    prisma.$queryRaw<{ d: string; n: number }[]>`
      SELECT to_char("lastNotifiedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d, count(*)::int AS n
      FROM "PriceAlert" WHERE "lastNotifiedAt" >= ${since} GROUP BY 1`,
    prisma.$queryRaw<{ d: string; n: number }[]>`
      SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d, count(*)::int AS n
      FROM "PremiumClick" WHERE source = 'checkout' AND "createdAt" >= ${since} GROUP BY 1`,
  ]);
  return foldAlertFunnel(now, days, set, emailed, checkouts);
}
