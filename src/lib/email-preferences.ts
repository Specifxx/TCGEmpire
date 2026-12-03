// EMAIL PREFERENCES AND "UNSUBSCRIBE FROM EVERYTHING" (owner, 2026-11-30: a reader asked to be taken off every list, and every site
// needs unsubscribe options; Australian Spam Act 2003 and CAN-SPAM). One address, two switches a member sees on /profile:
//   • alerts — price-drop and watch emails (AlertMute, the row the one-click link writes; the watchlist is untouched)
//   • news   — news, offers, the weekly digest and Premium emails (AnnouncementOptOut and UserDigestOptOut, the rows every
//              announcement and digest already reads); off also removes the newsletter, release-alert and sister-site rows.
// Per request, uncached, select-limited, called only from /api routes; it never sends mail. Sister sites' accounts and alerts
// live here too (the shared service), so this covers them. Account and billing mail is not marketing and is never switched off.
import { randomUUID } from "node:crypto";
import { prisma } from "./db";

export type EmailPrefs = { alerts: boolean; news: boolean };

export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  return e.length > 0 && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export async function getEmailPrefs(email: string): Promise<EmailPrefs> {
  const [mute, ann, dig] = await Promise.all([
    prisma.alertMute.findUnique({ where: { email }, select: { email: true } }),
    prisma.announcementOptOut.findUnique({ where: { email }, select: { optedOutAt: true } }),
    prisma.userDigestOptOut.findUnique({ where: { email }, select: { optedOutAt: true } }),
  ]);
  return { alerts: mute === null, news: !ann?.optedOutAt && !dig?.optedOutAt };
}

export async function setAlertsPref(email: string, on: boolean, source = "page"): Promise<void> {
  if (on) await prisma.alertMute.deleteMany({ where: { email } });
  else await prisma.alertMute.upsert({ where: { email }, create: { email, source }, update: {} });
}

/** Off: opt out of announcements and the digest and drop every list row for the address. On: lift the opt-outs only (never re-subscribes). */
export async function setNewsPref(email: string, on: boolean): Promise<{ newsletterRemoved: number; releaseAlertsRemoved: number }> {
  if (on) {
    await prisma.announcementOptOut.updateMany({ where: { email }, data: { optedOutAt: null } });
    await prisma.userDigestOptOut.updateMany({ where: { email }, data: { optedOutAt: null } });
    return { newsletterRemoved: 0, releaseAlertsRemoved: 0 };
  }
  const now = new Date();
  await prisma.announcementOptOut.upsert({ where: { email }, create: { email, token: randomUUID(), optedOutAt: now }, update: { optedOutAt: now } });
  await prisma.userDigestOptOut.upsert({ where: { email }, create: { email, token: randomUUID(), optedOutAt: now }, update: { optedOutAt: now } });
  const [n, r] = await Promise.all([prisma.newsletterSubscriber.deleteMany({ where: { email } }), prisma.setReleaseAlert.deleteMany({ where: { email } })]);
  await prisma.sisterDigest.deleteMany({ where: { email } });
  await prisma.sisterStash.updateMany({ where: { email }, data: { weekly: false } });
  return { newsletterRemoved: n.count, releaseAlertsRemoved: r.count };
}

/** Both switches off, plus the sister-site price alerts, for an address that asked by email. Idempotent. */
export async function unsubscribeEverywhere(email: string, source = "admin"): Promise<{ email: string; newsletterRemoved: number; releaseAlertsRemoved: number; sisterAlertsRemoved: number }> {
  await setAlertsPref(email, false, source);
  const r = await setNewsPref(email, false);
  const s = await prisma.sisterAlert.deleteMany({ where: { email } });
  return { email, ...r, sisterAlertsRemoved: s.count };
}
