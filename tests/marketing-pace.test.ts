import test from "node:test";
import assert from "node:assert/strict";
import { activityOf, claimPace, loadPace, monthlyKey, paceKey, setMonthly } from "../src/lib/marketing-pace";
import { stopReason } from "../src/lib/marketing-health";

// At most one marketing email a week to anyone, whichever campaign sends it (2 January 2027).
function fakeDb() {
  const rows = new Map<string, number>();
  const counter = {
    findMany: async ({ where }: any) => [...rows].filter(([k]) => k.startsWith(where.key.startsWith)).map(([key, value]) => ({ key, value })),
    findUnique: async ({ where }: any) => (rows.has(where.key) ? { key: where.key, value: rows.get(where.key)! } : null),
    create: async ({ data }: any) => {
      if (rows.has(data.key)) throw new Error("unique");
      rows.set(data.key, data.value);
    },
    updateMany: async ({ where, data }: any) => (rows.get(where.key) === where.value ? (rows.set(where.key, data.value), { count: 1 }) : { count: 0 }),
    deleteMany: async ({ where }: any) => ({ count: rows.has(where.key) && (where.value === undefined || rows.get(where.key) === where.value) && rows.delete(where.key) ? 1 : 0 }),
    upsert: async ({ create }: any) => void rows.set(create.key, create.value),
  };
  return { rows, db: { counter } as any };
}
const at = (d: number) => new Date(Date.parse("2027-01-04T13:00:00Z") + d * 86_400_000);

test("one slot a week per person, whatever the case of the address; the same hour a week later is open again", async () => {
  const { db, rows } = fakeDb();
  assert.ok(await claimPace(db, "A@x.com", at(0)));
  assert.equal(await claimPace(db, "a@x.com ", at(2)), null, "another campaign two days later");
  assert.equal((await loadPace(db, at(2)))("a@X.com"), true);
  assert.equal((await loadPace(db, at(7)))("a@x.com"), false);
  assert.ok(await claimPace(db, "a@x.com", at(7)));
  assert.ok(![...rows.keys()].some((k) => k.includes("x.com")), "no address in a key");
});

test("a refused send gives the slot back, also the one before it", async () => {
  const { db, rows } = fakeDb();
  await (await claimPace(db, "a@x.com", at(0)))!();
  assert.equal(rows.size, 0);
  await claimPace(db, "a@x.com", at(0));
  await (await claimPace(db, "a@x.com", at(8)))!();
  assert.equal(rows.get(paceKey("a@x.com")), at(0).getTime() / 1000);
});

test("two runs at once: only one gets the slot", async () => {
  const { db } = fakeDb();
  const got = await Promise.all([claimPace(db, "a@x.com", at(0)), claimPace(db, "a@x.com", at(0))]);
  assert.equal(got.filter(Boolean).length, 1);
});

test("once a month is 28 days, and can be undone", async () => {
  const { db, rows } = fakeDb();
  await claimPace(db, "a@x.com", at(0));
  await setMonthly(db, "a@x.com", true);
  assert.ok(rows.has(monthlyKey("a@x.com")));
  assert.equal(await claimPace(db, "a@x.com", at(14)), null);
  assert.ok((await loadPace(db, at(14)))("a@x.com"));
  await setMonthly(db, "a@x.com", false);
  assert.ok(await claimPace(db, "a@x.com", at(14)));
});

test("a slot that cannot be read sends nothing, and the audience read stops the run", async () => {
  const broken = { counter: new Proxy({}, { get: () => async () => { throw new Error("db down"); } }) } as any;
  assert.equal(await claimPace(broken, "a@x.com", at(0)), null);
  await assert.rejects(loadPace(broken, at(0)));
});

test("active for 30 days, quiet to 90, then gone; signing up counts as a visit", () => {
  const now = at(0).getTime();
  assert.equal(activityOf({ createdAt: at(-200), lastActiveAt: at(-10) }, now), "active");
  assert.equal(activityOf({ createdAt: at(-20), lastActiveAt: null }, now), "active");
  assert.equal(activityOf({ createdAt: at(-200), lastLoginAt: at(-60) }, now), "quiet");
  assert.equal(activityOf({ createdAt: at(-200) }, now), "gone");
});

test("the stop rule: spam reports, bounces or opt-outs over the line; a normal week passes", () => {
  const ok = { delivered: 1000, hardBounces: 4, spamReports: 0, optOuts: 19 };
  assert.equal(stopReason(ok), null);
  assert.equal(stopReason({ ...ok, spamReports: 1 }), null);
  assert.match(stopReason({ ...ok, spamReports: 2 })!, /spam/);
  assert.match(stopReason({ ...ok, hardBounces: 50 })!, /bounces/);
  assert.match(stopReason({ ...ok, optOuts: 50 })!, /opt-outs/);
});
