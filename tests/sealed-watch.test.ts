import { ALERT_DAILY_BUDGET } from "../src/lib/price-alerts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  SEALED_RESTOCK_COOLDOWN_MS,
  SEALED_RESTOCK_MIN_SOLDOUT_MS,
  SEALED_WATCH_COOLDOWN_MS,
  isRealSealedStore,
  sealedOfferState,
  shouldEmailSealedRrp,
  shouldEmailSealedTarget,
} from "../src/lib/sealed-watch";
import { FREE_SEALED_WATCH_LIMIT, SEALED_WATCH_LIMIT_PLUS, sealedWatchLimit } from "../src/lib/alert-limits";
import { buildSealedWatchEmail, rrpGapText, sealedWatchCopy } from "../src/lib/watch-emails";
import { verifyAlertAction } from "../src/lib/alert-actions";
import { NOW, anonymousSealedRow, daysAgo, hoursAgo, free, group, lapsed, offer, plus, premium, sealedHarness, sealedRow } from "./helpers/watch-harness";
import { withRadianceUpcoming } from "./helpers/upcoming-set";

// ─────────────────────────────────────────────────────────────────────────────
// SEALED WATCHES (lib/sealed-watch.ts, 2026-09-29): restock after ≥5h sold
// out everywhere (the check runs about every six hours), at RRP, at the
// member's target, or a material drop — real stores only, a restock at most
// once per 6h and the rest once per 24h per watch.
// ─────────────────────────────────────────────────────────────────────────────

const STALE = new Date(NOW.getTime() - 80 * 3_600_000).toISOString();

test("the numbers and the pure rules", () => {
  assert.equal(SEALED_WATCH_LIMIT_PLUS, 10);
  assert.equal(sealedWatchLimit("plus"), 10);
  assert.equal(sealedWatchLimit("premium"), Number.POSITIVE_INFINITY);
  assert.equal(sealedWatchLimit(null), FREE_SEALED_WATCH_LIMIT, "a free account watches one (2026-10-23)");
  assert.equal(FREE_SEALED_WATCH_LIMIT, 1);
  assert.equal(SEALED_RESTOCK_MIN_SOLDOUT_MS, 5 * 3_600_000, "retuned from 20h: the check now runs about every six hours");
  assert.equal(SEALED_RESTOCK_COOLDOWN_MS, 6 * 3_600_000);
  assert.equal(SEALED_WATCH_COOLDOWN_MS, 24 * 3_600_000);
  for (const r of ["ebay", "ebay_us", "ebay_uk", "EBAY_AU"]) assert.equal(isRealSealedStore(r), false, r);
  for (const r of ["shopx", "cardtrader", "ebayish-store"]) assert.equal(isRealSealedStore(r), true, r);
  // TCGplayer's sealed row is a market-price REFERENCE (always inStock: true), not a store.
  for (const r of ["tcgplayer", "TCGplayer"]) assert.equal(isRealSealedStore(r), false, r);
  // The offer state ignores eBay rows entirely.
  const ebayOnly = sealedOfferState([offer(9000, { retailer: "ebay_us", retailerName: "eBay" })], NOW);
  assert.equal(ebayOnly.open, null);
  assert.equal(ebayOnly.unknown, true, "no real-store listing decides nothing");
  const mixed = sealedOfferState([offer(9000, { retailer: "ebay_us" }), offer(15000, { inStock: false }), offer(16000, { retailer: "shopy", retailerName: "Shop Y" })], NOW);
  assert.equal(mixed.open?.priceCents, 16000, "the cheapest OPEN real store, not the eBay row");
  assert.equal(mixed.openStores, 1);
  assert.equal(mixed.soldOutEverywhere, false);
  const allOut = sealedOfferState([offer(15000, { inStock: false }), offer(16000, { retailer: "shopy", inStock: false })], NOW);
  assert.equal(allOut.soldOutEverywhere, true);
  assert.equal(sealedOfferState([offer(15000, { inStock: false }), offer(16000, { retailer: "shopy", inStock: false, lastSeen: STALE })], NOW).soldOutEverywhere, false, "a stale store is unknown, not sold out");
  assert.equal(sealedOfferState([offer(15000, { lastSeen: STALE })], NOW).unknown, true);
  // RRP: at or under (2% tolerance, lib/msrp.ts), and news.
  const box = { productType: "Booster Box", market: "US", setCode: "OGN", groupKey: "OGN|Booster Box" } as const;
  assert.equal(shouldEmailSealedRrp({ ...box, priceCents: 12000, lastAtRrp: null }), true);
  assert.equal(shouldEmailSealedRrp({ ...box, priceCents: 12000, lastAtRrp: true }), false, "already told");
  assert.equal(shouldEmailSealedRrp({ ...box, priceCents: 12000, lastAtRrp: false }), true, "after being over RRP: news again");
  assert.equal(shouldEmailSealedRrp({ ...box, priceCents: 12999, lastAtRrp: null }), false, "8% over is not at RRP");
  assert.equal(shouldEmailSealedRrp({ ...box, market: "AU", priceCents: 100, lastAtRrp: null }), false, "no RRP published in Australia: never");
  assert.equal(shouldEmailSealedRrp({ ...box, productType: "Booster Case", groupKey: "OGN|Booster Case", priceCents: 100, lastAtRrp: null }), false, "nor for a case");
  // A product of its own is held to its own list price, not to its type's.
  const gift = { productType: "Bundle", market: "US", setCode: null, groupKey: "giftoftheriftbundle" } as const;
  assert.equal(shouldEmailSealedRrp({ ...gift, priceCents: 9499, lastAtRrp: null }), true);
  assert.equal(shouldEmailSealedRrp({ ...gift, priceCents: 11900, lastAtRrp: null }), false);
  assert.equal(shouldEmailSealedTarget({ priceCents: 14000, targetCents: 14000, lastEmailedCents: null, lastNotifiedAt: null, now: NOW }), true);
  assert.equal(shouldEmailSealedTarget({ priceCents: 13500, targetCents: 14000, lastEmailedCents: 14000, lastNotifiedAt: hoursAgo(30), now: NOW }), false, "3.6% under the last email: not news");
  assert.equal(shouldEmailSealedTarget({ priceCents: 13300, targetCents: 14000, lastEmailedCents: 14000, lastNotifiedAt: hoursAgo(30), now: NOW }), true);
  assert.equal(rrpGapText(11800, 12000, "USD"), "US$118.00, RRP US$120.00 — US$2.00 under");
  assert.equal(rrpGapText(15000, 12000, "USD"), "US$150.00, RRP US$120.00 — US$30.00 over");
  assert.equal(rrpGapText(15000, null, "USD"), "");
});

