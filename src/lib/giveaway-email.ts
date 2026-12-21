// One-off "Three giveaways are open, and the last six were real" email to registered accounts (Bill, 2026-12-16: "let's do some
// giveaway marketing, with the old giveaway winners and the new high ticket item giveaways"; emailing users okayed 2026-12-05).
//
// CONTENT is real and dated: the December draws (public drand round 6727406, 14 Dec 2026 close) and the three giveaways open now
// (lib/giveaway.ts GIVEAWAYS). No winner is named: a name appears only on the winners page, where the winner ticked "show my name".
// Entry is free with the account the recipient already has; Premium multiplies tickets but is never required (the free bonus claim
// reaches the same ×20), and the email says so.
// AUDIENCE (giveawayAudience, pure): registered accounts, not admins or seed personas, not opted out of announcements or the account
// digest, deduped by lowercased email, every market. IDEMPOTENT through a Counter row per user, `gwopen:<userId>`, written only after
// a successful send. Dry run unless ?dry=0. Batches of at most 300 (Brevo's free tier allows 300 a day, shared with the Christmas
// batches that run 16-21 Dec, so this one sends from 22 Dec). Nothing sends after 8 Jan 2027 00:00 UTC.
import { randomUUID } from "node:crypto";
import { prisma } from "./db";
import { isSeedEmail } from "./premium";
import { announcementUnsubUrls } from "./premium-offer";
import { SITE_URL } from "./site";
import { escapeHtml, getLastEmailError, isBrevoEnabled, sendGiveawayOpenEmail } from "./email";
import { GIVEAWAYS, sydneyDate } from "./giveaway";

export const GIVEAWAY_EMAIL_CAMPAIGN = "giveaway-open";
export const GIVEAWAY_EMAIL_MAX_BATCH = 300;
export const GIVEAWAY_EMAIL_DEFAULT_BATCH = 280;
export const GIVEAWAY_EMAIL_STARTS = Date.UTC(2026, 11, 22);
export const GIVEAWAY_EMAIL_ENDS = Date.UTC(2027, 0, 8);

// The hub link carries its own invite (made 20 Dec by discord-hub-stats.yml make_invite), so the Discord agent's weekly read
// counts joins from this email apart from the giveaway panel's and the other emails'.
export const GIVEAWAY_EMAIL_DISCORD = "https://discord.gg/CJXwV4xqaw";
const DISCORD_LINE = "Join our Discord deal hub, TCG Deals & Restocks, and type /giveaway there for your Discord bonus:";

const UTM = `utm_source=email&utm_medium=email&utm_campaign=${GIVEAWAY_EMAIL_CAMPAIGN}`;

interface OpenRow {
  site: string;
  game: string;
  prize: string;
  value: string;
  url: string;
}

/** The three open rounds, read from GIVEAWAYS so the email can never name a prize the site is not running. */
export function openRows(): OpenRow[] {
  const hosts: Record<string, { game: string; url: string }> = {
    rift: { game: "Riftbound", url: `${SITE_URL}/giveaway` },
    dex: { game: "Pokémon", url: "https://dexcompare.io/giveaway" },
    mtg: { game: "Magic: The Gathering", url: "https://mtgcompare.app/giveaway" },
  };
  return GIVEAWAYS.filter((g) => g.key.endsWith("2027-02") && hosts[g.site]).map((g) => ({
    site: g.site,
    game: hosts[g.site].game,
    prize: g.prizeShort,
    value: g.approxValue?.replace(/^about /, "about ").replace(/ \(.*\)$/, "") ?? "",
    url: `${hosts[g.site].url}?${UTM}`,
  }));
}

export interface GiveawayEmailContent {
  subject: string;
  heading: string;
  inner: string;
  text: string;
}

