import { test } from "node:test";
import assert from "node:assert/strict";
import { namesSeveralSets, partOfSealedProduct, wrongSealedEbayProduct } from "../src/lib/ebay";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sealedFloorCents } from "../src/lib/ebay";
import { oneDeckAsDisplay, planDeckDisplays, deckDisplaySlugRedirect, classifySealed, isSetCatchAll, isTrackableSealedTitle, middleShopPrice, shopReference } from "../src/lib/sealed-import";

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

// The same export again, all 245 eBay rows read by eye: each of these was on the page of the type named, most as its first price.
test("a part of a product, one opened live and another product are refused", () => {
  const refused: [string, string, string | null, string][] = [
    ["Riftbound League of Legends TCG Origins Champion Deck - Jinx - (No Booster Pack)", "Champion Deck (Jinx)", "OGN", "incomplete"], // US$19.99
    ["No Booster - Vi Champion Deck - Unleashed - UNL - Riftbound ", "Champion Deck (Vi)", "UNL", "incomplete"],
    ["Riftbound League of Legends TCG Jinx Champion Starter Deck - NO BOOSTER", "Starter Set", null, "incomplete"],
    ["League of Legends Riftbound Worlds Bundle 2025 - Limited Edition No Teemo!", "Bundle", null, "incomplete"], // US$500, without its promo card
    ["Riftbound (Master Yi: Wuju Bladesman) Proving Grounds Deck Only (SEALED) English", "Proving Grounds", "OGS", "incomplete"],
    ["Riftbound League Of Legends TCG - Proving Grounds - Garen Deck - Sealed", "Proving Grounds", "OGS", "one deck of the box"], // GBP 21.50
    ["Riftbound TCG  Annie Dark Child Sealed Deck Sealed Proving Grounds ENGLISH", "Proving Grounds", "OGS", "one deck of the box"],
    ["Riftbound Tcg 4 Oversized BATTLEFIELDS set Proving Grounds in busta", "Proving Grounds", "OGS", "oversized cards"],
    ["[LIVE] [Rip&Ship] RIFTBOUND TCG Booster Box VENDETTA - ENG ENGLISH", "Booster Box", "VEN", "opened"], // EUR 120
    ["ENG Riftbound Radiance Booster Box SELLADO EN VIVO - CSUB", "Booster Box", "RAD", "opened"],
    ["Riftbound Radiance Nexus Night Kit 48 Promo Pack Sealed Box ENG LoL TCG", "Nexus Night Pack", "RAD", "a kit of packs"], // EUR 429.90
    ["Riftbound x T1 2025 Worlds Champion Player Bundle Limited Edition", "Bundle", null, "the T1 collection"], // on the Worlds 2025 Bundle's page
  ];
  for (const [t, type, set, why] of refused) assert.equal(wrongSealedEbayProduct(t, type, set), why, `${type}: ${t}`);
  const kept: [string, string, string | null][] = [
    ["Riftbound x T1 2025 Worlds Champion Player Bundle Limited Edition", "T1 Player Bundle", null], // its own page
    ["Riftbound TCG Exclusive ENGLISH WCS25 2025 Worlds Bundle", "Bundle", null],
    ["Riftbound Origins Nexus Night Promo Pack x1 Sealed", "Nexus Night Pack", "OGN"],
    ["Riftbound League of Legends TCG Radiance Booster Display Box IN HAND", "Booster Box", "RAD"],
    ["Riftbound: League of Legends TCG - Unleashed Champion Deck - Vex, 56 cards", "Champion Deck (Vex)", "UNL"],
  ];
  for (const [t, type, set] of kept) assert.equal(wrongSealedEbayProduct(t, type, set), null, `${type}: ${t}`);
});

test("the whole Proving Grounds box names all four champions, or says box, set or four decks", () => {
  for (const t of [
    "Riftbound: League of Legends TCG - Origins Proving Grounds",
    "Riftbound: League of Legends - Proving Grounds - Trading Card Game, Deck-Building Battle, 4 Champion Boards & Starter Decks, Ages 14+, 2-4 Players",
    "Riftbound Proving Grounds Box Set - Annie, Garen, Lux & Master Yi",
    "Riftbound Proving Grounds: Annie, Garen, Lux, Master Yi",
    "Riftbound - Coffret Set 1 : Origins Proving Grounds",
  ]) assert.equal(partOfSealedProduct(t), null, t);
  for (const t of [
    "Riftbound Garen Deck Sealed Proving Grounds", // CA$54.99
    "Riftbound TCG Master Yi Wuju Bladesman Sealed Deck Sealed Proving Grounds", // US$29.99
    "Riftbound Proving Grounds Annie & Lux decks",
  ]) assert.equal(partOfSealedProduct(t), "one deck of the box", t);
  assert.equal(partOfSealedProduct("League of Legends Riftbound TCG: Origins Champion Deck Zed (Deck Only, No Pack)"), "incomplete"); // CA$13.95
});

