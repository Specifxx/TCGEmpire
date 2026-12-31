import { test } from "node:test";
import assert from "node:assert/strict";
import { caseCount, caseMaths, orderSealed, pinContext, rankSets, sealedTier, tierName, type RankItem } from "../src/lib/sealed-rank";

// Real product names from the sites (Rift, Dex, MTG, OP, Cyberpunk, TCG Prices).
test("sealedTier: case, box, bundle, other from real names", () => {
  assert.equal(sealedTier("Booster Case"), 0);
  assert.equal(sealedTier("Origins Booster Box Case"), 0);
  assert.equal(sealedTier("Bundle Case"), 0);
  assert.equal(sealedTier("Edge of Eternities Play Booster Box"), 1);
  assert.equal(sealedTier("OP-13 Carrying on His Will Booster Box"), 1);
  assert.equal(sealedTier("Showdown Decks Display"), 1);
  assert.equal(sealedTier("Bundle"), 2);
  assert.equal(sealedTier("Mega Evolution Elite Trainer Box"), 2);
  assert.equal(sealedTier("Mega Evolution Elite Trainer Box", { boxAlso: ["elite trainer box", "etb"] }), 1, "Dex counts ETB as a box");
  assert.equal(sealedTier("Commander Deck Display"), 1, "a display is box tier");
  assert.equal(sealedTier("Booster Pack"), 3);
  assert.equal(sealedTier("Bulk Runes Case"), 3, "runes are not a booster case");
  assert.equal(sealedTier("Ultra Pro Carrying Case"), 3);
  assert.equal(tierName("Booster Case"), "case");
  assert.equal(tierName("Play Booster Box"), "box");
  assert.equal(tierName("Bundle"), "bundle");
  assert.equal(tierName("Collector Booster Pack"), "other");
});

const it = (set: string | null, type: string, pop: number, live = true): RankItem & { name: string } => ({ set, type, pop, live, name: `${set}|${type}` });

test("orderSealed: popular set first, then case, box, bundle; dead cases skipped", () => {
  const items = [
    it("OGN", "Booster Pack", 900),
    it("OGN", "Booster Box", 300),
    it("OGN", "Booster Case", 10),
    it("OGN", "Bundle", 50),
    it("SFD", "Booster Box", 2000),
    it("SFD", "Booster Case", 5, false),
    it("SFD", "Bundle", 40),
  ];
  const out = orderSealed(items, (x) => x, { limit: 10 }).map((x) => x.name);
  // SFD sums 2040 (live only) vs OGN 1260: SFD first; its case has no live row, so box then bundle.
  assert.deepEqual(out, ["SFD|Booster Box", "SFD|Bundle", "OGN|Booster Case", "OGN|Booster Box", "OGN|Bundle"]);
});

test("orderSealed: packs only fill up to min; firstSet and skip for page context; tiers filter", () => {
  const items = [it("A", "Booster Pack", 900), it("A", "Booster Box", 10), it("B", "Booster Case", 5)];
  assert.deepEqual(orderSealed(items, (x) => x, { limit: 5 }).map((x) => x.name), ["A|Booster Box", "B|Booster Case"]);
  assert.deepEqual(orderSealed(items, (x) => x, { limit: 5, min: 3 }).map((x) => x.name), ["A|Booster Box", "B|Booster Case", "A|Booster Pack"]);
  assert.deepEqual(orderSealed(items, (x) => x, { limit: 5, firstSet: "B" }).map((x) => x.name), ["B|Booster Case", "A|Booster Box"]);
  assert.deepEqual(orderSealed(items, (x) => x, { limit: 5, skip: (i) => i === 1 }).map((x) => x.name), ["B|Booster Case"]);
  assert.deepEqual(orderSealed(items, (x) => x, { limit: 5, tiers: [0] }).map((x) => x.name), ["B|Booster Case"]);
});

