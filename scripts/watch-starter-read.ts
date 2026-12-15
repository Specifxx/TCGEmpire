/**
 * "Pick one to watch" read (lib/watch-starter.ts; Product and Premium SteerCo action A19, 15 Dec 2026) — read-only,
 * aggregate counts only (job logs are public: no emails, names or ids).
 *
 * A send is a Counter row `wst:<userId>` whose value is the send time (unix seconds). A conversion is an account that
 * creates ANY watch, alert or collection card within 14 days of its send: a card price alert, a sealed, deck or graded
 * watch, a collection card, or a sister-site alert or stash on its address. Opt-outs are announcement opt-outs after the
 * send. Sends younger than 14 days are counted "so far" and flagged as not yet matured.
 *
 * Usage: npx tsx scripts/watch-starter-read.ts
 */
import { prisma } from "../src/lib/db";
import { STARTER_COUNTER_PREFIX, starterSiteOf } from "../src/lib/watch-starter";

const DAY = 86_400_000;
const WINDOW = 14 * DAY;

type Row = { at: number; site: string; converted: boolean; optedOut: boolean; firstMs: number | null };

async function main() {
  const now = Date.now();
  const sends = await prisma.counter.findMany({ where: { key: { startsWith: STARTER_COUNTER_PREFIX } }, select: { key: true, value: true } });
  const sentAt = new Map(sends.map((s) => [s.key.slice(STARTER_COUNTER_PREFIX.length), s.value * 1000]));
  const ids = [...sentAt.keys()];
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, signupSource: true } });
  const emails = users.map((u) => u.email.trim().toLowerCase());
  const since = new Date(Math.min(...sentAt.values()));
  const byUser = { userId: { in: ids }, createdAt: { gte: since } };
  const byEmail = { email: { in: emails, mode: "insensitive" as const }, createdAt: { gte: since } };
  const [pa, sw, dw, gw, cc, sa, ss, oo] = await Promise.all([
    prisma.priceAlert.findMany({ where: { OR: [byUser, byEmail] }, select: { userId: true, email: true, createdAt: true } }),
    prisma.sealedWatch.findMany({ where: { OR: [byUser, byEmail] }, select: { userId: true, email: true, createdAt: true } }),
    prisma.deckWatch.findMany({ where: byUser, select: { userId: true, createdAt: true } }),
    prisma.gradedWatch.findMany({ where: { OR: [byUser, byEmail] }, select: { userId: true, email: true, createdAt: true } }),
    prisma.collectionCard.findMany({ where: byUser, select: { userId: true, createdAt: true } }),
    prisma.sisterAlert.findMany({ where: byEmail, select: { email: true, createdAt: true } }),
    prisma.sisterStash.findMany({ where: byEmail, select: { email: true, createdAt: true } }),
    prisma.announcementOptOut.findMany({ where: { email: { in: emails, mode: "insensitive" }, optedOutAt: { gte: since } }, select: { email: true, optedOutAt: true } }),
  ]);
  const idOf = new Map(users.map((u) => [u.email.trim().toLowerCase(), u.id]));
  const firsts = new Map<string, number>();
  const kinds: Record<string, number> = {};
  const note = (kind: string, r: { userId?: string | null; email?: string | null; createdAt: Date }) => {
    const id = r.userId && sentAt.has(r.userId) ? r.userId : r.email ? idOf.get(r.email.trim().toLowerCase()) : undefined;
    if (!id) return;
    const at = sentAt.get(id)!;
    const t = r.createdAt.getTime();
    if (t < at || t > at + WINDOW) return;
    if (!firsts.has(id) || t < firsts.get(id)!) firsts.set(id, t);
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  };
  pa.forEach((r) => note("cardAlert", r));
  sw.forEach((r) => note("sealedWatch", r));
  dw.forEach((r) => note("deckWatch", r));
  gw.forEach((r) => note("gradedWatch", r));
  cc.forEach((r) => note("collectionCard", r));
  sa.forEach((r) => note("sisterAlert", r));
  ss.forEach((r) => note("sisterStash", r));
  const opted = new Set<string>();
  for (const o of oo) {
    const id = idOf.get(o.email.trim().toLowerCase());
    if (id && o.optedOutAt && o.optedOutAt.getTime() >= sentAt.get(id)!) opted.add(id);
  }
  const rows: Row[] = users.map((u) => ({
    at: sentAt.get(u.id)!,
    site: starterSiteOf(u.signupSource) ?? "other",
    converted: firsts.has(u.id),
    optedOut: opted.has(u.id),
    firstMs: firsts.has(u.id) ? firsts.get(u.id)! - sentAt.get(u.id)! : null,
  }));
  const sum = (rs: Row[]) => {
    const conv = rs.filter((r) => r.converted).length;
    return { sent: rs.length, converted: conv, rate: rs.length ? `${((conv / rs.length) * 100).toFixed(1)}%` : "-", optedOut: rs.filter((r) => r.optedOut).length };
  };
  const group = (key: (r: Row) => string) => {
    const m: Record<string, Row[]> = {};
    for (const r of rows) (m[key(r)] ??= []).push(r);
    return Object.fromEntries(Object.entries(m).sort().map(([k, v]) => [k, sum(v)]));
  };
  const matured = rows.filter((r) => now - r.at >= WINDOW);
  const within = (ms: number) => rows.filter((r) => r.firstMs != null && r.firstMs <= ms).length;
  const out = {
    asOf: new Date(now).toISOString(),
    all: sum(rows),
    matured14d: sum(matured),
    bySendDay: group((r) => new Date(r.at).toISOString().slice(0, 10)),
    bySite: group((r) => r.site),
    convertedWithin: { "1d": within(DAY), "3d": within(3 * DAY), "7d": within(7 * DAY), "14d": within(WINDOW) },
    newRowsByKind: kinds,
  };
  const text = JSON.stringify(out, null, 2);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import("node:fs");
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Pick one to watch: conversions\n\n\`\`\`json\n${text}\n\`\`\`\n`);
  }
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error((e as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
