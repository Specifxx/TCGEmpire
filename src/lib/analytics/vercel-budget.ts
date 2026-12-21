import { prisma } from "@/lib/db";
import { readStored, writeStored } from "@/lib/earnings/stored";

// ONE SHARED BUDGET FOR VERCEL'S WEB ANALYTICS API (2026-12-20; DECISIONS.md "Web Analytics API: one hourly budget").
// Vercel allows a team token about 400 Web Analytics queries an hour, then answers 429 for an hour ("Too many requests -
// try again in 60 minutes"). On 20 Dec every reader here and a read-only branch workflow spent it together and the owner's
// /admin/analytics showed 32 of 34 projects as errors. Now every Web Analytics query this site makes goes through
// `analyticsGate()` first and `noteAnswer()` after:
//
// • A budget per UTC hour (VERCEL_WA_HOURLY_BUDGET, default 300 of the 400, leaving room for one-off reads), counted in
//   the Counter row `vercel-wa:<YYYYMMDDHH>` across every server instance and cron. A query over it is refused here,
//   never sent.
// • A 429 trips a breaker until the time Vercel names (Retry-After, x-ratelimit-reset, or "try again in N minutes",
//   else an hour), kept in the OpsSnapshot row `earnings:vercel-wa-state`. While it is open nothing is sent: retrying
//   only keeps Vercel's window full.
// • Readers ask `budgetLeft()` before a big read and keep their last stored copy when it would not fit.
// • The ops monitor reads `analyticsBudgetState()` through /api/cron/ops-notify: a 429 in the last six hours is RED.

export const HOURLY_BUDGET_DEFAULT = 300;
export const BREAKER_DEFAULT_MS = 60 * 60_000;
const STATE_KEY = "vercel-wa-state";
const COUNTER_PREFIX = "vercel-wa:";
const STATE_CACHE_MS = 60_000;

export interface BudgetState {
  /** ISO time until which no query is sent (a 429's window), or null. */
  blockedUntil: string | null;
  last429At: string | null;
  lastDetail?: string;
}

export function hourlyBudget(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.VERCEL_WA_HOURLY_BUDGET);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : HOURLY_BUDGET_DEFAULT;
}

export const isAnalyticsPath = (path: string) => path.startsWith("/v1/query/web-analytics");

export const hourKey = (now: number) => COUNTER_PREFIX + new Date(now).toISOString().slice(0, 13).replace(/[-T]/g, "");

/** How long Vercel asks us to wait after a 429, in ms. Pure, for the tests. */
export function retryAfterMs(headers: { get(name: string): string | null }, body: string, now: number): number {
  const ra = headers.get("retry-after");
  if (ra) {
    const s = Number(ra);
    if (Number.isFinite(s) && s > 0) return s * 1000;
    const t = Date.parse(ra);
    if (Number.isFinite(t) && t > now) return t - now;
  }
  const reset = Number(headers.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > 0) {
    const ms = (reset > 1e12 ? reset : reset * 1000) - now;
    if (ms > 0) return ms;
  }
  const m = /try again in (\d+)\s*(second|minute|hour)/i.exec(body);
  if (m) return Number(m[1]) * (/^s/i.test(m[2]) ? 1000 : /^m/i.test(m[2]) ? 60_000 : 3600_000);
  return BREAKER_DEFAULT_MS;
}

let stateCache: { at: number; state: BudgetState } | null = null;

async function readState(now: number): Promise<BudgetState> {
  if (stateCache && now - stateCache.at < STATE_CACHE_MS) return stateCache.state;
  const state = (await readStored<BudgetState>([STATE_KEY])).get(STATE_KEY) ?? { blockedUntil: null, last429At: null };
  stateCache = { at: now, state };
  return state;
}

async function hourUsed(now: number): Promise<number> {
  const row = await prisma.counter.findUnique({ where: { key: hourKey(now) }, select: { value: true } }).catch(() => null);
  return row?.value ?? 0;
}

/** Count one query against this hour; returns the count after it. A failed count is not a refusal. */
async function countOne(now: number): Promise<number> {
  const key = hourKey(now);
  try {
    const row = await prisma.counter.upsert({ where: { key }, create: { key, value: 1 }, update: { value: { increment: 1 } }, select: { value: true } });
    // First query of a new hour: drop the counters older than two days (one row an hour otherwise piles up).
    if (row.value === 1) {
      const old = hourKey(now - 48 * 3600_000);
      await prisma.counter.deleteMany({ where: { key: { startsWith: COUNTER_PREFIX, lt: old } } }).catch(() => undefined);
    }
    return row.value;
  } catch {
    return 0;
  }
}

export class AnalyticsPaused extends Error {
  status = 429;
}

/** For readers that turn a refused query into "no data": a budget or breaker pause must stop the read instead, so a
 * half-read never replaces a good stored copy with zeros. */
export function rethrowPaused(e: unknown): void {
  if (e instanceof AnalyticsPaused) throw e;
}

/** A refused query never went out, so it does not count against the hour (21 Dec: 818 counted, 300 sent). */
async function uncountOne(now: number): Promise<void> {
  await prisma.counter.update({ where: { key: hourKey(now) }, data: { value: { decrement: 1 } } }).catch(() => undefined);
}

/** Call before every Web Analytics query. Throws AnalyticsPaused (status 429) instead of letting the query go out. */
export async function analyticsGate(now = Date.now()): Promise<void> {
  const state = await readState(now);
  if (state.blockedUntil && Date.parse(state.blockedUntil) > now) {
    throw new AnalyticsPaused(`429 Paused: Vercel rate-limited the analytics API until ${state.blockedUntil.slice(11, 16)} UTC; nothing is sent until then.`);
  }
  const used = await countOne(now);
  if (used > hourlyBudget()) {
    await uncountOne(now);
    throw new AnalyticsPaused(`429 Hourly analytics budget used (${hourlyBudget()} queries this hour); the read resumes next hour.`);
  }
}

/** Call with every Web Analytics answer: a 429 opens the breaker for every instance and job. */
export async function noteAnswer(status: number, headers: { get(name: string): string | null }, body: string, now = Date.now()): Promise<void> {
  if (status !== 429) return;
  const until = new Date(now + retryAfterMs(headers, body, now)).toISOString();
  const state: BudgetState = { blockedUntil: until, last429At: new Date(now).toISOString(), lastDetail: body.slice(0, 160) };
  stateCache = { at: now, state };
  await writeStored(STATE_KEY, state);
  console.error(`[analytics] Vercel 429: Web Analytics paused until ${until}`);
}

/** Queries left this hour (0 while the breaker is open). Readers ask before a big read. */
export async function budgetLeft(now = Date.now()): Promise<number> {
  const state = await readState(now);
  if (state.blockedUntil && Date.parse(state.blockedUntil) > now) return 0;
  return Math.max(0, hourlyBudget() - (await hourUsed(now)));
}

export interface AnalyticsBudgetReport {
  used: number;
  budget: number;
  blockedUntil: string | null;
  last429At: string | null;
}

/** For the ops monitor and the admin pages: counts and times only. */
export async function analyticsBudgetState(now = Date.now()): Promise<AnalyticsBudgetReport> {
  stateCache = null;
  const [state, used] = await Promise.all([readState(now), hourUsed(now)]);
  return { used, budget: hourlyBudget(), blockedUntil: state.blockedUntil && Date.parse(state.blockedUntil) > now ? state.blockedUntil : null, last429At: state.last429At };
}
