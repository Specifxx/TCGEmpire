import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyBulkTargets, applyOneTarget, type AlertPricesFor, type BulkTargetDb } from "../src/lib/target-bulk";
import type { TargetDb } from "../src/lib/target-alerts";
import { BULK_TARGET_PCTS, targetUnder } from "../src/lib/target-percent";
import { alertPairKey, type AlertPrice } from "../src/lib/alert-price";
import { shouldEmailTarget } from "../src/lib/price-alerts";
import { featureForSurface } from "../src/lib/upgrade-intent";
import { isPremiumSurface } from "../src/lib/premium-surface";

// One tap, a target on every watched card (Premium; DECISIONS.md "Premium that sets itself up", 2026-12-22).

const PAID_UNTIL = new Date("2099-01-01T00:00:00Z");
const premium = { id: "u1", isAdmin: false, premiumUntil: PAID_UNTIL, premiumTier: "premium", premiumTierFloor: null };
const free = { ...premium, premiumUntil: null };

type Row = { id: string; cardId: string; market: string };
function stub(rows: Row[] = []) {
  const reads: Record<string, unknown>[] = [];
  const writes: { where: Record<string, unknown>; data: Record<string, unknown> }[] = [];
  const db = {
    priceAlert: {
      findMany: async (a: Record<string, unknown>) => (reads.push(a), rows),
      updateMany: async (a: (typeof writes)[number]) => (writes.push(a), { count: ((a.where.id as { in: string[] }).in ?? []).length }),
    },
  } as unknown as BulkTargetDb;
  return { db, reads, writes };
}
const priced = (cents: number) => ({ state: "priced", priceCents: cents }) as unknown as AlertPrice;
const prices =
  (m: Record<string, AlertPrice>): AlertPricesFor =>
  async () =>
    new Map(Object.entries(m));

test("sets a target under each watch's own price, skips the unpriced, and never touches a typed target", async () => {
  const s = stub([
    { id: "a", cardId: "c1", market: "US" },
    { id: "b", cardId: "c1", market: "AU" },
    { id: "c", cardId: "c2", market: "US" },
    { id: "d", cardId: "c3", market: "US" },
  ]);
  const r = await applyBulkTargets(
    s.db,
    premium,
    { pct: 10 },
    prices({
      [alertPairKey("US", "c1")]: priced(1000),
      [alertPairKey("AU", "c1")]: priced(1600),
      [alertPairKey("US", "c2")]: { state: "soldout", priceCents: null } as unknown as AlertPrice,
      [alertPairKey("US", "c3")]: priced(1000),
    }),
  );
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.set, [
    { id: "a", targetCents: 900 },
    { id: "d", targetCents: 900 },
    { id: "b", targetCents: 1440 },
  ]);
  assert.equal(r.body.skipped, 1);
  assert.deepEqual((s.reads[0].where as object), { userId: "u1", targetCents: null });
  assert.equal(s.writes.length, 2, "watches sharing a target share a write");
  for (const w of s.writes) {
    assert.equal(w.where.userId, "u1");
    assert.equal(w.where.targetCents, null, "a target typed meanwhile is kept");
    assert.equal(w.data.targetEmailedCents, null, "armed");
  }
});

test("a new target never emails at the price it was set from", () => {
  for (const pct of BULK_TARGET_PCTS)
    for (const cents of [2, 5, 9, 10, 37, 100, 1999, 250_000]) {
      const t = targetUnder(cents, pct)!;
      assert.ok(t >= 1 && t < cents, `${pct}% under ${cents} gave ${t}`);
      assert.equal(shouldEmailTarget({ current: cents, targetCents: t, targetEmailedCents: null }), false);
      assert.equal(shouldEmailTarget({ current: t, targetCents: t, targetEmailedCents: null }), true);
    }
  assert.equal(targetUnder(1, 10), null);
});

test("Premium only; bad bodies are refused before any read", async () => {
  for (const user of [free, { ...premium, premiumUntil: new Date("2020-01-01T00:00:00Z") }]) {
    const s = stub([{ id: "a", cardId: "c1", market: "US" }]);
    const r = await applyBulkTargets(s.db, user, { pct: 10 }, prices({}));
    assert.equal(r.status, 402);
    assert.equal(s.reads.length + s.writes.length, 0);
  }
  for (const body of [null, {}, { pct: 50 }, { pct: "10" }, { undo: [] }]) {
    const s = stub();
    assert.equal((await applyBulkTargets(s.db, premium, body, prices({}))).status, 400, JSON.stringify(body));
    assert.equal(s.reads.length + s.writes.length, 0);
  }
});

test("a failed price read sets nothing", async () => {
  const s = stub([{ id: "a", cardId: "c1", market: "US" }]);
  const r = await applyBulkTargets(s.db, premium, { pct: 10 }, async () => {
    throw new Error("db");
  });
  assert.equal(r.status, 503);
  assert.equal(s.writes.length, 0);
});

test("undo clears only this account's named watches, for a lapsed member too", async () => {
  const s = stub();
  const r = await applyBulkTargets(s.db, free, { undo: ["a", "b"] }, prices({}));
  assert.equal(r.body.cleared, 2);
  assert.deepEqual(s.writes[0].where, { userId: "u1", id: { in: ["a", "b"] } });
  assert.equal(s.writes[0].data.targetCents, null);
});

test("the wall is counted under target alerts, and nothing switches on without a tap", () => {
  assert.equal(featureForSurface("gate:bulk-targets"), "target_alerts");
  assert.ok(isPremiumSurface("gate:bulk-targets"));
  const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  for (const f of ["components/BulkTargets.tsx", "components/DealAlertOneTap.tsx"]) assert.doesNotMatch(read(f), /useEffect/);
  assert.doesNotMatch(read("components/PremiumSetup.tsx"), /\.(update|create|upsert)/);
});

test("one card: a percentage under today's price, inside the account's own target limit", async () => {
  const db = (others: number) => {
    const writes: { data: Record<string, unknown> }[] = [];
    return {
      writes,
      db: {
        priceAlert: {
          count: async () => others,
          findFirst: async () => ({ targetCents: null }),
          updateMany: async (a: (typeof writes)[number]) => (writes.push(a), { count: 1 }),
        },
      } as unknown as TargetDb,
    };
  };
  const body = { cardId: "c1", market: "US", pct: 10 };
  const at = prices({ [alertPairKey("US", "c1")]: priced(1000) });
  const first = db(0);
  assert.equal((await applyOneTarget(first.db, free, body, at)).body.targetCents, 900);
  assert.equal(first.writes[0].data.targetCents, 900);
  const second = db(1);
  assert.equal((await applyOneTarget(second.db, free, body, at)).status, 402, "a free account's second target");
  assert.equal(second.writes.length, 0);
  assert.equal((await applyOneTarget(db(80).db, premium, body, at)).status, 200);
  assert.equal((await applyOneTarget(db(0).db, free, body, prices({}))).body.code, "no_price");
  assert.equal((await applyOneTarget(db(0).db, free, { ...body, pct: 60 }, at)).status, 400);
});