test("restock: sold out at every real store for 5h, then a real store has it — not from a short gap, not from eBay", async () => {
  // Run 1: everything sold out → the clock starts.
  const h1 = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 15000, lastInStock: true })], { groups: [group([offer(15000, { inStock: false })])] });
  const s1 = await h1.run();
  assert.equal(s1.soldOut, 1);
  assert.deepEqual(h1.writeFor("s1")!.soldOutAt, NOW);
  assert.equal(h1.writeFor("s1")!.lastInStock, false);
  assert.equal(h1.sent.length, 0);

  // Only eBay has it: nothing changes.
  const h2 = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 15000, lastInStock: false, soldOutAt: daysAgo(2) })], {
    groups: [group([offer(15000, { inStock: false }), offer(9000, { retailer: "ebay_us", retailerName: "eBay" })])],
  });
  await h2.run();
  assert.equal(h2.sent.length, 0, "an eBay listing is never a restock");
  assert.equal(h2.writeFor("s1")?.soldOutAt, undefined);

  // Back at a store after 3h (a blip between two runs): cleared quietly. After 7h: news.
  const short = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 15000, lastInStock: false, soldOutAt: hoursAgo(3) })], { groups: [group([offer(15000)])] });
  const ss = await short.run();
  assert.equal(ss.restocks, 0);
  assert.equal(short.writeFor("s1")!.soldOutAt, null, "a short gap just clears");
  const long = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 15000, lastInStock: false, soldOutAt: hoursAgo(7) })], { groups: [group([offer(15000)])] });
  const sl = await long.run();
  assert.equal(sl.restocks, 1);
  assert.equal(long.sent.length, 1);
  const item = long.sent[0]!.item;
  assert.equal(item.kind, "sealed_restock");
  assert.equal(item.store.name, "Shop X");
  assert.match(item.store.url, /shopx\.example/);
  assert.equal(item.rrpCents, 12000);
  assert.deepEqual(item.soldOutAt, hoursAgo(7));
  const w = long.writeFor("s1")!;
  assert.equal(w.soldOutAt, null);
  assert.equal(w.lastEmailedCents, 15000);
  assert.deepEqual(w.lastNotifiedAt, NOW);
  assert.equal(w.lastAtRrp, false);
  const built = buildSealedWatchEmail(item);
  assert.match(built.subject, /^Origins Booster Box is back in stock: US\$150\.00 at Shop X$/);
  assert.match(built.html, /RRP US\$120\.00 — US\$30\.00 over/);
  assert.match(built.html, /Checked /);
  assert.match(built.text, /Stop watching this product: https:/);
  const snooze = verifyAlertAction(new URL(item.actions!.snooze).searchParams.get("t"), NOW);
  assert.ok(snooze.ok && snooze.kind === "sealed" && snooze.alertId === "s1" && snooze.action === "snooze");
});

