/**
 * Where do Premium payers come from, and where does the funnel lose people?
 * Read-only (Premium growth plan, action A20, 2026-12-15).
 *
 * Prints COUNTS ONLY, grouped by surface, site, signup source and month: never an
 * email, name, user id, customer id or a single person's amount. Each line is also
 * emitted as a `::notice::` annotation so the run's check-run annotations carry it.
 *
 *   1. Stripe subscriptions (all statuses): paying now, new and ended by month,
 *      by the surface that started the checkout (subscription metadata `surface`;
 *      `sister-<site>` = started on a sister site), by plan, trial or not.
 *   2. Stripe Checkout sessions of the last DAYS days: started, completed, expired,
 *      by surface and by mode (subscription vs one-off pass).
 *   3. PremiumClick rows of the last DAYS days: Premium clicks by surface and the
 *      checkout rows that followed, with distinct signed-in people.
 *   4. The accounts that pay today: signup source, account age when they first
 *      paid, and how many held a free grant first.
 */
import type Stripe from "stripe";
import { prisma } from "../src/lib/db";
import { stripe, stripeEnabled } from "../src/lib/stripe";

const DAYS = Number(process.env.DAYS || 60);
const DAY = 86_400_000;
const now = Date.now();
const since = now - DAYS * DAY;

const lines: string[] = [];
function out(line: string) {
  console.log(line);
  lines.push(line.replace(/\n/g, " "));
}
// Annotations survive where a run's log cannot be read. GitHub keeps 10 a step, so
// the lines are packed into at most 9 notices of about 3,500 characters each.
function flushNotices() {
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
  packs.slice(0, 9).forEach((p, i) => console.log(`::notice title=premium-origins ${i + 1}::${p}`));
}

function bump(m: Map<string, number>, k: string, by = 1) {
  m.set(k, (m.get(k) ?? 0) + by);
}
function dump(title: string, m: Map<string, number>) {
  const rows = [...m.entries()].sort((a, b) => b[1] - a[1]);
  out(`${title}: ${rows.length ? rows.map(([k, v]) => `${k}=${v}`).join(", ") : "none"}`);
}
function surfaceGroup(s: string | null | undefined): string {
  if (!s) return "(none)";
  if (s.startsWith("sister-")) return s;
  const i = s.indexOf(":");
  return i > 0 ? s : s;
}
function month(ms: number) {
  return new Date(ms).toISOString().slice(0, 7);
}

async function subscriptions() {
  const subs: Stripe.Subscription[] = [];
  let after: string | undefined;
  for (let i = 0; i < 20; i++) {
    const page = await stripe().subscriptions.list({ status: "all", limit: 100, expand: ["data.items.data.price"], ...(after ? { starting_after: after } : {}) });
    subs.push(...page.data);
    if (!page.has_more || !page.data.length) break;
    after = page.data[page.data.length - 1].id;
  }
  const active = (s: Stripe.Subscription) => s.status === "active" || s.status === "past_due";
  const paying = subs.filter(active);
  out(`SUBS total ever=${subs.length} paying now=${paying.length} trialing=${subs.filter((s) => s.status === "trialing").length}`);
  const bySurfacePaying = new Map<string, number>();
  const byPlanPaying = new Map<string, number>();
  const byTrialPaying = new Map<string, number>();
  const byMonthNew = new Map<string, number>();
  const byMonthEnded = new Map<string, number>();
  const bySurfaceEver = new Map<string, number>();
  const bySurfaceConverted = new Map<string, number>();
  const byAffiliate = new Map<string, number>();
  for (const s of subs) {
    const surf = surfaceGroup(typeof s.metadata?.surface === "string" ? s.metadata.surface : null);
    const price = s.items?.data?.[0]?.price as Stripe.Price | undefined;
    const plan = `${price?.recurring?.interval ?? "?"}:${price?.unit_amount ?? "?"}${price?.currency ?? ""}`;
    bump(bySurfaceEver, surf);
    // "Converted" = reached a paid state at some point: active/past_due now, or ended after its trial ended.
    const paidOnce = active(s) || ((s.status === "canceled" || s.status === "unpaid") && (!s.trial_end || (s.ended_at ?? 0) > s.trial_end + 3600));
    if (paidOnce) bump(bySurfaceConverted, surf);
    bump(byMonthNew, month(s.created * 1000));
    if (s.ended_at) bump(byMonthEnded, month(s.ended_at * 1000));
    if (active(s)) {
      bump(bySurfacePaying, surf);
      bump(byPlanPaying, plan);
      bump(byTrialPaying, s.trial_end ? "came through a trial" : "paid straight away");
      bump(byAffiliate, s.metadata?.affiliateCode ? "creator code" : "no code");
    }
  }
  dump("PAYING NOW by surface", bySurfacePaying);
  dump("PAYING NOW by plan", byPlanPaying);
  dump("PAYING NOW trial vs direct", byTrialPaying);
  dump("PAYING NOW creator code", byAffiliate);
  dump("EVER started by surface", bySurfaceEver);
  dump("EVER reached paid by surface", bySurfaceConverted);
  dump("NEW subs by month (incl. trials)", byMonthNew);
  dump("ENDED subs by month", byMonthEnded);
  return paying;
}

