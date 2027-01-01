import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { silverPrice, silverRisen } from "../src/lib/plans";
import { FOUNDER_SEATS, LIFETIME_UNTIL, OPEN_PASSES, PASSES, PASS_TEST, passArm, passOffersFor, passTestOpen, passUntil, parsePassKind, premiumSource, publicPassOffers } from "../src/lib/premium-pass";
import { passSessionParams } from "../src/lib/premium-pass-server";

// One-off Premium passes (owner, 2026-12-11; DECISIONS.md "One-off Premium passes for everyone, and no trials anywhere"),
// and the Founder Lifetime test (2026-11-26).
const DAY = 86_400_000;
const mid = PASS_TEST.start + DAY;
const ids = Array.from({ length: 200 }, (_, i) => `acct${i}`);
const b = ids.find((id) => passArm(id) === "b")!;
const a = ids.find((id) => passArm(id) === "a")!;
const old = mid - 30 * DAY;

const base = { createdAt: old, onSubscription: false, lifetime: false, founderSold: 0, now: mid };
const kinds = (o: Partial<typeof base> & { userId: string }) => passOffersFor({ ...base, ...o }).map((x) => x.kind);

test("the prices are fixed in code: Day US$0.99, Week US$2.99, Month US$6.99 ($8.99 from 1 March 2027), Founder US$99 in its 7-21 Dec test", () => {
  assert.equal(new Date(PASS_TEST.start).toISOString(), "2026-12-07T00:00:00.000Z");
  assert.equal(new Date(PASS_TEST.end).toISOString(), "2026-12-21T00:00:00.000Z");
  assert.equal(passTestOpen(PASS_TEST.end), false);
  assert.deepEqual([PASSES.day.cents, PASSES.week.cents, PASSES.month.cents, PASSES.founder.cents], [99, 299, silverRisen() ? 899 : 699, 9900]);
  assert.deepEqual([PASSES.day.days, PASSES.week.days, PASSES.month.days], [1, 7, 30]);
  assert.equal(FOUNDER_SEATS, 100);
  for (const f of ["src/lib/premium-pass.ts", "src/lib/premium-pass-server.ts"]) assert.ok(!readFileSync(f, "utf8").includes("process.env"), f);
});

test("a pass costs more per day than the plan it sits beside, and never more than a month of the plan for a day", () => {
  const silver = silverPrice();
  const monthlyPerDay = (silver.month * 100) / 30;
  const yearlyPerDay = (silver.year * 100) / 365;
  for (const k of OPEN_PASSES) assert.ok(PASSES[k].cents / (PASSES[k].days as number) > monthlyPerDay, k);
  assert.ok(PASSES.day.cents / yearlyPerDay > 5);
  assert.ok(PASSES.month.cents > silver.month * 100, "a one-off month costs more than a month of the subscription");
  assert.ok(PASSES.day.cents >= 50, "Stripe's minimum charge");
});

test("everyone not on a subscription is offered Day, Week and Month, in both arms, any time", () => {
  assert.deepEqual(kinds({ userId: a }), ["day", "week", "month"]);
  assert.deepEqual(kinds({ userId: a, now: PASS_TEST.end + 90 * DAY }), ["day", "week", "month"]);
  assert.deepEqual(kinds({ userId: b, now: PASS_TEST.end }), ["day", "week", "month"]);
  assert.deepEqual(publicPassOffers().map((o) => o.kind), ["day", "week", "month"]);
});

test("a subscriber or a Founder is offered nothing", () => {
  assert.deepEqual(kinds({ userId: b, onSubscription: true }), []);
  assert.deepEqual(kinds({ userId: b, lifetime: true }), []);
});

test("Founder stays the arm-b test: in the window, a 14-day-old account and a seat left, with the live count", () => {
  assert.deepEqual(kinds({ userId: b }), ["day", "week", "month", "founder"]);
  assert.deepEqual(kinds({ userId: b, createdAt: mid - 3 * DAY }), ["day", "week", "month"]);
  assert.deepEqual(kinds({ userId: b, founderSold: 100 }), ["day", "week", "month"]);
  assert.equal(passOffersFor({ ...base, userId: b, founderSold: 97 })[3]!.left, 3);
});

test("entitlement is extend-only: a pass adds its days to whatever is later", () => {
  assert.equal(passUntil("day", mid, null), mid + DAY);
  assert.equal(passUntil("week", mid, null), mid + 7 * DAY);
  assert.equal(passUntil("month", mid, null), mid + 30 * DAY);
  assert.equal(passUntil("week", mid, mid + 2 * DAY), mid + 9 * DAY);
  assert.equal(passUntil("day", mid, mid - DAY), mid + DAY);
  assert.equal(passUntil("founder", mid, null), LIFETIME_UNTIL);
});