test("at RRP: fires the first time and again only after a run saw it over RRP", async () => {
  const at = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 16000 })], { groups: [group([offer(12000)])] });
  const s1 = await at.run();
  assert.equal(s1.rrp, 1);
  assert.equal(at.sent[0]!.item.kind, "sealed_rrp");
  assert.match(sealedWatchCopy(at.sent[0]!.item).subject, /is at RRP: US\$120\.00 at Shop X \(RRP US\$120\.00\)/);
  assert.equal(at.writeFor("s1")!.lastAtRrp, true);
  // Still at RRP two days on: already told (and the price is not a material drop).
  const still = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 12000, lastAtRrp: true, lastEmailedCents: 12000, lastNotifiedAt: daysAgo(2) })], { groups: [group([offer(12000)])] });
  const s2 = await still.run();
  assert.equal(s2.rrp, 0);
  assert.equal(still.sent.length, 0);
  // Over RRP: the flag resets. Back at RRP: news.
  const over = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 12000, lastAtRrp: true, lastEmailedCents: 12000, lastNotifiedAt: daysAgo(2) })], { groups: [group([offer(17000)])] });
  await over.run();
  assert.equal(over.writeFor("s1")!.lastAtRrp, false);
  const back = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 17000, lastAtRrp: false, lastEmailedCents: 12000, lastNotifiedAt: daysAgo(2) })], { groups: [group([offer(12000)])] });
  const s3 = await back.run();
  assert.equal(s3.rrp, 1);
});

test("a PRE-ORDER set never emails 'at RRP' (its RRP is unknown), a released set still does", async () => {
  // RAD (Radiance) is unreleased here: a store's ask for a box it is still waiting
  // for is never "in stock at RRP", whatever its list price.
  const pre = sealedHarness([sealedRow("s1", plus, { groupKey: "RAD|Booster Box" })], {
    groups: [group([offer(12000)], { groupKey: "RAD|Booster Box", name: "Radiance Booster Box", setCode: "RAD" })],
    now: new Date("2026-10-10T09:00:00Z"), // before Radiance's 23 Oct release
  });
  // As Radiance was flagged before release (helpers/upcoming-set.ts).
  const s = await withRadianceUpcoming(() => pre.run());
  assert.equal(s.rrp, 0, "no at-RRP trigger for a pre-order group");
  assert.ok(!pre.sent.some((m) => m.item.kind === "sealed_rrp"));
  assert.ok(!pre.sent.some((m) => m.item.rrpCents != null), "no RRP line on any email for a pre-order group");
  // A released set still fires.
  const rel = sealedHarness([sealedRow("s1", plus)], { groups: [group([offer(12000)])] });
  assert.equal((await rel.run()).rrp, 1);
});

test("a target beats every other trigger; a drop needs no target and a material fall; the 24h cooldown holds the baseline", async () => {
  const t = sealedHarness([sealedRow("s1", premium, { targetCents: 14400, lastPriceCents: 16000, soldOutAt: daysAgo(2) })], { groups: [group([offer(14000)])] });
  const s1 = await t.run();
  assert.equal(s1.targets, 1);
  assert.equal(s1.restocks, 0, "one trigger per watch: the target wins");
  assert.equal(t.sent[0]!.item.kind, "sealed_target");
  assert.match(sealedWatchCopy(t.sent[0]!.item).subject, /hit your US\$144\.00 target: US\$140\.00 at Shop X/);

  // Every price below is OVER RRP (US$120 + 2%), so only the drop rule can speak.
  const withTarget = sealedHarness([sealedRow("s1", premium, { targetCents: 10000, lastPriceCents: 20000 })], { groups: [group([offer(17000)])] });
  const s2 = await withTarget.run();
  assert.equal(s2.drops, 0, "a target set: the drop rule is off");
  assert.equal(s2.rrp, 0, "over RRP");
  const drop = sealedHarness([sealedRow("s1", premium, { lastPriceCents: 20000 })], { groups: [group([offer(17000)])] });
  const s3 = await drop.run();
  assert.equal(s3.drops, 1);
  assert.equal(drop.sent[0]!.item.kind, "sealed_drop");
  assert.match(sealedWatchCopy(drop.sent[0]!.item).subject, /: US\$170\.00 at Shop X, 15% off$/);
  const small = sealedHarness([sealedRow("s1", premium, { lastPriceCents: 20000 })], { groups: [group([offer(19500)])] });
  assert.equal((await small.run()).drops, 0, "2.5% is not material");
  assert.equal(small.writeFor("s1")!.lastPriceCents, 19500, "the last price still advances");

  // Emailed 12h ago about this watch: the new drop is held, baseline kept.
  const cool = sealedHarness([sealedRow("s1", premium, { lastPriceCents: 20000, lastEmailedCents: 20000, lastNotifiedAt: hoursAgo(12) })], { groups: [group([offer(17000)])] });
  const s4 = await cool.run();
  assert.equal(s4.drops, 1);
  assert.equal(s4.cooldown, 1);
  assert.equal(cool.sent.length, 0);
  assert.equal(cool.writeFor("s1")?.lastPriceCents, undefined, "held: re-detects next run");
  const later = sealedHarness([sealedRow("s1", premium, { lastPriceCents: 20000, lastEmailedCents: 20000, lastNotifiedAt: hoursAgo(25) })], { groups: [group([offer(17000)])] });
  assert.equal((await later.run()).emails, 1);
});

