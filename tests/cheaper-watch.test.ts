import { test } from "node:test";
import assert from "node:assert/strict";
import { cheaperFind, shouldEmailCheaper, type CheaperFind, type CheaperRow } from "../src/lib/cheaper-watch";
import { CHEAPER_SEND_CAP } from "../src/lib/price-alerts";
import { buildPriceDropEmail } from "../src/lib/email";
import { applyWrites, daysAgo, free, harness, hoursAgo, listing, NOW, owned, plus } from "./helpers/alert-harness";

// "Cheaper on eBay / TCGplayer" for a watched card (owner, 2026-12-28; lib/cheaper-watch.ts).

const r = (retailer: string, priceCents: number, over: Partial<CheaperRow> = {}): CheaperRow => ({
  ...listing("c", priceCents, { retailer, retailerName: retailer }),
  isFoil: false,
  ...over,
});
const ebay = (cents: number, over: Partial<CheaperRow> = {}) => r("ebay_us", cents, { url: "https://www.ebay.com/itm/1", shippingCents: 0, ...over });

test("eBay counts with its postage, against the cheapest copy in stock anywhere else", () => {
  const f = cheaperFind("US", [r("shopx", 3000), r("tcgplayer", 2800), ebay(1800, { shippingCents: 400 })], NOW)!;
  assert.equal(f.venue, "ebay");
  assert.deepEqual([f.totalCents, f.shopCents, f.saveCents, f.savePct], [2200, 2800, 600, 21]);
  assert.equal(cheaperFind("US", [r("shopx", 3000), ebay(1800, { shippingCents: 1100 })], NOW), null, "postage eats the saving");
});

test("nothing is claimed for played, stale, derived, sold out, other-market, other-finish or implausible copies", () => {
  const shop = r("shopx", 3000);
  for (const bad of [
    ebay(2000, { condition: "Moderately Played" }),
    ebay(2000, { lastSeen: hoursAgo(40) }),
    ebay(2000, { derived: true }),
    ebay(2000, { inStock: false }),
    ebay(2000, { retailer: "ebay_uk" }),
    ebay(2000, { isFoil: true }),
    ebay(1000), // 67% under: a wrong printing more often than a bargain
    ebay(2800), // 6%
  ]) {
    assert.equal(cheaperFind("US", [shop, bad], NOW), null, JSON.stringify(bad));
  }
  assert.equal(cheaperFind("US", [ebay(2000)], NOW), null, "no shop to compare with");
  // A foil-only card compares foil with foil.
  assert.ok(cheaperFind("US", [r("shopx", 3000, { isFoil: true }), ebay(2000, { isFoil: true })], NOW));
});

test("TCGplayer: only in the US, only when it is the cheapest, against the cheapest other shop", () => {
  const rows = [r("tcgplayer", 2000), r("shopx", 3000)];
  assert.equal(cheaperFind("US", rows, NOW)!.venue, "tcgplayer");
  assert.equal(cheaperFind("US", rows, NOW)!.shopName, "shopx");
  assert.equal(cheaperFind("AU", rows, NOW), null);
  assert.equal(cheaperFind("US", [r("tcgplayer", 3000), r("shopx", 2000)], NOW), null);
});

test("shouldEmailCheaper: clearly cheaper, postage known on eBay, once a month or 10% further down", () => {
  const find = cheaperFind("US", [r("shopx", 3000), ebay(2000)], NOW) as CheaperFind;
  const base = { find, cheaperNotifiedAt: null, cheaperNotifiedCents: null, now: NOW };
  assert.equal(shouldEmailCheaper(base), true);
  assert.equal(shouldEmailCheaper({ ...base, find: { ...find, postageCents: null } }), false);
  assert.equal(shouldEmailCheaper({ ...base, find: { ...find, savePct: 14 } }), false);
  assert.equal(shouldEmailCheaper({ ...base, find: { ...find, saveCents: 199 } }), false);
  assert.equal(shouldEmailCheaper({ ...base, cheaperNotifiedAt: daysAgo(5), cheaperNotifiedCents: 2100 }), false);
  assert.equal(shouldEmailCheaper({ ...base, cheaperNotifiedAt: daysAgo(5), cheaperNotifiedCents: 2300 }), true);
  assert.equal(shouldEmailCheaper({ ...base, cheaperNotifiedAt: daysAgo(30), cheaperNotifiedCents: 2000 }), true);
});

