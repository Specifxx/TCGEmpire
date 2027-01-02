// The weekly price-drop email's database and mail half (rules and content in lib/weekly-drop.ts). Runs on Vercel behind
// /api/cron/weekly-drop because the mail key is a Vercel variable (the same split as lib/premium-gift-pass-server.ts).
//
// Modes: dry (counts only, the default), preview (the email for one region, no address), test (one real copy to the company inbox),
// send (one batch of the current issue, in the audience's fixed order), report (opens, clicks and unsubscribes of an issue).
// Each address is sent each issue once: a Counter row (wd:<issue>:<hash>) is CLAIMED before the send and released if the
// provider refuses it, so a crashed or repeated run never double-sends and a failed one is retried by the next batch.
import { randomUUID } from "node:crypto";
import { prisma } from "./db";
import { getLastEmailError, isBrevoEnabled, sendEmailBrevo } from "./email";
import { announcementUnsubUrls, howOftenUrl } from "./premium-offer";
import { isPremium } from "./premium";
import { claimPace, loadPace } from "./marketing-pace";
import { marketingStop } from "./marketing-health";
import { CONTACT_EMAIL } from "./site";
import { getPriceMovers } from "./price-history";
import { cardHref } from "./card-url";
import { currencyOf, normalizeCountry } from "./country";
import { readDrops, type Drop } from "./sister-alerts/digest";
import { SISTER_REGIONS, type SisterRegion } from "./sister-alerts/sites";
import {
  DAILY_LIMIT,
  EDITION_MAX_AGE_DAYS,
  LAST_ISSUE_PREFIX,
  MAX_BATCH,
  WEEKLY_DROP_SITES,
  buildIssue,
  lastIssueKey,
  premiumLine,
  pickIssue,
  leadArm,
  leadFirst,
  LEAD_TEST,
  regionOf,
  sentKey,
  sentPrefix,
  weeklyDropAudience,
  weeklyDropCampaign,
  weeklyDropEdition,
  type AudienceResult,
  type Issue,
  type RiftDropIn,
  type SisterDropIn,
} from "./weekly-drop";

export type WeeklyDropMode = "dry" | "preview" | "test" | "send" | "report" | "reset";
const THROTTLE_MS = 600;
const DAY = 86_400_000;

export interface WeeklyDropResult {
  ok: boolean;
  mode: WeeklyDropMode;
  edition: string;
  error?: string;
  eligible?: number;
  optedOut?: number;
  alreadyWeekly?: number;
  alreadySent?: number;
  /** No visit for too long, or already had their one last issue. */
  gone?: number;
  /** Had another marketing email from us within the week (or month, if they chose that). */
  tooSoon?: number;
  /** Of those pending: quiet readers getting their one last issue. */
  lastIssues?: number;
  pending?: number;
  pendingByRegion?: Record<string, number>;
  regionsReady?: string[];
  regionsThin?: string[];
  sitesUsed?: string[];
  sitesStale?: string[];
  sent?: number;
  failed?: number;
  skippedThin?: number;
  remaining?: number;
  released?: number;
  errors?: string[];
  preview?: { region: string; subject: string; html: string; rows: number } | null;
  report?: Record<string, unknown>;
}

/** Each card site's last weekly drops by region, only if built within EDITION_MAX_AGE_DAYS. */
async function loadSisterDrops(now: Date): Promise<{ bySite: Record<string, Partial<Record<SisterRegion, Drop[]>>>; used: string[]; stale: string[] }> {
  const rows = await prisma.sisterDigestEdition
    .findMany({ where: { site: { in: [...WEEKLY_DROP_SITES] } }, select: { site: true, builtAt: true, drops: true } })
    .catch(() => []);
  const bySite: Record<string, Partial<Record<SisterRegion, Drop[]>>> = {};
  const used: string[] = [];
  const stale: string[] = [];
  const got = new Set(rows.map((r) => r.site));
  for (const r of rows) {
    if (now.getTime() - r.builtAt.getTime() > EDITION_MAX_AGE_DAYS * DAY) {
      stale.push(r.site);
      continue;
    }
    const drops = readDrops(r.drops);
    if (Object.values(drops).some((l) => l?.length)) {
      bySite[r.site] = drops;
      used.push(r.site);
    }
  }
  for (const k of WEEKLY_DROP_SITES) if (!got.has(k)) stale.push(k);
  return { bySite, used, stale: [...new Set(stale)] };
}

