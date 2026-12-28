import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageKind, tierNeeded, AD_SITES, SCOPES, TIERS, adCorsHeaders, adSiteForOrigin, audience, faq, packagePrice, packagesOn, roundDown, rulePrice, endIn9, ALL9_DISCOUNT, scopesCovering, scopesFor, tierAtLeast, usd, validateDataRequest, validateEnquiry } from "../src/lib/sister-ads/packages";

test("the prices follow the 2026-12-18 rate rule (US cents for four weeks)", () => {
  const gold = Object.fromEntries(SCOPES.map((s) => [s.key, s.price.gold]));
  assert.deepEqual(gold, { dex: 14_900, mtg: 14_900, rift: 5_900, op: 5_900, small5: 8_900, all9: 29_900 });
  assert.equal(packagePrice("dex", "bronze"), 4_900);
  assert.equal(packagePrice("all9", "silver"), 19_900);
  assert.equal(packagePrice("dex", "platinum"), null);
  assert.equal(packagePrice("nowhere", "gold"), null);
  for (const s of SCOPES) assert.ok(s.price.bronze < s.price.silver && s.price.silver < s.price.gold, s.key);
  assert.equal(usd(119_900), "US$1,199");
});

test("every scope's price is what the rate rule gives its audience, so a refresh of AD_SITES re-derives the table", () => {
  assert.equal(endIn9(4_880), 4_900);
  assert.equal(endIn9(1_840), 1_900);
  assert.equal(endIn9(500), 1_900);
  for (const s of SCOPES) assert.deepEqual(s.price, rulePrice(audience(s).visits, s.key === "all9" ? ALL9_DISCOUNT : 0), s.key);
});

test("all nine costs less than buying each part, and covers every site exactly once", () => {
  const parts = SCOPES.filter((s) => s.key !== "all9");
  for (const t of TIERS) assert.ok(packagePrice("all9", t)! < parts.reduce((n, s) => n + s.price[t], 0), t);
  assert.deepEqual([...parts.flatMap((s) => s.sites)].sort(), AD_SITES.map((s) => s.key).sort());
});

test("a site draws its own scope's ads and the all-nine ads, never another site's", () => {
  assert.deepEqual(scopesCovering("dex"), ["dex", "all9"]);
  assert.deepEqual(scopesCovering("ygo"), ["small5", "all9"]);
  // SWUCompare and FabCompare (2026-12-18): the smaller-games group at its US$29/59/89, never a cheaper one-site price.
  for (const k of ["swu", "fab"] as const) {
    assert.deepEqual(scopesCovering(k), ["small5", "all9"], k);
    assert.deepEqual(scopesFor(k).map((s) => s.key), ["small5", "all9"], k);
  }
  assert.deepEqual(SCOPES.find((s) => s.key === "small5")!.price, { bronze: 2_900, silver: 5_900, gold: 8_900 });
  assert.deepEqual(scopesCovering("scent"), []);
  assert.deepEqual(scopesFor("lorcana").map((s) => s.key), ["small5", "all9"]);
  assert.deepEqual(scopesFor("rift").map((s) => s.key), ["rift", "all9"]);
});

test("tiers only widen: gold shows wherever silver does, bronze only in the featured box", () => {
  assert.equal(tierAtLeast("gold", "silver"), true);
  assert.equal(tierAtLeast("silver", "gold"), false);
  assert.equal(tierAtLeast(null, "bronze"), true);
  assert.equal(tierAtLeast("nonsense", "silver"), false);
});

test("audience figures are rounded down, never up", () => {
  assert.equal(roundDown(98_274), "98,000");
  assert.equal(roundDown(14_772), "14,000");
  assert.equal(roundDown(745), "740");
  assert.equal(roundDown(42), "42");
  const all = audience(SCOPES.find((s) => s.key === "all9")!);
  assert.equal(all.pageViews, AD_SITES.reduce((n, s) => n + s.pageViews, 0));
});

test("forms are accepted only from the nine card sites' exact https origins", () => {
  assert.equal(adSiteForOrigin("https://riftcompare.com")?.key, "rift");
  assert.equal(adSiteForOrigin("https://www.opcompare.app")?.key, "op");
  assert.equal(adSiteForOrigin("https://swucompare.com")?.key, "swu");
  assert.equal(adSiteForOrigin("https://www.fabcompare.app")?.key, "fab");
  assert.equal(adSiteForOrigin("https://fabcompare.app")?.key, "fab");
  for (const bad of [null, "http://riftcompare.com", "https://riftcompare.com.evil.example", "https://riftcompare.com:8443", "https://scentcompare.app", "null"]) {
    assert.equal(adSiteForOrigin(bad), null, String(bad));
    assert.equal(adCorsHeaders(bad)["Access-Control-Allow-Origin"], undefined);
  }
  assert.equal(adCorsHeaders("https://dexcompare.io")["Access-Control-Allow-Origin"], "https://dexcompare.io");
});

