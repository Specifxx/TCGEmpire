import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { goaffproDays, goaffproState, uniqueGoaffpro, goaffproPortalSales, mergeGoaffproRead, SOURCE_LABELS } from "../src/lib/earnings/core";
import { siteLedger } from "../src/lib/earnings/sites";

// Cardboard Hero via GoAffPro on the earnings dashboard (owner, 2026-11-23).
const sale = (o: Record<string, unknown>) => ({ order_id: 1, order_date: "2026-11-22T01:52:56.000Z", affiliate_commission: 3.5996, order_currency: "CAD", status: "approved", fulfillment_status: "", ...o });

test("an approved order is pending until shipped; rejected never counts", () => {
  assert.equal(goaffproState(sale({})), "pending");
  assert.equal(goaffproState(sale({ fulfillment_status: "fulfilled" })), "paid");
  assert.equal(goaffproState(sale({ status: "pending" })), "pending");
  assert.equal(goaffproState(sale({ status: "rejected" })), "rejected");
  assert.equal(goaffproState(sale({ status: "cancelled", fulfillment_status: "fulfilled" })), "rejected");
});

test("commission lands on the Sydney day of the order, in its own currency, pending marked", () => {
  const days = goaffproDays([sale({}), sale({ order_id: 2, fulfillment_status: "fulfilled", affiliate_commission: 1.8 }), sale({ order_id: 3, status: "rejected", affiliate_commission: 9 })]);
  assert.deepEqual(days, [{ day: "2026-11-22", currency: "CAD", cents: 540, pendingCents: 360 }]);
  assert.deepEqual(goaffproDays([sale({ order_id: 3, status: "rejected" })], "rejected").map((d) => d.cents), [360]);
  // 20:54 UTC on 22 Nov is 23 Nov in Sydney.
  assert.equal(goaffproDays([sale({ order_date: "2026-11-22T20:54:22.000Z" })])[0].day, "2026-11-23");
  assert.equal(uniqueGoaffpro([sale({}), sale({})]).length, 1);
});

test("it is a stored source with no per-site split", () => {
  assert.equal(SOURCE_LABELS.goaffpro, "Cardboard Hero (GoAffPro)");
  assert.match(fs.readFileSync("src/lib/earnings/sources.ts", "utf8"), /STORED_SOURCES[^=]*= \[[^\]]*"goaffpro"/);
  assert.match(fs.readFileSync("src/lib/earnings/sources.ts", "utf8"), /"x-shop": shop/);
  const rows = siteLedger([{ key: "goaffpro", status: "ok", fetchedAt: 0, days: [{ day: "2026-11-22", currency: "AUD", cents: 500 }] }], [], [], "2026-11-01", "2026-11-30", "AUD");
  assert.equal(rows.find((r) => r.key === "")!.earned, 500);
});

test("goaffproPortalSales: portal rows become counted CA$ sales, bad rows dropped, one per order", () => {
  const sales = goaffproPortalSales([
    { order: "#33865", at: "2026-12-17T06:45:00.000Z", commission: 0.42 },
    { order: "33801", at: "2026-12-15T04:19:00.000Z", commission: "8.47" },
    { order: "33801", at: "2026-12-15T04:19:00.000Z", commission: 8.47 },
    { order: "x", at: "2026-12-15T04:19:00.000Z", commission: 1 },
    { order: "1", at: "not a date", commission: 1 },
    { order: "2", at: "2026-12-15T04:19:00.000Z", commission: -1 },
  ]);
  assert.deepEqual(sales.map((s) => [s.order_id, s.affiliate_commission, s.order_currency]), [["33865", "0.42", "CAD"], ["33801", "8.47", "CAD"]]);
  const days = goaffproDays(sales);
  assert.deepEqual(days.map((d) => [d.day, d.cents, d.pendingCents]), [["2026-12-15", 847, 0], ["2026-12-17", 42, 0]]);
});

test("mergeGoaffproRead: an order the portal no longer lists goes, only on a whole read", () => {
  const rows = (...xs: [string, string, number][]) => goaffproPortalSales(xs.map(([order, day, commission]) => ({ order, at: `${day}T04:00:00.000Z`, commission })));
  const before = rows(["1", "2026-09-20", 3], ["2", "2026-11-22", 5.7], ["3", "2026-12-15", 8.47]);
  const fresh = rows(["3", "2026-12-15", 8.47], ["4", "2026-12-26", 4.13]);
  const ids = (m: ReturnType<typeof mergeGoaffproRead>) => m.sales.map((s) => s.order_id);
  const whole = { from: "2026-10-01", orders: 2, earnings: 12.59 };
  // 2 was cancelled; 1 is older than the read's range and stays.
  const ok = mergeGoaffproRead(before, fresh, whole);
  assert.deepEqual([ids(ok), ok.dropped, ok.why], [["1", "3", "4"], ["2"], null]);
  // Any doubt keeps every order.
  for (const read of [
    { ...whole, from: undefined }, // no range given
    { ...whole, from: "yesterday" },
    { ...whole, orders: 0, earnings: 0 }, // the portal's default "this month" summary
    { ...whole, orders: null }, // totals not read
    { ...whole, earnings: null },
    { ...whole, orders: 3 }, // a page of the table missing
    { ...whole, earnings: 40 },
  ]) {
    const m = mergeGoaffproRead(before, fresh, read);
    assert.deepEqual([ids(m), m.dropped], [["1", "2", "3", "4"], []]);
    assert.ok(m.why);
  }
  // A signed-out or empty read removes nothing.
  assert.equal(mergeGoaffproRead(before, [], { from: "2026-10-01", orders: 0, earnings: 0 }).sales.length, 3);
  // Nor does a read that would remove many at once.
  const many = rows(...[1, 2, 3, 4, 5].map((n): [string, string, number] => [`${n}0`, "2026-11-22", 1]));
  assert.equal(mergeGoaffproRead(many, rows(["10", "2026-11-22", 1]), { from: "2026-10-01", orders: 1, earnings: 1 }).sales.length, 5);
});
