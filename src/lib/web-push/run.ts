// The twice-daily web push run (/api/cron/web-push, .github/workflows/web-push.yml). For each push site: read its /push-feed.json,
// find the items not seen before (lib/web-push/message.ts decides the words), send one notification per subscriber who has not had
// one in 20 hours, drop subscriptions the push service says are gone, and keep the seen list tidy. The first run for a site and topic
// only records what is already there (nobody is told about last week's stock). A no-op until the VAPID keys are set.
import type { prisma as Prisma } from "../db";
import { alertSiteFor, FEED_MAX_AGE_MS, MAX_FAILS, MIN_GAP_MS, PUSH_SITES, vapidKeys } from "./config";
import { buildMessage, type PushPayload, type SiteFeed } from "./message";

type Db = typeof Prisma;
type Topic = "msrp" | "preorders" | "restock";
/** The marker row that says a site's topic has had its first (silent) run, so an empty feed still seeds. */
const SEEDED = "__seeded__";
export type SendResult = "ok" | "gone" | "fail";

export interface PushSub {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface RunDeps {
  db: Db;
  now?: Date;
  dryRun?: boolean;
  fetchFeed?: (siteKey: string) => Promise<SiteFeed>;
  send?: (sub: PushSub, payload: PushPayload) => Promise<SendResult>;
}

export interface SiteSummary {
  feed: "ok" | "stale" | "error" | "unused";
  subscribers: number;
  byTopic: Record<string, number>;
  newItems: Record<string, number>;
  sent: number;
  skippedRecent: number;
  gone: number;
  failed: number;
  error?: string;
}

export interface RunSummary {
  keys: boolean;
  dryRun: boolean;
  sites: Record<string, SiteSummary>;
  expired: number;
}

export async function realFetchFeed(siteKey: string, fetcher: typeof fetch = fetch): Promise<SiteFeed> {
  const site = alertSiteFor(siteKey);
  if (!site) throw new Error(`unknown site ${siteKey}`);
  const res = await fetcher(`${site.url}/push-feed.json`, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`feed HTTP ${res.status}`);
  const raw = (await res.json()) as Record<string, unknown>;
  if (raw.v !== 1 || raw.site !== siteKey || typeof raw.generatedAt !== "string") throw new Error("feed has the wrong shape");
  return raw as unknown as SiteFeed;
}

export async function realSend(sub: PushSub, payload: PushPayload): Promise<SendResult> {
  const keys = vapidKeys();
  if (!keys) return "fail";
  const webpush = (await import("web-push")).default;
  webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 12 * 60 * 60, urgency: "normal" });
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    return code === 404 || code === 410 ? "gone" : "fail";
  }
}

export async function runWebPush(deps: RunDeps): Promise<RunSummary> {
  const { db } = deps;
  const now = deps.now ?? new Date();
  const dryRun = !!deps.dryRun;
  const fetchFeed = deps.fetchFeed ?? ((k: string) => realFetchFeed(k));
  const send = deps.send ?? realSend;
  const summary: RunSummary = { keys: !!vapidKeys(), dryRun, sites: {}, expired: 0 };
  if (!summary.keys && !deps.send) return summary;

  if (!dryRun) {
    const r = await db.webPushSubscription.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { failCount: { gte: MAX_FAILS } }] } });
    summary.expired = r.count;
  }

  for (const ps of PUSH_SITES) {
    const subs = await db.webPushSubscription.findMany({ where: { site: ps.key }, select: { id: true, endpoint: true, p256dh: true, auth: true, topics: true, lastSentAt: true }, take: 50_000 });
    const s: SiteSummary = { feed: "unused", subscribers: subs.length, byTopic: {}, newItems: {}, sent: 0, skippedRecent: 0, gone: 0, failed: 0 };
    for (const t of ps.topics) s.byTopic[t] = subs.filter((x) => x.topics.includes(t)).length;
    summary.sites[ps.key] = s;

    let feed: SiteFeed;
    try {
      feed = await fetchFeed(ps.key);
    } catch (e) {
      s.feed = "error";
      s.error = e instanceof Error ? e.message : "feed failed";
      continue;
    }
    if (now.getTime() - Date.parse(feed.generatedAt) > FEED_MAX_AGE_MS || !Number.isFinite(Date.parse(feed.generatedAt))) {
      s.feed = "stale";
      continue;
    }
    s.feed = "ok";

    // What is new per topic: ids in the feed with no seen row. A topic with no seen rows at all is seeded without telling anyone.
    const fresh: SiteFeed = { ...feed, msrp: [], preorders: [], restock: [] };
    for (const topic of ps.topics) {
      const items: { id: string }[] = feed[topic as Topic] ?? [];
      const seen = await db.webPushSeen.findMany({ where: { site: ps.key, topic }, select: { item: true } });
      const seenSet = new Set(seen.map((x) => x.item));
      const seeded = seenSet.has(SEEDED);
      const added = items.filter((i) => !seenSet.has(i.id));
      s.newItems[topic] = seeded ? added.length : 0;
      if (seeded) (fresh[topic as Topic] as { id: string }[]).push(...added);
      if (dryRun) continue;
      await db.webPushSeen.createMany({ data: [...added.map((i) => i.id), SEEDED].filter((id) => !seenSet.has(id)).map((id) => ({ site: ps.key, topic, item: id })), skipDuplicates: true });
      const inFeed = items.map((i) => i.id);
      await db.webPushSeen.updateMany({ where: { site: ps.key, topic, item: { in: inFeed } }, data: { missingRuns: 0 } });
      await db.webPushSeen.updateMany({ where: { site: ps.key, topic, item: { notIn: [...inFeed, SEEDED] } }, data: { missingRuns: { increment: 1 } } });
      await db.webPushSeen.deleteMany({ where: { site: ps.key, topic, missingRuns: { gte: 2 } } });
    }

    for (const sub of subs) {
      const msg = buildMessage(ps.key, sub.topics, fresh);
      if (!msg) continue;
      if (sub.lastSentAt && now.getTime() - sub.lastSentAt.getTime() < MIN_GAP_MS) {
        s.skippedRecent++;
        continue;
      }
      if (dryRun) {
        s.sent++;
        continue;
      }
      const r = await send({ endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth }, msg);
      if (r === "ok") {
        s.sent++;
        await db.webPushSubscription.update({ where: { id: sub.id }, data: { lastSentAt: now, failCount: 0 } });
      } else if (r === "gone") {
        s.gone++;
        await db.webPushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
      } else {
        s.failed++;
        await db.webPushSubscription.update({ where: { id: sub.id }, data: { failCount: { increment: 1 } } }).catch(() => undefined);
      }
    }
  }
  return summary;
}

/** The job fails (and the ops monitor's job check sees it) when a site that has subscribers could not be read. */
export function webPushHasFailure(s: RunSummary): boolean {
  return Object.values(s.sites).some((x) => (x.feed === "error" || x.feed === "stale") && x.subscribers > 0);
}
