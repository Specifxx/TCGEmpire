// The real implementations of OpsDeps for the monitor (GitHub Actions, with a
// checkout of the repository and a database connection). Imported only by
// scripts/ops-monitor.ts; the website never loads this file.
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../db";
import { UNKNOWN_SETS_KEY } from "../sealed-import";
import { OPERATIONAL_VARS } from "../db-chains";
import { getInboxCounts } from "./inbox-counts";
import type { OpsDeps, WorkflowRun } from "./deps";
import type { OpsState } from "./state";

const opsDb = (): NonNullable<OpsDeps["db"]> => ({
  ping: async () => {
    await prisma.$queryRaw`SELECT 1`;
  },
  // Newest lastSeen per market among in-stock rows: six rows out, however big the table.
  priceFreshness: async () => {
    const rows = await prisma.retailerPrice.groupBy({ by: ["country"], where: { inStock: true }, _max: { lastSeen: true }, _count: { _all: true } });
    return rows.map((r) => ({ country: r.country, newest: r._max.lastSeen, inStock: r._count._all }));
  },
  sealedNewest: async () => (await prisma.sealedListing.aggregate({ _max: { lastSeen: true } }))._max.lastSeen,
  auctions: async () => {
    const a = await prisma.ebayAuctionListing.aggregate({ _max: { updatedAt: true }, _count: { _all: true } });
    return { newestUpdate: a._max.updatedAt, count: a._count._all };
  },
  featuredOldestPending: async () =>
    (await prisma.featuredSubmission.aggregate({ where: { status: "pending" }, _min: { createdAt: true } }))._min.createdAt,
  sisterAdOldestPending: async () =>
    (await prisma.sisterAd.aggregate({ where: { status: "pending" }, _min: { paidAt: true } }))._min.paidAt,
  ebayAdsNewest: async () => (await prisma.ebayAdListing.aggregate({ _max: { updatedAt: true } }))._max.updatedAt,
  loyalty: async () => {
    const week = { gte: new Date(Date.now() - 7 * 86_400_000) };
    const [newest, checkins7d, members, claims7d] = await Promise.all([
      prisma.loyaltyDay.aggregate({ _max: { createdAt: true } }),
      prisma.loyaltyDay.count({ where: { createdAt: week } }),
      prisma.loyaltyDay.groupBy({ by: ["userId"], where: { createdAt: week } }),
      prisma.loyaltyRedemption.count({ where: { createdAt: week } }),
    ]);
    return { newest: newest._max.createdAt, checkins7d, members7d: members.length, claims7d };
  },
  storeHealthNewest: async () => (await prisma.storeHealthSnapshot.aggregate({ _max: { day: true } }))._max.day,
  inbox: getInboxCounts,
  // Two Counter rows by key (lib/premium-pass-server.ts).
  premiumPasses: async () => {
    const rows = await prisma.counter.findMany({
      where: { key: { in: ["pass:founder:sold", "pass:day:sold", "pass:week:sold", "pass:month:sold"] } },
      select: { key: true, value: true },
    });
    const v = (k: string) => rows.find((r) => r.key === k)?.value ?? 0;
    return { founderSeats: v("pass:founder:sold"), daySold: v("pass:day:sold"), weekSold: v("pass:week:sold"), monthSold: v("pass:month:sold") };
  },
  // One count and one Counter row (lib/deal-alerts-run.ts stamps deal-alerts:last-run in unix seconds).
  dealAlerts: async () => {
    const [active, stamp] = await Promise.all([
      prisma.dealAlert.count({ where: { active: true } }),
      prisma.counter.findUnique({ where: { key: "deal-alerts:last-run" }, select: { value: true } }),
    ]);
    return { active, lastRun: stamp ? new Date(stamp.value * 1000) : null };
  },
  // Partner programme: a count, one bounded sum over 7 days of daily rows, and the open payout requests (capped).
  partners: async () => {
    const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
    const [active, sums, open] = await Promise.all([
      prisma.partner.count({ where: { status: "active" } }),
      prisma.partnerDailyStat.aggregate({ where: { day: { gte: since } }, _sum: { visits: true, shoppers: true } }),
      prisma.partnerPayout.findMany({ where: { status: "requested" }, select: { amountCents: true, requestedAt: true, partner: { select: { code: true } } }, orderBy: { requestedAt: "asc" }, take: 20 }),
    ]);
    return {
      active,
      visits7d: sums._sum.visits ?? 0,
      shoppers7d: sums._sum.shoppers ?? 0,
      openPayouts: open.map((p) => ({ code: p.partner.code, amountCents: p.amountCents, requestedAt: p.requestedAt })),
    };
  },
  // Two small reads on a table of a few rows: a count, and the unlinked ones (capped).
  storePlans: async () => {
    const [total, unlinked] = await Promise.all([
      prisma.storePlanSubscription.count(),
      prisma.storePlanSubscription.findMany({
        where: { partnerId: null, activeUntil: { not: null } },
        select: { storeName: true, createdAt: true, activeUntil: true },
        orderBy: { createdAt: "asc" },
        take: 20,
      }),
    ]);
    return { total, unlinked };
  },
  unknownSets: async () => {
    const row = await prisma.opsSnapshot.findUnique({ where: { key: UNKNOWN_SETS_KEY } });
    if (!row) return null;
    const j = row.json as { checkedAt?: string; sets?: { setName: string; sample: string }[] };
    return { checkedAt: j.checkedAt ? new Date(j.checkedAt) : null, sets: Array.isArray(j.sets) ? j.sets : [] };
  },
});

