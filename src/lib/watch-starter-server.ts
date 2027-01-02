// The data and mail half of the "Pick one to watch" email (lib/watch-starter.ts has the rules). Run by
// /api/cron/watch-starter (watch-starter-send.yml): a dry run unless asked to send, at most MAX_BATCH a run.
import { randomUUID } from "node:crypto";
import { prisma } from "./db";
import { isSeedEmail } from "./premium";
import { announcementUnsubUrls } from "./premium-offer";
import { activityOf, claimPace, loadPace } from "./marketing-pace";
import { marketingStop } from "./marketing-health";
import { getLastEmailError, isBrevoEnabled, sendEmailBrevo } from "./email";
import { fetchFeed } from "./sister-alerts/feed";
import { sisterSite } from "./sister-alerts/sites";
import { loadTopClicks } from "./earnings/top-clicks";
import { HOME_DEMAND } from "./home-demand";
import { getAllSealedGroupsFresh } from "./sealed-alert-read";
import { sealedPath } from "./sealed-slug";
import { isPreorderSetCode } from "./constants";
import type { Country } from "./country";
import {
  CLICK_KEY,
  DEFAULT_BATCH,
  MAX_BATCH,
  STARTER_CAMPAIGN,
  STARTER_COUNTER_PREFIX,
  STARTER_TAP_PREFIX,
  brandOf,
  buildStarterEmail,
  pickProducts,
  signStarter,
  starterAudience,
  starterCounterKey,
  starterLink,
  type Candidate,
  type StarterPick,
  type StarterSite,
} from "./watch-starter";

export interface StarterResult {
  ok: boolean;
  mode: "dry" | "send" | "test";
  error?: string;
  registered?: number;
  tooNew?: number;
  unverified?: number;
  optedOut?: number;
  alreadySent?: number;
  watching?: number;
  /** Accounts that set a watch from the email's own button (Counter wsw:). */
  tapped?: number;
  /** Accounts already emailed that now watch, alert or collect anything (any route, email or site). */
  sentNowWatching?: number;
  unsupported?: number;
  /** No visit in 30 days: left alone. */
  quiet?: number;
  /** Had another marketing email from us within the week. */
  tooSoon?: number;
  pending?: number;
  bySite?: Record<string, number>;
  picks?: Record<string, { name: string; price: number }[]>;
  noPicks?: number;
  sent?: number;
  failed?: number;
  remaining?: number;
  errors?: string[];
}

/** Every user id and address that already watches, alerts or collects something (any site). */
async function watchingSets(): Promise<{ ids: Set<string>; emails: Set<string> }> {
  const ids = new Set<string>();
  const emails = new Set<string>();
  const add = (r: { userId?: string | null; email?: string | null }) => {
    if (r.userId) ids.add(r.userId);
    if (r.email) emails.add(r.email.trim().toLowerCase());
  };
  // One DISTINCT query in Postgres (Prisma's `distinct` dedupes client-side after reading every row).
  const rows = await prisma.$queryRaw<{ userId: string | null; email: string | null }[]>`
    SELECT DISTINCT "userId", NULL::text AS "email" FROM "PriceAlert" WHERE "userId" IS NOT NULL
    UNION SELECT DISTINCT NULL::text, lower("email") FROM "PriceAlert"
    UNION SELECT DISTINCT "userId", NULL::text FROM "SealedWatch" WHERE "userId" IS NOT NULL
    UNION SELECT DISTINCT NULL::text, lower("email") FROM "SealedWatch"
    UNION SELECT DISTINCT "userId", NULL::text FROM "DeckWatch"
    UNION SELECT DISTINCT "userId", NULL::text FROM "GradedWatch"
    UNION SELECT DISTINCT NULL::text, lower("email") FROM "GradedWatch"
    UNION SELECT DISTINCT "userId", NULL::text FROM "CollectionCard"
    UNION SELECT DISTINCT NULL::text, lower("email") FROM "SisterAlert"
    UNION SELECT DISTINCT NULL::text, lower("email") FROM "SisterStash"`;
  rows.forEach(add);
  return { ids, emails };
}

/** A sister site's candidates (its alert feed) and its click counts; RiftCompare's sealed products and page views. */
async function sisterPicks(site: Exclude<StarterSite, "rift">, regions: Set<string>): Promise<Map<string, StarterPick[]>> {
  const out = new Map<string, StarterPick[]>();
  const s = sisterSite(site);
  if (!s) return out;
  const [feed, clicks] = await Promise.all([fetchFeed(s), loadTopClicks()]);
  const row = clicks?.sites.find((x) => x.site === (CLICK_KEY[site] ?? site));
  const demand: Record<string, [number, number]> = {};
  for (const it of row?.items ?? []) demand[it.key] = [it.d28, it.d7];
  const cands: Candidate[] = Object.entries(feed.items).map(([id, it]) => ({ id, name: it.n, path: it.u, prices: it.p }));
  for (const r of regions) out.set(r, pickProducts(cands, demand, r));
  return out;
}

