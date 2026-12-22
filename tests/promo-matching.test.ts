import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCardIndex, resolveCardId, type CardLite } from "../src/lib/price-import";

// 2026-12-22. One card name can be several promos: Garen's 023/024 is an ordinary promo sold at US$5 and two metal ones
// worth thousands; Teemo's 197 costs US$3 and his 197b US$1,260. The importer kept the first promo of a name, in whatever
// order the database returned them, so after the database moved that week 244 listings of ordinary promos stood on metal
// cards ("Garen (Metal) (Best Of)", from US$4.55) and 929 of 231,802 listings were on another card than their title names.
// Every title below is a real one, held on 22 December 2026.
const card = (id: string, name: string, setCode: string, collectorNumber: string, tags: string | null = null, more: Partial<CardLite> = {}): CardLite =>
  ({ id, name, setCode, collectorNumber, rarity: "Rare", variant: null, isPromo: true, externalId: id, tags, ...more });
const base = (id: string, name: string, setCode: string, collectorNumber: string, more: Partial<CardLite> = {}) =>
  card(id, name, setCode, collectorNumber, null, { isPromo: false, ...more });

const CARDS: CardLite[] = [
  base("garen-base", "Garen, Might of Demacia", "OGS", "023/024"),
  card("garen-best", "Garen, Might of Demacia", "OGS", "023/024", "metal,best of"),
  card("garen-wall", "Garen, Might of Demacia", "OGS", "023/024", "metal,prize wall"),
  card("garen-promo", "Garen, Might of Demacia - Starter", "OGS", "023/024"),
  base("kaisa-base", "Kai'Sa, Daughter of the Void", "OGN", "247/298"),
  card("kaisa-best", "Kai'Sa, Daughter of the Void", "OGN", "247/298", "metal,best of"),
  card("kaisa-promo", "Kai'Sa, Daughter of the Void", "OGN", "247/298"),
  card("kaisa-wall", "Kai'Sa, Daughter of the Void", "OGN", "247/298", "metal,prize wall"),
  card("kaisa-kda", "Kai'Sa, Daughter of the Void", "KDC", "003/005", "k/da couture", { rarity: "Showcase" }),
  base("mf-base", "Miss Fortune, Bounty Hunter", "OGN", "267/298"),
  card("mf-best", "Miss Fortune, Bounty Hunter", "OGN", "267/298", "metal,best of"),
  card("mf-wall", "Miss Fortune, Bounty Hunter", "OGN", "267/298", "metal,prize wall"),
  card("angel-champion", "Guardian Angel", "SFD", "051/221", "champion"),
  card("angel-promo", "Guardian Angel", "SFD", "051/221"),
  card("angel-top8", "Guardian Angel", "SFD", "051/221", "top 8"),
  card("plaza-big", "The Grand Plaza", "OGN", "293a/298", "oversized,worlds bundle 2025", { rarity: "Showcase" }),
  card("plaza", "The Grand Plaza", "OGN", "293a/298", null, { rarity: "Showcase" }),
  card("scout-b", "Teemo, Scout", "OGN", "197b/298", null, { rarity: "Showcase" }),
  card("scout", "Teemo, Scout", "OGN", "197/298"),
  card("swift-alt", "Teemo, Swift Scout", "OGN", "263/298", null, { rarity: "Showcase" }),
  card("swift-best", "Teemo, Swift Scout", "OGN", "263/298", "metal,best of"),
  card("swift-op", "Teemo, Swift Scout", "OGN", "263/298", "organized play"),
  card("swift-a", "Teemo, Swift Scout", "OGN", "263a/298", null, { rarity: "Showcase" }),
  card("order-ogn", "Order Rune", "OGN", "214b/298", null, { rarity: "Showcase" }),
  card("order-rad", "Order Rune", "RAD", "R06B", "nexus night"),
  card("order-ven", "Order Rune", "VEN", "R06B"),
  base("order-unl", "Order Rune", "UNL", "R06b", { rarity: "Showcase" }),
  card("akali-best", "Akali, Rogue Assassin", "VEN", "139/166", "metal,best of"),
  card("tcg-732654", "Akali, Rogue Assassin", "KDC", "004/005", "k/da couture", { rarity: "Showcase" }),
  card("tcg-732655", "Packed Amphitheater", "KDC", "005/005", "k/da couture", { rarity: "Showcase" }),
  card("tcg-678054", "Viktor, Leader", "OGN", "246b/298"),
  card("viktor-promo", "Viktor, Leader", "OGN", "246/298"),
  base("strategist-star", "Teemo, Strategist", "SFD", "230*/221", { rarity: "Showcase" }),
  base("other-star", "Ahri, Vastayan", "UNL", "230*/219", { rarity: "Showcase" }),
];

const lands = (title: string) => {
  const found = [CARDS, [...CARDS].reverse()].map((cards) => resolveCardId({ title, handle: "h", variants: [] } as never, buildCardIndex(cards)));
  assert.equal(found[0], found[1], `the order of the cards must not decide: ${title}`);
  return found[0];
};
const each = (cases: [string, string | null][]) => {
  for (const [title, id] of cases) assert.equal(lands(title), id, title);
};

