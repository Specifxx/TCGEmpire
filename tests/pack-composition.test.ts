import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  PACK_SLOTS,
  PACK_SLOTS_FROM_LEGACY,
  packSlots,
  hasLegendSlot,
  lastSetBeforeLegendSlot,
  LEGACY_PACK_SOURCE,
  PULL_RATES,
  PACK_SOURCE,
  CARDS_PER_PACK,
  PACKS_PER_BOX,
  EPIC_UPGRADE_PER_RARE_SLOT,
  FOIL_UPGRADE_CHANCE,
} from "../src/lib/pack-composition";
import { baseRates, DEFAULT_BASE_RATES, CHASE_RATES } from "../src/lib/box-ev";
import { NAV_GROUPS, FOOTER_GROUPS } from "../src/components/nav-groups";

// ─────────────────────────────────────────────────────────────────────────────
// What is in a Riftbound booster pack — and why this file exists.
// ─────────────────────────────────────────────────────────────────────────────
// The site modelled a pack in TWO places and they disagreed. lib/box-ev.ts had
// Riot's real numbers, sourced. The pack-opening simulator had its own invented
// deal — eight commons, three uncommons, one rare, and a "hit" slot rolling
// 8% / 22% / 70% — while the page told visitors it used "the same odds by rarity
// as a physical pack". Three of those numbers are wrong and none had a source.
//
// The rates now live in one file with their citation. These tests pin them to
// Riot's published breakdown and, most importantly, to each other.

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

test("a pack is Riot's published 14 cards, slot for slot", () => {
  // "Collectability in Riftbound: Origins": 7 common, 3 uncommon, 2 rare-or-
  // better, 1 foil, 1 token/rune. Independently corroborated by the "14 Cards
  // Ea" printed on retail booster displays.
  const bySlot = Object.fromEntries(PACK_SLOTS.map((s) => [s.key, s.count]));
  assert.equal(bySlot.common, 7);
  assert.equal(bySlot.uncommon, 3);
  assert.equal(bySlot.rare, 2);
  assert.equal(bySlot.foil, 1);
  assert.equal(bySlot.rune, 1);
  assert.equal(CARDS_PER_PACK, 14);
  assert.equal(PACKS_PER_BOX, 24);
});

test("from Legacy one Common makes way for a Legend or a Battlefield, and a pack is still 14 cards", () => {
  // Riot, "Products and Sets into 2027": "Legacy boosters and sets after it will contain 6 Common cards instead of 7."
  const bySlot = Object.fromEntries(PACK_SLOTS_FROM_LEGACY.map((s) => [s.key, s.count]));
  assert.deepEqual(bySlot, { common: 6, uncommon: 3, legend: 1, rare: 2, foil: 1, rune: 1 });
  assert.equal(PACK_SLOTS_FROM_LEGACY.reduce((n, s) => n + s.count, 0), CARDS_PER_PACK);
  assert.ok(LEGACY_PACK_SOURCE.url.startsWith("https://playriftbound.com/"), "Riot's own post");
  // By street date, so the sets after Legacy need no edit; a code nobody knows reads as the older pack.
  assert.deepEqual(["OGN", "UNL", "VEN", "RAD", "LGC", "REC", "XXX", null].map(hasLegendSlot), [false, false, false, false, true, true, false, false]);
  assert.equal(packSlots("RAD"), PACK_SLOTS);
  assert.equal(packSlots("LGC"), PACK_SLOTS_FROM_LEGACY);
  assert.equal(lastSetBeforeLegendSlot(), "Radiance", "the page's column heading");
});

