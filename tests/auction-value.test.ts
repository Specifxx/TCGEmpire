import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { attachAuctionValues, type ValueRef } from "../src/lib/auction-value";
import type { AuctionRow } from "../src/lib/ebay-auctions";
import { usdCentsToCountry } from "../src/lib/fx";

const card = (over: Partial<ValueRef["card"]>): ValueRef["card"] => ({
  id: "c1", slug: "vayne-hunter-sfd-223s-221", name: "Vayne, Hunter", setCode: "SFD", collectorNumber: "223*/221", isPromo: false, tags: null, ...over,
});
const row = (over: Partial<AuctionRow>): AuctionRow => ({
  itemId: "1", title: "Riftbound Vayne, Hunter Signature SFD 223*/221", url: "https://ebay.example/1", imageUrl: null, currentBidCents: 60_000,
  currency: "USD", bidCount: 3, endsAt: new Date(Date.now() + 3600_000).toISOString(), buyItNowCents: null, condition: null, grader: null, grade: null, ...over,
});
const refs: ValueRef[] = [{ card: card({}), marketUsdCents: 80_000 }];

test("a raw lot that names exactly one card gets the market comparison", () => {
  const [r] = attachAuctionValues([row({})], refs, "US");
  assert.equal(r.value?.marketCents, 80_000);
  assert.equal(r.value?.bidBelowPct, 25);
  assert.equal(r.value?.cardPath, "/card/vayne-hunter-sfd-223s-221");
  assert.equal(r.value?.binBelowPct, null);
});

test("the market price is converted into the market's currency, never the bid", () => {
  const [r] = attachAuctionValues([row({ currency: "AUD", currentBidCents: 100_000 })], refs, "AU");
  assert.equal(r.value?.marketCents, usdCentsToCountry(80_000, "AU"));
});

test("a graded slab gets no comparison: we hold no graded price", () => {
  const [a] = attachAuctionValues([row({ grader: "PSA", grade: 10 })], refs, "US");
  const [b] = attachAuctionValues([row({ title: "PSA 9 Riftbound Vayne, Hunter Signature SFD 223*/221" })], refs, "US");
  const [c] = attachAuctionValues([row({ condition: "Graded" })], refs, "US");
  assert.equal(a.value, undefined);
  assert.equal(b.value, undefined);
  assert.equal(c.value, undefined, "eBay's own label says it, the title does not");
});

test("a title that names a different card or number gets none", () => {
  const [r] = attachAuctionValues([row({ title: "Riftbound Vayne, Hunter SFD 100/221" })], refs, "US");
  assert.equal(r.value, undefined);
});

test("two candidate cards matching one title is no match", () => {
  const twin = { card: card({ id: "c2", slug: "twin" }), marketUsdCents: 70_000 };
  const [r] = attachAuctionValues([row({})], [...refs, twin], "US");
  assert.equal(r.value, undefined);
});

test("a bid far outside market is a wrong match, not a deal", () => {
  const [low] = attachAuctionValues([row({ currentBidCents: 10_000 })], refs, "US");
  const [high] = attachAuctionValues([row({ currentBidCents: 400_000 })], refs, "US");
  assert.equal(low.value, undefined);
  assert.equal(high.value, undefined);
});

test("a bid above market reads as negative under, and BIN is compared too", () => {
  const [r] = attachAuctionValues([row({ currentBidCents: 90_000, buyItNowCents: 72_000 })], refs, "US");
  assert.ok((r.value?.bidBelowPct ?? 0) < 0);
  assert.equal(r.value?.binBelowPct, 10);
});

test("the loader reads no eBay, stays out of the app tree's email and db rules, and the page fails open", () => {
  const lib = readFileSync(join(__dirname, "..", "src/lib/auction-value.ts"), "utf8").replace(/\/\/[^\n]*/g, "");
  assert.ok(!/searchEbay|getEbayItem|fetch\(/.test(lib));
  assert.ok(!/watch-emails|\/email"/.test(lib));
  const page = readFileSync(join(__dirname, "..", "src/app/auctions/page.tsx"), "utf8");
  assert.match(page, /getAuctionValueRefs\(\)[\s\S]*\.catch\(\(\) => liveRows\)/);
});
