import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COUNTRIES, type Country } from "../src/lib/country";
import { isAtMsrp, msrpCents, overMsrpPct, usualUsListCents } from "../src/lib/msrp";

// List prices are the ones somebody published for THAT product in THAT market
// (lib/msrp.ts names each source, read 2026-12-23), or there is none. The table they
// replaced lent every product of a type one unsourced figure: "71% under MSRP" on a
// case, "171% over MSRP" on a bundle selling under its list price.

test("every booster box and Vault is held to its own set's list price, US and UK", () => {
  for (const set of ["OGN", "SFD", "UNL", "VEN", "RAD"]) {
    assert.equal(msrpCents("Booster Box", "US", set), 12000, `${set}: US$120, UVS Games`);
    assert.equal(msrpCents("Booster Box", "UK", set), 11976, `${set}: 24 packs at £4.99, Asmodee UK`);
  }
  for (const set of ["UNL", "VEN", "RAD"]) {
    assert.equal(msrpCents("Bundle", "US", set), 3499);
    assert.equal(msrpCents("Bundle", "UK", set), 3499);
  }
  // Origins and Spiritforged had no Vault; Proving Grounds went to US$40 with its reprint.
  assert.equal(msrpCents("Bundle", "US", "OGN"), null);
  assert.equal(msrpCents("Bundle", "US", "SFD"), null);
  assert.equal(msrpCents("Proving Grounds", "US", "OGS"), 3999);
  assert.equal(msrpCents("Proving Grounds", "UK", "OGS"), 3999);
});

test("a product of its own has its own list price, never its type's", () => {
  assert.equal(msrpCents("Bundle", "US", null, "giftoftheriftbundle"), 10900);
  assert.equal(msrpCents("Bundle", "UK", null, "giftoftheriftbundle"), 9999);
  assert.equal(msrpCents("Bundle", "US", null, "riftboundworldsbundle2025"), 9999);
  assert.equal(msrpCents("Box Set", "US", null, "riftboundleagueoflegendsarcaneboxset"), 6999);
  // The Gift of the Rift at US$94.99 is 13% UNDER its US$109, not "171% over".
  assert.equal(isAtMsrp(9499, "Bundle", "US", null, "giftoftheriftbundle"), true);
  assert.equal(Math.round(overMsrpPct(9499, "Bundle", "US", null, "giftoftheriftbundle")!), -13);
});

test("no published figure, no signal: no set, no market and no type borrows another's", () => {
  // Nobody publishes one for a case, for Australia, or for any market but the US and UK.
  for (const market of Object.keys(COUNTRIES) as Country[]) {
    assert.equal(msrpCents("Booster Case", market, "RAD", "RAD|Booster Case"), null, `a case in ${market}`);
    if (market === "US" || market === "UK") continue;
    for (const [type, set, key] of [["Booster Box", "OGN", "OGN|Booster Box"], ["Bundle", "RAD", "RAD|Bundle"], ["Proving Grounds", "OGS", "OGS|Proving Grounds"], ["Bundle", null, "giftoftheriftbundle"], ["T1 Player Bundle", null, null]] as const) {
      assert.equal(msrpCents(type, market, set, key), null, `${type} in ${market}`);
    }
  }
  // A box, bundle or set of cards we cannot place has none.
  for (const type of ["Booster Box", "Bundle", "Box Set", "Starter Set", "Booster Pack"]) {
    assert.equal(msrpCents(type, "US"), null, type);
    assert.equal(msrpCents(type, "US", null, "riftboundsomebundle"), null, type);
    assert.equal(msrpCents(type, "US", "ZZZ"), null, `a new set's ${type} waits for its own sheet`);
  }
  assert.equal(isAtMsrp(1, "Booster Case", "US", "RAD"), false);
  assert.equal(overMsrpPct(50000, "Booster Case", "US", "RAD"), null);
});

test("the usual US list price only holds eBay rows in check: it is never a page's", () => {
  assert.equal(usualUsListCents("Booster Box"), 12000);
  assert.equal(usualUsListCents("Booster Case"), 72000, "a case is six boxes, not twelve");
  assert.equal(usualUsListCents("Bundle", "giftoftheriftbundle"), 10900, "a product's own list price first");
  assert.equal(usualUsListCents("T1 Signature Edition"), 36000);
  assert.equal(usualUsListCents("Sleeved Booster"), null);
  const users = ["sealed-watch", "sealed-answer", "watch-emails", "top-deals", "release-alerts", "sale-deals-data"].filter((f) => /usualUsListCents/.test(readFileSync(`src/lib/${f}.ts`, "utf8")));
  assert.deepEqual(users, [], "only the import's eBay floor reads it");
});