function repoFiles(root: string): NonNullable<OpsDeps["repo"]> {
  return {
    newestHistoryDay: () => {
      try {
        const days = fs.readdirSync(path.join(root, "data/price-history/cards")).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
        return days.sort().pop()?.slice(0, 10) ?? null;
      } catch {
        return null;
      }
    },
    publicSnapshotAt: () => {
      try {
        const meta = JSON.parse(fs.readFileSync(path.join(root, "data/public/meta.json"), "utf8")) as { generatedAt?: string };
        return meta.generatedAt ? new Date(meta.generatedAt) : null;
      } catch {
        return null;
      }
    },
  };
}

function githubApi(token: string, repo: string): NonNullable<OpsDeps["github"]> {
  const get = async <T>(p: string): Promise<T> => {
    const res = await fetch(`https://api.github.com${p}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "riftcompare-ops-monitor" },
    });
    if (!res.ok) throw new Error(`GitHub ${res.status} on ${p.split("?")[0]}`);
    return (await res.json()) as T;
  };
  return {
    runs: async (file): Promise<WorkflowRun[]> => {
      const j = await get<{ workflow_runs?: { status: string; conclusion: string | null; created_at: string; head_branch?: string | null }[] }>(`/repos/${repo}/actions/workflows/${file}/runs?per_page=20`);
      // A test run on a session branch (claude/*, ccr-*) is not the job: only runs on the
      // real branches count, or a red trial run on a branch pages the owner (2026-11-02).
      return (j.workflow_runs ?? [])
        .filter((r) => !/^(claude\/|ccr-)/.test(r.head_branch ?? ""))
        .slice(0, 6)
        .map((r) => ({ status: r.status, conclusion: r.conclusion, createdAt: new Date(r.created_at) }));
    },
    productionDeploy: async () => {
      const deps = await get<{ id: number; created_at: string }[]>(`/repos/${repo}/deployments?environment=Production&per_page=1`);
      const dep = deps[0];
      if (!dep) return null;
      const st = await get<{ state: string; description?: string }[]>(`/repos/${repo}/deployments/${dep.id}/statuses?per_page=1`);
      return { state: st[0]?.state ?? "pending", description: st[0]?.description ?? "", createdAt: new Date(dep.created_at) };
    },
  };
}

export function realDeps(state: OpsState, env: NodeJS.ProcessEnv = process.env, now = new Date()): OpsDeps {
  const token = env.GITHUB_TOKEN;
  const repo = env.GITHUB_REPOSITORY ?? "Specifxx/TCGEmpire";
  return {
    now,
    env: env as Record<string, string | undefined>,
    fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(25_000) }),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    db: opsDb(),
    repo: repoFiles(process.cwd()),
    github: token ? githubApi(token, repo) : undefined,
    databaseUrls: {
      operational: env[OPERATIONAL_VARS[0]] || env.DATABASE_URL || null,
      history: env.HISTORY_DATABASE_URL_4 || env.HISTORY_DATABASE_URL || null,
    },
    state: { neonProjects: state.neonProjects, samples: state.samples },
  };
}
