// THE ONCE-A-WEEK LIMIT (Bill, 2 January 2027: email "should be a way for us to retain users"; 21 December 2026: not "like spam").
// Every marketing campaign that can send today (the weekly price drops, "Pick one to watch", the Premium email) takes ONE shared slot per
// address before it sends, so no two of them can reach the same person inside a week, whichever runs first. A reader who chose "once
// a month" (/announcements/how-often) has a 28-day slot instead. Alerts, sign-in links and billing mail are not marketing and never
// take a slot. Fails CLOSED: a slot that cannot be read or written sends nothing.
//
// Stored in the Counter table under a hash, never an address: mkt:<hash> = when the last marketing email went (epoch seconds),
// mkm:<hash> = this reader asked for once a month.
import { createHash } from "node:crypto";
import type { prisma as Prisma } from "./db";

type Db = Pick<typeof Prisma, "counter">;
const DAY = 86_400;
/** Six hours short of the full span, so a batch that runs a little earlier than last week's is not pushed back a whole day. */
const SLACK = 6 * 3600;
export const WEEKLY_GAP_S = 7 * DAY - SLACK;
export const MONTHLY_GAP_S = 28 * DAY - SLACK;
export const PACE_PREFIX = "mkt:";
export const MONTHLY_PREFIX = "mkm:";

const hash = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 24);
export const paceKey = (email: string) => `${PACE_PREFIX}${hash(email)}`;
export const monthlyKey = (email: string) => `${MONTHLY_PREFIX}${hash(email)}`;
const secs = (d: Date) => Math.floor(d.getTime() / 1000);

/** Who may not be written to now, read once per run. Throws when it cannot be read: the run must stop, never guess. */
export async function loadPace(db: Db, now: Date): Promise<(email: string) => boolean> {
  const [last, monthly] = await Promise.all([
    db.counter.findMany({ where: { key: { startsWith: PACE_PREFIX } }, select: { key: true, value: true }, take: 100_000 }),
    db.counter.findMany({ where: { key: { startsWith: MONTHLY_PREFIX } }, select: { key: true }, take: 100_000 }),
  ]);
  const at = new Map(last.map((r) => [r.key, r.value]));
  const slow = new Set(monthly.map((r) => r.key));
  return (email) => {
    const t = at.get(paceKey(email));
    return t !== undefined && secs(now) - t < (slow.has(monthlyKey(email)) ? MONTHLY_GAP_S : WEEKLY_GAP_S);
  };
}

/**
 * Takes this address's slot, or null when it has had a marketing email too recently (or the slot cannot be written). The function it
 * returns gives the slot back, for a send the provider refused. One conditional UPDATE, so two runs can never both take it.
 */
export async function claimPace(db: Db, email: string, now: Date): Promise<(() => Promise<void>) | null> {
  const key = paceKey(email);
  const value = secs(now);
  try {
    const [row, slow] = await Promise.all([db.counter.findUnique({ where: { key }, select: { value: true } }), db.counter.findUnique({ where: { key: monthlyKey(email) }, select: { key: true } })]);
    if (!row) {
      await db.counter.create({ data: { key, value } });
      return async () => void (await db.counter.deleteMany({ where: { key, value } }).catch(() => {}));
    }
    const before = row.value;
    if (value - before < (slow ? MONTHLY_GAP_S : WEEKLY_GAP_S)) return null;
    const took = await db.counter.updateMany({ where: { key, value: before }, data: { value } });
    if (took.count !== 1) return null;
    return async () => void (await db.counter.updateMany({ where: { key, value }, data: { value: before } }).catch(() => {}));
  } catch {
    return null;
  }
}

export async function setMonthly(db: Db, email: string, on: boolean): Promise<void> {
  const key = monthlyKey(email);
  if (on) await db.counter.upsert({ where: { key }, create: { key, value: 1 }, update: {} });
  else await db.counter.deleteMany({ where: { key } });
}

/** An account counts as active for this long after its last visit (or its sign-up). Past it, one last email, then nothing. */
export const ACTIVE_DAYS = 30;
/** Quiet for longer than this: left alone altogether, not even the one last email. */
export const GONE_DAYS = 90;
export type Activity = "active" | "quiet" | "gone";

/** Rows read without any dates count as active (a newsletter subscriber has no account to read). */
export function activityOf(u: { createdAt?: Date | null; lastActiveAt?: Date | null; lastLoginAt?: Date | null }, now: number): Activity {
  const last = Math.max(u.createdAt?.getTime() ?? 0, u.lastActiveAt?.getTime() ?? 0, u.lastLoginAt?.getTime() ?? 0);
  if (!last) return "active";
  const days = (now - last) / 86_400_000;
  return days <= ACTIVE_DAYS ? "active" : days <= GONE_DAYS ? "quiet" : "gone";
}