test("a pass's Premium reads as a pass until it ends, and as a subscription once a plan extends past it", () => {
  const end = mid + DAY;
  assert.equal(premiumSource({ premiumUntil: end, passEnd: end, now: mid }), "pass");
  assert.equal(premiumSource({ premiumUntil: end, passEnd: end, now: end }), null, "access ends at the pass's end");
  assert.equal(premiumSource({ premiumUntil: end + 30 * DAY, passEnd: end, now: mid }), "subscription");
  assert.equal(premiumSource({ premiumUntil: end, passEnd: null, now: mid }), "subscription");
  assert.equal(premiumSource({ premiumUntil: LIFETIME_UNTIL, passEnd: null, now: mid }), "lifetime");
});

test("a pass is one payment that never saves a customer or renews", () => {
  const p = passSessionParams({ kind: "week", userId: "u1", email: "x@example.com", siteKey: "mtg", billedBy: "Billed by us.", successUrl: "https://s/premium", cancelUrl: "https://s/premium" });
  assert.equal(p.mode, "payment");
  assert.equal(p.customer_email, "x@example.com");
  assert.equal("customer" in p, false);
  assert.equal("subscription_data" in p, false);
  assert.equal(p.line_items?.[0]?.price_data?.unit_amount, 299);
  assert.equal(p.metadata?.kind, "premium_pass");
  assert.equal(parsePassKind("lifetime"), null);
  assert.equal(parsePassKind("day"), "day");
  assert.equal(passSessionParams({ kind: "day", userId: "u1", email: "x@example.com", siteKey: "rift", billedBy: "b", successUrl: "s", cancelUrl: "c" }).line_items?.[0]?.price_data?.unit_amount, 99);
});

test("the webhook grants passes, and only the status and pass routes offer them", () => {
  assert.match(readFileSync("src/app/api/marketplace/stripe/webhook/route.ts", "utf8"), /if \(session\.metadata\?\.kind === "premium_pass"\) await passPaid\(session\);/);
  const server = readFileSync("src/lib/premium-pass-server.ts", "utf8");
  assert.match(server, /pass:s:\$\{session\.id\}/, "idempotent per Checkout session");
  assert.match(server, /session\.payment_status !== "paid"/);
});

test("Founder seats are reserved atomically at checkout and given back when it expires unpaid", () => {
  const server = readFileSync("src/lib/premium-pass-server.ts", "utf8");
  assert.match(server, /updateMany\(\{ where: \{ key: FOUNDER_SOLD_KEY, value: \{ lt: FOUNDER_SEATS \} \}/);
  assert.match(server, /expires_at: Math\.floor\(Date\.now\(\) \/ 1000\) \+ 30 \* 60/);
  const route = readFileSync("src/app/api/sister-premium/pass/route.ts", "utf8");
  assert.match(route, /kind === "founder" && !\(await reserveFounderSeat\(\)\)/);
  assert.match(readFileSync("src/app/api/marketplace/stripe/webhook/route.ts", "utf8"), /if \(session\.metadata\?\.kind === "premium_pass"\) await passExpired\(session\);/);
  // A pass holder may subscribe only while the pass is their only Premium (its end), never twice on a plan.
  const fw = readFileSync("src/lib/premium-free-week-server.ts", "utf8");
  assert.match(fw, /pass:u:\$\{user\.id\}/);
  assert.match(fw, /pass:end:\$\{user\.id\}/);
});

test("a plan that starts while pass time is left takes the account over: the pass's end is forgotten wherever a subscription stamps", () => {
  // Two Month Passes (60 days) then a monthly plan: the plan's period ends inside the pass, premiumUntil does not move, and
  // without this the member read as a pass holder (passes offered, no Manage billing, a second subscription allowed).
  const server = readFileSync("src/lib/premium-pass-server.ts", "utf8");
  assert.match(server, /export async function passSupersededBySubscription[\s\S]{0,260}deleteMany\(\{ where: \{ key: passEndKey\(userId\) \} \}\)/);
  assert.match(readFileSync("src/app/api/marketplace/stripe/webhook/route.ts", "utf8"), /await passSupersededBySubscription\(userId, until\);\s+const next = extendedPremiumUntil/);
  assert.match(readFileSync("src/lib/stripe-reconcile.ts", "utf8"), /await passSupersededBySubscription\(user\.id, until\);\s+const next = extendedPremiumUntil/);
  // With the end forgotten the time left reads as a subscription's, and the pass holder's checkout fence closes.
  const end = mid + 60 * DAY;
  assert.equal(premiumSource({ premiumUntil: end, passEnd: end, now: mid }), "pass");
  assert.equal(premiumSource({ premiumUntil: end, passEnd: null, now: mid }), "subscription");
  assert.match(readFileSync("src/lib/premium-free-week-server.ts", "utf8"), /return !!end && !!u\?\.premiumUntil/);
});
