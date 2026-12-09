import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SPOTLIGHT_PRICE_CENTS, SPOTLIGHT_SITES, SPOTLIGHT_WEEKS, cleanStoreHost, spotlightStart, spotlightsFor, urlIsStore, validateSpotlight } from "../src/lib/sister-ads/spotlight";
import { SCOPES, scopesCovering } from "../src/lib/sister-ads/packages";

const WEEK = 7 * 86_400_000;

test("the price quoted to the first store (2026-12-09): US$49 for four weeks on Dex, MTG and OP together", () => {
  assert.equal(SPOTLIGHT_PRICE_CENTS, 4_900);
  assert.equal(SPOTLIGHT_WEEKS, 4);
  assert.deepEqual([...SPOTLIGHT_SITES], ["dex", "mtg", "op"]);
  // Never above our cheapest package, so it stays the small-store entry product.
  assert.ok(SPOTLIGHT_PRICE_CENTS <= Math.min(...SCOPES.map((s) => s.price.bronze)));
});

test("a spotlight never rides the old feed, so no deployed featured box or advertisers' box can draw one", () => {
  for (const site of ["dex", "mtg", "op", "rift", "ygo", "tcgprices"]) assert.ok(!scopesCovering(site).includes("spotlight" as never), site);
  const server = readFileSync(new URL("../src/lib/sister-ads/server.ts", import.meta.url), "utf8");
  // liveAds reads only scope-null single listings and package scopes.
  assert.match(server, /OR: \[\{ site: siteKey, scope: null \}, \{ scope: \{ in: scopesCovering\(siteKey\) \} \}\]/);
});

test("store hosts are bare, lower-case and public", () => {
  assert.equal(cleanStoreHost("https://www.Iconic-TCG.com/collections/x"), "iconic-tcg.com");
  assert.equal(cleanStoreHost("iconic-tcg.com"), "iconic-tcg.com");
  assert.equal(cleanStoreHost("localhost"), null);
  assert.equal(cleanStoreHost("10.0.0.1"), null);
  assert.equal(cleanStoreHost("https://a:b@x.com"), null);
  assert.equal(cleanStoreHost(""), null);
});

test("a row belongs to the store only by its own host or a subdomain, never a look-alike", () => {
  assert.ok(urlIsStore("https://iconic-tcg.com/products/151-booster-box", "iconic-tcg.com"));
  assert.ok(urlIsStore("https://www.iconic-tcg.com/products/x", "iconic-tcg.com"));
  assert.ok(urlIsStore("https://shop.iconic-tcg.com/x", "iconic-tcg.com"));
  assert.ok(!urlIsStore("https://noticonic-tcg.com/x", "iconic-tcg.com"));
  assert.ok(!urlIsStore("https://iconic-tcg.com.evil.io/x", "iconic-tcg.com"));
  assert.ok(!urlIsStore("javascript:alert(1)", "iconic-tcg.com"));
});

test("the admin form refuses what it can't draw", () => {
  assert.equal(validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic Trading Cards", region: "uk", email: "a@b.co" }).ok, true);
  assert.equal(validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic", region: "ALL", email: "a@b.co" }).ok, false);
  assert.equal(validateSpotlight({ storeHost: "", name: "Iconic", region: "UK", email: "a@b.co" }).ok, false);
  assert.equal(validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic", region: "UK", email: "nope" }).ok, false);
  const v = validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic <b>", line: "x".repeat(200), region: "UK", email: "A@B.CO" });
  assert.ok(v.ok && !v.s.name.includes("<") && v.s.line!.length === 90 && v.s.email === "a@b.co");
});

test("a paid month bought during the free month starts when the free month ends, never overlapping", () => {
  const now = Date.UTC(2026, 11, 9);
  assert.equal(spotlightStart(now, []), now);
  assert.equal(spotlightStart(now, [now + 2 * WEEK]), now + 2 * WEEK);
  assert.equal(spotlightStart(now, [now - WEEK]), now);
});

test("a product page shows the spotlight only in the store's market, inside its dates, where the store has it in stock", () => {
  const now = Date.UTC(2026, 11, 15);
  const feed = [{ id: "a", store: "iconic-tcg.com", name: "Iconic Trading Cards", line: "Fast UK dispatch", region: "UK", startsAt: new Date(now - WEEK).toISOString(), endsAt: new Date(now + WEEK).toISOString() }];
  const rows = [
    { url: "https://othershop.co.uk/p/1", inStock: true },
    { url: "https://iconic-tcg.com/products/1", inStock: true },
  ];
  const got = spotlightsFor(feed, "UK", rows, now);
  assert.equal(got.length, 1);
  assert.equal(got[0].url, "https://iconic-tcg.com/products/1");
  assert.deepEqual(spotlightsFor(feed, "US", rows, now), []);
  assert.deepEqual(spotlightsFor(feed, "UK", [{ url: "https://iconic-tcg.com/products/1", inStock: false }], now), []);
  assert.deepEqual(spotlightsFor(feed, "UK", rows, now + 2 * WEEK), []);
  assert.deepEqual(spotlightsFor("junk", "UK", rows, now), []);
  assert.deepEqual(spotlightsFor([null, { id: 1 }], "UK", rows, now), []);
});

// Fable review, 2026-12-09: the pay link must never leave a store with two card holds for one month.
test("the pay link: one Checkout per offer, no second hold, and an offer can be withdrawn", () => {
  const src = readFileSync("src/lib/sister-ads/server.ts", "utf8");
  const pay = src.slice(src.indexOf("export async function spotlightCheckout"), src.indexOf("export async function withdrawSpotlight"));
  // The claim is conditional on the row being as it was read, so two clicks at once cannot both keep a Checkout.
  assert.match(pay, /where: \{ id, status: ad\.status, stripeSessionId: ad\.stripeSessionId \}/);
  // A Checkout that is already paid (webhook still on its way) never gets a second one beside it.
  assert.match(pay, /open\.status === "complete"\) return null/);
  assert.match(pay, /capture_method: "manual"/);
  const paid = src.slice(src.indexOf("export async function adPaid"), src.indexOf("export async function adAbandoned"));
  assert.match(paid, /held\.paymentIntentId !== pi\) await stripe\(\)\.paymentIntents\.cancel\(pi\)/);
  const gone = src.slice(src.indexOf("export async function adAbandoned"), src.indexOf("function mail"));
  assert.match(gone, /tier: SPOTLIGHT, stripeSessionId: session\.id \}, data: \{ status: "offered"/);
  assert.match(src, /export async function withdrawSpotlight/);
});