const watch = (id: string, over = {}) => owned(id, free, { lastPriceCents: 3000, dropAnchorCents: 3200, price: 3000, ...over });
const ebayFor = (id: string, cents = 2000) => ({ ...listing(`card-${id}`, cents, { retailer: "ebay_us", retailerName: "eBay", url: "https://www.ebay.com/itm/9", shippingCents: 0 }), isFoil: false });

test("the daily run emails the find once, moves no baseline, and says it again only when it falls further", async () => {
  let rows = [watch("a")];
  const h = harness(rows, { stores: [ebayFor("a")] });
  const s = await h.run();
  assert.equal(s.cheaper, 1);
  assert.equal(h.items()[0]!.kind, "cheaper");
  const w = h.writeFor("a")!;
  assert.deepEqual([w.cheaperNotifiedAt, w.cheaperNotifiedCents, w.lastNotifiedAt], [NOW, 2000, NOW]);
  assert.ok(!("lowestEmailedCents" in w) && !("lastPriceCents" in w) && !("dropAnchorCents" in w), "the watch's own price is untouched");
  rows = applyWrites(rows, h.writes);
  // Eight days on (past the weekly cap), every listing seen again by that day's import.
  const later = async (cents: number) => {
    const now = new Date(NOW.getTime() + 8 * 86400_000);
    const seen = { lastSeen: hoursAgo(2, now) };
    const l = harness(rows.map((x) => ({ ...x, _price: null })), { stores: [listing("card-a", 3000, seen), { ...ebayFor("a", cents), ...seen }], now });
    await l.run();
    return l.sent.length;
  };
  assert.equal(await later(1900), 0, "5% further down is not news");
  assert.equal(await later(1800), 1, "10% further down is");
});

test("a real drop wins over a find; the weekly cap, snooze, pause and the per-run cap all hold", async () => {
  const drop = harness([watch("a", { price: 2500 })], { stores: [ebayFor("a", 1700)] });
  await drop.run();
  assert.equal(drop.items()[0]!.kind, "drop");

  const capped = harness([watch("a", { lastNotifiedAt: daysAgo(2), lastPriceCents: 2990 })], { stores: [ebayFor("a")] });
  const s = await capped.run();
  assert.equal(capped.sent.length, 0);
  assert.equal(s.held, 0, "a waiting find never holds the price baseline");
  assert.equal(capped.writeFor("a")!.lastPriceCents, 3000);

  assert.equal((await harness([watch("a", { snoozedUntil: daysAgo(-5) })], { stores: [ebayFor("a")] }).run()).emails, 0);
  assert.equal((await harness([watch("a")], { stores: [ebayFor("a")], mutes: ["a@example.com"] }).run()).emails, 0);

  const ids = Array.from({ length: CHEAPER_SEND_CAP + 3 }, (_, i) => `w${i}`);
  assert.equal((await harness(ids.map((id) => watch(id)), { stores: ids.map((id) => ebayFor(id)) }).run()).emails, CHEAPER_SEND_CAP);
});

test("only the daily run looks, a failed send is not recorded, and a lapsed watermark stays lapsed", async () => {
  const paid = harness([owned("a", plus, { lastPriceCents: 3000, price: 3000 })], { stores: [ebayFor("a")] });
  await paid.run("paid");
  assert.equal(paid.sent.length, 0);

  const failed = harness([watch("a")], { stores: [ebayFor("a")], sendOk: false });
  await failed.run();
  assert.equal(failed.writeFor("a")?.cheaperNotifiedAt, undefined);
  assert.equal(failed.writeFor("a")?.lastNotifiedAt, undefined);

  const old = harness([watch("a", { lowestEmailedCents: 1500, lastNotifiedAt: daysAgo(40) })], { stores: [ebayFor("a")] });
  await old.run();
  assert.equal(old.writeFor("a")!.lowestEmailedCents, null);
});

test("the email names the saving and the shop it beats, and carries no eBay link (EPN)", async () => {
  const h = harness([watch("a")], { stores: [ebayFor("a")] });
  await h.run();
  const m = buildPriceDropEmail(h.items(), "tok");
  assert.match(m.subject, /^Card a: 33% cheaper on eBay$/);
  assert.match(m.html, /on eBay, with postage · cheapest shop US\$30\.00 at Shop X · save US\$10\.00 \(33%\) · Ad/);
  assert.doesNotMatch(m.html + m.text, /ebay\.com/);
  assert.doesNotMatch(m.html, /NaN|undefined/);
});