test("the simulator and the box-EV calculator model the same pack", () => {
  // THE DRIFT THIS FILE EXISTS FOR. box-ev's DEFAULT_BASE_RATES are expected
  // cards per pack; for the common and uncommon slots that is just the slot
  // count, and the two must agree or the site is quoting two different packs on
  // two pages that link to each other.
  const bySlot = Object.fromEntries(PACK_SLOTS.map((s) => [s.key, s.count]));
  assert.equal(DEFAULT_BASE_RATES.Common, bySlot.common, "box-ev and pack-composition disagree on commons");
  assert.equal(DEFAULT_BASE_RATES.Uncommon, bySlot.uncommon, "…on uncommons");
  // The same for each set's own pack: every slot but the foil and the rune, which the calculator leaves out and says so.
  for (const set of ["RAD", "LGC"]) {
    const slots = Object.fromEntries(packSlots(set).map((x) => [x.key, x.count]));
    const rates = baseRates(set);
    assert.equal(rates.Common, slots.common, set);
    assert.equal(rates.Legend + rates.Battlefield, slots.legend ?? 0, set);
    assert.equal(rates.Legend, rates.Battlefield, "Riot: roughly 50/50");
    assert.equal(Object.values(rates).reduce((a, b) => a + b, 0), CARDS_PER_PACK - slots.foil - slots.rune, set);
  }
});

test("Rare + Epic fill exactly the two rare-or-better slots — an Epic REPLACES a rare", () => {
  // This test used to pin DEFAULT_BASE_RATES.Rare to the full slot count (2)
  // while Epic sat at 0.25 on top: 2.25 cards out of two slots, about six
  // phantom rares in every 24-pack box (2026-09-25 audit). Riot: an Epic
  // replaces a card in the rare slot, and the simulator deals it that way.
  const rareSlots = PACK_SLOTS.find((s) => s.key === "rare")?.count ?? 0;
  assert.ok(
    Math.abs(DEFAULT_BASE_RATES.Rare + DEFAULT_BASE_RATES.Epic - rareSlots) < 1e-9,
    `Rare ${DEFAULT_BASE_RATES.Rare} + Epic ${DEFAULT_BASE_RATES.Epic} must equal the ${rareSlots} rare-or-better slots`,
  );
  assert.equal(DEFAULT_BASE_RATES.Rare, 1.75);
  // The Epic share is the simulator's own per-slot upgrade, not a separate estimate.
  assert.ok(Math.abs(DEFAULT_BASE_RATES.Epic - EPIC_UPGRADE_PER_RARE_SLOT * rareSlots) < 1e-9);
  assert.ok(Math.abs(DEFAULT_BASE_RATES.Epic - 0.25) < 1e-9, "Riot's ≈1 Epic in 4 packs");
});

test("the Epic upgrade reproduces Riot's ≈1 in 4 packs", () => {
  // Riot states the frequency but not the per-slot mechanic. Whatever model the
  // simulator uses, the expected Epics per pack has to come back to their number
  // — otherwise the published table and the thing dealing cards contradict.
  const expectedEpicsPerPack = EPIC_UPGRADE_PER_RARE_SLOT * (PACK_SLOTS.find((s) => s.key === "rare")?.count ?? 0);
  assert.ok(
    Math.abs(expectedEpicsPerPack - 0.25) < 1e-9,
    `model yields ${expectedEpicsPerPack} Epics/pack, Riot says ~0.25 (1 in 4)`
  );
  // And it must leave the double-Epic pack Riot says is possible: a model that
  // upgrades exactly one slot could never produce two.
  assert.ok(EPIC_UPGRADE_PER_RARE_SLOT > 0 && EPIC_UPGRADE_PER_RARE_SLOT < 1);
});

test("every published rate is sourced, and inferences are not dressed up as published", () => {
  for (const r of PULL_RATES) {
    assert.ok(r.sourced, `${r.label} is on the published table without a source`);
    assert.ok(r.frequency.trim(), `${r.label} has no stated frequency`);
  }
  // The two inferences stay out of the published table and stay honest.
  assert.ok(FOIL_UPGRADE_CHANCE > 0 && FOIL_UPGRADE_CHANCE < 0.5, "the foil slot is 'most of the time' a common/uncommon");
  const src = read("src/lib/pack-composition.ts");
  assert.match(src, /INFERRED|inference/i, "the inferred numbers must be labelled as such in the file");
  assert.ok(PACK_SOURCE.url.startsWith("https://playriftbound.com/"), "the citation must be Riot's own post");
});