async function sessions() {
  const byMode = new Map<string, number>();
  const bySurfaceStarted = new Map<string, number>();
  const bySurfaceDone = new Map<string, number>();
  const passes = new Map<string, number>();
  let after: string | undefined;
  for (let i = 0; i < 30; i++) {
    const page = await stripe().checkout.sessions.list({ limit: 100, created: { gte: Math.floor(since / 1000) }, ...(after ? { starting_after: after } : {}) });
    for (const cs of page.data) {
      const kind = cs.metadata?.kind ?? "?";
      const surf = surfaceGroup(cs.metadata?.surface ?? null);
      bump(byMode, `${cs.mode}/${kind}/${cs.status}`);
      if (kind !== "premium" && kind !== "premium_pass") continue;
      const key = `${kind === "premium_pass" ? "pass" : "sub"}|${surf}`;
      bump(bySurfaceStarted, key);
      if (cs.status === "complete") {
        bump(bySurfaceDone, key);
        if (kind === "premium_pass") bump(passes, `${cs.metadata?.pass ?? "?"}|${surf}`);
      }
    }
    if (!page.has_more || !page.data.length) break;
    after = page.data[page.data.length - 1].id;
  }
  out(`CHECKOUT SESSIONS last ${DAYS} days`);
  dump("  by mode/kind/status", byMode);
  dump("  started by kind|surface", bySurfaceStarted);
  dump("  completed by kind|surface", bySurfaceDone);
  dump("  passes sold by pass|surface", passes);
}

async function clicks() {
  const rows = await prisma.premiumClick.findMany({
    where: { createdAt: { gte: new Date(since) } },
    select: { source: true, surface: true, userId: true, createdAt: true },
    take: 200_000,
  });
  const bySource = new Map<string, number>();
  const people = new Map<string, Set<string>>();
  const checkoutBySurface = new Map<string, number>();
  const anon = new Map<string, number>();
  for (const r of rows) {
    if (r.source === "checkout") bump(checkoutBySurface, surfaceGroup(r.surface));
    else bump(bySource, r.source);
    if (r.userId) {
      const k = r.source === "checkout" ? "checkout" : r.source;
      if (!people.has(k)) people.set(k, new Set());
      people.get(k)!.add(r.userId);
    } else bump(anon, r.source === "checkout" ? "checkout" : r.source);
  }
  out(`PREMIUM CLICKS last ${DAYS} days: ${rows.length} rows`);
  dump("  clicks by surface (not checkout)", bySource);
  dump("  checkout starts by surface", checkoutBySurface);
  const ppl = new Map<string, number>();
  for (const [k, v] of people) ppl.set(k, v.size);
  dump("  distinct signed-in people by surface", ppl);
  dump("  signed-out rows by surface", anon);
  // Weekly shape, so a fall in clicks after the free week or the pop-up changes shows.
  const byWeek = new Map<string, number>();
  const checkoutByWeek = new Map<string, number>();
  for (const r of rows) {
    const d = new Date(r.createdAt);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const wk = d.toISOString().slice(0, 10);
    bump(r.source === "checkout" ? checkoutByWeek : byWeek, wk);
  }
  dump("  clicks by week (Mon)", byWeek);
  dump("  checkout starts by week (Mon)", checkoutByWeek);
}

async function payers(paying: Stripe.Subscription[]) {
  const ids = paying.map((s) => (typeof s.customer === "string" ? s.customer : s.customer?.id)).filter(Boolean) as string[];
  if (!ids.length) return;
  const users = await prisma.user.findMany({
    where: { stripeCustomerId: { in: ids } },
    select: { stripeCustomerId: true, signupSource: true, createdAt: true, earlyPremiumGranted: true, premiumOfferSentAt: true },
  });
  const byCust = new Map(users.map((u) => [u.stripeCustomerId, u]));
  const bySignup = new Map<string, number>();
  const byAge = new Map<string, number>();
  const byGrant = new Map<string, number>();
  const byMonthAcct = new Map<string, number>();
  for (const s of paying) {
    const cid = typeof s.customer === "string" ? s.customer : s.customer?.id;
    const u = cid ? byCust.get(cid) : undefined;
    if (!u) {
      bump(bySignup, "(no account match: guest or sister)");
      continue;
    }
    bump(bySignup, u.signupSource ?? "(unknown)");
    const ageDays = Math.floor((s.created * 1000 - u.createdAt.getTime()) / DAY);
    bump(byAge, ageDays <= 0 ? "same day" : ageDays <= 7 ? "1-7 days" : ageDays <= 30 ? "8-30 days" : ageDays <= 90 ? "31-90 days" : "90+ days");
    bump(byGrant, u.earlyPremiumGranted ? "had early free Premium" : u.premiumOfferSentAt ? "got the Premium offer email" : "neither");
    bump(byMonthAcct, month(u.createdAt.getTime()));
  }
  dump("PAYERS by signup source", bySignup);
  dump("PAYERS account age when they subscribed", byAge);
  dump("PAYERS free grant or offer first", byGrant);
  dump("PAYERS by account month", byMonthAcct);
  const accounts30 = await prisma.user.count({ where: { createdAt: { gte: new Date(now - 30 * DAY) } } });
  const accounts7 = await prisma.user.count({ where: { createdAt: { gte: new Date(now - 7 * DAY) } } });
  const total = await prisma.user.count();
  out(`ACCOUNTS total=${total} new 30d=${accounts30} new 7d=${accounts7}`);
}

async function main() {
  if (!stripeEnabled()) {
    out("STRIPE_SECRET_KEY not set");
    flushNotices();
    return;
  }
  const paying = await subscriptions();
  await sessions();
  try {
    await clicks();
    await payers(paying);
  } catch (e) {
    out(`DB read failed: ${(e as Error).message.slice(0, 120)}`);
  }
  await prisma.$disconnect();
  flushNotices();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
