/**
 * Retention census — read-only, aggregate counts only (job logs are public:
 * no emails, names or ids). The baseline for the retention programme
 * (2026-11-18): accounts and how many come back, watches and alerts, email
 * subscribers, and the sister sites' members, alerts and weekly-drops sign-ups.
 *
 * Usage: npx tsx scripts/retention-census.ts
 */
import { prisma } from "../src/lib/db";
import { NOT_SEED_WHERE } from "../src/lib/premium";
import { GIVEAWAYS } from "../src/lib/giveaway";
import { giveawayEntrants } from "../src/lib/giveaway-server";
import { isAdminEmail } from "../src/lib/admin-emails";

const DAY = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * DAY);

async function safe<T>(label: string, f: () => Promise<T>): Promise<T | string> {
  try {
    return await f();
  } catch (e) {
    return `unreadable (${label}: ${(e as Error).message.split("\n")[0].slice(0, 80)})`;
  }
}

/**
 * Addresses holding an alert or a collection on a sister site, or an alert set by email alone. Kept by address, not account id, so until
 * 1 Jan 2027 this census read every Dex and MTG member with an alert as having "set up nothing".
 */
async function savedEmails(): Promise<Set<string>> {
  const [sister, stash, price, sealed] = await Promise.all([
    prisma.sisterAlert.groupBy({ by: ["email"] }),
    prisma.sisterStash.findMany({ select: { email: true, items: true } }),
    prisma.priceAlert.groupBy({ by: ["email"] }),
    prisma.sealedWatch.groupBy({ by: ["email"] }),
  ]);
  const kept = stash.filter((x) => Array.isArray(x.items) && x.items.length > 0);
  return new Set([...sister, ...kept, ...price, ...sealed].map((x) => x.email.toLowerCase()));
}

