import { test } from "node:test";
import assert from "node:assert/strict";
import { XMAS_PICKS, XMAS_MARKET_ORDER, buildXmasEmail, xmasAudience, xmasCounterKey, xmasMarketOf } from "../src/lib/xmas-last-week-email";

const row = (id: string, email: string, preferredCountry: string | null, isAdmin = false) => ({ id, email, displayName: "Sam Lee", isAdmin, preferredCountry });

test("audience: dedupes, skips opted out, already sent, admins and SG/EU, US first", () => {
  const a = xmasAudience(
    [row("1", "ca@x.com", "CA"), row("2", "us@x.com", "US"), row("3", "US@x.com", "US"), row("4", "out@x.com", "AU"), row("5", "sent@x.com", "UK"), row("6", "sg@x.com", "SG"), row("7", "admin@x.com", "US", true)],
    new Set([xmasCounterKey("5")]),
    new Set(["out@x.com"]),
  );
  assert.deepEqual(a.pending.map((u) => u.id), ["2", "1"]);
  assert.equal(a.optedOut, 1);
  assert.equal(a.alreadySent, 1);
  assert.equal(a.otherMarket, 1);
});

test("markets: SG and EU get nothing", () => {
  assert.equal(xmasMarketOf("SG"), null);
  assert.equal(xmasMarketOf("EU"), null);
  assert.equal(xmasMarketOf("UK"), "UK");
});

test("every market has five dated picks in its own currency", () => {
  const sym = { US: "US$", UK: "£", AU: "A$", CA: "C$" } as const;
  for (const m of XMAS_MARKET_ORDER) {
    assert.equal(XMAS_PICKS[m].length, 5);
    for (const p of XMAS_PICKS[m]) assert.ok(p.price.startsWith(sym[m]), `${m} ${p.price}`);
  }
});

test("email: carrier dates, no delivery promise, gift card only in the US, tagged links", () => {
  const us = buildXmasEmail("US", "Sam Lee");
  assert.match(us.text, /Ground Advantage Thu 17 Dec/);
  assert.match(us.text, /not a promise/);
  assert.match(us.text, /gift card/);
  assert.match(us.inner, /utm_campaign=xmas-last-week/);
  assert.match(us.text, /^Hi Sam,/);
  const au = buildXmasEmail("AU", "a@b.com");
  assert.match(au.text, /Australia Post/);
  assert.match(au.text, /pokemon-tcg-gift-guide-australia/);
  assert.doesNotMatch(au.text, /gift card/);
  assert.match(au.text, /^Hi there,/);
  assert.doesNotMatch(au.text + us.text, /guarantee|arrives by Christmas/i);
});
