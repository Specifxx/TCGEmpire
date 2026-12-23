import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SETS, isPreorderSetCode } from "../src/lib/constants";
import { classifySealed, detectSet, isTrackableSealedTitle } from "../src/lib/sealed-import";
import { setCodeFromSetName } from "../src/lib/tcgplayer";
import { withRadianceUpcoming } from "./helpers/upcoming-set";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

// ─────────────────────────────────────────────────────────────────────────────
// Pre-order listings for unreleased sets.
// ─────────────────────────────────────────────────────────────────────────────
// Unreleased sets used to be dropped at import ("never list their (pre-order)
// sealed products"). They are imported now, which is only safe because three
// things hold: they are labelled pre-orders, they are kept off the pages that
// mean "buyable today", and they never inherit another set's RRP. Each is pinned
// below, because losing any one of them turns a real feature into a false claim
// about a product nobody can ship.

// Radiance as it was flagged before release (helpers/upcoming-set.ts): the date
// rule is what the next set runs on, so it stays pinned.
test("an unreleased set reads as pre-order, and a shipped one does not", () => {
  // Radiance: 23 Oct 2026.
  withRadianceUpcoming(() => {
    assert.equal(isPreorderSetCode("RAD", new Date("2026-08-15T00:00:00Z")), true);
  });
  assert.equal(isPreorderSetCode("VEN", new Date("2026-08-15T00:00:00Z")), false, "Vendetta shipped 31 Jul 2026");
  assert.equal(isPreorderSetCode("OGN", new Date("2026-08-15T00:00:00Z")), false);
});

test("the pre-order flag retires itself on release day — no code change needed", () => {
  // The day before, and the day after. This is the whole reason the helper takes
  // `now` rather than reading the clock: the rollover is the behaviour. Release
  // day starts at midnight AEDT (streetDateStartMs), 13:00 UTC the day before.
  withRadianceUpcoming(() => {
    assert.equal(isPreorderSetCode("RAD", new Date("2026-10-22T00:00:00Z")), true, "still a pre-order the day before");
    assert.equal(isPreorderSetCode("RAD", new Date("2026-10-22T12:59:59Z")), true, "11:59 pm in Sydney, 22 Oct");
    assert.equal(isPreorderSetCode("RAD", new Date("2026-10-22T13:00:00Z")), false, "midnight in Sydney, 23 Oct");
    assert.equal(isPreorderSetCode("RAD", new Date("2026-10-24T00:00:00Z")), false, "released — no longer a pre-order");
  });
  // And as flagged today: released, comingSoon gone, never a pre-order again.
  assert.equal(isPreorderSetCode("RAD", new Date("2026-08-15T00:00:00Z")), false, "RAD is no longer flagged comingSoon");
  assert.equal(isPreorderSetCode("RAD"), false);
});

test("an unknown set code is treated as released, not as a pre-order", () => {
  assert.equal(isPreorderSetCode("ZZZ"), false);
  assert.equal(isPreorderSetCode(null), false);
  assert.equal(isPreorderSetCode(undefined), false);
});