test("a case made for the box is not the box, whatever language eBay wrote it in", () => {
  // 23 Dec 2026: Europe's first Proving Grounds price (EUR 35.99) was this empty case.
  const spanish = "Estuche de acrílico adecuado para League of Legends Riftbound Proving Grounds Box inglés";
  assert.equal(wrongSealedEbayProduct(spanish, "Proving Grounds", "OGS"), "a case for it");
  assert.ok(!isTrackableSealedTitle(spanish));
  // The same case as the German, French and Italian sites would word it (written for this test).
  for (const t of [
    "Acryl Case für Riftbound Origins Booster Display",
    "Schutzbox passend für League of Legends Riftbound Booster Display",
    "Étui adapté à Riftbound Origins Booster Box",
    "Custodia compatibile con League of Legends Riftbound Booster Box",
  ]) assert.equal(partOfSealedProduct(t), "a case for it", t);
  for (const t of [
    "Riftbound League of Legends Origins Booster Display Englisch",
    "Riftbound: League of Legends TCG - Spiritforged - Booster Display Case",
    "Riftbound - League of Legends TCG - Proving Grounds - Juego de mesa, edad 14+",
  ]) assert.equal(partOfSealedProduct(t), null, t);
});

test("a shop's title that names two sets is on neither set's page", () => {
  // The three of 5,359 rows that did, 23 Dec 2026.
  for (const t of [
    "Unleashed - Pre-Rift Kit - Spirit Forged", // US$50, the lowest Spiritforged kit; it holds Unleashed packs
    "Riftbound League of Legends TCG: Unleashed - Radiance Vault",
    "Origins + Radiance Riftbound booster box Bundle",
  ]) assert.ok(namesSeveralSets(t), t);
  for (const t of [
    "Riftbound Spirit Forged Spiritforged Booster Box",
    "Riftbound: League of Legends TCG - Origins Proving Grounds",
    "RIFTBOUND - Legacy - PROVING GROUNDS BOX SET [2ND EDITION] (PRE-ORDER 2027-02-19)",
  ]) assert.ok(!namesSeveralSets(t), t);
  const src = readFileSync(join(process.cwd(), "src/lib/sealed-import.ts"), "utf8");
  const cleanup = src.slice(src.indexOf("export async function cleanupStaleSealed"), src.indexOf("export interface SealedGroup"));
  assert.match(cleanup, /r\.retailer !== "tcgplayer" && r\.setCode && namesSeveralSets\(r\.title\)/);
});