test("unknown state decides nothing; a missing product is skipped; pre-order groups are read only for a key the groups lack", async () => {
  const stale = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 16000, lastInStock: true })], { groups: [group([offer(15000, { lastSeen: STALE })])] });
  const s1 = await stale.run();
  assert.equal(s1.unknown, 1);
  assert.equal(stale.writes.length, 0);
  const missing = sealedHarness([sealedRow("s1", plus, { groupKey: "RAD|Booster Box" })], { groups: [group([offer(15000)])] });
  const s2 = await missing.run();
  assert.equal(s2.missing, 1);
  assert.deepEqual(missing.groupCalls, ["groups:US", "preorders:US"], "the pre-order groups are read once, only because a key was missing");
  const found = sealedHarness([sealedRow("s1", plus, { groupKey: "RAD|Booster Box", lastPriceCents: 20000 })], {
    groups: [group([offer(15000)])],
    preorderGroups: [group([offer(17000)], { groupKey: "RAD|Booster Box", name: "Radiance Booster Box", setCode: "RAD" })],
  });
  const s3 = await found.run();
  assert.equal(s3.drops, 1);
  assert.equal(found.sent[0]!.item.name, "Radiance Booster Box");
  const plain = sealedHarness([sealedRow("s1", plus)], { groups: [group([offer(15000)])] });
  await plain.run();
  assert.deepEqual(plain.groupCalls, ["groups:US"], "no pre-order read when every key is present");
});

test("entitlement and the caps: a lapsed or free owner's oldest watch is evaluated and the rest skipped untouched; a billed-Plus owner is treated as Premium and evaluates all, as Premium does", async () => {
  // Plus is off sale; since 2026-10-23 a billed "plus" reads as Premium at its
  // Plus price (effectiveTier; DECISIONS.md, "Plus members get Premium"), so the
  // old SEALED_WATCH_LIMIT_PLUS cap no longer leaves a Plus member's newest
  // watches unevaluated. sealedWatchLimit("plus") itself is unchanged (above).
  const rows = [
    sealedRow("gone", lapsed, { userId: "u-lapsed", lastPriceCents: 16000, createdAt: new Date(NOW.getTime() - 200 * 3_600_000) }),
    sealedRow("gone2", lapsed, { userId: "u-lapsed", lastPriceCents: 16000, createdAt: new Date(NOW.getTime() - 199 * 3_600_000) }),
    sealedRow("never", free, { userId: "u-free", lastPriceCents: 16000, createdAt: new Date(NOW.getTime() - 200 * 3_600_000) }),
    sealedRow("never2", free, { userId: "u-free", lastPriceCents: 16000, createdAt: new Date(NOW.getTime() - 199 * 3_600_000) }),
    ...Array.from({ length: SEALED_WATCH_LIMIT_PLUS + 2 }, (_, i) =>
      sealedRow(`p${i}`, plus, { userId: "u-plus", lastPriceCents: 16000, createdAt: new Date(NOW.getTime() - (100 - i) * 3_600_000) }),
    ),
    ...Array.from({ length: SEALED_WATCH_LIMIT_PLUS + 2 }, (_, i) => sealedRow(`q${i}`, premium, { userId: "u-prem", lastPriceCents: 16000 })),
  ];
  const h = sealedHarness(rows, { groups: [group([offer(15000)])] });
  const s = await h.run();
  assert.equal(s.lapsed, 2, "each free account's second watch is kept but not evaluated");
  assert.equal(s.overLimit, 0, "no Plus cap while a billed-Plus account reads as Premium");
  assert.equal(s.drops, 2 + 2 * (SEALED_WATCH_LIMIT_PLUS + 2), "the free accounts' one watch each, and every Plus and Premium watch");
  assert.ok(h.writes.some((w) => w.id === "gone") && h.writes.some((w) => w.id === "never"), "the oldest free watch is checked");
  assert.ok(!h.writes.some((w) => w.id === "gone2" || w.id === "never2"), "the free accounts' second watches are untouched");
  assert.ok(h.writes.some((w) => w.id === "p10") && h.writes.some((w) => w.id === "p11"), "the billed-Plus account's newest watches are evaluated");
});