test("rankSets: boost lifts a new set; null sets stand alone", () => {
  const items = [it("OLD", "Booster Box", 100), it("NEW", "Booster Box", 60), it(null, "Booster Box", 80)];
  assert.deepEqual(rankSets(items), ["OLD", "\u00002", "NEW"]);
  assert.deepEqual(rankSets(items, (s) => (s === "NEW" ? 2 : 1))[0], "NEW");
});

test("caseCount: only a count printed in the title", () => {
  assert.equal(caseCount("Origins Booster Box Case"), null, "no number, no count");
  assert.equal(caseCount("Edge of Eternities Play Booster Box Case (6 Boxes)"), 6);
  assert.equal(caseCount("OP-13 Booster Box Case of 12"), 12);
  assert.equal(caseCount("Cyberpunk TCG 6 Booster Box Case"), null, "reads the same as \"TEKKEN 8 Booster Box Case\": the 6 may be the name's own number, so no count is claimed");
  assert.equal(caseCount("12-Box Case Phantom Nightmare"), 12);
  assert.equal(caseCount("Mega Evolution Elite Trainer Box Case of 10"), 10);
  assert.equal(caseCount("Booster Case - 1st Edition"), null);
});

test("caseMaths: per-box only with a count; saves only when the per-box price is lower", () => {
  assert.deepEqual(caseMaths({ priceCents: 14000 }, { priceCents: 78000, title: "Booster Box Case (6 Boxes)" }), { casePriceCents: 78000, count: 6, perBoxCents: 13000, saves: true });
  assert.deepEqual(caseMaths({ priceCents: 12000 }, { priceCents: 78000, title: "Booster Box Case (6 Boxes)" }), { casePriceCents: 78000, count: 6, perBoxCents: 13000, saves: false });
  assert.deepEqual(caseMaths({ priceCents: 12000 }, { priceCents: 78000, title: "Booster Case" }), { casePriceCents: 78000, count: null, perBoxCents: null, saves: false });
  assert.equal(caseMaths({ priceCents: 12000 }, { priceCents: null, title: "Booster Case" }), null);
});

test("pinContext: the page's set case then box first, the viewed product left out", () => {
  const items = [it("A", "Booster Box", 9), it("B", "Bundle", 8), it("B", "Booster Box", 7), it("B", "Booster Case", 6), it("A", "Bundle", 5)];
  const out = pinContext(items, (x) => x, { set: "B", self: (x) => x.name === "B|Bundle" }).map((x) => x.name);
  assert.deepEqual(out, ["B|Booster Case", "B|Booster Box", "A|Booster Box", "A|Bundle"]);
  assert.deepEqual(pinContext(items, (x) => x, { set: null }).length, 5);
});

import { boxFirst, setOfQuery } from "../src/lib/search-box-first";
const grp = (setCode: string, productType: string, live = true) => ({
  name: `${setCode} ${productType}`, productType, setCode, storeCount: 3,
  listings: live ? [{ retailer: "tcgplayer", priceCents: 10000, url: "https://www.tcgplayer.com/product/1", inStock: true }] : [],
});
test("search: a set or type query leads with the set's case and box (from 22 Dec)", () => {
  assert.equal(setOfQuery("spiritforged"), "SFD");
  assert.equal(setOfQuery("origins booster box"), "OGN");
  assert.equal(setOfQuery("jinx"), null);
  const m = [grp("SFD", "Booster Pack"), grp("SFD", "Booster Box"), grp("SFD", "Booster Case"), grp("OGN", "Booster Box")];
  const after = Date.parse("2026-12-23T00:00:00Z");
  const r = boxFirst(m, "spiritforged", after);
  assert.equal(r.lead, 2);
  assert.deepEqual(r.sealed.map((g) => g.productType).slice(0, 2), ["Booster Case", "Booster Box"]);
  assert.equal(boxFirst(m, "jinx", after).lead, 0, "a card query keeps today's order");
  assert.equal(boxFirst(m, "spiritforged", Date.parse("2026-12-19T00:00:00Z")).lead, 0, "not before the start");
  assert.equal(boxFirst([grp("SFD", "Booster Case", false), grp("SFD", "Booster Box")], "sfd", after).lead, 1, "a dead case is skipped");
});