test("an ordinary promo never lands on the metal card of its name and number", () => {
  each([
    ["Garen - Might of Demacia 023/024 (Riftbound Organized Play Promotional Cards)  - Foil", "garen-promo"],
    ["Kai'Sa - Daughter of the Void (247/298) - Riftbound Organized Play Promotional Cards Foil", "kaisa-promo"],
    ["Riftbound Organized Play Promotional Cards (247/298): Kai'Sa - Daughter of the Void - Foil", "kaisa-promo"],
  ]);
});

test("a metal card is the kind its title names, and a kindless one is the Best Of only when it says foil", () => {
  each([
    ["Kai'Sa - Daughter of the Void (Metal) (Prize Wall) (247/298) - Riftbound Organized Play Promotional Cards", "kaisa-wall"],
    ["Kai'Sa, Daughter of the Void (Metal) (Best Of) (247/298) [Riftbound Organized Play Promotional Cards]", "kaisa-best"],
    ["Kai'Sa - Daughter of the Void (Metal) (247/298) - Riftbound Organized Play Promotional Cards Foil", "kaisa-best"],
    ["Kai'Sa - Daughter of the Void (Metal) (247/298) [Riftbound Organized Play Promotional Cards]", null],
    // No "promo" in the title, and a word before the number that is no set.
    ["Miss Fortune Bounty Hunter Metal Best Of - 267/298", "mf-best"],
    ["Miss Fortune - Bounty Hunter (Metal) (Prize Wall) [OPP - 267/298]", "mf-wall"],
  ]);
});

test("a prize copy is the one its title names, and a title without the prize is the ordinary promo", () => {
  each([
    ["Guardian Angel (Top 8) (051/221) - Riftbound Organized Play Promotional Cards Foil", "angel-top8"],
    ["Guardian Angel (Champion) - 051/221 [Riftbound Organized Play Promotional Cards] [Foil]", "angel-champion"],
    ["Guardian Angel (051/221) [Riftbound Organized Play Promotional Cards]", "angel-promo"],
    ["The Grand Plaza (293a/298) [Riftbound Promotional Cards]", "plaza"],
    ["The Grand Plaza (Oversized) (293a/298) [Riftbound Promotional Cards]", "plaza-big"],
  ]);
});

test("the number in the title is the promo's own", () => {
  each([
    ["Teemo - Scout (GG EZ) (197b/298) [Riftbound Organized Play Promotional Cards]", "scout-b"],
    ["Teemo - Scout (197/298) [Riftbound Promotional Cards]", "scout"],
    // Neither number nor letter: US$3 or US$1,260, so neither.
    ["Teemo Scout Promo", null],
    ["Teemo - Swift Scout (263/298) - OPP - Promo - Foil", "swift-op"],
    ["Teemo - Swift Scout (Alternate Art) (263a/298) - Riftbound Promotional Cards Foil", "swift-a"],
    ["Viktor, Leader (246/298) [Riftbound Organized Play Promotional Cards]", "viktor-promo"],
  ]);
});

test("a promo rune goes to its own set's rune, and one that names no set or another set to none", () => {
  each([
    ["Order Rune (214b/298) - Riftbound - [Riftbound Organized Play Promotional Cards] Foil", "order-ogn"],
    ["Order Rune (Vendetta) (R06b) [Riftbound Organized Play Promotional Cards]", "order-ven"],
    ["Order Rune (Vendetta) Promo", "order-ven"],
    ["Order Rune (R06b) (Foil) (Radiance)(Promo) (RAD-R06b)(O/AA)", "order-rad"],
    ["Order Rune (R06b) (UNL - R06b) - Unleashed - Promo - Foil", null],
    ["Order Rune (R06b) (R06b) (Riftbound Organized Play Promotional Cards)", null],
    ["Order Rune (R06c) (R06c) [Riftbound Organized Play Promotional Cards]", null],
  ]);
});

test("three promos are found under the number shops print on them", () => {
  each([
    ["Akali, Rogue Assassin (139a/166) [Riftbound Promotional Cards] Foil", "tcg-732654"],
    ["Akali Rogue Assassin KDA 004/005 EN Promo Riftbound English IN HAND Fast Ship!", null],
    ["Packed Amphitheater (164a/167) [Riftbound Promotional Cards]", "tcg-732655"],
    ["Viktor - Leader (246a/298) [Riftbound Promotional Cards]", "tcg-678054"],
    ["Viktor - Leader (246b/298) - Riftbound Promotional Cards Foil", "tcg-678054"],
  ]);
});

test("a word before the number is a set only when it is one of ours", () => {
  each([
    ["Teemo - Strategist - Signature Alternate Art - 230*/221 - Foil - Scan 15820", "strategist-star"],
    ["Order Rune [OPP - 214b/298] Promo", "order-ogn"],
  ]);
});