/** RiftCompare's own biggest drops in a market (the cached movers loader the site's /movers page reads). */
async function loadRiftDrops(region: SisterRegion): Promise<RiftDropIn[]> {
  const market = normalizeCountry(region);
  if (market !== region) return []; // a region RiftCompare has no market for (NZ)
  const movers = await getPriceMovers(market, 8).catch(() => null);
  return (movers?.plummeting ?? [])
    .filter((m) => m.pct <= -8 && m.nowCents > 0)
    .map((m) => ({ name: m.card.name, path: cardHref(m.card), nowCents: m.nowCents, pct: m.pct, currency: currencyOf(market) }));
}

type IssueMaker = (region: SisterRegion) => Promise<Issue | null>;

async function issueMaker(now: Date, edition: string) {
  const sister = await loadSisterDrops(now);
  const riftCache = new Map<SisterRegion, RiftDropIn[]>();
  const make: IssueMaker = async (region) => {
    if (!riftCache.has(region)) riftCache.set(region, await loadRiftDrops(region));
    const s: Partial<Record<string, SisterDropIn[]>> = {};
    for (const [site, byRegion] of Object.entries(sister.bySite)) s[site] = byRegion[region];
    return pickIssue({ region, edition, sister: s, rift: riftCache.get(region)! });
  };
  return { make, sister };
}

// No fallback on any list: if an opt-out, a slot or a last-issue mark cannot be read the run fails, it never mails someone who said no.
async function loadAudience(edition: string, now: Date): Promise<AudienceResult> {
  const [users, subscribers, ann, dig, weekly, sent, lastSent, tooSoon] = await Promise.all([
    prisma.user.findMany({
      where: { AND: [{ emailVerified: { not: null } }, { isAdmin: false }, { NOT: { OR: [{ email: { endsWith: "@tcgempire.au" } }, { email: "test@test.com" }] } }] },
      select: { email: true, preferredCountry: true, isAdmin: true, signupSource: true, createdAt: true, lastActiveAt: true, lastLoginAt: true, premiumUntil: true, premiumTier: true, premiumTierFloor: true },
      take: 50_000,
    }),
    prisma.newsletterSubscriber.findMany({ select: { email: true, market: true }, take: 50_000 }),
    prisma.announcementOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true }, take: 100_000 }),
    prisma.userDigestOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true }, take: 100_000 }),
    prisma.sisterDigest.findMany({ select: { email: true }, take: 100_000 }),
    prisma.counter.findMany({ where: { key: { startsWith: sentPrefix(edition) } }, select: { key: true }, take: 100_000 }),
    prisma.counter.findMany({ where: { key: { startsWith: LAST_ISSUE_PREFIX } }, select: { key: true }, take: 100_000 }),
    loadPace(prisma, now),
  ]);
  const lower = (rows: { email: string }[]) => new Set(rows.map((r) => r.email.trim().toLowerCase()));
  return weeklyDropAudience({
    users: users.map((u) => ({ ...u, premium: isPremium(u) })),
    subscribers,
    optedOut: new Set([...lower(ann), ...lower(dig)]),
    alreadyWeekly: lower(weekly),
    sentKeys: new Set(sent.map((c) => c.key)),
    edition,
    tooSoon,
    lastKeys: new Set(lastSent.map((c) => c.key)),
    now: now.getTime(),
  });
}

function fromAddress(): string {
  const raw = process.env.EMAIL_FROM ?? "noreply@riftcompare.com";
  const addr = /<([^>]+)>/.exec(raw)?.[1] ?? raw.trim();
  return `TCG Price Drops <${addr}>`;
}

async function sendOne(to: string, region: SisterRegion, issue: Issue, edition: string, token: string, tags: string[], who: { last?: boolean; premium?: boolean; lead?: string | null } = {}): Promise<boolean> {
  const urls = announcementUnsubUrls(token);
  const mail = buildIssue(issue, { region, edition, unsubUrl: urls.unsubUrl, oneClickUrl: urls.oneClickUrl, howOftenUrl: howOftenUrl(token), last: who.last, premium: who.premium ? null : premiumLine(edition, who.lead ?? null) });
  return sendEmailBrevo(to, mail.subject, mail.html, {
    text: mail.text,
    headers: mail.headers,
    from: fromAddress(),
    marketing: true,
    campaign: "weekly-drop",
    unsubUrl: urls.oneClickUrl,
    tags,
  });
}

async function tokenFor(email: string): Promise<string | null> {
  return prisma.announcementOptOut
    .upsert({ where: { email }, create: { email, token: randomUUID() }, update: {} })
    .then((r) => r.token)
    .catch(() => null);
}

