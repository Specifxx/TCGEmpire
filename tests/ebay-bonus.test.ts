import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bonusMarkIn,
  countsFrom,
  EBAY_BONUS_LIVE_FROM,
  EBAY_BONUS_RULES,
  EBAY_MAX_PURCHASES,
  ebayBonusLive,
  judgeSale,
  latestSales,
  purchasePoints,
  siteOfTag,
  stripBonusMark,
  type SaleRecord,
} from "../src/lib/ebay-bonus";
import { saleRecord } from "../src/lib/ebay-bonus-report";
import { ebayMarkHref } from "../src/lib/ebay-bonus-tag";
import { markHref } from "../src/lib/partner-ref";
import { entryPoints } from "../src/lib/giveaway";
import { epnTransactions, tagGroup } from "../src/lib/earnings/core";
import { isGiveawayTeamEmail, isAdminEmail, EBAY_REVIEW_EMAIL } from "../src/lib/admin-emails";

const MARK = "gwabcd2345";
const day = (d: string) => new Date(`${d}T12:00:00Z`);
const row = (o: Record<string, unknown> = {}) => ({ EventDate: "2026-12-24 10:11:12", UpdateDate: "2026-12-24 10:11:12", CustomId: `rc-us-ebay-${MARK}`, EpnTransactionId: "t1", Status: "Pending", Quantity: "1", Earnings: "1.20", ...o });

test("off for the public until eBay has approved it in writing", () => {
  // Going live is the owner's call after EPN's written yes (case 00460170): change this test in that same pull request.
  assert.equal(EBAY_BONUS_LIVE_FROM, null);
  assert.equal(ebayBonusLive(day("2030-01-01")), false);
});

test("the mark goes only on eBay links that carry our customid", () => {
  const ebay = "https://www.ebay.com.au/sch/i.html?_nkw=box&mkevt=1&customid=rc-au-ebay&toolid=10001";
  assert.equal(ebayMarkHref(ebay, MARK), `https://www.ebay.com.au/sch/i.html?_nkw=box&mkevt=1&customid=rc-au-ebay-${MARK}&toolid=10001`);
  assert.equal(ebayMarkHref(ebayMarkHref(ebay, MARK)!, MARK), null, "never twice");
  assert.equal(ebayMarkHref(ebayMarkHref(ebay, "gwzzzz9999")!, MARK), ebayMarkHref(ebay, MARK), "another account's mark is replaced");
  for (const other of ["https://www.amazon.com/dp/B0?tag=x&ascsubtag=rc-us", "https://partner.tcgplayer.com/c/1?sharedid=rc-us", "https://shop.example/?customid=x", "https://ebay.com.evil.example/?customid=x", "https://www.ebay.com/itm/1"])
    assert.equal(ebayMarkHref(other, MARK), null, other);
  assert.equal(ebayMarkHref(ebay, "nope"), null);
});

test("the mark survives beside a partner's marker, and reports group sales as before", () => {
  const both = ebayMarkHref(markHref("https://www.ebay.com/itm/1?customid=rc-us-ebay_deal", "ptabcdef")!, MARK)!;
  const tag = new URL(both).searchParams.get("customid")!;
  assert.equal(bonusMarkIn(tag), MARK);
  assert.equal(stripBonusMark(tag), "rc-us-ebay_deal-ptabcdef");
  assert.equal(stripBonusMark("rc-us-ebay_deal"), "rc-us-ebay_deal");
  assert.equal(tagGroup(tag).key, "rc");
  assert.equal(epnTransactions({ Records: [row()] })[0].tag, "rc-us-ebay", "the dashboard never lists sales by member");
});

test("a link's site comes from its tag", () => {
  assert.deepEqual(["rc-us-x", "dex-us-x", "mtg-au-x", "oc-us-x", "ygo-us-x", "ce-us-x", ""].map(siteOfTag), ["rift", "dex", "mtg", "op", "ygo", null, null]);
});

