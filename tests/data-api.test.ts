import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DATA_KIND, DATA_PLANS, dataReportId, dataTier, isDataSubscription } from "../src/lib/data-api/plans";
import { claimFromSession, isDataOrigin, subHash, subscriptionCheckoutParams } from "../src/lib/data-api/server";

test("prices are the owner's card of 17 Dec 2026: US$19 Analyst, US$79 Pro", () => {
  assert.equal(DATA_PLANS.analyst.usdCents, 1900);
  assert.equal(DATA_PLANS.pro.usdCents, 7900);
  const p = subscriptionCheckoutParams("pro");
  assert.equal(p.line_items?.[0].price_data?.unit_amount, 7900);
  assert.equal(p.subscription_data?.metadata?.kind, DATA_KIND);
});

test("only tcgprices.app may start a checkout or claim a key", () => {
  assert.ok(isDataOrigin("https://tcgprices.app"));
  assert.ok(!isDataOrigin("http://tcgprices.app"));
  assert.ok(!isDataOrigin("https://evil.example"));
  assert.ok(!isDataOrigin(null));
});

test("tier and report ids are validated", () => {
  assert.equal(dataTier("pro"), "pro");
  assert.equal(dataTier("free"), null);
  assert.equal(dataReportId("pokemon-2026-12"), "pokemon-2026-12");
  assert.equal(dataReportId("../x-2026-12"), null);
  assert.equal(dataReportId("pokemon-2026-13"), null);
});

test("a claim needs a complete, paid data checkout under 30 days old", () => {
  const now = Date.parse("2026-12-20T00:00:00Z");
  const base = { status: "complete" as const, payment_status: "paid" as const, created: now / 1000 - 60, subscription: "sub_1", metadata: { kind: DATA_KIND, tier: "analyst" } };
  assert.deepEqual(claimFromSession(base, now), { kind: "key", subId: "sub_1", tier: "analyst" });
  assert.equal(claimFromSession({ ...base, status: "open" }, now).kind, "pending");
  assert.equal(claimFromSession({ ...base, metadata: { kind: "premium" } }, now).kind, "none");
  assert.equal(claimFromSession({ ...base, created: now / 1000 - 31 * 86400 }, now).kind, "none");
  assert.deepEqual(claimFromSession({ ...base, subscription: null, metadata: { kind: "data_report", report: "pokemon-2026-12" } }, now), { kind: "report", report: "pokemon-2026-12" });
});

test("the active list carries hashes, never subscription ids", () => {
  assert.match(subHash("sub_123"), /^[0-9a-f]{24}$/);
  assert.notEqual(subHash("sub_123"), subHash("sub_124"));
});

test("Premium code never treats a data plan as Premium", () => {
  assert.ok(isDataSubscription({ metadata: { kind: DATA_KIND } }));
  assert.ok(!isDataSubscription({ metadata: { kind: "premium" } }));
  const webhook = fs.readFileSync("src/app/api/marketplace/stripe/webhook/route.ts", "utf8");
  assert.match(webhook, /if \(isDataSubscription\(sub\)\) return;/);
  assert.match(fs.readFileSync("src/lib/stripe-reconcile.ts", "utf8"), /isDataSubscription\(sub\)\) continue/);
  assert.match(fs.readFileSync("src/lib/subscription-metrics.ts", "utf8"), /!isDataSubscription\(sub\)/);
});