export async function runWeeklyDrop(opts: { mode: WeeklyDropMode; limit?: number; region?: string; edition?: string; now?: Date }): Promise<WeeklyDropResult> {
  const now = opts.now ?? new Date();
  const edition = opts.edition && /^\d{4}-W\d{2}$/.test(opts.edition) ? opts.edition : weeklyDropEdition(now);
  const { mode } = opts;
  const base = { mode, edition };
  // Owner repair only: forget this issue's sent marks, for when a whole batch was accepted by the API but rejected
  // downstream (the 2026-12-03 pilot, before riftcompare.com was authenticated in Brevo). Never run it on a delivered issue.
  if (mode === "reset") {
    const r = await prisma.counter.deleteMany({ where: { key: { startsWith: sentPrefix(edition) } } });
    return { ok: true, ...base, released: r.count };
  }
  if (mode === "report") return { ok: true, ...base, report: await weeklyDropReport(edition) };
  const { make, sister } = await issueMaker(now, edition);

  if (mode === "preview") {
    const region = regionOf(opts.region);
    const issue = await make(region);
    if (!issue) return { ok: true, ...base, preview: null, sitesUsed: sister.used, sitesStale: sister.stale };
    const mail = buildIssue(issue, { region, edition, unsubUrl: "https://riftcompare.com/announcements/unsubscribe?token=preview", oneClickUrl: "https://riftcompare.com/api/announcements/unsubscribe?token=preview", howOftenUrl: howOftenUrl("preview"), premium: premiumLine(edition, null, now.getTime()) });
    return { ok: true, ...base, preview: { region, subject: mail.subject, html: mail.html, rows: issue.rows.length }, sitesUsed: sister.used, sitesStale: sister.stale };
  }

  if (mode === "test") {
    if (!isBrevoEnabled()) return { ok: false, ...base, error: "BREVO_API_KEY is not set in this environment" };
    const region = regionOf(opts.region);
    const issue = await make(region);
    if (!issue) return { ok: false, ...base, error: `fewer than 3 real drops for ${region} this week, nothing to send`, sitesUsed: sister.used, sitesStale: sister.stale };
    const to = CONTACT_EMAIL; // the company inbox, never the owner's own (owner, 2026-12-27: "I dont want to receive emails")
    const token = await tokenFor(to.toLowerCase());
    if (!token) return { ok: false, ...base, error: "opt-out row could not be written" };
    const ok = await sendOne(to, region, issue, edition, token, [`${weeklyDropCampaign(edition)}-test`]).catch(() => false);
    return ok ? { ok: true, ...base, sent: 1, sitesUsed: sister.used } : { ok: false, ...base, error: getLastEmailError() ?? "the mail provider refused the test" };
  }

  const aud = await loadAudience(edition, now);
  const regionsReady: string[] = [];
  const regionsThin: string[] = [];
  const issues = new Map<SisterRegion, Issue | null>();
  for (const r of SISTER_REGIONS) {
    if (!aud.byRegion[r]) continue;
    const i = await make(r);
    issues.set(r, i);
    (i ? regionsReady : regionsThin).push(r);
  }
  const summary = {
    ...base,
    eligible: aud.eligible,
    optedOut: aud.optedOut,
    alreadyWeekly: aud.alreadyWeekly,
    alreadySent: aud.alreadySent,
    gone: aud.gone,
    tooSoon: aud.tooSoon,
    lastIssues: aud.lastIssues,
    pending: aud.pending.length,
    pendingByRegion: aud.byRegion as Record<string, number>,
    regionsReady,
    regionsThin,
    sitesUsed: sister.used,
    sitesStale: sister.stale,
  };
  if (mode === "dry") return { ok: true, ...summary, sent: 0, failed: 0, remaining: aud.pending.length };
  if (!isBrevoEnabled()) return { ok: false, ...summary, error: "BREVO_API_KEY is not set in this environment, nothing would send" };

  const why = await marketingStop(now);
  if (why) return { ok: false, ...summary, error: `Marketing mail is stopped: ${why}` };

  const limit = Math.max(1, Math.min(opts.limit && opts.limit > 0 ? opts.limit : DAILY_LIMIT, MAX_BATCH));
  const tag = weeklyDropCampaign(edition);
  let sent = 0;
  let failed = 0;
  let skippedThin = 0;
  const errors = new Set<string>();
  for (const r of aud.pending) {
    if (sent + failed >= limit) break;
    const issue = issues.get(r.region);
    if (!issue) {
      skippedThin++;
      continue;
    }
    const key = sentKey(edition, r.email);
    // Claim first: a second run (or a crash after the send) can never mail this address this issue again.
    const claimed = await prisma.counter.create({ data: { key, value: Math.floor(now.getTime() / 1000) } }).then(() => true, () => false);
    if (!claimed) continue;
    // The shared once-a-week slot: another campaign may have written to them since the audience was read.
    const giveBack = await claimPace(prisma, r.email, now);
    if (!giveBack) {
      await prisma.counter.deleteMany({ where: { key } }).catch(() => {});
      continue;
    }
    const token = await tokenFor(r.email);
    let ok = false;
    // Test lf1 ("your game first"): the lead arm gets the same rows with its own site first; both arms carry the issue tag (the
    // whole issue's report) and their arm tag (the test's read).
    const arm = leadArm(r.email);
    const mine = arm === "lead" ? leadFirst(issue, r.lead) : issue;
    if (token) ok = await sendOne(r.email, r.region, mine, edition, token, [tag, `${tag}-${LEAD_TEST}-${arm}`, ...(r.last ? [`${tag}-last`] : [])], r).catch(() => false);
    if (ok) {
      sent++;
      if (r.last) await prisma.counter.create({ data: { key: lastIssueKey(r.email), value: Math.floor(now.getTime() / 1000) } }).catch(() => {});
    } else {
      failed++;
      await giveBack();
      await prisma.counter.deleteMany({ where: { key } }).catch(() => {});
      if (errors.size < 5) errors.add(token ? (getLastEmailError() ?? "the mail provider returned false") : "opt-out row could not be written");
    }
    await new Promise((res) => setTimeout(res, THROTTLE_MS));
  }
  return { ok: true, ...summary, sent, failed, skippedThin, remaining: aud.pending.length - sent - skippedThin, ...(errors.size ? { errors: [...errors] } : {}) };
}