async function riftPicks(regions: Set<string>, now: Date): Promise<Map<string, StarterPick[]>> {
  const out = new Map<string, StarterPick[]>();
  const views = HOME_DEMAND.views ?? {};
  // The upcoming set's pre-order page (/legacy-preorders) is where Rift's demand sits before release: its views count for that
  // set's booster boxes and displays, which have no page views of their own yet.
  const preorderViews = Object.entries(views)
    .filter(([p]) => /^\/[a-z0-9-]+-preorders$/.test(p))
    .reduce<[number, number]>((m, [, v]) => [Math.max(m[0], v[0]), Math.max(m[1], v[1])], [0, 0]);
  for (const market of regions) {
    const groups = await getAllSealedGroupsFresh(market as Country, now);
    const demand: Record<string, [number, number]> = {};
    const cands: Candidate[] = [];
    for (const g of groups) {
      const open = g.listings.filter((l) => l.inStock).map((l) => l.priceCents);
      if (!open.length) continue;
      const path = sealedPath(g.groupKey);
      const own = views[path] ?? [0, 0];
      const boost = isPreorderSetCode(g.setCode, now) && /box|display/i.test(g.productType) ? preorderViews : [0, 0];
      demand[path] = [own[0] + boost[0], own[1] + boost[1]];
      cands.push({ id: g.groupKey, name: g.name, path, prices: { [market]: Math.min(...open) } });
    }
    out.set(market, pickProducts(cands, demand, market));
  }
  return out;
}

function fromFor(site: StarterSite): string | undefined {
  if (site === "rift") return undefined;
  const raw = process.env.EMAIL_FROM ?? "noreply@riftcompare.com";
  const addr = /<([^>]+)>/.exec(raw)?.[1] ?? raw.trim();
  return `${brandOf(site).name} <${addr}>`;
}

