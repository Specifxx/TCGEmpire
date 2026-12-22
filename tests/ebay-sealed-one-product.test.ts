import { test } from "node:test";
import assert from "node:assert/strict";
import { wrongSealedEbayProduct } from "../src/lib/ebay";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sealedFloorCents } from "../src/lib/ebay";
import { classifySealed, shopReference } from "../src/lib/sealed-import";

// Real eBay titles from the 21 Nov 2026 sealed export, each filed under the group the search asked for while being
// another product (DECISIONS.md, 2026-11-22). Kept: real eBay and store titles of the same types from that export.
test("an eBay listing of another product is refused for the group searched", () => {
  const refused: [string, string][] = [
    ["Riftbound League of Legends TCG Set 1 Origins Jinx Champion Deck", "Champion Deck (Lee Sin)"],
    ["Riftbound League of Legends TCG Set 1 Origins Jinx Champion Deck", "Champion Deck (Leesin)"],
    ["BRICK ONLY Riftbound: League of Legends TCG Origins: Champion Deck (Viktor)", "Champion Deck (Viktor)"],
    ["BRICK ONLY Riftbound: League of Legends TCG Origins: Champion Deck (Viktor)", "Champion Deck"],
    ["Riftbound: Radiance - Nexus Night Kit - 47 Sealed  Packs 1 Open pack", "Nexus Night Pack"],
    ["Riftbound League of legends Unleashed Nexus Night Packs bundle of 10", "Nexus Night Pack"],
    ["Riftbound League of legends Unleashed Nexus Night Packs bundle of 10", "Bundle"],
    ["Riftbound TCG 5x Origins Nexus Night Promo Packs SEALED League of Legends Promo", "Nexus Night Pack"],
    ["Set of 2 Riftbound League of Legends Spiritforged Starter Decks SEALED & IN HAND", "Starter Set"],
    ["Riftbound Starter Set 1000 cartas ES colección paquete Origins Spirit 1 Booster etc.", "Starter Set"],
    ["RIFTBOUND LEAGUE OF LEGENDS OGN-ORIGINS ARCANE BOX SET JINX - REBEL PCG 9.5", "Box Set"],
    // 22 Nov export: one champion's deck on a set's generic Champion Deck page, a booster box on OGN|Box Set.
    ["Riftbound League of Legends TCG Set 1 Origins Jinx Champion Deck", "Champion Deck"],
    ["Lee Sin Champion Deck Origins Riftbound League Of Legends", "Champion Deck"],
    ["Riftbound TCG: Unleashed Champion Deck (Vi) SEALED DECK", "Champion Deck"],
    ["Riftbound League of Legends TCG - Legacy Champion Deck - Ashe (Presell) English", "Champion Deck"],
    ["Riftbound - League of Legends TCG - Vendetta - Champion Deck Display: Zed vs.", "Champion Deck"],
    ["Riftbound League of Legends Set One Origins Booster Box ENG Wave 1", "Box Set"],
    ["Riftbound Origins League of Legends Trading Card Game Set 1 Booster Display Box", "Box Set"],
  ];
  for (const [t, type] of refused) assert.notEqual(wrongSealedEbayProduct(t, type), null, `${type}: ${t}`);
  const kept: [string, string][] = [
    ["Riftbound League of Legends TCG Set 1 Origins Jinx Champion Deck", "Champion Deck (Jinx)"],
    ["Riftbound: League of Legends TCG - Set 01 - Origins - Champion Deck - Lee Sin", "Champion Deck (Lee Sin)"],
    ["Riftbound: League of Legends TCG - Set 01 - Origins - Champion Deck - Lee Sin", "Champion Deck (Set 1)"],
    ["Riftbound Origin Jinx champion deck", "Champion Deck (Jinx)"],
    ["Riftbound League of Legends Arcane Box Set Six Foil Champion Legend Cards Card Game", "Box Set"],
    ["Riftbound: League of Legends Arcane Box Set", "Box Set"],
    ["Riftbound Spiritforged Booster Pack (14 cards)", "Booster Pack"],
    ["Riftbound Unleashed Bundle - 10 Booster Packs", "Bundle"],
    ["Riftbound Origins Booster Box 36 Packs Factory Sealed", "Booster Box"],
    ["Riftbound Origins Nexus Night Promo Pack x1 Sealed", "Nexus Night Pack"],
    ["Riftbound Origins Champion Deck", "Champion Deck"],
    ["League of Legends Riftbound TCG: Origins - Champion Decks", "Champion Deck"],
    ["Riftbound Spiritforged Champion Deck Sealed Display Set - Fiona and Rumble", "Champion Deck Display"],
    ["Riftbound: League of Legends TCG Arcane Box Set Sealed English New", "Box Set"],
    ["Arcane Box Set - Origins: Promos", "Box Set"],
  ];
  for (const [t, type] of kept) assert.equal(wrongSealedEbayProduct(t, type), null, `${type}: ${t}`);
});