/** What one issue earned its readers: counts we hold plus Brevo's own opens, clicks and unsubscribes under the issue's tag. */
export async function weeklyDropReport(edition: string): Promise<Record<string, unknown>> {
  const tag = weeklyDropCampaign(edition);
  const sent = await prisma.counter.count({ where: { key: { startsWith: sentPrefix(edition) } } }).catch(() => null);
  const out: Record<string, unknown> = { edition, tag, addressesSent: sent, siteLinkTag: `utm_campaign=${tag} (buy clicks on each site's analytics, utm_content = the site)` };
  const key = process.env.BREVO_API_KEY;
  if (!key) return { ...out, brevo: "BREVO_API_KEY is not set here" };
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const start = new Date(Date.now() - 30 * DAY);
  const q = `tag=${encodeURIComponent(tag)}&startDate=${day(start)}&endDate=${day(new Date())}`;
  const get = async (path: string) => {
    const res = await fetch(`https://api.brevo.com/v3/smtp/statistics/${path}`, { headers: { "api-key": key, accept: "application/json" } });
    if (!res.ok) throw new Error(`Brevo ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  };
  try {
    const a = await get(`aggregatedReport?${q}`);
    out.brevo = {
      requests: a.requests,
      delivered: a.delivered,
      hardBounces: a.hardBounces,
      softBounces: a.softBounces,
      blocked: a.blocked,
      spamReports: a.spamReports,
      unsubscribed: a.unsubscribed,
      uniqueOpens: a.uniqueOpens,
      uniqueClicks: a.uniqueClicks,
      clicks: a.clicks,
      note: "opens are approximate (Apple Mail pre-loads images); clicks are the number to trust",
    };
  } catch (e) {
    out.brevo = `could not read Brevo statistics: ${(e as Error).message}`;
  }
  // Test lf1 ("your game first", lib/weekly-drop.ts): delivered, unique opens and unique clicks per arm.
  const arms: Record<string, unknown> = {};
  for (const arm of ["lead", "mix"]) {
    const t = `${tag}-${LEAD_TEST}-${arm}`;
    try {
      const a = await get(`aggregatedReport?tag=${encodeURIComponent(t)}&startDate=${day(start)}&endDate=${day(new Date())}`);
      arms[arm] = { delivered: a.delivered, uniqueOpens: a.uniqueOpens, uniqueClicks: a.uniqueClicks, unsubscribed: a.unsubscribed };
    } catch (e) {
      arms[arm] = `unreadable: ${(e as Error).message}`;
    }
  }
  out[LEAD_TEST] = arms;
  try {
    const ev = await get(`events?event=clicks&tags=${encodeURIComponent(tag)}&startDate=${day(start)}&endDate=${day(new Date())}&limit=2500`);
    const byHost: Record<string, number> = {};
    for (const e of (ev.events as { link?: string }[] | undefined) ?? []) {
      try {
        const host = new URL(e.link ?? "").hostname.replace(/^www\./, "");
        byHost[host] = (byHost[host] ?? 0) + 1;
      } catch {
        /* a click without a readable link is not counted */
      }
    }
    out.clicksBySite = byHost;
  } catch (e) {
    out.clicksBySite = `could not read click events: ${(e as Error).message}`;
  }
  return out;
}
