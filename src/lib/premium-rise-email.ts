// One-off note to NON-Premium members that Premium's price rises on 1 January 2027 (Bill, 2026-12-08;
// the coordinator's brief: "send one email … honest wording, no fake urgency").
//
// AUDIENCE (riseAudience, pure): registered accounts that are not admins, not seed personas, not
// currently Premium, not opted out of announcements, deduped by lowercased email. Newest first.
// IDEMPOTENT through a Counter row per user, key `prise:<userId>`, written only after a successful
// send (the same Counter-row pattern as the gift-pass send). Nothing is added to the schema.
//
// SENDING: a marketing send through the "premium-rise" campaign on MARKETING_ALLOWED. Dry run by
// default (?dry=0 sends). Batches of at most 300. A refused or failed send is counted and stamps
// nothing, so it stays pending for the next batch.
import { randomUUID } from "node:crypto";
import { prisma } from "./db";
import { isSeedEmail } from "./premium";
import { announcementUnsubUrls } from "./premium-offer";
import { SITE_URL } from "./site";
import { getLastEmailError, isBrevoEnabled, sendPremiumRiseEmail } from "./email";

export const PREMIUM_RISE_CAMPAIGN = "premium-rise-2027";
export const PREMIUM_RISE_DEFAULT_BATCH = 90;
export const PREMIUM_RISE_MAX_BATCH = 300;
export const PREMIUM_RISE_UTM = `src=premium-rise&utm_source=email&utm_medium=email&utm_campaign=${PREMIUM_RISE_CAMPAIGN}`;

export function riseCounterKey(userId: string): string {
  return `prise:${userId}`;
}

export interface RiseUserRow {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  premiumUntil: Date | null;
  createdAt: Date;
}

export function riseAudience(
  rows: RiseUserRow[],
  sentKeys: Set<string>,
  optedOut: Set<string>,
  now: number,
): { registered: number; alreadySent: number; optedOut: number; premium: number; pending: RiseUserRow[] } {
  let premium = 0;
  let opted = 0;
  let alreadySent = 0;
  const seen = new Set<string>();
  const pending: RiseUserRow[] = [];
  const ordered = [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  for (const u of ordered) {
    const key = u.email.trim().toLowerCase();
    if (!key || seen.has(key) || u.isAdmin || isSeedEmail(key)) continue;
    seen.add(key);
    if (u.premiumUntil && u.premiumUntil.getTime() > now) {
      premium++;
      continue;
    }
    if (optedOut.has(key)) {
      opted++;
      continue;
    }
    if (sentKeys.has(riseCounterKey(u.id))) {
      alreadySent++;
      continue;
    }
    pending.push(u);
  }
  return { registered: seen.size, alreadySent, optedOut: opted, premium, pending };
}

export interface PremiumRiseResult {
  ok: boolean;
  dryRun: boolean;
  error?: string;
  registered?: number;
  premium?: number;
  optedOut?: number;
  alreadySent?: number;
  pending?: number;
  sent?: number;
  failed?: number;
  remaining?: number;
  errors?: string[];
}

async function loadOptedOut(): Promise<Set<string>> {
  const rows = await prisma.announcementOptOut
    .findMany({ where: { optedOutAt: { not: null } }, select: { email: true } })
    .catch(() => [] as { email: string }[]);
  return new Set(rows.map((o) => o.email.trim().toLowerCase()));
}

export async function runPremiumRise(opts: { dryRun: boolean; limit?: number }): Promise<PremiumRiseResult> {
  const { dryRun } = opts;
  const limit = opts.limit && opts.limit > 0 ? Math.min(opts.limit, PREMIUM_RISE_MAX_BATCH) : PREMIUM_RISE_DEFAULT_BATCH;
  if (!dryRun && !isBrevoEnabled()) return { ok: false, dryRun, error: "BREVO_API_KEY is not set in this environment, so nothing would send" };
  const now = Date.now();
  const users = await prisma.user.findMany({
    select: { id: true, email: true, displayName: true, isAdmin: true, premiumUntil: true, createdAt: true },
  });
  const sentRows = await prisma.counter.findMany({
    where: { key: { startsWith: "prise:" } },
    select: { key: true },
  });
  const sentKeys = new Set(sentRows.map((r) => r.key));
  const optedOut = await loadOptedOut();
  const a = riseAudience(users, sentKeys, optedOut, now);
  const base = {
    ok: true,
    dryRun,
    registered: a.registered,
    premium: a.premium,
    optedOut: a.optedOut,
    alreadySent: a.alreadySent,
    pending: a.pending.length,
  };
  if (dryRun) return { ...base, sent: 0, failed: 0, remaining: a.pending.length };

  const batch = a.pending.slice(0, limit);
  let sent = 0;
  let failed = 0;
  const errors = new Set<string>();
  for (const u of batch) {
    const key = u.email.trim().toLowerCase();
    const token = await prisma.announcementOptOut
      .upsert({ where: { email: key }, create: { email: key, token: randomUUID() }, update: {} })
      .then((r) => r.token)
      .catch(() => null);
    if (!token) {
      failed++;
      if (errors.size < 5) errors.add("opt-out row could not be written");
      continue;
    }
    const ok = await sendPremiumRiseEmail(u.email, {
      displayName: u.displayName,
      premiumUrl: `${SITE_URL}/premium?${PREMIUM_RISE_UTM}`,
      ...announcementUnsubUrls(token),
    }).catch(() => false);
    if (ok) {
      sent++;
      await prisma.counter
        .create({ data: { key: riseCounterKey(u.id), value: Math.floor(now / 1000) } })
        .catch(() => {});
    } else {
      failed++;
      if (errors.size < 5) errors.add(getLastEmailError() ?? "the mail provider returned false");
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return {
    ...base,
    sent,
    failed,
    remaining: a.pending.length - sent,
    ...(errors.size ? { errors: [...errors] } : {}),
  };
}
