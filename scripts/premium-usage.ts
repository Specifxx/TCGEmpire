/**
 * What do Premium payers actually use, against people who left, people who started a checkout and did not pay, and active free
 * accounts? Read-only (2026-12-22). COUNTS ONLY, by group and feature: never an email, name, user id, customer id or one person's
 * list. Dispatched by hand through premium-origins.yml; the counts are also packed into the run's annotations.
 */
import type Stripe from "stripe";
import { prisma } from "../src/lib/db";
import { stripe, stripeEnabled } from "../src/lib/stripe";

const DAY = 86_400_000;
const now = Date.now();
const lines: string[] = [];
const out = (l: string) => {
  console.log(l);
  lines.push(l);
};
function flush() {
  const packs: string[] = [];
  let cur = "";
  for (const l of lines) {
    if (cur && cur.length + l.length > 3500) {
      packs.push(cur);
      cur = "";
    }
    cur += (cur ? " || " : "") + l;
  }
  if (cur) packs.push(cur);
  packs.slice(0, 9).forEach((p, i) => console.log(`::notice title=premium-usage ${i + 1}::${p}`));
}
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(", ") || "none";
};
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0);
const cust = (c: string | { id: string } | null | undefined) => (typeof c === "string" ? c : c?.id ?? null);

type U = { id: string; email: string; stripeCustomerId: string | null; lastActiveAt: Date | null; activeDays: number; preferredCountry: string | null };
const select = { id: true, email: true, stripeCustomerId: true, lastActiveAt: true, activeDays: true, preferredCountry: true } as const;

async function group(name: string, users: U[]) {
  const n = users.length;
  if (!n) return out(`${name}: 0 accounts`);
  const ids = users.map((u) => u.id);
  const emails = users.map((u) => u.email);
  const byUser = { userId: { in: ids } };
  const byEmail = { email: { in: emails } };
  const people = (rows: { userId?: string | null; email?: string | null }[]) => new Set(rows.map((r) => r.userId ?? r.email)).size;
  const per = (rows: { userId?: string | null; email?: string | null }[]) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set((r.userId ?? r.email)!, (m.get((r.userId ?? r.email)!) ?? 0) + 1);
    return [...m.values()];
  };
  const [alerts, sealed, decks, coll, deals, basket, stash, member, sisterAlerts, graded, clicks] = [
    await prisma.priceAlert.findMany({ where: byUser, select: { userId: true, targetCents: true, lastNotifiedAt: true } }),
    await prisma.sealedWatch.findMany({ where: byUser, select: { userId: true, targetCents: true, lastNotifiedAt: true } }),
    await prisma.deckWatch.findMany({ where: byUser, select: { userId: true, lastNotifiedAt: true } }),
    await prisma.collectionCard.findMany({ where: byUser, select: { userId: true, costBasisCents: true } }),
    await prisma.dealAlert.findMany({ where: byUser, select: { userId: true, active: true, lastSentAt: true } }),
    await prisma.basketPlanUsage.findMany({ where: { ...byUser, month: { gte: "2026-10" } }, select: { userId: true, count: true } }),
    await prisma.sisterStash.findMany({ where: byEmail, select: { email: true, site: true } }),
    await prisma.sisterMember.findMany({ where: byEmail, select: { email: true, site: true } }),
    await prisma.sisterAlert.findMany({ where: byEmail, select: { email: true, site: true, lastNotifiedAt: true } }),
    await prisma.gradedWatch.findMany({ where: byUser, select: { userId: true } }),
    await prisma.premiumClick.findMany({ where: { ...byUser, source: { not: "checkout" } }, select: { source: true, surface: true } }),
  ];
  const act = (d: number) => users.filter((u) => u.lastActiveAt && now - u.lastActiveAt.getTime() < d * DAY).length;
  const f = (label: string, rows: { userId?: string | null; email?: string | null }[]) => `${label} ${people(rows)}/${n} (median ${median(per(rows))}, max ${Math.max(0, ...per(rows))})`;
  out(`${name}: ${n} accounts, active 7d ${act(7)}, 30d ${act(30)}, median active days ${median(users.map((u) => u.activeDays))}, markets ${tally(users.map((u) => u.preferredCountry ?? "?"))}`);
  out(`  ${f("card watch", alerts)}; ${f("with target", alerts.filter((a) => a.targetCents != null))}; ${f("alert fired 30d", alerts.filter((a) => a.lastNotifiedAt && now - a.lastNotifiedAt.getTime() < 30 * DAY))}; ${f("sealed watch", sealed)}; ${f("deck watch", decks)}; ${f("graded watch", graded)}`);
  out(`  ${f("binder", coll)}; ${f("binder with cost", coll.filter((c) => c.costBasisCents != null))}; ${f("deal alert", deals.filter((d) => d.active))}; ${f("basket months", basket)}, basket plans total ${basket.reduce((s, b) => s + b.count, 0)}`);
  out(`  ${f("sister site linked", member)} [${tally(member.map((m) => m.site))}]; ${f("sister alert", sisterAlerts)} [${tally(sisterAlerts.map((m) => m.site))}]; ${f("sister collection", stash)} [${tally(stash.map((m) => m.site))}]`);
  out(`  Premium buttons they pressed: ${tally(clicks.map((c) => c.surface ?? c.source))}`);
}

