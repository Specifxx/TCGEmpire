// German and other European box names are foreign to an English product (2026-12-14: Riftbound "Chinesische Version").
import test from "node:test";
import assert from "node:assert/strict";
import { isForeignLanguageTitle } from "../src/lib/scrape-http";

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