test("a report row is read only when it is certain", () => {
  const r = saleRecord(row())!;
  assert.deepEqual([r.id, r.day, r.status, r.quantity], ["t1", "2026-12-24", "pending", 1]);
  assert.equal(saleRecord(row({ CustomId: "rc-us-ebay" })), null);
  assert.equal(saleRecord(row({ Status: "" })), null);
  assert.equal(saleRecord(row({ EpnTransactionId: "" })), null);
  assert.equal(saleRecord(row({ Status: "Reversed", Quantity: "0" }))!.status, "reversed");
});

test("a purchase counts only once approved, kept, and past the return window", () => {
  const s = { day: "2026-12-24", status: "approved", quantity: 1 } as const;
  assert.equal(countsFrom(s.day), "2027-01-23");
  assert.equal(judgeSale(s, day("2027-01-22")), "pending");
  assert.equal(judgeSale(s, day("2027-01-23")), "confirmed");
  assert.equal(judgeSale({ ...s, status: "pending" }, day("2027-03-01")), "pending", "never before eBay approves it");
  assert.equal(judgeSale({ ...s, status: "reversed" }, day("2027-03-01")), "returned");
  assert.equal(judgeSale({ ...s, quantity: 0 }, day("2027-03-01")), "returned", "an approved record with nothing left is a return");
});

test("a sale changed by eBay is judged on its latest record", () => {
  const a: SaleRecord = { id: "t1", tag: MARK, day: "2026-12-24", updated: "2026-12-24 10:00:00", status: "approved", quantity: 1 };
  const b: SaleRecord = { ...a, updated: "2027-01-05 10:00:00", status: "reversed", quantity: 0 };
  for (const list of [[a, b], [b, a]]) assert.deepEqual(latestSales(list), [b]);
  const same = { ...b, updated: a.updated };
  for (const list of [[a, same], [same, a]]) assert.deepEqual(latestSales(list), [same]);
});

test("points: 50 each, this site's, this round's, capped, and gone on a return before the close", () => {
  const g = { site: "rift", opensAt: "2026-12-14T13:00:00Z", closesAt: "2027-02-14T12:59:59Z" };
  const ok = { site: "rift", confirmedAt: day("2027-01-23"), returnedAt: null };
  assert.equal(purchasePoints([ok, ok], g), 100);
  assert.equal(purchasePoints([{ ...ok, site: "dex" }, { ...ok, confirmedAt: null }, { ...ok, confirmedAt: day("2027-02-20") }], g), 0);
  assert.equal(purchasePoints([{ ...ok, returnedAt: day("2027-02-01") }], g), 0);
  assert.equal(purchasePoints([{ ...ok, returnedAt: day("2027-03-01") }], g), 50, "a finished draw never changes");
  assert.equal(purchasePoints(Array(40).fill(ok), g), EBAY_MAX_PURCHASES * 50);
  const p = { premium: false, watches: 0, bonusClaimed: false, checkins: 0 };
  assert.equal(entryPoints({ ...p, ebay: 50 }).points - entryPoints(p).points, 50);
});

test("the reviewer's account is no admin and is in no draw, and no password is in the source", () => {
  assert.equal(isGiveawayTeamEmail(EBAY_REVIEW_EMAIL), true);
  assert.equal(isAdminEmail(EBAY_REVIEW_EMAIL), false);
  const src = readFileSync("src/lib/ebay-bonus-review.ts", "utf8");
  assert.match(src, /REVIEW_HASH = "[0-9a-f]{32}:[0-9a-f]{64}"/);
  assert.match(readFileSync("src/app/giveaway/review/page.tsx", "utf8"), /index: false/);
});

test("the rules promise no money and no purchase needed, and the tables stay private", () => {
  const rules = EBAY_BONUS_RULES.join(" ");
  assert.match(rules, /No purchase is necessary/);
  assert.match(rules, /no money, cashback or discount/);
  for (const f of ["src/lib/public-data/models.ts", "src/lib/public-data/index.ts"]) {
    try {
      assert.doesNotMatch(readFileSync(f, "utf8"), /ebayBonus/i);
    } catch (e) {
      if ((e as { code?: string }).code !== "ENOENT") throw e;
    }
  }
});
