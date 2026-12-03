import { prisma } from "./db";

// THE WATCH FUNNEL (2026-12-03, "Turn visitors into watchers"). Rift accounts that hold a watch or an
// alert come back 56% of the time against 25% without (3 Dec growth plan), so the number worth moving is
// "of the accounts made in a week, how many watched something in their first 7 days". This reads it from
// the database itself (real rows, no event sampling): per signup week and per signup source.
//   accounts   new accounts that week (seed accounts left out)
//   watched7   had a card alert/watch (PriceAlert, which includes alerts adopted at sign-up) or a sealed
//              watch created before day 7 of the account
//   returned   active again at least a day after signing up (User.lastActiveAt, the latest visit)
// Prompt views and clicks are GA4 events (signup_inline_view / signup_inline_click, surface = the
// placement) and live there; the signup source on each account joins them to this table.

export interface FunnelRow {
  /** Week start (UTC Monday) for cohorts, or the signupSource for the source table. */
  key: string;
  accounts: number;
  watched7: number;
  returned: number;
  /** Of those who watched / did not watch: how many came back. */
  returnedWatched: number;
  returnedUnwatched: number;
}

export const pct = (n: number, d: number): string => (d > 0 ? `${Math.round((n / d) * 100)}%` : "—");

interface RawRow {
  key: string;
  accounts: bigint | number;
  watched7: bigint | number;
  returned: bigint | number;
  returned_watched: bigint | number;
  returned_unwatched: bigint | number;
}

export function toRows(raw: RawRow[]): FunnelRow[] {
  return raw.map((r) => ({
    key: r.key,
    accounts: Number(r.accounts),
    watched7: Number(r.watched7),
    returned: Number(r.returned),
    returnedWatched: Number(r.returned_watched),
    returnedUnwatched: Number(r.returned_unwatched),
  }));
}

/** Eight weekly cohorts (newest first) and the last 30 days by signup source. */
export async function loadWatchFunnel(): Promise<{ weeks: FunnelRow[]; sources: FunnelRow[] }> {
  const watchedExpr = `(EXISTS (SELECT 1 FROM "PriceAlert" a WHERE a."userId" = u.id AND a."createdAt" < u."createdAt" + interval '7 days')
      OR EXISTS (SELECT 1 FROM "SealedWatch" s WHERE s."userId" = u.id AND s."createdAt" < u."createdAt" + interval '7 days'))`;
  const returnedExpr = `(u."lastActiveAt" >= u."createdAt" + interval '1 day')`;
  const cols = `COUNT(*) AS accounts,
      COUNT(*) FILTER (WHERE ${watchedExpr}) AS watched7,
      COUNT(*) FILTER (WHERE ${returnedExpr}) AS returned,
      COUNT(*) FILTER (WHERE ${returnedExpr} AND ${watchedExpr}) AS returned_watched,
      COUNT(*) FILTER (WHERE ${returnedExpr} AND NOT ${watchedExpr}) AS returned_unwatched`;
  const notSeed = `u.email NOT LIKE '%@tcgempire.au' AND u.email <> 'test@test.com'`;
  const [weeks, sources] = await Promise.all([
    prisma.$queryRawUnsafe<RawRow[]>(
      `SELECT to_char(date_trunc('week', u."createdAt"), 'YYYY-MM-DD') AS key, ${cols}
       FROM "User" u WHERE u."createdAt" >= now() - interval '56 days' AND ${notSeed}
       GROUP BY 1 ORDER BY 1 DESC`,
    ),
    prisma.$queryRawUnsafe<RawRow[]>(
      `SELECT COALESCE(u."signupSource", '(untracked)') AS key, ${cols}
       FROM "User" u WHERE u."createdAt" >= now() - interval '30 days' AND ${notSeed}
       GROUP BY 1 ORDER BY 2 DESC LIMIT 14`,
    ),
  ]);
  return { weeks: toRows(weeks), sources: toRows(sources) };
}
