import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { isTrackableSealedTitle, misfiledSetLess } from "../src/lib/sealed-import";

// 2026-11-21: single cards and sellers' lots of singles were published as sealed product. Every title is verbatim
// from data/public/sealed-listings.json (20 Nov snapshot): Proving Grounds rares at EUR 8.95-13 were the cheapest
// rows on the Origins Proving Grounds page in the UK and EU, foil singles from two stores each made their own
// "sealed" page, and eBay playsets sat in the Vendetta Bundle group at US$24.99.
const SINGLES = [
  "Annie, Dark Child - Proving Grounds (Rare) [OGS-017]",
  "Lux, Lady of Luminosity - Proving Grounds (Rare) [OGS-021]",
  "Master Yi, Wuju Bladesman - Proving Grounds (Rare) [OGS-019]",
  "Ahri, Nine-Tailed Fox - Riftbound x KDA Couture Collection Foil",
  "Packed Amphitheater - Riftbound x KDA Couture Collection Foil",
  "Ambessa, The Wolf (T1 Worlds Champion Player Bundle) - Riftbound Promotional Cards Foil",
  "Galio, Indefatigable (T1 Worlds Champion Signature Edition Bundle) - Riftbound Promotional Cards Foil",
  "Aspirant's Climb (Oversized) - Riftbound Worlds Bundle 2025 Foil",
  "Ahri, Nine-Tailed Fox (001) Foil - Riftbound x KDA: Couture Collection",
  "Ambessa, The Wolf (V.1 - Showcase) - T1 2025 Worlds Champion Collection (Showcase) [T1X-S001]",
  'Riftbound TCG - "Vendetta" Common & Uncommon Playset Bundle',
  "League of Legends TCG 2025 Riftbound Small Bundle Vendetta Rares B**",
  // 22 Dec 2026, every shop row read by eye. Proving Grounds' own cards were its cheapest price in Canada (CA$10.65) and the UK (GBP 10.49).
  "Lux – Lady of Luminosity (Starter) (021) - Origins: Proving Grounds",
  "Lux - Lady of Luminosity (Starter) Proving Grounds Riftbound",
  "Master Yi - Wuju Bladesman (Starter) (19) Origins: Proving Grounds - Riftbound",
  // One signed, serial-numbered card at A$1,899 stood as the whole T1 Signature Edition (A$7,910.70).
  "1042/2025 Xin Zhao Oner Riftbound x T1 2025 Worlds Champion Signature Edition",
  "0249/2025 Galio Faker Riftbound x T1 2025 Worlds Champion Signature Edition",
  "Galio, Indefatigable (T1 Worlds Champion Signature Edition Bundle) (T1S 003)",
  "Miss Fortune, Buccaneer (T1 Worlds Champion Player Bundle) (T1A 004)",
  "Xin Zhao, Vigilant (T1 Worlds Champion Signature Edition Bundle) (Serial Numbered) (T1S 002)",
];

// Same day: one deck out of the Proving Grounds box, a deck without its pack, and a card album.
const NOT_THE_PRODUCT = [
  "Riftbound Garen Deck Sealed Proving Grounds",
  "Riftbound TCG Master Yi Wuju Bladesman Sealed Deck Sealed Proving Grounds",
  "League of Legends Riftbound TCG: Origins Champion Deck Zed (Deck Only, No Pack)",
  "Riftbound: Radiance Collector's Album",
];

test("a single card or a lot of singles is never captured as sealed product", () => {
  for (const t of SINGLES) assert.equal(isTrackableSealedTitle(t), false, t);
});

test("a part of a product or a card album is never captured as sealed product", () => {
  for (const t of NOT_THE_PRODUCT) assert.equal(isTrackableSealedTitle(t), false, t);
});

test("real sealed titles from the same snapshot are still captured", () => {
  for (const t of [
    "Vendetta - Showdown Decks: Zed vs Shen [Foil]",
    "Riftbound Vendetta Booster Box League of Legends TCG 24 Packs Display 14 Cards Each Foil Rares New Mechanics Champions Collectible Trading Card Game",
    "Riftbound: League of Legends TCG - Origins Proving Grounds",
    "Riftbound TCG: Vendetta - Vault Bundle",
    "[PREORDER] Riftbound - League of Legends TCG - Gift of the Rift Bundle - 2026-12-04",
    "Riftbound Gift of the Rift Bundle [2026-12]",
    "Riftbound x T1 2025 Worlds Champion Signature Edition",
    "Riftbound: League of Legends - Proving Grounds - Trading Card Game, Deck-Building Battle, 4 Champion Boards & Starter Decks, Ages 14+, 2-4 Players",
    "Riftbound: League of Legends TCG - 2nd Edition [Proving Grounds]",
    "Riftbound TCG 2025 Worlds Bundle",
    "Booster Box (24) | Legacy Riftbound",
  ]) {
    assert.equal(isTrackableSealedTitle(t), true, t);
  }
});

test("a Gift of the Rift row under any other group is misfiled; its own group and other products are not", () => {
  assert.equal(misfiledSetLess("Gift of the Rift Bundle", "VEN|Bundle"), true); // Cardmarket EU, EUR 167
  assert.equal(
    misfiledSetLess("Riftbound League of Legends TCG Gift of the Rift Bundle(PRE-ORDER DEC 2026)", "riftboundleagueoflegendstcggiftoftherift"),
    true,
  );
  assert.equal(misfiledSetLess("Riftbound Gift of the Rift Bundle", "giftoftheriftbundle"), false);
  assert.equal(misfiledSetLess("Riftbound Gift of the Rift Bundle Case", "riftboundgiftoftheriftbundlecase"), false);
  assert.equal(misfiledSetLess("Riftbound TCG: Vendetta - Vault Bundle", "VEN|Bundle"), false);
});

test("Cardmarket files a set-less product under its fixed group, not its expansion", () => {
  const src = readFileSync(join(process.cwd(), "src/lib/cardmarket.ts"), "utf8");
  assert.match(src, /const setLess = setLessGroupKey\(p\.name\);/);
  assert.match(src, /const groupKey = setLess \?\? /);
});