test("per-box rates convert at the real box size", () => {
  const byKey = Object.fromEntries(PULL_RATES.map((r) => [r.key, r]));
  // ~2 per box → 1 per 12 packs; ~1 per 3 boxes → 1 per 72; ~1 in 10 of those → 1 per 720.
  assert.equal(byKey.altart.onePerPacks, PACKS_PER_BOX / 2);
  assert.equal(byKey.overnumbered.onePerPacks, PACKS_PER_BOX * 3);
  assert.equal(byKey.signature.onePerPacks, PACKS_PER_BOX * 3 * 10);
});

test("the box-EV calculator's chase rates are this same published table, not a second estimate", () => {
  // THE DRIFT THIS TEST EXISTS FOR: box-ev.ts used to invent its own
  // proportional-split estimate for AltArt/Overnumbered/Signature instead of
  // reading the rates Riot actually published here — the same mistake this
  // file's own header describes for the base rarities, recurring one file
  // over. A 2026-09-04 site-owner correction ("Alt art is 1 in 12 packs and
  // overnumbered is 1 in 72 packs") caught it; this pins the two files
  // together so it cannot happen silently again.
  const byKey = Object.fromEntries(PULL_RATES.map((r) => [r.key, r]));
  assert.ok(Math.abs(CHASE_RATES.AltArt - 1 / byKey.altart.onePerPacks!) < 1e-9);
  assert.ok(Math.abs(CHASE_RATES.Overnumbered - 1 / byKey.overnumbered.onePerPacks!) < 1e-9);
  assert.ok(Math.abs(CHASE_RATES.Signature - 1 / byKey.signature.onePerPacks!) < 1e-9);
});

test("the route has no deal of its own: lib/pack-deal.ts opens the pack, and its tests count what comes out", () => {
  // Slot counts, odds, repeats, runes and the order the sets come in used to be pinned here by reading the route's source.
  // They are measured now, by opening packs: tests/pack-deal.test.ts.
  const route = read("src/app/api/games/pack/route.ts");
  assert.match(route, /dealPack\(rows, set\.code\)/);
  assert.match(route, /openableSets\(packPool\)/, "the same sets, in the same order, as the page's picker");
  assert.match(read("src/app/games/pack-sim/page.tsx"), /openableSets\(packPool\)/);
  assert.doesNotMatch(route, /Math\.random|PULL_RATES|sampleDistinct/, "a second deal in the route is how the two drifted apart");
});

