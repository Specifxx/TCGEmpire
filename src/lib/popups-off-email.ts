// One-off "We tried pop-up ads and switched them off" email to registered accounts (Bill, 2026-12-20: "email all of our users to say
// we ran some tests with pop-up ads and they're being switched off, explain honestly ... email it in batches every day until we
// reach all of our members"; emailing users okayed 2026-12-05).
//
// CONTENT is short, plain and true: the takeover pop-ups ran on the card sites from 16 Dec, were toned down on 19 Dec and switched
// off on 20 Dec (DECISIONS.md, 2026-12-20). It asks for nothing, sells nothing and offers no discount.
// AUDIENCE (popupsOffAudience, pure): registered accounts, not admins or seed personas, not opted out of announcements or the
// account digest, deduped by lowercased email, every market. IDEMPOTENT through a Counter row per user, `popoff:<userId>`, written
// only after a successful send. Dry run unless ?dry=0. Batches of at most 300 (Brevo's free tier allows 300 a day; the Christmas and
// giveaway batches use it until 26 Dec, so this one sends from 27 Dec). Nothing sends after 8 Jan 2027 00:00 UTC.
import { randomUUID } from "node:crypto";
import { prisma } from "./db";
import { isSeedEmail } from "./premium";
import { announcementUnsubUrls } from "./premium-offer";
import { SITE_URL } from "./site";
import { escapeHtml, getLastEmailError, isBrevoEnabled, sendPopupsOffEmail } from "./email";

export const POPUPS_OFF_CAMPAIGN = "popups-off";
export const POPUPS_OFF_MAX_BATCH = 300;
export const POPUPS_OFF_DEFAULT_BATCH = 280;
export const POPUPS_OFF_STARTS = Date.UTC(2026, 11, 27);
export const POPUPS_OFF_ENDS = Date.UTC(2027, 0, 8);

const UTM = `utm_source=email&utm_medium=email&utm_campaign=${POPUPS_OFF_CAMPAIGN}`;

export interface PopupsOffContent {
  subject: string;
  heading: string;
  inner: string;
  text: string;
}

export function buildPopupsOffEmail(displayName: string): PopupsOffContent {
  const first = displayName.includes("@") ? "" : (displayName.trim().split(/\s+/)[0] ?? "");
  const greeting = first ? `Hi ${first},` : "Hi there,";
  const contactUrl = `${SITE_URL}/contact?${UTM}`;
  const paras = [
    "For the last few weeks some of our sites have shown a pop-up with deals from eBay and TCGplayer. That was a test.",
    "Our sites are free to use. We pay for them with the small commission a store pays us when someone buys through one of our links, so we wanted to see whether a pop-up could be a good way to keep the sites running.",
    "Honestly, it didn't help much, and some of you told us it was annoying. So we've switched the pop-ups off on every site.",
    "The sites earn the same way they did before: the store links in our price tables, which are marked as ads. Nothing else about how you use them changes.",
    "Thanks for being a member, and for telling us when we get it wrong. If something on a site bothers you, we want to hear it.",
  ];
  const p = (html: string, pad = "4px 32px 8px") => `<tr><td style="padding:${pad};font-size:14px;line-height:1.6;color:#b8c0cc">${html}</td></tr>`;
  const heading = "We tried pop-up ads. They're off.";
  const inner = [
    p(escapeHtml(greeting), "8px 32px 4px"),
    ...paras.map((x) => p(escapeHtml(x))),
    p(`<a href="${contactUrl}" style="color:#5fd393">Tell us what you think</a>`, "4px 32px 24px"),
  ].join("\n");
  const text = [greeting, "", ...paras.flatMap((x) => [x, ""]), `Tell us what you think: ${contactUrl}`].join("\n");
  return { subject: "We tried pop-up ads, and we've switched them off", heading, inner, text };
}

export function popupsOffCounterKey(userId: string): string {
  return `popoff:${userId}`;
}