// The 22 Dec 2026 export: real eBay rows of a product of one set that are several sets' products, or a lot of opened cards.
test("a listing that names two sets is not one set's product", () => {
  const refused: [string, string, string][] = [
    [" Riftbound: League of Legends 2 Booster Boxes Vendetta & Origins 741 total cards", "Booster Box", "VEN"],
    ["RIFTBOUND League of Legends Pre-Rift Kits Spiritforged Unleashed Vendetta SEALED", "Pre-Rift Kit", "SFD"],
    ["Riftbound Origins, Spiritforged, Unleashed, Vendetta, Radiance Nexus Night Pack", "Nexus Night Pack", "SFD"],
  ];
  for (const [t, type, set] of refused) assert.notEqual(wrongSealedEbayProduct(t, type, set), null, `${set} ${type}: ${t}`);
  const kept: [string, string, string | null][] = [
    ["Riftbound League of Legends TCG Radiance Booster Display Box IN HAND", "Booster Box", "RAD"],
    ["Riftbound: League of Legends TCG - Unleashed Champion Deck - Vex, 56 cards", "Champion Deck (Vex)", "UNL"],
    ["Riftbound Spirit Forged Spiritforged Booster Box", "Booster Box", "SFD"],
    // A product of no single set may name several.
    ["Riftbound Origins, Spiritforged, Unleashed, Vendetta, Radiance Nexus Night Pack", "Nexus Night Pack", null],
  ];
  for (const [t, type, set] of kept) assert.equal(wrongSealedEbayProduct(t, type, set), null, `${set} ${type}: ${t}`);
});

const shops = (...cents: (number | [number, false])[]) =>
  cents.map((c, i) => ({ retailer: `shop${i}`, priceCents: Array.isArray(c) ? c[0] : c, inStock: !Array.isArray(c) }));

test("an eBay price is held against the middle shop once three have the product in stock", () => {
  // UK, 22 Dec 2026: a "Radiance Booster Box" at GBP 42.30 against eleven shops from GBP 75 to 120 (three more sold out).
  const uk = shops(7500, 7999, 8000, 9495, 9500, 9999, 10500, 10900, 11499, 11976, 12000, [11875, false], [11976, false], [11995, false]);
  assert.equal(shopReference(uk), 9999);
  assert.ok(4230 >= sealedFloorCents("Booster Box", 7500), "the cheapest shop alone let it through");
  assert.ok(4230 < sealedFloorCents("Booster Box", shopReference(uk)));
  // CA: a deck display at one deck's price (C$50), because one shop of three lists one at C$44.99.
  assert.ok(5000 < sealedFloorCents("Showdown Decks Display", shopReference(shops(4499, 12540, 15999, [16199, false]))));
  // SG: a Spiritforged box at S$150.88, every shop sold out. Under three shops in stock there is no middle, so the cheapest row stands.
  assert.equal(shopReference(shops([16000, false], [35000, false], [36000, false])), 16000);
  assert.ok(15088 >= sealedFloorCents("Booster Box", 16000));
  assert.equal(shopReference(shops(100, 200, 300, 400)), 250);
  // One shop's two listings are one shop.
  assert.equal(shopReference([...shops(5000, 9000), { retailer: "shop1", priceCents: 9500, inStock: true }]), 5000);
});

test("a box, case or pack whose set no shop names is never searched on eBay", () => {
  const src = readFileSync(join(process.cwd(), "src/lib/sealed-import.ts"), "utf8");
  assert.match(src, /\.filter\(\(g\) => g\.setCode \|\| !SELF_TYPED\.has\(g\.productType\)\);/);
});

test("classifySealed still names the champion from the shared list", () => {
  assert.equal(classifySealed("Riftbound Origin Jinx champion deck"), "Champion Deck (Jinx)");
  assert.equal(classifySealed("Riftbound Legacy Champion Deck Ashe English (PRESALE)"), "Champion Deck (Ashe)");
});