export function buildGiveawayEmail(displayName: string): GiveawayEmailContent {
  const first = displayName.includes("@") ? "" : (displayName.trim().split(/\s+/)[0] ?? "");
  const greeting = first ? `Hi ${first},` : "Hi there,";
  const rows = openRows();
  const closes = sydneyDate("2027-02-14T12:59:59Z");
  const winnersUrl = `${SITE_URL}/giveaway/winners?${UTM}`;
  const p = (html: string, pad = "4px 32px 8px") => `<tr><td style="padding:${pad};font-size:14px;line-height:1.6;color:#b8c0cc">${html}</td></tr>`;
  const heading = "Three card giveaways are open";
  const proof =
    "In December we drew six giveaways (Riftbound, Pokémon, Magic, Yu-Gi-Oh!, One Piece and TCG Prices) from a public random number anyone can check, and every winner who has claimed has had their prize posted at our cost. Names stay private unless the winner chose to show theirs.";
  const ladder = "Everyone starts with a free ticket. Check in each day, follow us on Instagram, join our Discord, invite a friend (100 tickets each) or share the giveaway on Instagram (100) to earn more. When enough people enter, everyone gets bonus tickets: +20 at 100 entrants, up to +200 at 1,000. Premium multiplies your tickets, but you never need it: a free claim reaches the same number.";
  const inner = [
    p(escapeHtml(greeting), "8px 32px 4px"),
    p(escapeHtml(proof)),
    p("<strong>Open now, free to enter, closing " + escapeHtml(closes) + "</strong>:"),
    p(`<ul style="margin:0;padding-left:18px">${rows.map((r) => `<li>${escapeHtml(r.game)}: <a href="${r.url}" style="color:#5fd393">${escapeHtml(r.prize)}</a>${r.value ? ` (${escapeHtml(r.value)})` : ""}</li>`).join("")}</ul>`),
    p(escapeHtml(ladder)),
    p(`${escapeHtml(DISCORD_LINE)} <a href="${GIVEAWAY_EMAIL_DISCORD}" style="color:#5fd393">join the Discord</a>`),
    p(`<a href="${winnersUrl}" style="color:#5fd393">See the December draws and their public proof</a>`, "4px 32px 24px"),
  ].join("\n");
  const text = [
    greeting,
    "",
    proof,
    "",
    `Open now, free to enter, closing ${closes}:`,
    ...rows.map((r) => `- ${r.game}: ${r.prize}${r.value ? ` (${r.value})` : ""} ${r.url}`),
    "",
    ladder,
    "",
    `${DISCORD_LINE} ${GIVEAWAY_EMAIL_DISCORD}`,
    "",
    `The December draws and their public proof: ${winnersUrl}`,
  ].join("\n");
  return { subject: "Three card giveaways are open (and the last six were real)", heading, inner, text };
}

export function giveawayCounterKey(userId: string): string {
  return `gwopen:${userId}`;
}

export interface GiveawayUserRow {
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
}

export function giveawayAudience(
  rows: GiveawayUserRow[],
  sentKeys: Set<string>,
  optedOut: Set<string>,
): { registered: number; optedOut: number; alreadySent: number; pending: GiveawayUserRow[] } {
  const seen = new Set<string>();
  let opted = 0;
  let alreadySent = 0;
  const pending: GiveawayUserRow[] = [];
  for (const u of rows) {
    const key = u.email.trim().toLowerCase();
    if (!key || seen.has(key) || u.isAdmin || isSeedEmail(key)) continue;
    seen.add(key);
    if (optedOut.has(key)) {
      opted++;
      continue;
    }
    if (sentKeys.has(giveawayCounterKey(u.id))) {
      alreadySent++;
      continue;
    }
    pending.push(u);
  }
  return { registered: seen.size, optedOut: opted, alreadySent, pending };
}

export interface GiveawayEmailResult {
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

export async function runGiveawayEmail(opts: { dryRun: boolean; limit?: number; now?: number }): Promise<GiveawayEmailResult> {
  const { dryRun } = opts;
  const now = opts.now ?? Date.now();
  if (!dryRun && now < GIVEAWAY_EMAIL_STARTS) return { ok: false, dryRun, error: "The giveaway email starts on 22 Dec 2026 (the Christmas batches use Brevo's daily 300 until 21 Dec)" };
  if (!dryRun && now >= GIVEAWAY_EMAIL_ENDS) return { ok: false, dryRun, error: "The giveaway email send window closed on 8 Jan 2027" };
  if (!dryRun && !isBrevoEnabled()) return { ok: false, dryRun, error: "BREVO_API_KEY is not set in this environment, so nothing would send" };
  const limit = opts.limit && opts.limit > 0 ? Math.min(opts.limit, GIVEAWAY_EMAIL_MAX_BATCH) : GIVEAWAY_EMAIL_DEFAULT_BATCH;
  const [users, sentRows, annRows, digestRows] = await Promise.all([
    prisma.user.findMany({ select: { id: true, email: true, displayName: true, isAdmin: true } }),
    prisma.counter.findMany({ where: { key: { startsWith: "gwopen:" } }, select: { key: true } }),
    prisma.announcementOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true } }).catch(() => [] as { email: string }[]),
    prisma.userDigestOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true } }).catch(() => [] as { email: string }[]),
  ]);
  const optedOut = new Set([...annRows, ...digestRows].map((r) => r.email.trim().toLowerCase()));
  const a = giveawayAudience(users, new Set(sentRows.map((r) => r.key)), optedOut);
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
    const c = buildGiveawayEmail(u.displayName);
    const ok = await sendGiveawayOpenEmail(u.email, c.subject, c.heading, c.inner, c.text, announcementUnsubUrls(token).unsubUrl).catch(() => false);
    if (ok) {
      sent++;
      await prisma.counter.create({ data: { key: giveawayCounterKey(u.id), value: Math.floor(now / 1000) } }).catch(() => {});
    } else {
      failed++;
      if (errors.size < 5) errors.add(getLastEmailError() ?? "the mail provider returned false");
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return { ...base, sent, failed, remaining: a.pending.length - sent, ...(errors.size ? { errors: [...errors] } : {}) };
}