test("Pokémon's Astral Radiance is never mistaken for Riftbound's Radiance", () => {
  // Searching tracked stores for "radiance" returns far more Pokémon Astral
  // Radiance than Riftbound — verified live against real storefronts. Both layers
  // that can assign a set must reject it.
  assert.equal(setCodeFromSetName("Astral Radiance"), null);
  assert.equal(setCodeFromSetName("Pokemon - Astral Radiance"), null);
  assert.equal(setCodeFromSetName("Radiance"), "RAD", "Riftbound's own set must still resolve");

  const src = read("src/lib/sealed-import.ts");
  assert.match(src, /FOREIGN_RADIANCE\s*=\s*\/\\bastral\\s\*radiance\\b\/i/, "the guard regex must stay");
  // Used in BOTH the store-scrape gate and the TCGplayer catalogue loop.
  const uses = src.match(/FOREIGN_RADIANCE\.test\(/g) ?? [];
  assert.ok(uses.length >= 2, `expected the guard on both import paths, saw ${uses.length}`);
});

test("Radiance sealed titles classify into real product types", () => {
  // Real titles observed on tracked storefronts.
  assert.equal(classifySealed("Riftbound: League of Legends - Radiance Booster Box (Pre-Order)"), "Booster Box");
  assert.equal(classifySealed("Riftbound League of Legends TCG - Radiance Booster Pack (Preorder)"), "Booster Pack");
  assert.equal(
    classifySealed("Riftbound League of Legends TCG - Radiance Pre-Rift Event Kit (Preorder)"),
    "Pre-Rift Event Kit",
  );
});

test("real Radiance pre-order titles pass the import gate", () => {
  // VERBATIM titles read off tracked storefronts' own Shopify search on
  // 2026-08-15, which is what made this feature buildable rather than
  // speculative. If the gate stops accepting these, the page goes quietly empty.
  for (const title of [
    "Riftbound: League of Legends - Radiance Booster Box (Pre-Order)",
    "Riftbound League of Legends TCG - Radiance Booster Box (Preorder)",
    "Riftbound League of Legends TCG - Radiance Vault (Preorder)",
    "Riftbound: League of Legends - Showdown Deck - Radiance Evelynn vs Seraphine (Pre-Order)",
    "Riftbound League of Legends TCG - Radiance Pre-Rift Event Kit (Preorder)",
  ]) {
    assert.ok(isTrackableSealedTitle(title), `gate rejected a real pre-order listing: ${title}`);
  }
});

test("the import gate still rejects Pokémon Astral Radiance sealed", () => {
  // The false positive that a bare "radiance" match would let in — these are real
  // titles returned by tracked stores when searching "radiance".
  for (const title of [
    "Pokemon - Astral Radiance - Booster pack",
    "Pokemon TCG Astral Radiance Booster Box",
  ]) {
    assert.ok(!isTrackableSealedTitle(title), `gate admitted a Pokémon product: ${title}`);
  }
});

test("pre-orders never carry an RRP claim", () => {
  // A pre-order's price is a store's ask for stock it is waiting for: "at RRP"
  // beside it would read as something you can have today (and before 2026-12-23 an
  // unreleased box borrowed another set's RRP, too).
  const src = read("src/lib/sealed-import.ts");
  assert.match(src, /const preorder = isPreorderSetCode\(g\.setCode\)/, "the group must know it is a pre-order");
  assert.match(src, /g\.msrpCents = preorder \? null : msrpCents\(/, "RRP must be null for pre-orders");
  assert.match(src, /g\.atMsrp = !preorder &&/, "the at-RRP badge must be suppressed for pre-orders");
  assert.match(src, /g\.overMsrpPct =\s*\n?\s*!preorder &&/, "the over-RRP figure must be suppressed for pre-orders");
});

test("pre-orders are kept off the pages that mean 'buyable today'", () => {
  const src = read("src/lib/sealed-import.ts");
  // getSealedGroups is what /sealed, the set pages and /api/v1/sealed.json read.
  assert.match(
    src,
    /export async function getSealedGroups[\s\S]*?return all\.filter\(\(g\) => !isPreorderSetCode\(g\.setCode\)\)/,
    "getSealedGroups must exclude pre-orders",
  );
  assert.match(
    src,
    /export async function getPreorderGroups[\s\S]*?return (withLiveStock\()?all\.filter\(\(g\) => isPreorderSetCode\(g\.setCode\)\)/,
    "getPreorderGroups must return only pre-orders",
  );
  // The unfiltered builder must not be exported — that is the only way a caller
  // could accidentally mix the two back together.
  assert.ok(!/export async function getAllSealedGroups/.test(src), "the unfiltered builder must stay private");
});

test("the pre-order page declares PreOrder availability before release, InStock only after", () => {
  const page = read("src/app/radiance-preorders/page.tsx");
  // 2026-10-24: InStock only behind the date-driven release switch.
  assert.match(
    page,
    /availability: stillUpcoming \? "https:\/\/schema\.org\/PreOrder" : "https:\/\/schema\.org\/InStock"/,
    "structured data must say PreOrder until release",
  );
  assert.equal(page.match(/schema\.org\/InStock/g)?.length, 1, "InStock appears only in the released branch");
});

test("the release page's pre-order promise now points somewhere real", () => {
  // This page promised "compare booster box pre-order prices" while the importer
  // was still dropping every unreleased-set listing, so the link it offered could
  // not have shown one. The URL is no longer hard-coded in the page (it moved to
  // the calendar entry, so it retires with the set instead of outliving it), so
  // assert the wiring: the tile renders the upcoming set's own preordersHref.
  const page = read("src/app/release-dates/page.tsx");
  // Since 2026-11-02 through preorderRouteForSet: the row's own page, else the set's automatic /preorders/<slug>.
  assert.match(page, /const nextPreorders = next \? preorderRouteForSet\(next\.code\) : null/);
  assert.match(page, /href=\{nextPreorders\}/, "the pre-order tile must link to the upcoming set's comparison page");
  const calendar = read("src/lib/release-calendar.ts");
  assert.match(calendar, /preordersHref: "\/radiance-preorders"/, "the upcoming set must declare its pre-order page");
  assert.match(calendar, /preordersHref: "\/legacy-preorders"/, "Legacy, the next set, declares its pre-order page");
});

// ── Legacy (Set 6, LGC), added 2026-10-25 ───────────────────────────────────
// Stores were already listing Legacy pre-orders before the set was in SETS, and
// with no set word for it they were stored setless: one group per title, shown
// on /sealed as if buyable today. These titles are VERBATIM rows from the
// 2026-10-25 public sealed snapshot (data/public/sealed-listings.json).
test("real Legacy pre-order titles pass the gate and map to LGC", () => {
  for (const title of [
    "Riftbound: League of Legends - Legacy Booster Box (Pre-Order)",
    "League of Legends: Riftbound Legacy Booster Box (PREORDER)",
    "League of Legends Riftbound TCG: Legacy - Booster Box (Pre Order)",
    "Riftbound League of Legends Legacy Booster Pack (Ships Jan 2027)",
    "Riftbound Legacy Vault (Pre-Order)",
    "Riftbound: Legacy Set 6 Booster Box Pre-Order",
    "Riftbound: Legacy - Booster Display PREORDER",
    "Riftbound League of Legends Legacy 6x Booster Box Sealed Case (Ships Jan 2027)",
    "Riftbound Legacy Champion Deck Ashe English (PRESALE)",
  ]) {
    assert.ok(isTrackableSealedTitle(title), `gate rejected a real Legacy pre-order: ${title}`);
    assert.equal(detectSet(title), "LGC", title);
  }
  assert.equal(isPreorderSetCode("LGC", new Date("2026-10-25T00:00:00Z")), true, "Legacy ships 29 Jan 2027");
  assert.equal(isPreorderSetCode("LGC", new Date("2027-01-29T00:00:00Z")), false, "release day, Sydney time");
});

test("Legacy's four Champion Decks are four products, not one group", () => {
  assert.equal(classifySealed("Riftbound Legacy Champion Deck Ashe English (PRESALE)"), "Champion Deck (Ashe)");
  assert.equal(classifySealed("Riftbound: League of Legends TCG - Legacy - Champion Deck - Tryndamere"), "Champion Deck (Tryndamere)");
  assert.equal(classifySealed("Riftbound: Legacy Set 6 Garen Champion Deck Pre-Order"), "Champion Deck (Garen)");
  assert.equal(classifySealed("Riftbound: League of Legends TCG: Legacy Champion Deck - Lux"), "Champion Deck (Lux)");
  assert.equal(classifySealed("Riftbound: League of Legends - Legacy Booster Box (Pre-Order)"), "Booster Box");
  assert.equal(classifySealed("Riftbound: Legacy - Vault Bundle  PREORDER"), "Bundle");
  // The four decks sold together are one bundle, not a single deck or a Showdown pair.
  assert.equal(classifySealed("Riftbound TCG - Legacy - Champion Deck - Set of 4 **Pre Order**"), "Champion Deck Set (4)");
  assert.equal(classifySealed("Riftbound League of Legends - Legacy - Showdown Decks (Set of 4)"), "Champion Deck Set (4)");
});

test("'legacy' alone never names the set: other games' Legacy products stay out", () => {
  // The word is common: MTG's Legacy format, Yu-Gi-Oh's "Legacy of …" sets.
  // None carries a Riftbound marker, so none passes the gate or maps to LGC.
  for (const title of [
    "Magic: The Gathering Legacy Booster Box",
    "MTG Legacy Cube Booster Pack",
    "Yu-Gi-Oh! Legacy of Destruction Booster Box",
    "Yu-Gi-Oh! Legendary Duelists Legacy Collection Box Set",
    "Pokemon Legacy Collection Booster Bundle",
  ]) {
    assert.ok(!isTrackableSealedTitle(title), `gate admitted another game's product: ${title}`);
    assert.notEqual(detectSet(title), "LGC", title);
  }
  // Proving Grounds 2nd Edition is its own product announced with Legacy, never
  // Origins' Proving Grounds (2026-11-01: it had been the cheapest "in-stock"
  // offer in the Origins group). Compared under LGC, with its own type.
  for (const title of [
    "[PREORDER] Riftbound - League of Legends TCG - Legacy - Proving Grounds Box Set (2nd Edition) - 2027-02-19",
    "Riftbound: League of Legends - Proving Grounds Box Set 2nd Edition (Pre-Order)",
    // 22 Dec 2026: the other word order (US) and the French spelling (EU) were still filed as the first edition.
    "Riftbound: League of Legends TCG - 2nd Edition [Proving Grounds]",
    "Riftbound Legacy – Proving Grounds (Second Édition) (EN)",
    // 23 Dec 2026: named by its set alone (EUR 39.95, on the first edition's page).
    "PREVENTA - RIFTBOUND TCG Legacy Proving Grounds EN",
    "Riftbound: League of Legends - Proving Grounds Box Set 2nd Edition (Pre Order)",
  ]) {
    assert.equal(detectSet(title), "LGC", title);
    assert.equal(classifySealed(title), "Proving Grounds 2nd Edition", title);
  }
  // A first-edition reprint is still Origins' product.
  assert.equal(detectSet("Proving Grounds Box Set (REPRINT)"), "OGS");
  assert.equal(classifySealed("Riftbound: League Of Legends TCG - Proving Grounds [Reprint] - EN"), "Proving Grounds");
  // TCGplayer's setName is read inside the Riftbound product line, where the word is the set.
  assert.equal(setCodeFromSetName("Legacy"), "LGC");
});

// The Reckoning (Set 7, REC, 30 Apr 2027; added 2026-11-05 so its page and set
// mapping exist before the first store lists it).
test("The Reckoning: in SETS as a pre-order, mapped from store, TCGplayer and eBay titles only with a Riftbound marker", async () => {
  const { detectSet, isTrackableSealedTitle, classifySealed, noteUnknownSet, RECKONING_TITLE } = await import("../src/lib/sealed-import");
  const { setCodeFromSetName } = await import("../src/lib/tcgplayer");
  const { autoPreorderState, openAutoPreorderSets } = await import("../src/lib/release-calendar");
  const rec = SETS.find((s) => s.code === "REC");
  assert.ok(rec?.comingSoon && rec.slug === "the-reckoning" && !rec.codeProvisional, "REC is Riot's published code");
  assert.equal(autoPreorderState("the-reckoning", new Date("2026-11-05T12:00:00Z")).kind, "page");
  assert.ok(openAutoPreorderSets(new Date("2026-11-05T12:00:00Z")).some((s) => s.code === "REC"), "in the sitemap now");
  for (const t of ["Riftbound: League of Legends - The Reckoning Booster Box (Pre-Order)", "Riftbound The Reckoning Booster Display PREORDER", "League of Legends TCG Reckoning Booster Pack", "REC Booster Box"]) {
    assert.equal(detectSet(t), "REC", t);
    assert.ok(isTrackableSealedTitle(t), `gate rejects "${t}"`);
    assert.equal(classifySealed(t).includes("Booster"), true, t);
  }
  // Other games' "Reckoning" products never become a Riftbound set.
  for (const t of ["Day of Reckoning Booster Box", "Yu-Gi-Oh! Reckoning of the Dragon Booster Pack"]) {
    assert.ok(!RECKONING_TITLE.test(t), t);
    assert.notEqual(detectSet(t), "REC", t);
  }
  assert.equal(setCodeFromSetName("The Reckoning"), "REC");
  // The detector: an unmapped set with a booster is noted once; promo and bundle groups are not.
  const acc = new Map();
  noteUnknownSet(acc, "Set 8", "Riftbound: League of Legends - Set 8 Booster Box", "Booster Box");
  noteUnknownSet(acc, "Set 8", "Riftbound: League of Legends - Set 8 Booster Pack", "Booster Pack");
  noteUnknownSet(acc, "Riftbound Promos", "Riftbound: Worlds Bundle 2025", "Bundle");
  noteUnknownSet(acc, "", "Nameless Booster Box", "Booster Box");
  assert.deepEqual([...acc.values()], [{ setName: "Set 8", sample: "Riftbound: League of Legends - Set 8 Booster Box" }]);
});

// The Collection Realm's Legacy pre-orders (2026-11-29, probe-legacy run over the US sealed stores): both sat in
// collections the import reads and were refused, the box because its release date's "/29" read as a card number, the
// Vault because its contents list says "Reusable Storage Box". Real titles; the refusals they were mistaken for stay.
test("a release date or a vault's contents list does not refuse a real Legacy pre-order", () => {
  const box = "Riftbound League of Legends Trading Card Game Legacy Booster Box 24 Packs 336 Cards- Pre Order Release 1/29/2027";
  const vault =
    "Riftbound League of Legends TCG Legacy Vault Set 6 Bundle, 6 Booster Packs, 36 Basic Runes, Full-Art Foil Promo Tokens and Reusable Storage Box (PREORDER - Release Date January 29, 2027)";
  assert.equal(isTrackableSealedTitle(box), true);
  assert.equal(classifySealed(box), "Booster Box");
  assert.equal(detectSet(box), "LGC");
  assert.equal(isTrackableSealedTitle(vault), true);
  assert.equal(classifySealed(vault), "Bundle");
  assert.equal(detectSet(vault), "LGC");
  // Still refused: a card number, a storage box sold alone, and a dated Pre-Rift seat.
  assert.equal(isTrackableSealedTitle("Riftbound Ahri 001/298 Booster Pack"), false);
  assert.equal(isTrackableSealedTitle("Riftbound Legacy Booster Box 12/298"), false);
  assert.equal(isTrackableSealedTitle("Riftbound Reusable Storage Box"), false);
  assert.equal(isTrackableSealedTitle("Riftbound Booster Box Storage Box"), false);
  assert.equal(isTrackableSealedTitle("Riftbound Legacy Pre-Rift Kit 1/23/2027"), false);
  // A bare date is not a release note: an event listing stays refused.
  assert.equal(isTrackableSealedTitle("Riftbound Legacy Prerelease Sealed Event 1/30/2027"), false);
  assert.equal(isTrackableSealedTitle("Riftbound Legacy Launch Booster Pack Draft 1/31/2027"), false);
  // A storage box is let back only inside a vault or bundle's own contents list.
  assert.equal(isTrackableSealedTitle("Riftbound Card Vault Reusable Storage Box"), false);
  assert.equal(isTrackableSealedTitle("Riftbound Sleeve Bundle with Reusable Storage Box"), false);
  // A Pre-Rift Kit's own release note dates the product.
  assert.equal(isTrackableSealedTitle("Riftbound Legacy Pre-Rift Kit - Pre Order Release 1/22/2027"), true);
});