async function main() {
  const real = NOT_SEED_WHERE;
  const u = (extra: object) => prisma.user.count({ where: { AND: [real, extra] } });
  const out: Record<string, unknown> = {};

  out["accounts.total"] = await u({});
  out["accounts.new7d"] = await u({ createdAt: { gte: ago(7) } });
  out["accounts.new30d"] = await u({ createdAt: { gte: ago(30) } });
  out["accounts.active7d"] = await u({ lastActiveAt: { gte: ago(7) } });
  out["accounts.active30d"] = await u({ lastActiveAt: { gte: ago(30) } });
  // THE WEEKLY USAGE METRIC (Bill 16 Dec 2026: "95% weekly usage"): accounts that used any of our sites in the last 7 days,
  // as a share of all accounts. Sister-site visits count since the 16 Dec status-route stamp (api/sister-premium/status).
  out["weeklyUsage.pct"] = Math.round((1000 * (out["accounts.active7d"] as number)) / Math.max(1, out["accounts.total"] as number)) / 10;
  const act7 = await safe("act7", async () => {
    const rows = await prisma.user.findMany({
      where: { AND: [real, { lastActiveAt: { gte: ago(7) } }] },
      select: { id: true, signupSource: true, email: true },
    });
    const ids = rows.map((r) => r.id);
    const [pa, cc, sa] = await Promise.all([
      prisma.priceAlert.groupBy({ by: ["userId"], where: { userId: { in: ids } } }),
      prisma.collectionCard.groupBy({ by: ["userId"], where: { userId: { in: ids } } }),
      prisma.sisterAlert.groupBy({ by: ["email"], where: { email: { in: rows.map((r) => r.email) } } }),
    ]);
    const sisterEmails = new Set(sa.map((r) => r.email.toLowerCase()));
    const hooked = new Set([...pa.map((r) => r.userId), ...cc.map((r) => r.userId), ...rows.filter((r) => sisterEmails.has(r.email.toLowerCase())).map((r) => r.id)]);
    return {
      sister: rows.filter((r) => (r.signupSource ?? "").startsWith("sister:")).length,
      withWatchOrCollection: rows.filter((r) => hooked.has(r.id)).length,
    };
  });
  out["weeklyUsage.active7d.split"] = act7;
  // Giveaway entrants (the biggest sign-up source): does a watch keep them using the sites after they enter? Per round that has
  // opened: entrants, entrants holding a watch/alert, and how many of each group used a site in the last 7 days.
  for (const g of GIVEAWAYS.filter((x) => Date.parse(x.opensAt) <= Date.now())) {
    const r = await safe(`gw:${g.key}`, async () => {
      const all = (await giveawayEntrants(g, isAdminEmail)).filter((e) => !e.admin);
      const act = (e: (typeof all)[number]) => !!e.lastActiveAt && e.lastActiveAt.getTime() >= ago(7).getTime();
      const w = all.filter((e) => e.watches > 0);
      const nw = all.filter((e) => e.watches === 0);
      return { entrants: all.length, withWatch: w.length, active7dWithWatch: w.filter(act).length, active7dNoWatch: nw.filter(act).length };
    });
    out[`giveaway.${g.key}`] = r;
  }
  out["accounts.activeDays>=2"] = await u({ activeDays: { gte: 2 } });
  out["accounts.activeDays>=5"] = await u({ activeDays: { gte: 5 } });
  // Of accounts created 8-37 days ago: how many were active again 7+ days after sign-up.
  const cohort = await prisma.user.findMany({
    where: { AND: [real, { createdAt: { gte: ago(37), lt: ago(8) } }] },
    select: { createdAt: true, lastActiveAt: true, activeDays: true },
  });
  out["cohort8to37d.size"] = cohort.length;
  out["cohort8to37d.backAfter7d"] = cohort.filter(
    (c) => c.lastActiveAt && c.lastActiveAt.getTime() - c.createdAt.getTime() >= 7 * DAY,
  ).length;
  out["cohort8to37d.activeDays>=2"] = cohort.filter((c) => c.activeDays >= 2).length;
  out["accounts.dormant30d(signed up >30d, not active 30d)"] = await u({
    createdAt: { lt: ago(30) },
    OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: ago(30) } }],
  });
  const bySource = await safe("signupSource", () =>
    prisma.user.groupBy({ by: ["signupSource"], where: { AND: [real, { createdAt: { gte: ago(30) } }] }, _count: true }),
  );
  out["accounts.new30d.bySource"] = Array.isArray(bySource)
    ? Object.fromEntries(bySource.map((r) => [r.signupSource ?? "unknown", r._count]))
    : bySource;

  out["watchlist.rows"] = await safe("pa", () => prisma.priceAlert.count({ where: { userId: { not: null } } }));
  out["watchlist.accountsWithAny"] = await safe("pa", async () =>
    (await prisma.priceAlert.groupBy({ by: ["userId"], where: { userId: { not: null } } })).length,
  );
  out["priceAlerts.emailOnlyRows"] = await safe("pa", () => prisma.priceAlert.count({ where: { userId: null } }));
  out["priceAlerts.distinctEmails"] = await safe("pa", async () => (await prisma.priceAlert.groupBy({ by: ["email"] })).length);
  out["priceAlerts.new7d"] = await safe("pa", () => prisma.priceAlert.count({ where: { createdAt: { gte: ago(7) } } }));
  out["priceAlerts.notified30d"] = await safe("pa", () => prisma.priceAlert.count({ where: { lastNotifiedAt: { gte: ago(30) } } }));
  out["sealedWatch.rows"] = await safe("sw", () => prisma.sealedWatch.count());
  out["deckWatch.rows"] = await safe("dw", () => prisma.deckWatch.count());
  out["gradedWatch.rows"] = await safe("gw", () => prisma.gradedWatch.count());
  out["setReleaseAlert.distinctEmails"] = await safe("sra", async () => (await prisma.setReleaseAlert.groupBy({ by: ["email"] })).length);
  out["collection.accountsWithCards"] = await safe("cc", async () => (await prisma.collectionCard.groupBy({ by: ["userId"] })).length);
  out["collection.rows"] = await safe("cc", () => prisma.collectionCard.count());
  out["newsletter.subscribers"] = await safe("ns", () => prisma.newsletterSubscriber.count());
  out["userDigest.optedOut"] = await safe("udo", () => prisma.userDigestOptOut.count({ where: { optedOutAt: { not: null } } }));

  out["sister.addresses.confirmed"] = await safe("saa", () => prisma.sisterAlertAddress.count({ where: { confirmedAt: { not: null } } }));
  out["sister.addresses.unconfirmed"] = await safe("saa", () => prisma.sisterAlertAddress.count({ where: { confirmedAt: null } }));
  const per = async (name: string, f: () => Promise<{ site: string; _count: number }[]>) => {
    const r = await safe(name, f);
    out[name] = Array.isArray(r) ? Object.fromEntries(r.map((x) => [x.site, x._count])) : r;
  };
  await per("sister.alerts.bySite", () => prisma.sisterAlert.groupBy({ by: ["site"], _count: true }) as never);
  await per("sister.alerts.new7d.bySite", () =>
    prisma.sisterAlert.groupBy({ by: ["site"], where: { createdAt: { gte: ago(7) } }, _count: true }) as never,
  );
  await per("sister.alerts.notified30d.bySite", () =>
    prisma.sisterAlert.groupBy({ by: ["site"], where: { lastNotifiedAt: { gte: ago(30) } }, _count: true }) as never,
  );
  const emailsBySite = await safe("sa-emails", () => prisma.sisterAlert.groupBy({ by: ["site", "email"] }));
  if (Array.isArray(emailsBySite)) {
    const m: Record<string, number> = {};
    for (const r of emailsBySite) m[r.site] = (m[r.site] ?? 0) + 1;
    out["sister.alerts.distinctEmails.bySite"] = m;
  }
  await per("sister.members.bySite", () => prisma.sisterMember.groupBy({ by: ["site"], _count: true }) as never);
  await per("sister.members.new7d.bySite", () =>
    prisma.sisterMember.groupBy({ by: ["site"], where: { firstLinkedAt: { gte: ago(7) } }, _count: true }) as never,
  );
  await per("sister.members.back7d.bySite", () =>
    prisma.sisterMember.groupBy({
      by: ["site"],
      where: { lastLinkedAt: { gte: ago(7) }, firstLinkedAt: { lt: ago(7) } },
      _count: true,
    }) as never,
  );
  await per("sister.weeklyDigest.bySite", () => prisma.sisterDigest.groupBy({ by: ["site"], _count: true }) as never);
  await per("sister.weeklyDigest.sent14d.bySite", () =>
    prisma.sisterDigest.groupBy({ by: ["site"], where: { lastSentAt: { gte: ago(14) } }, _count: true }) as never,
  );

  // What goes with coming back (2026-11-18 deep dive): accounts created 8-120 days ago, split by what they set up.
  // Aggregate shares only. `back7` = active again 7+ days after sign-up; `days2` = active on 2+ days.
  const drivers = await safe("drivers", async () => {
    const rows = await prisma.user.findMany({
      where: { AND: [real, { createdAt: { gte: ago(120), lt: ago(8) } }] },
      select: { id: true, email: true, createdAt: true, lastActiveAt: true, activeDays: true, signupSource: true, emailVerified: true, premiumUntil: true },
    });
    const saved = await savedEmails();
    const ids = rows.map((r) => r.id);
    const [alerts, coll, sealed, deck] = await Promise.all([
      prisma.priceAlert.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: true }),
      prisma.collectionCard.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: true }),
      safe("sw", () => prisma.sealedWatch.groupBy({ by: ["userId"], where: { userId: { in: ids } } as never, _count: true }) as never),
      safe("dw", () => prisma.deckWatch.groupBy({ by: ["userId"], where: { userId: { in: ids } } as never, _count: true }) as never),
    ]);
    const has = (g: unknown) => new Set(Array.isArray(g) ? (g as { userId: string | null }[]).map((x) => x.userId ?? "") : []);
    const A = has(alerts), C = has(coll), S = has(sealed), D = has(deck);
    const notified = has(await prisma.priceAlert.groupBy({ by: ["userId"], where: { userId: { in: ids }, lastNotifiedAt: { not: null } } }));
    const back = (r: (typeof rows)[number]) => !!r.lastActiveAt && r.lastActiveAt.getTime() - r.createdAt.getTime() >= 7 * DAY;
    const seg: Record<string, { n: number; back7: number; days2: number; days5: number }> = {};
    const add = (k: string, r: (typeof rows)[number]) => {
      const x = (seg[k] ??= { n: 0, back7: 0, days2: 0, days5: 0 });
      x.n++;
      if (back(r)) x.back7++;
      if (r.activeDays >= 2) x.days2++;
      if (r.activeDays >= 5) x.days5++;
    };
    for (const r of rows) {
      add("all", r);
      const any = A.has(r.id) || C.has(r.id) || S.has(r.id) || D.has(r.id) || saved.has(r.email.toLowerCase());
      add(any ? "setUpSomething" : "setUpNothing", r);
      add(A.has(r.id) ? "watchlistOrAlert:yes" : "watchlistOrAlert:no", r);
      if (A.has(r.id)) add(notified.has(r.id) ? "alertEverFired:yes" : "alertEverFired:no", r);
      add(C.has(r.id) ? "collection:yes" : "collection:no", r);
      if (S.has(r.id) || D.has(r.id)) add("sealedOrDeckWatch:yes", r);
      add(r.emailVerified ? "verified:yes" : "verified:no", r);
      add(r.premiumUntil ? "premiumEver:yes" : "premiumEver:no", r);
      add(`source:${r.signupSource ?? "unknown"}`, r);
      const ageDays = Math.floor((Date.now() - r.createdAt.getTime()) / DAY);
      add(ageDays < 31 ? "age:8-30d" : ageDays < 61 ? "age:31-60d" : "age:61-120d", r);
    }
    const fmt = (x: { n: number; back7: number; days2: number; days5: number }) =>
      `n=${x.n} back7=${x.back7} (${x.n ? Math.round((100 * x.back7) / x.n) : 0}%) days2=${x.days2} (${x.n ? Math.round((100 * x.days2) / x.n) : 0}%) days5=${x.days5}`;
    return Object.fromEntries(Object.entries(seg).filter(([, v]) => v.n >= 5).map(([k, v]) => [k, fmt(v)]));
  });
  out["drivers.signups8to120d"] = drivers;

  // Every account, by whether it has anything saved (any site): how many used a site in the last 7 and 30 days, how many were only
  // ever here on one day, and the same by sign-up week and by the site they joined on (2027-01-01 member strategy).
  out["members"] = await safe("members", async () => {
    const [rows, saved, cc, dw, gw] = await Promise.all([
      prisma.user.findMany({ where: real, select: { id: true, email: true, createdAt: true, lastActiveAt: true, activeDays: true, signupSource: true } }),
      savedEmails(),
      prisma.collectionCard.groupBy({ by: ["userId"] }),
      prisma.deckWatch.groupBy({ by: ["userId"] }),
      prisma.giveawayEntry.groupBy({ by: ["userId"] }),
    ]);
    const ids = new Set([...cc, ...dw].map((x) => x.userId));
    const entered = new Set(gw.map((x) => x.userId));
    const has = (r: (typeof rows)[number]) => ids.has(r.id) || saved.has(r.email.toLowerCase());
    const line = (x: typeof rows) => {
      const a = (d: number) => x.filter((r) => r.lastActiveAt && r.lastActiveAt >= ago(d)).length;
      const back = x.filter((r) => r.lastActiveAt && r.lastActiveAt.getTime() - r.createdAt.getTime() >= 7 * DAY).length;
      return `n=${x.length} saved=${x.filter(has).length} active7=${a(7)} active30=${a(30)} back7=${back} oneDay=${x.filter((r) => r.activeDays <= 1).length} days5=${x.filter((r) => r.activeDays >= 5).length}`;
    };
    const site = (r: (typeof rows)[number]) => /^sister:([a-z]+)/.exec(r.signupSource ?? "")?.[1] ?? "rift";
    const res: Record<string, string> = { all: line(rows), saved: line(rows.filter(has)), nothing: line(rows.filter((r) => !has(r))) };
    const old = rows.filter((r) => r.createdAt < ago(8) && r.createdAt >= ago(120));
    res["8-120d saved"] = line(old.filter(has));
    res["8-120d nothing"] = line(old.filter((r) => !has(r)));
    for (const g of [true, false]) res[`entered giveaway ${g}`] = line(rows.filter((r) => entered.has(r.id) === g));
    for (const k of ["rift", "dex", "mtg"]) {
      res[`joined on ${k}`] = line(rows.filter((r) => site(r) === k));
      res[`joined on ${k}, 8-120d saved`] = line(old.filter((r) => site(r) === k && has(r)));
      res[`joined on ${k}, 8-120d nothing`] = line(old.filter((r) => site(r) === k && !has(r)));
    }
    for (let w = 0; w < 8; w++) {
      const wk = rows.filter((r) => r.createdAt < ago(7 * w) && r.createdAt >= ago(7 * (w + 1)));
      res[`joined ${w}-${w + 1}w ago`] = line(wk);
      for (const k of ["rift", "dex", "mtg"]) if (w < 3) res[`joined ${w}-${w + 1}w ago on ${k}`] = line(wk.filter((r) => site(r) === k));
    }
    return res as never;
  });

  // Member points (2026-12-30): people checking in per day, how many keep it up, and free Premium days claimed.
  out["loyalty"] = await safe("loyalty", async () => {
    const days = await prisma.loyaltyDay.findMany({ where: { createdAt: { gte: ago(21) } }, select: { userId: true, day: true, site: true } });
    const byDay: Record<string, number> = {}, bySite: Record<string, number> = {}, byUser = new Map<string, number>();
    for (const d of days) {
      byDay[d.day] = (byDay[d.day] ?? 0) + 1;
      bySite[d.site] = (bySite[d.site] ?? 0) + 1;
      byUser.set(d.userId, (byUser.get(d.userId) ?? 0) + 1);
    }
    const n = (k: number) => [...byUser.values()].filter((x) => x >= k).length;
    return { byDay: Object.fromEntries(Object.entries(byDay).sort()), bySite, people21d: byUser.size, days2: n(2), days5: n(5), days10: n(10), claimed: await prisma.loyaltyRedemption.count() } as never;
  });
  out["push.bySite"] = await safe("push", () => prisma.webPushSubscription.groupBy({ by: ["site"], _count: true }) as never);

  // Lever 3, the weekly watched-cards email (lib/watch-digest.ts, 2026-11-18): accounts that watch a card, by arm (offer =
  // shown the opt-in on /watching, control = never). Active in the last 7 and 14 days, and opt-ins and sends.
  out["watchDigest"] = await safe("wd", async () => {
    const { watchDigestArm } = await import("../src/lib/watch-digest");
    const watchers = await prisma.priceAlert.groupBy({ by: ["userId"], where: { userId: { not: null } } });
    const ids = watchers.map((w) => w.userId as string);
    const users = await prisma.user.findMany({ where: { AND: [real, { id: { in: ids } }] }, select: { id: true, lastActiveAt: true } });
    const arms: Record<string, { n: number; active7: number; active14: number }> = {};
    for (const u of users) {
      const a = (arms[watchDigestArm(u.id)] ??= { n: 0, active7: 0, active14: 0 });
      a.n++;
      if (u.lastActiveAt && u.lastActiveAt >= ago(7)) a.active7++;
      if (u.lastActiveAt && u.lastActiveAt >= ago(14)) a.active14++;
    }
    const subs = await prisma.watchDigestSub.findMany({ select: { optedOutAt: true, sentCount: true } });
    return {
      arms,
      subscribers: subs.filter((x) => !x.optedOutAt).length,
      stopped: subs.filter((x) => x.optedOutAt).length,
      emailsSent: subs.reduce((t, x) => t + x.sentCount, 0),
    } as never;
  });

  console.log("RETENTION CENSUS " + new Date().toISOString());
  console.log(JSON.stringify(out, null, 2));
}

main()
  .catch((e) => {
    console.error("retention-census failed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