test("a set's catch-all page is never searched on eBay, and the clean-up reads stored eBay rows by today's rules", () => {
  // Radiance's held a Vault at CA$64.95, Origins' a six-box case at EUR 1,250: whatever eBay answers there is some other product.
  assert.equal(isSetCatchAll({ setCode: "RAD", productType: "Sealed" }), true);
  assert.equal(isSetCatchAll({ setCode: null, productType: "Sealed" }), false, "one named product, such as the Secret Garden Box");
  assert.equal(isSetCatchAll({ setCode: "RAD", productType: "Booster Box" }), false);
  const src = readFileSync(join(process.cwd(), "src/lib/sealed-import.ts"), "utf8");
  assert.match(src, /\.filter\(\(g\) => !isSetCatchAll\(g\)\)/);
  const cleanup = src.slice(src.indexOf("export async function cleanupStaleSealed"), src.indexOf("export interface SealedGroup"));
  assert.match(cleanup, /r\.retailer\.startsWith\("ebay"\) && \(isSetCatchAll\(r\) \|\| wrongSealedEbayProduct\(r\.title, r\.productType, r\.setCode\)\)/);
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
  assert.equal(middleShopPrice(uk), 9999);
  assert.equal(middleShopPrice(shops(4499, 12540, [16199, false])), null, "two shops in stock are no middle");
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

test("one deck a shop titles 'Deck Display' never prices the display of four (24 Dec 2026)", () => {
  const row = (title: string, priceCents: number, retailer = "shop", productType = "Showdown Decks Display") => ({ title, priceCents, retailer, productType });
  const au = "Riftbound: League of Legends TCG – Showdown Deck Display – Radiance: Evelynn vs Seraphine";
  // Australia, 23 Dec: the single deck is A$55 in the middle; the same title is one deck at A$42 to 75 and four at A$310.
  for (const c of [4200, 4500, 6000, 7500]) assert.ok(oneDeckAsDisplay(row(au, c), 5500), String(c));
  assert.ok(!oneDeckAsDisplay(row(au, 31000), 5500));
  assert.ok(oneDeckAsDisplay(row("Riftbound: League of Legends TCG – Champion Deck Display – Set One: Origins – Lee Sin", 4000, "shop", "Champion Deck (Lee Sin) Display"), 3995));
  // A stated count, TCGplayer's own product, a product that is no deck display, and a market with too few shops are left alone.
  for (const t of ["Riftbound Radiance Showdown Deck Display 4CT", "Showdown Deck Display of 4", "Showdown Deck Display (x4)", "Champion Deck Display – Spiritforged ( set of 2 )"]) {
    assert.ok(!oneDeckAsDisplay(row(t, 4000), 5500), t);
  }
  for (const shop of ["tcgplayer", "cardmarket"]) assert.ok(!oneDeckAsDisplay(row(au, 4002, shop), 5500), shop);
  assert.ok(!oneDeckAsDisplay(row(au, 4000, "shop", "Showdown Decks"), 5500));
  assert.ok(!oneDeckAsDisplay(row(au, 4000), null));
  // A set number, an age or "1x" is no count of four.
  for (const t of ["Riftbound TCG: Set 3 - Unleashed - Champion Deck Display - Vi", "1x Riftbound Champion Deck Display Unleashed: Vi", "Champion Deck Display – Unleashed: Vi (Ages 14+)",
    "Riftbound Set 2 Deck Display Fiora", "Champion Deck Display – Unleashed: Vi (2 Player)"]) {
    assert.ok(oneDeckAsDisplay(row(t, 4000), 3650), t);
  }
});

test("a shop's one deck moves to the single deck's page, and a sold-out A$9,999 is no price (24 Dec 2026)", () => {
  const r = (id: string, retailer: string, groupKey: string, priceCents: number, inStock = true, title = "Riftbound – Champion Deck Display – Unleashed: Vi") =>
    ({ id, retailer, groupKey, productType: groupKey.split("|")[1], priceCents, inStock, country: "AU", title });
  const deck = "UNL|Champion Deck (Vi)";
  const display = `${deck} Display`;
  const plan = planDeckDisplays([
    r("a", "one", deck, 3500), r("b", "two", deck, 3650), r("c", "three", deck, 4500),
    r("d", "reef", display, 4000), r("e", "one", display, 4000), r("f", "ebay", display, 4900),
    r("g", "mayhem", display, 16800, false), r("h", "cardhub", display, 999900, false), r("i", "tcgplayer", display, 3250),
  ]);
  assert.deepEqual(plan.refile.map((x) => [x.id, x.groupKey, x.productType]), [["d", deck, "Champion Deck (Vi)"]]);
  assert.deepEqual(plan.drop, ["e", "f", "h"]);
  assert.deepEqual(plan.emptied, []);
  // A shop whose own deck row is sold out keeps the one in stock.
  const swap = planDeckDisplays([r("a", "one", deck, 3500), r("b", "two", deck, 3650), r("c", "three", deck, 4500), r("s", "reef", deck, 4500, false), r("d", "reef", display, 4000)]);
  assert.deepEqual([swap.drop, swap.refile.map((x) => x.id), swap.emptied], [["s"], ["d"], [`AU|${display}`]]);
  // Two shops only: the American middle price stands in, converted; with none there either, nothing is judged.
  const two = [r("a", "one", deck, 3500), r("b", "two", deck, 3650), r("d", "reef", display, 4000), r("g", "mayhem", display, 16800)];
  const us = [1999, 2099, 2199].map((c, n) => ({ ...r(`u${n}`, `us${n}`, deck, c), country: "US" }));
  assert.deepEqual(planDeckDisplays([...two, ...us]).refile.map((x) => x.id), ["d"]);
  assert.deepEqual(planDeckDisplays(two), { drop: [], refile: [], emptied: [] });
  // A page left with no row anywhere goes to its set.
  assert.equal(deckDisplaySlugRedirect("ven-champion-deck-display"), "/sets/vendetta");
  assert.equal(deckDisplaySlugRedirect("unl-bundle-case"), null);
  assert.match(readFileSync(join(process.cwd(), "src/app/sealed/[slug]/page.tsx"), "utf8"), /deckDisplaySlugRedirect\(params\.slug\)/);
  const src = readFileSync(join(process.cwd(), "src/lib/sealed-import.ts"), "utf8");
  const at = src.indexOf("await fileDeckDisplays();", src.indexOf("export async function importSealed"));
  assert.ok(at > 0 && at < src.indexOf("await refreshEbaySealedMarket("), "before the eBay pass");
  assert.match(src.slice(src.indexOf("export async function cleanupStaleSealed")), /^.*\n\s*const \{ dropped: displays \} = await fileDeckDisplays\(\);/);
});
