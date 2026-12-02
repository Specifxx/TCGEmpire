import { test } from "node:test";
import assert from "node:assert/strict";
import { OFFER_WELCOME, TCGPLAYER_XMAS_ORDER_BY, tcgOfferCopy, tcgOrderByNote } from "../src/lib/offer-calendar";

// Owner, 2026-12-02: warmer copy after Black Friday, and TCGplayer's 11 December order-by date (its partner contact).
test("TCGplayer's order-by date shows until the end of 11 December in New York, then the copy says it has passed", () => {
  const before = Date.parse("2026-12-11T20:00:00Z");
  const after = Date.parse("2026-12-12T06:00:00Z");
  assert.equal(TCGPLAYER_XMAS_ORDER_BY, Date.parse("2026-12-12T05:00:00Z"));
  assert.match(tcgOrderByNote("christmas", before) ?? "", /11 Dec/);
  assert.equal(tcgOrderByNote("christmas", after), null);
  assert.equal(tcgOrderByNote("everyday", before), null);
  assert.match(tcgOfferCopy("christmas", before).line, /by Thursday 11 December/);
  assert.match(tcgOfferCopy("lastOrders", after).line, /has passed/);
  // Another year never repeats this year's date.
  assert.equal(tcgOrderByNote("christmas", Date.parse("2027-12-05T12:00:00Z")), null);
  assert.doesNotMatch(tcgOfferCopy("christmas", Date.parse("2027-12-05T12:00:00Z")).line, /11 December/);
});

test("the welcome lines promise nothing", () => {
  const all = Object.values(OFFER_WELCOME).join(" ");
  assert.doesNotMatch(all, /\d+\s*%|store credit|promo code|coupon|ends (soon|in)|hurry|only \d/i);
});