test("an enquiry is plain text with a real address, scope and tier", () => {
  const good = { company: "Card <b>Cave</b>", email: "Hi@Example.com", website: "cardcave.example", scope: "dex", tier: "gold", message: "Hello\n\nthere" };
  const v = validateEnquiry(good);
  assert.ok(v.ok);
  if (v.ok) {
    assert.equal(v.enquiry.company, "Card b Cave /b");
    assert.equal(v.enquiry.email, "hi@example.com");
    assert.equal(v.enquiry.website, "https://cardcave.example/");
    assert.equal(v.enquiry.message, "Hello there");
  }
  for (const bad of [{ company: "" }, { email: "nope" }, { scope: "moon" }, { tier: "platinum" }, { website: "javascript:alert(1)" }]) {
    assert.equal(validateEnquiry({ ...good, ...bad }).ok, false, JSON.stringify(bad));
  }
});

test("the off switch hides prices everywhere; on is the default since the owner's yes", () => {
  assert.equal(packagesOn({}), true);
  assert.equal(packagesOn({ ADVERTISE_PACKAGES: "off" }), false);
  assert.ok(faq("X", true).find((x) => x.q.includes("cost"))!.a.includes("table on this page"));
  assert.ok(!faq("X", false).find((x) => x.q.includes("cost"))!.a.includes("table on this page"));
});

test("the page never links another of our sites and always carries the Ad rule", () => {
  const kit = readFileSync("src/components/advertise/AdvertiseKit.tsx", "utf8");
  assert.ok(!/href=\{?[`"']https?:\/\/(?!schema\.org)/.test(kit), "no outbound link in the kit");
  assert.ok(kit.includes("Every ad carries an Ad label"));
  assert.ok(kit.includes("never changes the order of stores"));
});

test("Bronze shows on browse pages, Silver on the home page too, Gold on product pages too; never on account or advertise pages", () => {
  assert.equal(pageKind("/"), "home");
  assert.equal(pageKind("/au"), "home");
  assert.equal(pageKind("/sets/origins"), "browse");
  assert.equal(pageKind("/us/sets/base"), "browse");
  assert.equal(pageKind("/sealed"), "browse");
  assert.equal(pageKind("/card/jinx-loose-cannon"), "product");
  assert.equal(pageKind("/us/p/booster-box"), "product");
  assert.equal(pageKind("/sealed/origins-booster-box", true), "product");
  assert.equal(pageKind("/sealed/booster-boxes"), "browse");
  for (const p of ["/advertise", "/admin/sister-ads", "/login", "/premium", "/cart", "/us/cart", "/account/billing"]) assert.equal(pageKind(p), "none", p);
  assert.equal(tierNeeded("browse"), "bronze");
  assert.equal(tierNeeded("home"), "silver");
  assert.equal(tierNeeded("product"), "gold");
  assert.equal(tierNeeded("none"), null);
  const box = readFileSync("src/components/advertise/SponsorAds.tsx", "utf8");
  assert.ok(box.includes('rel="sponsored nofollow noopener noreferrer"') && box.includes(">Ad</span>"));
});

test("a request for our prices is a free sample or a price they name, with what it is for", () => {
  const good = { company: "Deck App", email: "Hi@Example.com", website: "deckapp.example", message: "Daily box prices for my app", plan: "free" };
  const free = validateDataRequest(good);
  assert.ok(free.ok);
  if (free.ok) assert.deepEqual(free.request, { company: "Deck App", email: "hi@example.com", website: "https://deckapp.example/", message: "Daily box prices for my app", offer: null });
  const paid = validateDataRequest({ ...good, plan: "offer", offerUsd: "19.99", offerPer: "month" });
  assert.ok(paid.ok && paid.request.offer?.cents === 1_999 && paid.request.offer.per === "month");
  const once = validateDataRequest({ ...good, plan: "offer", offerUsd: 50, offerPer: "once" });
  assert.ok(once.ok && once.request.offer?.per === "once");
  for (const bad of [{ company: "" }, { email: "nope" }, { message: "hi" }, { plan: "gold" }, { website: "javascript:alert(1)" }, { plan: "offer" }, { plan: "offer", offerUsd: "0" }, { plan: "offer", offerUsd: "lots" }]) {
    assert.equal(validateDataRequest({ ...good, ...bad }).ok, false, JSON.stringify(bad));
  }
});