async function main() {
  if (!stripeEnabled()) return out("no Stripe key");
  const subs: Stripe.Subscription[] = [];
  for await (const s of stripe().subscriptions.list({ status: "all", limit: 100 })) subs.push(s);
  const live = subs.filter((s) => s.status === "active" || s.status === "past_due");
  const liveC = new Set(live.map((s) => cust(s.customer)));
  const ended = subs.filter((s) => s.status === "canceled" && !liveC.has(cust(s.customer)));
  out(`SUBS live ${live.length} (set to cancel ${live.filter((s) => s.cancel_at_period_end).length}), ended ${ended.length}`);
  const gone = [...ended, ...live.filter((s) => s.cancel_at_period_end)];
  out(`CANCEL feedback: ${tally(gone.map((s) => s.cancellation_details?.feedback ?? "(none)"))}; reason: ${tally(gone.map((s) => s.cancellation_details?.reason ?? "(none)"))}; left a comment: ${gone.filter((s) => s.cancellation_details?.comment).length}`);
  out(`LIFETIME of ended subs: ${tally(ended.map((s) => { const d = ((s.ended_at ?? s.canceled_at ?? 0) - s.created) / 86400; return d < 8 ? "<8d" : d < 16 ? "8-15d (trial)" : d < 46 ? "16-45d" : d < 76 ? "46-75d" : "76d+"; }))}`);
  const all = await prisma.user.findMany({ where: { isAdmin: false }, select });
  const byC = new Map(all.filter((u) => u.stripeCustomerId).map((u) => [u.stripeCustomerId, u]));
  const pick = (cs: Iterable<string | null>) => [...new Set(cs)].map((c) => byC.get(c)).filter((u): u is U => !!u);
  const payers = pick(liveC);
  const left = pick(ended.map((s) => cust(s.customer)));
  const seen = new Set([...payers, ...left].map((u) => u.id));
  const starts = await prisma.premiumClick.findMany({ where: { source: "checkout", userId: { not: null }, createdAt: { gte: new Date(now - 90 * DAY) } }, select: { userId: true } });
  const sid = new Set(starts.map((s) => s.userId));
  const dropped = all.filter((u) => sid.has(u.id) && !seen.has(u.id));
  dropped.forEach((u) => seen.add(u.id));
  const free = all.filter((u) => !seen.has(u.id) && u.lastActiveAt && now - u.lastActiveAt.getTime() < 30 * DAY);
  await group("PAYING", payers);
  await group("LEFT", left);
  await group("CHECKOUT NOT PAID 90d", dropped);
  await group("FREE ACTIVE 30d", free);
}

main()
  .catch((e) => out(`failed: ${(e as Error).message.slice(0, 200)}`))
  .finally(async () => {
    flush();
    await prisma.$disconnect();
  });