export interface PopupsOffUserRow {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
}

export function popupsOffAudience(
  rows: PopupsOffUserRow[],
  sentKeys: Set<string>,
  optedOut: Set<string>,
): { registered: number; optedOut: number; alreadySent: number; pending: PopupsOffUserRow[] } {
  const seen = new Set<string>();
  let opted = 0;
  let alreadySent = 0;
  const pending: PopupsOffUserRow[] = [];
  for (const u of rows) {
    const key = u.email.trim().toLowerCase();
    if (!key || seen.has(key) || u.isAdmin || isSeedEmail(key)) continue;
    seen.add(key);
    if (optedOut.has(key)) {
      opted++;
      continue;
    }
    if (sentKeys.has(popupsOffCounterKey(u.id))) {
      alreadySent++;
      continue;
    }
    pending.push(u);
  }
  return { registered: seen.size, optedOut: opted, alreadySent, pending };
}

export interface PopupsOffResult {
  ok: boolean;
  dryRun: boolean;
  error?: string;
  registered?: number;
  optedOut?: number;
  alreadySent?: number;
  pending?: number;
  sent?: number;
  failed?: number;
  remaining?: number;
  errors?: string[];
}

export async function runPopupsOffEmail(opts: { dryRun: boolean; limit?: number; now?: number }): Promise<PopupsOffResult> {
  const { dryRun } = opts;
  const now = opts.now ?? Date.now();
  if (!dryRun && now < POPUPS_OFF_STARTS) return { ok: false, dryRun, error: "The pop-ups-off email starts on 27 Dec 2026 (the Christmas and giveaway batches use Brevo's daily 300 until 26 Dec)" };
  if (!dryRun && now >= POPUPS_OFF_ENDS) return { ok: false, dryRun, error: "The pop-ups-off email send window closed on 8 Jan 2027" };
  if (!dryRun && !isBrevoEnabled()) return { ok: false, dryRun, error: "BREVO_API_KEY is not set in this environment, so nothing would send" };
  const limit = opts.limit && opts.limit > 0 ? Math.min(opts.limit, POPUPS_OFF_MAX_BATCH) : POPUPS_OFF_DEFAULT_BATCH;
  const [users, sentRows, annRows, digestRows] = await Promise.all([
    prisma.user.findMany({ select: { id: true, email: true, displayName: true, isAdmin: true } }),
    prisma.counter.findMany({ where: { key: { startsWith: "popoff:" } }, select: { key: true } }),
    prisma.announcementOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true } }).catch(() => [] as { email: string }[]),
    prisma.userDigestOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true } }).catch(() => [] as { email: string }[]),
  ]);
  const optedOut = new Set([...annRows, ...digestRows].map((r) => r.email.trim().toLowerCase()));
  const a = popupsOffAudience(users, new Set(sentRows.map((r) => r.key)), optedOut);
  const base = { ok: true, dryRun, registered: a.registered, optedOut: a.optedOut, alreadySent: a.alreadySent, pending: a.pending.length };
  if (dryRun) return { ...base, sent: 0, failed: 0, remaining: a.pending.length };

  let sent = 0;
  let failed = 0;
  const errors = new Set<string>();
  for (const u of a.pending.slice(0, limit)) {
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
    const c = buildPopupsOffEmail(u.displayName);
    const ok = await sendPopupsOffEmail(u.email, c.subject, c.heading, c.inner, c.text, announcementUnsubUrls(token).unsubUrl).catch(() => false);
    if (ok) {
      sent++;
      await prisma.counter.create({ data: { key: popupsOffCounterKey(u.id), value: Math.floor(now / 1000) } }).catch(() => {});
    } else {
      failed++;
      if (errors.size < 5) errors.add(getLastEmailError() ?? "the mail provider returned false");
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return { ...base, sent, failed, remaining: a.pending.length - sent, ...(errors.size ? { errors: [...errors] } : {}) };
}
