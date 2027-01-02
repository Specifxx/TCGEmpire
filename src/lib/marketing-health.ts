// THE STOP RULE for marketing mail (2 January 2027). Before a batch goes out, the last 14 days of results are read: too many spam
// reports, bounces or opt-outs and nothing more is sent until someone has looked. Mail providers block senders over about 0.1% spam
// reports or 4% bounces, and the price alerts people asked for leave from the same domain. Fails CLOSED: unreadable results stop it.
import { prisma } from "./db";

const DAYS = 14;
export const MAX_SPAM_RATE = 0.001;
export const MAX_BOUNCE_RATE = 0.04;
export const MAX_OPT_OUT_RATE = 0.04;

export interface MailResults {
  delivered: number;
  hardBounces: number;
  spamReports: number;
  optOuts: number;
}

/** Why marketing must stop, or null. One lone report on a small batch is not a rate, so each needs a few before it counts. Pure. */
export function stopReason(r: MailResults): string | null {
  const over = (n: number, least: number, max: number) => n >= least && n / Math.max(1, r.delivered) > max;
  if (over(r.spamReports, 2, MAX_SPAM_RATE)) return `${r.spamReports} spam reports on ${r.delivered} emails in ${DAYS} days`;
  if (over(r.hardBounces, 5, MAX_BOUNCE_RATE)) return `${r.hardBounces} bounces on ${r.delivered} emails in ${DAYS} days`;
  if (over(r.optOuts, 15, MAX_OPT_OUT_RATE)) return `${r.optOuts} opt-outs on ${r.delivered} emails in ${DAYS} days`;
  return null;
}

export async function marketingStop(now = new Date()): Promise<string | null> {
  const key = process.env.BREVO_API_KEY;
  if (!key) return "BREVO_API_KEY is not set in this environment";
  const since = new Date(now.getTime() - DAYS * 86_400_000);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  try {
    const [res, optOuts] = await Promise.all([
      fetch(`https://api.brevo.com/v3/smtp/statistics/aggregatedReport?startDate=${day(since)}&endDate=${day(now)}`, { headers: { "api-key": key, accept: "application/json" }, cache: "no-store" }),
      prisma.announcementOptOut.count({ where: { optedOutAt: { gte: since } } }),
    ]);
    if (!res.ok) return `the last results could not be read (Brevo ${res.status})`;
    const a = (await res.json()) as Record<string, unknown>;
    const n = (k: string) => (typeof a[k] === "number" ? (a[k] as number) : 0);
    if (typeof a.delivered !== "number") return "the last results could not be read (no delivered count)";
    return stopReason({ delivered: n("delivered"), hardBounces: n("hardBounces"), spamReports: n("spamReports"), optOuts });
  } catch (e) {
    return `the last results could not be read (${e instanceof Error ? e.message : String(e)})`;
  }
}
