// German and other European box names are foreign to an English product (2026-12-14: Riftbound "Chinesische Version").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isForeignLanguageAddress, isForeignLanguageTitle } from "../src/lib/scrape-http";

test("a German Chinese-version box is foreign", () => {
  assert.equal(isForeignLanguageTitle("Riftbound Origins Slim Booster Box Chinesische Version 24 Boosterpacks"), true);
});

test("German, French and Spanish box names are foreign", () => {
  assert.equal(isForeignLanguageTitle("Riftbound Spiritforged Booster Display Japanisch 24 Boosterpacks"), true);
  assert.equal(isForeignLanguageTitle("Pokemon Booster Box Deutsch Vorbestellung"), true);
  assert.equal(isForeignLanguageTitle("Riftbound Origins Booster Box Espagnol"), false);
});

test("an English box is not foreign", () => {
  assert.equal(isForeignLanguageTitle("Riftbound Origins Booster Box English 24 Boosterpacks"), false);
});

test("a language named only in the shop's web address counts, unless the title says English or the address is a copy (2026-12-22)", () => {
  // Spielewelt Amberg, EUR 18.90 each: Europe's lowest price on three English decks' pages, and all three are Chinese.
  for (const [title, handle] of [
    ["Riftbound Origins Champion Deck Jinx - SC", "riftbound-origins-deck-jinx-simplified-chinese-en"],
    ["Riftbound Origins Champion Deck Lee Sin - SC", "riftbound-origins-deck-lee-sin-simplified-chinese-en"],
    ["Riftbound Origins Champion Deck Viktor - SC", "riftbound-origins-deck-viktor-simplified-chinese-en"],
    ["Riftbound Origins Booster Display", "riftbound-origins-booster-display-fr"],
  ])
    assert.ok(isForeignLanguageAddress(title, handle), handle);
  for (const [title, handle] of [
    // The same shop's English products.
    ["Riftbound Unleashed Champion Deck - EN", "riftbound-league-of-legends-tcg-unleashed-champion-deck-en"],
    // A listing copied from the French or Chinese one and retitled.
    ["Riftbound - Radiance - Booster Box", "riftbound-unleashed-booster-box-french-copy"],
    ["Riftbound - League of Legends TCG: SpiritForged Booster Pack", "riftbound-league-of-legends-tcg-spiritforged-jumbo-booster-box-chinese-copy"],
    ["Riftbound Origins Booster Box (English)", "riftbound-origins-booster-box-chinese"],
    ["Riftbound Origins Champion Deck Jinx", "riftbound-origins-champion-deck-jinx"],
    ["Riftbound Origins Champion Deck Jinx", ""],
  ])
    assert.equal(isForeignLanguageAddress(title, handle), false, handle);
});

test("the store sweep asks the address as well as the title", () => {
  const src = readFileSync(new URL("../src/lib/sealed-import.ts", import.meta.url), "utf8");
  assert.match(src, /isForeignLanguageAddress\(title, p\.handle\)/);
});