test("a watch with no account (2026-11-06) is a free owner's: its oldest row is evaluated and emailed with its stop link, a second row for the address is kept untouched, and the pause honours the address", async () => {
  const rows = [
    anonymousSealedRow("anon", "anon@example.com", { lastPriceCents: 16000, createdAt: new Date(NOW.getTime() - 200 * 3_600_000) }),
    anonymousSealedRow("anon2", "anon@example.com", { lastPriceCents: 16000, groupKey: "SFD|Booster Box", createdAt: new Date(NOW.getTime() - 199 * 3_600_000) }),
    anonymousSealedRow("quiet", "quiet@example.com", { lastPriceCents: 16000 }),
    sealedRow("acct", free, { userId: "u-free", email: "acct@example.com", lastPriceCents: 16000 }),
  ];
  const h = sealedHarness(rows, { groups: [group([offer(15000)]), group([offer(15000)], { groupKey: "SFD|Booster Box" })], mutes: ["quiet@example.com"] });
  const s = await h.run();
  assert.equal(s.lapsed, 1, "the address's second row is kept, not evaluated");
  assert.equal(s.drops, 3);
  assert.equal(s.paused, 1);
  assert.equal(s.emails, 2, "the anonymous watch and the free account's");
  assert.deepEqual(h.sent.map((x) => x.to).sort(), ["acct@example.com", "anon@example.com"]);
  const mail = h.sent.find((x) => x.to === "anon@example.com")!;
  assert.equal(mail.item.watchId, "anon");
  assert.ok(mail.item.actions?.stop, "the stop link is the watch's own signed token, so it needs no account");
  assert.ok(h.writes.some((w) => w.id === "anon" && w.data.lastNotifiedAt), "the anonymous row is written like any other");
  assert.ok(!h.writes.some((w) => w.id === "anon2"), "its second row is untouched");
});

test("snoozed and paused advance their baseline without an email; a failed groups read aborts the pass unwritten", async () => {
  const snoozed = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 16000, snoozedUntil: daysAgo(-5) })], { groups: [group([offer(14000)])] });
  const s1 = await snoozed.run();
  assert.equal(s1.snoozed, 1);
  assert.equal(snoozed.sent.length, 0);
  assert.equal(snoozed.writeFor("s1")!.lastPriceCents, 14000);
  const paused = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 16000 })], { groups: [group([offer(14000)])], mutes: ["s1@example.com"] });
  const s2 = await paused.run();
  assert.equal(s2.paused, 1);
  assert.equal(paused.writeFor("s1")!.lastPriceCents, 14000);
  const failing = sealedHarness([sealedRow("s1", plus, { lastPriceCents: 16000 })], { groups: [group([offer(14000)])], groupsFail: true });
  await assert.rejects(() => failing.run(), /db down/);
  assert.equal(failing.writes.length, 0);
});

test("the shared budget: a new address past ALERT_DAILY_BUDGET is deferred with its baseline held", async () => {
  const recent = Array.from({ length: ALERT_DAILY_BUDGET }, (_, i) => `r${i}@example.com`);
  const rows = [sealedRow("s1", plus, { lastPriceCents: 20000 }), sealedRow("s2", plus, { lastPriceCents: 20000, email: "r0@example.com" })];
  const h = sealedHarness(rows, { groups: [group([offer(17000)])], recent });
  const s = await h.run();
  assert.equal(s.drops, 2);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0]!.to, "r0@example.com");
  assert.equal(s.budgetDeferred, 1);
  assert.equal(h.writeFor("s1")?.lastPriceCents, undefined, "held");
  assert.equal(h.writeFor("s2")!.lastEmailedCents, 17000);
});