test("the pack simulator page carries the content that makes it rankable", () => {
  // A simulator is a client-side toy — a crawler sees an empty div. What ranks is
  // the sourced tables, the FAQ and the structured data around it. This is the
  // page's whole SEO thesis, so it is worth asserting rather than assuming.
  const page = read("src/app/games/pack-sim/page.tsx");
  assert.match(page, /faqPage\(/, "needs FAQPage JSON-LD");
  assert.match(page, /"WebApplication"/, "needs WebApplication JSON-LD, as /tools/box-ev has");
  // Breadcrumb JSON-LD comes from <Breadcrumbs>, which emits it alongside the
  // trail it renders. The page must NOT hand-write a second BreadcrumbList —
  // that is what it did, describing the same hierarchy twice in one document.
  assert.match(page, /<Breadcrumbs\s/, "needs a breadcrumb trail");
  assert.doesNotMatch(page, /"@type": "BreadcrumbList"|"BreadcrumbList"/, "duplicate BreadcrumbList — <Breadcrumbs> already emits one");
  assert.match(page, /PACK_SLOTS/, "must render the pack-composition table");
  assert.match(page, /PULL_RATES/, "must render the pull-rate table");
  assert.match(page, /PACK_SOURCE/, "must cite the source on the page, not just in code");
  assert.match(page, /LEGACY_PACK_SOURCE\.url/, "and Legacy's new slot too");
  // Exactly one <h1>: GameShell renders its own unless the page opts out.
  assert.match(
    read("src/components/games/PackSim.tsx"),
    /chrome=\{false\}/,
    "PackSim must opt out of GameShell's heading, or the page has two <h1>s"
  );
});

test("a set's page and gallery lead to its own packs, and only when they can be opened", () => {
  for (const p of ["src/app/sets/[set]/page.tsx", "src/app/sets/[set]/gallery/page.tsx"]) {
    const src = read(p);
    assert.match(src, /packsOpenHere\(set\.code\)/, p);
    assert.match(src, /\{packsOpen && \(\s*<Link href=\{`\/games\/pack-sim#\$\{set\.slug\}`\}/, p);
  }
  // A fragment, not a query: one address for Google, and the picker opens on the set the link named.
  assert.match(read("src/components/games/PackSim.tsx"), /`#\$\{s\.slug\}` === window\.location\.hash/);
});

test("a pack opens whole on the screen: the scroll starts after the render, and the pressed button keeps the focus", () => {
  // Chrome drops a smooth scroll when the same render takes the focus from the pressed button, as `disabled` does. There the
  // pack opened half behind the bottom bar (2026-12-22); Safari was right, so only this shape keeps both right.
  const src = read("src/components/games/PackSim.tsx");
  const open = src.slice(src.indexOf("const openPack = "), src.indexOf("const priced = "));
  assert.ok(open.length > 0 && !open.includes("scrollIntoView"), "never scroll while the pack is being asked for");
  assert.match(src, /if \(!loading \|\| !box[^\n]*\n(?:[^\n]*\n){0,3}\s*\}, \[loading\]\);/, "scroll in the effect that follows `loading`");
  assert.match(open, /if \(loading\) return;/, "a second press does nothing while a pack is on its way");
  assert.doesNotMatch(src, /<button onClick=\{openPack\}[^>]* disabled=/);
  assert.match(src, /<button onClick=\{openPack\} aria-disabled=\{loading\}/);
});

test("the pack simulator is in the sitemap, rated as a tool rather than a mini-game", () => {
  const src = read("src/lib/sitemap-sections.ts");
  const line = src.split("\n").find((l) => l.includes("/games/pack-sim"));
  assert.ok(line, "/games/pack-sim must be in the sitemap");
  assert.match(line!, /priority: 0\.8/, "it targets a head term and carries real content — not 0.6");
});

test("the pack simulator is reachable from the homepage", () => {
  // The incumbent at #1 has no indexable content at all, so internal signals are
  // the cheapest lever available. A homepage link is the strongest one.
  //
  // This used to assert the link lived IN ReturnVisitCards, one of the
  // homepage's own "come back tomorrow" hooks (src/components/home/
  // ReturnVisitCards.tsx), rendered directly from src/app/page.tsx. The
  // homepage-redesign brief explicitly removes that whole section — "Pack
  // opening simulator | own page — footer + nav" in its "what moves, and
  // where" table — on the reasoning that a "one job" homepage doesn't need
  // its own dedicated return-visit hooks when the same destinations are
  // already one click away sitewide. That's a deliberate, brief-mandated
  // change, not a regression, but the underlying SEO concern this test
  // exists to guard — the homepage must still link to /games/pack-sim
  // somewhere real — is still real and still needs a pin.
  //
  // The old assertion only ever grepped ReturnVisitCards.tsx's OWN source,
  // never page.tsx itself, so it would have kept passing even after the
  // component stopped being mounted on the homepage at all — a silent,
  // vacuous pass. Fixed the same way tests/internal-linking.test.ts already
  // fixed the equivalent /learn case: pin the real, sitewide mechanism
  // instead — a real, non-hidden nav-groups.ts entry that reaches
  // FOOTER_GROUPS, which layout.tsx renders unconditionally on every route
  // including "/" (see FooterNav.tsx — a plain server component, real
  // <Link href> anchors, no client-only gating). That's strictly more
  // robust than a single homepage-body link ever was.
  const entry = NAV_GROUPS.flatMap((g) => g.links).find((l) => l.href === "/games/pack-sim");
  assert.ok(entry, "nav-groups.ts must carry a /games/pack-sim entry point");
  assert.ok(!entry!.hideInFooter, "/games/pack-sim must not be hidden from the footer — it's the homepage's only remaining path to it");
  const inFooter = FOOTER_GROUPS.some((g) => g.links.some((l) => l.href === "/games/pack-sim"));
  assert.ok(inFooter, "/games/pack-sim's nav group must be one of the groups spread into FOOTER_GROUPS");
});

// ── The three claims the page makes that the simulator has to honour ─────────
// Each of these shipped as a live falsehood: the page published four Riot rates
// while the code implemented one, promised no repeats while three slots drew
// independently, and asserted 14 cards while silently dealing 13. The deal is
// measured in tests/pack-deal.test.ts; here, the words and the rows it gets.

test("the pool the packs are dealt from keeps the chase prints", () => {
  const pool = read("src/lib/pack-pool.ts");
  // Comments stripped first: this file EXPLAINS the `variant: null` filter it
  // removed, so matching raw source would fail on its own documentation.
  const code = pool.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  // The pool query must NOT filter out alt-arts. scripts/fix-altart-rarity.ts
  // rewrites every `variant != null` row to rarity "Showcase", so a
  // `variant: null` filter removed every alt-art from the pool — and the
  // over-numbered and signature prints that survived landed in a "Showcase"
  // bucket no fallback chain reached. Three of four published rates were dead.
  assert.doesNotMatch(code, /variant:\s*null/, "a variant:null filter makes every chase rate unreachable");
  for (const field of ["variant", "isOvernumbered", "collectorNumber", "type"]) {
    assert.match(code, new RegExp(`${field}: true`), `poolOf() sorts the cards by ${field}`);
  }
});

test("what the page promises about a deal is what tests/pack-deal.test.ts measures", () => {
  const page = read("src/app/games/pack-sim/page.tsx");
  assert.match(page, /no card appears twice/);
  assert.match(page, /the rune slot deals ordinary runes only/);
  assert.match(page, /promos are left out/);
  // A set with no runes catalogued yields 13 cards, not the 14 the page
  // promises. That is allowed, but it must be reported rather than hidden.
  assert.match(read("src/app/api/games/pack/route.ts"), /runeSlotDealt/, "a 13-card pack must be flagged in the response");
  assert.match(read("src/components/games/PackSim.tsx"), /!opened\.runeSlotDealt/, "and said on the page");
});

test("no keywords meta — the site banned it, and this page had reintroduced it", () => {
  // app/layout.tsx: "NO `keywords` meta. Google has ignored it since 2009 and
  // Bing treats stuffing it as a negative signal; it only ever advertised our
  // target terms to competitors. Removed site-wide."
  assert.doesNotMatch(read("src/app/games/pack-sim/page.tsx"), /^\s*keywords:/m);
});

test("the WebApplication node is wired into the site's entity graph", () => {
  const page = read("src/app/games/pack-sim/page.tsx");
  assert.match(page, /"@id": `\$\{SITE_URL\}\/games\/pack-sim#app`/, "the node needs an @id");
  assert.match(page, /isPartOf: \{ "@id": `\$\{SITE_URL\}\/#website` \}/);
  assert.match(page, /publisher: \{ "@id": `\$\{SITE_URL\}\/#org` \}/);
});