export async function runWatchStarter(opts: { mode: "dry" | "send" | "test"; limit?: number; site?: string; testTo?: string }): Promise<StarterResult> {
  const { mode } = opts;
  const limit = opts.limit && opts.limit > 0 ? Math.min(opts.limit, MAX_BATCH) : DEFAULT_BATCH;
  if (mode !== "dry" && !isBrevoEnabled()) return { ok: false, mode, error: "BREVO_API_KEY is not set in this environment, so nothing would send" };
  const now = new Date();
  const [users, sentRows, opted, watching, tapped, tooSoonFor] = await Promise.all([
    prisma.user.findMany({ select: { id: true, email: true, displayName: true, isAdmin: true, emailVerified: true, signupSource: true, preferredCountry: true, createdAt: true, lastActiveAt: true, lastLoginAt: true } }),
    prisma.counter.findMany({ where: { key: { startsWith: STARTER_COUNTER_PREFIX } }, select: { key: true } }),
    prisma.announcementOptOut.findMany({ where: { optedOutAt: { not: null } }, select: { email: true } }),
    watchingSets(),
    prisma.counter.count({ where: { key: { startsWith: STARTER_TAP_PREFIX } } }),
    loadPace(prisma, now),
  ]);
  const sentIds = new Set(sentRows.map((r) => r.key.slice(STARTER_COUNTER_PREFIX.length)));
  let sentNowWatching = 0;
  for (const id of sentIds) if (watching.ids.has(id)) sentNowWatching++;
  const a = starterAudience(users, {
    sent: new Set(sentRows.map((r) => r.key)),
    optedOut: new Set(opted.map((o) => o.email.trim().toLowerCase())),
    watchingIds: watching.ids,
    watchingEmails: watching.emails,
    isSeed: isSeedEmail,
    now: now.getTime(),
  });
  // Only people who still come, and nobody who had another marketing email this week (lib/marketing-pace.ts).
  const visits = new Map(users.map((u) => [u.id, u]));
  const live = a.pending.filter((r) => activityOf(visits.get(r.user.id)!, now.getTime()) === "active");
  const free = live.filter((r) => !tooSoonFor(r.user.email));
  const pending = opts.site ? free.filter((r) => r.site === opts.site) : free;

  // Picks for every (site, region) the batch needs; a site whose data cannot be read is skipped this run, never guessed.
  const want = new Map<StarterSite, Set<string>>();
  // Every site and region still pending (a handful of feed reads): an account whose site has no picks today is skipped
  // without using up the batch, so it can never hold the queue.
  const scope = pending;
  for (const r of scope) (want.get(r.site) ?? want.set(r.site, new Set()).get(r.site)!).add(r.region);
  if (mode === "test") want.set("rift", new Set(["US"]));
  const picks = new Map<string, StarterPick[]>();
  const errors = new Set<string>();
  for (const [site, regions] of want) {
    try {
      const m = site === "rift" ? await riftPicks(regions, now) : await sisterPicks(site, regions);
      for (const [r, p] of m) picks.set(`${site}:${r}`, p);
    } catch (e) {
      if (errors.size < 5) errors.add(`${site}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const picksOut: Record<string, { name: string; price: number }[]> = {};
  for (const [k, p] of picks) picksOut[k] = p.map((x) => ({ name: x.name, price: x.priceCents }));
  const base = {
    ok: true,
    mode,
    registered: a.registered,
    tooNew: a.tooNew,
    unverified: a.unverified,
    optedOut: a.optedOut,
    alreadySent: a.alreadySent,
    watching: a.watching,
    tapped,
    sentNowWatching,
    unsupported: a.unsupported,
    quiet: a.pending.length - live.length,
    tooSoon: live.length - free.length,
    pending: pending.length,
    bySite: a.bySite,
    picks: picksOut,
  };
  const usable = (site: StarterSite, region: string) => (picks.get(`${site}:${region}`) ?? []).length >= 2;
  const noPicks = scope.filter((r) => !usable(r.site, r.region)).length;
  if (mode === "dry") return { ...base, noPicks, sent: 0, failed: 0, remaining: pending.length, ...(errors.size ? { errors: [...errors] } : {}) };

  const sendTo = async (to: string, userId: string, displayName: string, site: StarterSite, region: string): Promise<boolean> => {
    const p = picks.get(`${site}:${region}`) ?? [];
    const key = to.trim().toLowerCase();
    const token = await prisma.announcementOptOut
      .upsert({ where: { email: key }, create: { email: key, token: randomUUID() }, update: {} })
      .then((r) => r.token)
      .catch(() => null);
    if (!token) {
      errors.add("opt-out row could not be written");
      return false;
    }
    const urls = announcementUnsubUrls(token);
    const mail = buildStarterEmail({
      site,
      region,
      displayName,
      picks: p.map((x) => ({ ...x, watchUrl: starterLink(site, signStarter({ userId, site, productId: x.id, region, priceCents: x.priceCents }, now)) })),
      unsubUrl: urls.unsubUrl,
    });
    return sendEmailBrevo(to, mail.subject, mail.html, {
      text: mail.text,
      headers: { "List-Unsubscribe": `<${urls.oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      from: fromFor(site),
      marketing: true,
      campaign: "watch-starter",
      unsubUrl: urls.oneClickUrl,
      tags: [`${STARTER_CAMPAIGN}-${site}`],
    }).catch(() => false);
  };

  if (mode === "test") {
    const to = opts.testTo?.trim().toLowerCase();
    const owner = to ? users.find((u) => u.email.trim().toLowerCase() === to && u.isAdmin) : undefined;
    if (!owner) return { ...base, ok: false, error: "test sends only to an admin account's own address" };
    const ok = usable("rift", "US") && (await sendTo(owner.email, owner.id, owner.displayName, "rift", "US"));
    return { ...base, sent: ok ? 1 : 0, failed: ok ? 0 : 1, ...(ok ? {} : { errors: [getLastEmailError() ?? "no picks or send refused"] }) };
  }

  const why = await marketingStop(now);
  if (why) return { ...base, ok: false, error: `Marketing mail is stopped: ${why}`, sent: 0, failed: 0, remaining: pending.length };

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const r of pending) {
    if (sent + failed >= limit) break;
    if (!usable(r.site, r.region)) {
      skipped++;
      continue;
    }
    const giveBack = await claimPace(prisma, r.user.email, now);
    if (!giveBack) continue;
    const ok = await sendTo(r.user.email, r.user.id, r.user.displayName, r.site, r.region);
    if (ok) {
      sent++;
      await prisma.counter.create({ data: { key: starterCounterKey(r.user.id), value: Math.floor(now.getTime() / 1000) } }).catch(() => {});
    } else {
      failed++;
      await giveBack();
      if (errors.size < 5) errors.add(getLastEmailError() ?? "the mail provider returned false");
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  return { ...base, noPicks: skipped, sent, failed, remaining: pending.length - sent, ...(errors.size ? { errors: [...errors] } : {}) };
}
