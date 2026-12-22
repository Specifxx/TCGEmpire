import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isPromoProduct, type TcgProduct } from "../src/lib/tcgplayer";

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const readCode = (p: string) => read(p).replace(/(^|[^:])\/\/.*$/gm, "$1").replace(/\/\*[\s\S]*?\*\//g, "");

// ─────────────────────────────────────────────────────────────────────────────
// Reported directly: "the box ev calc is severely wrong. the rare cards are
// severely overpriced". Root cause traced on live production: TCGplayer's
// "Riftbound Organized Play Promotional Cards" set sells event-exclusive metal
// reprints — e.g. a metal "Ahri, Nine-Tailed Fox" (Prize Wall / Best Of) — that
// carry the SAME collector number as the real booster-pack card ("255/298"),
// because physically they depict the same card. buildTcgplayerRows() matched
// products to cards by set+number alone, so the metal promo resolved to the
// exact same cardId as the real card — and since two products colliding on one
// key keeps whichever has the HIGHER market price (a rule built for the
// English-vs-Chinese-duplicate case, see the file's own header comment), the
// promo's four-figure metal-card price overwrote the real card's every time:
// Ahri, Nine-Tailed Fox (OGN 255/298) showed US$4,424.74 on /tools/box-ev
// against a real cheapest-store price of US$2.62; Teemo, Swift Scout (OGN
// 263/298) showed US$4,400.00 against a real US$0.34. Averaged into the
// "Rare" pool across a whole set, a handful of these is exactly what turns a
// calculator's rare-tier average "severely" wrong rather than a rounding blip.
// ─────────────────────────────────────────────────────────────────────────────

const mkProduct = (setName: string, productName = "Some Card"): TcgProduct => ({
  productId: 1,
  productName,
  productUrlName: "some-card",
  setUrlName: "some-set",
  productLineUrlName: "riftbound-league-of-legends-trading-card-game",
  setName,
  marketPrice: null,
  lowestPrice: null,
  foilOnly: false,
  sealed: false,
});

test("isPromoProduct flags TCGplayer's Organized Play Promotional Cards set", () => {
  assert.ok(isPromoProduct(mkProduct("Riftbound Organized Play Promotional Cards")));
  assert.ok(isPromoProduct(mkProduct("Organized Play Promotional Cards")));
  // Case-insensitive and tolerant of the exact spacing TCGplayer might use.
  assert.ok(isPromoProduct(mkProduct("riftbound organized  play promotional cards")));
});

test("isPromoProduct leaves every real set name alone", () => {
  for (const setName of ["Origins", "Spiritforged", "Unleashed", "Proving Grounds", "Vendetta", "Radiance"]) {
    assert.equal(isPromoProduct(mkProduct(setName)), false, `${setName} must not be flagged as a promo product`);
  }
});

test(
  "buildTcgplayerRows() never resolves a promo product via set+number — only an explicit externalId link",
  () => {
    const src = readCode("src/lib/tcgplayer.ts");
    const scAt = src.indexOf("const sc = isPromoProduct(p) ? null : setFromTotal(total);");
    assert.ok(
      scAt >= 0,
      "expected the set+number match to be gated behind isPromoProduct(p), same treatment as the set-less rune fallback a few lines below",
    );
  },
);

test("the promo-collision fix landed BEFORE the higher-price-wins collision rule, not after", () => {
  // Order matters: if isPromoProduct() were checked after `best.set(...)` already
  // ran, the promo's price would already have clobbered the real card's by the
  // time anyone looked at it.
  const src = readCode("src/lib/tcgplayer.ts");
  const scAt = src.indexOf("const sc = isPromoProduct(p)");
  const bestSetAt = src.indexOf("if (!prev || marketForCompare > prev.market) best.set(");
  assert.ok(scAt >= 0 && bestSetAt >= 0 && scAt < bestSetAt);
});

// ─────────────────────────────────────────────────────────────────────────────
// Reported directly again, months later: "box ev calc feature is significantly
// wrong... need to use TCGPlayer market price so that we have at least 98% of
// cards populated". Different root cause from the incident above — this time
// coverage, not a price-inflation outlier. Traced on live production: run
// 33636059799 hit a transient 502 on page 10 of TCGplayer's paginated search
// (from=450) and fetchTcgplayerProducts()'s per-page catch just `break`d,
// silently returning the 450 products it had so far as if that were the whole
// catalogue. refreshTcgplayerPrices() had no way to tell "the catalogue is
// really this small" apart from "the fetch gave up early" — its only gate was
// `rows.length === 0` — so it happily deleteMany()'d a complete prior
// catalogue and replaced it with the 431 cards that fetch matched (down from
// 1,244 on a clean run two days earlier). /tools/box-ev reads ONLY this table,
// so every pool's "N/total priced" collapsed toward "— understated" with
// nothing in CI or the logs surfacing it: the very next run's own summary line
// even read "TCGplayer (US): 2,155 products, 0 unmatched" — actually the SUM
// of that same degraded 431-row fetch written across all 5 currency markets,
// mislabelled as if it were 2,155 distinct, fully-matched US products.
// ─────────────────────────────────────────────────────────────────────────────

test("a page that fails is retried before the fetch gives up on it", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  assert.ok(
    src.includes("async function fetchPageRetrying("),
    "expected a retry wrapper around fetchPage — a single transient 403/502 must not truncate the whole catalogue",
  );
  // Both product fetchers must go through the retrying wrapper, not the raw
  // one-shot fetchPage — including page 0, which used to have NO retry at all
  // (see run 33685886911: a bare 403 on page 0 killed the entire refresh).
  const productsAt = src.indexOf("export async function fetchTcgplayerProducts()");
  const sealedAt = src.indexOf("export async function fetchTcgplayerSealed()");
  assert.ok(productsAt >= 0 && sealedAt >= 0);
  const productsBody = src.slice(productsAt, sealedAt);
  const sealedBody = src.slice(sealedAt);
  for (const [name, body] of [["fetchTcgplayerProducts", productsBody], ["fetchTcgplayerSealed", sealedBody]] as const) {
    assert.ok(!/\bfetchPage\(/.test(body), `${name} must call fetchPageRetrying, not the raw fetchPage, for every page`);
    assert.ok(body.includes("fetchPageRetrying("), `${name} must call fetchPageRetrying`);
  }
});

test("refreshTcgplayerPrices refuses to replace existing rows with a much smaller set", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  const fnAt = src.indexOf("export async function refreshTcgplayerPrices()");
  assert.ok(fnAt >= 0);
  const body = src.slice(fnAt);
  const countAt = body.indexOf("prisma.retailerPrice.count(");
  const floorAt = body.indexOf("rows.length < existing * COVERAGE_DROP_FLOOR");
  const deleteAt = body.indexOf("prisma.retailerPrice.deleteMany(");
  assert.ok(countAt >= 0, "expected refreshTcgplayerPrices to check the EXISTING row count before writing");
  assert.ok(floorAt >= 0, "expected a coverage-drop comparison against the existing count");
  assert.ok(deleteAt >= 0);
  // Ordering matters exactly like the promo-collision fix above: the guard is
  // worthless if the destructive delete already ran by the time it's checked.
  assert.ok(countAt < floorAt && floorAt < deleteAt, "the coverage-drop guard must run BEFORE deleteMany, not after");
});

test("the TCGplayer (US) import summary reports the US market's own row count, not the 5-market sum", () => {
  // `written` sums rows across US/UK/SG/AU/CA, which all reuse ONE product
  // fetch — reporting that sum under a "TCGplayer (US)" label is exactly what
  // hid the degraded run above behind a healthy-looking "2,155 products"
  // instead of the real "431 matched in the US market".
  const src = readCode("src/lib/price-import.ts");
  assert.ok(src.includes("byCountry.US"), "expected the (US) summary line to read byCountry.US specifically");
});

// ─────────────────────────────────────────────────────────────────────────────
// Reported directly again: riftcompare.com/card/teemo-swift-scout-ogn-263-298-
// promo — a manually-added alternate-art promo (OGN 263/298, isPromo: true) —
// linked to TCGplayer product 653061, the BASE "Origins - Teemo, Swift Scout"
// listing, instead of its own alt-art promo listing (670598, "Riftbound
// Promotional Cards - Teemo, Swift Scout - Alternate Art").
//
// The mirror image of the incident above. That one was a promo PRODUCT
// colliding with a real card via set+number; isPromoProduct(p) fixed it by
// excluding promo PRODUCTS from ever being matched that way. This one is a
// promo CARD on our own side reusing a base card's collector number — nothing
// excluded IT from populating byKey, so building byKey with a plain Map.set()
// let whichever of the two cards came last in prisma.card.findMany()'s
// (unordered) result silently steal the other's entry. Verified against a real
// Postgres locally: reproduced the exact live symptom on the pre-fix code
// (promo card resolved to the base product's price; the base card lost its own
// price entirely), then confirmed the fix resolves each product to its own
// correct card.
// ─────────────────────────────────────────────────────────────────────────────

test("promo cards are excluded from byKey/bySetlessNum, the same way promo products are", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  assert.ok(src.includes("isPromo: true"), "the cards query must select isPromo to be able to exclude promo cards");
  const loopAt = src.indexOf("for (const c of cards)");
  const byKeySetAt = src.indexOf("byKey.set(", loopAt);
  const ifPromoAt = src.indexOf("if (c.isPromo)", loopAt);
  assert.ok(loopAt >= 0 && byKeySetAt >= 0 && ifPromoAt >= 0, "expected the cards loop, its byKey.set, and an isPromo branch");
  assert.ok(ifPromoAt < byKeySetAt, "the isPromo branch must run BEFORE byKey.set — after is worthless, the collision has already happened");
  const promoBranch = src.slice(ifPromoAt, byKeySetAt);
  assert.match(promoBranch, /continue;/, "the isPromo branch must skip byKey/bySetlessNum, not fall through to it");
});

test("byExternal is still populated for a promo card BEFORE the isPromo branch skips it", () => {
  // The branch must land after byExternal.set(c.externalId, ...) — a promo card
  // still needs to be reachable by its own externalId (either its own
  // "tcg-<productId>" link, or a PROMO_PRODUCT_OVERRIDES entry keyed to it);
  // skipping too early would silently make every promo card unpriceable.
  const src = readCode("src/lib/tcgplayer.ts");
  const loopAt = src.indexOf("for (const c of cards)");
  const byExternalSetAt = src.indexOf("byExternal.set(c.externalId", loopAt);
  const ifPromoAt = src.indexOf("if (c.isPromo)", loopAt);
  assert.ok(byExternalSetAt >= 0 && ifPromoAt >= 0);
  assert.ok(byExternalSetAt < ifPromoAt, "byExternal must be populated before the isPromo branch, not after");
});

test("PROMO_PRODUCT_OVERRIDES seeds byExternal with the verified Teemo alt-art pin", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  const overridesAt = src.indexOf("const PROMO_PRODUCT_OVERRIDES");
  assert.ok(overridesAt >= 0, "expected the promo-product override map");
  assert.match(
    src,
    /"promo-ogn-263-teemo-swift-scout-altart":\s*670598/,
    "the live-verified TCGplayer product id for Teemo's alt-art promo must be pinned by the card's OWN existing externalId",
  );
  // Renaming the externalId instead of pinning a product id against the
  // existing one is the wrong fix: scripts/add-manual-cards.ts upserts a
  // manual card by matching its externalId, so a changed externalId would
  // make that lookup miss the already-live row and mint a genuine duplicate
  // under the new id, rather than fixing the one that's already indexed and
  // linked. This override map must never require editing manual-cards.json's
  // externalId field to work.
  const manualCards = read("prisma/manual-cards.json");
  assert.ok(
    manualCards.includes('"promo-ogn-263-teemo-swift-scout-altart"'),
    "the override's key must match manual-cards.json's card verbatim — an unreferenced pin fixes nothing",
  );

  // Feeds byExternal using the SAME "tcg-<productId>" convention the product-
  // match loop already checks for cards created directly from TCGplayer — no
  // second lookup path needed in the hot loop.
  const seedLoopAt = src.indexOf("for (const [cardExternalId, productId] of Object.entries(PROMO_PRODUCT_OVERRIDES))");
  assert.ok(seedLoopAt >= 0, "expected a loop seeding byExternal from the override map");
  const seedBody = src.slice(seedLoopAt, seedLoopAt + 300);
  assert.match(seedBody, /byExternal\.set\(`tcg-\$\{productId\}`/, "must register under the exact tcg-<id> key the product loop looks up");

  // Ordering: the seed loop reads byExternal.get(cardExternalId), so it must
  // run AFTER the cards loop has populated byExternal from real cards — same
  // "ordering matters" discipline as the incident above.
  const cardsLoopAt = src.indexOf("for (const c of cards)");
  assert.ok(cardsLoopAt >= 0 && cardsLoopAt < seedLoopAt, "the override-seeding loop must run after the cards loop, not before");
});

// ─────────────────────────────────────────────────────────────────────────────
// Immediate follow-up, same conversation: "no, we need tcgplayer prices even if
// they have a risk of being wrong" — an explicit rejection of the fix above's
// "no override → no price" tradeoff for the ~26 OTHER promo cards with no
// verified PROMO_PRODUCT_OVERRIDES pin. Coverage now beats accuracy for promo
// cards specifically: one with no price of its own clones whatever price its
// base sibling (same setCode+collectorNumber) resolved to, rather than showing
// nothing. Verified against a real Postgres locally with two scenarios: (1)
// only the base product in the pull — the promo card gets the base card's
// cloned price, and the base card keeps its own; (2) BOTH the base product and
// the promo's own pinned product in the pull — the pin still wins, the clone
// never overwrites a real match.
// ─────────────────────────────────────────────────────────────────────────────

test("a promo card with no price of its own is recorded for the base-sibling fallback", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  const loopAt = src.indexOf("for (const c of cards)");
  const ifPromoAt = src.indexOf("if (c.isPromo)", loopAt);
  const byKeySetAt = src.indexOf("byKey.set(", loopAt);
  assert.ok(loopAt >= 0 && ifPromoAt >= 0 && byKeySetAt >= 0);
  const promoBranch = src.slice(ifPromoAt, byKeySetAt);
  assert.match(promoBranch, /promoFallbackKeys\.push\(/, "the isPromo branch must record a fallback key for every promo card");
});

test("the fallback pass runs strictly after `best` is fully resolved, and before rows are built", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  const itemsLoopAt = src.indexOf("for (const p of items)");
  const bestSetAt = src.indexOf("if (!prev || marketForCompare > prev.market) best.set(key, { market: marketForCompare, price, shippingCents, inStock, p });");
  const fallbackLoopAt = src.indexOf("for (const { cardId: promoId, key, setless } of promoFallbackKeys)");
  const rowsAt = src.indexOf("const rows: Prisma.RetailerPriceCreateManyInput[] = [];");
  assert.ok(itemsLoopAt >= 0 && bestSetAt >= 0 && fallbackLoopAt >= 0 && rowsAt >= 0);
  assert.ok(itemsLoopAt < bestSetAt, "sanity: best.set must be inside the product-matching loop");
  assert.ok(bestSetAt < fallbackLoopAt, "the fallback pass must run after the product-matching loop finishes resolving `best`, not interleaved with it");
  assert.ok(fallbackLoopAt < rowsAt, "the fallback pass must run before rows are built from `best`");
});

test("the fallback never overwrites a promo card's own already-resolved price", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  const fallbackLoopAt = src.indexOf("for (const { cardId: promoId, key, setless } of promoFallbackKeys)");
  assert.ok(fallbackLoopAt >= 0);
  const body = src.slice(fallbackLoopAt, fallbackLoopAt + 700);
  assert.match(
    body,
    /if \(best\.has\(promoSlot\)\) continue;/,
    "a promo card with its own verified price (externalId link or PROMO_PRODUCT_OVERRIDES pin) must keep it, not have it replaced by a clone",
  );
});

test("the fallback only READS byKey/bySetlessNum, and can never write a promo card into them", () => {
  const src = readCode("src/lib/tcgplayer.ts");
  const fallbackLoopAt = src.indexOf("for (const { cardId: promoId, key, setless } of promoFallbackKeys)");
  assert.ok(fallbackLoopAt >= 0);
  const body = src.slice(fallbackLoopAt, fallbackLoopAt + 700);
  assert.match(
    body,
    /setless \? bySetlessNum\.get\(key\) : byKey\.get\(key\)/,
    "must look up the base card's resolved price via the SAME keying its own base-sibling entry used",
  );
  assert.ok(
    !/byKey\.set|bySetlessNum\.set/.test(body),
    "the fallback pass must never write into byKey/bySetlessNum — that would reopen the exact base-card collision this file's earlier fix exists to prevent",
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Reported 2026-09-09 via the wrong-card form: riftcompare.com/card/
// warwick-hunter-ogn-159a-298 presented itself as "Warwick, Hunter (Showcase) —
// Riftbound OGN 159a/298" (a pack-pulled alt-art) while linking to TCGplayer
// product 678049 at US$63.81 — which is in "Riftbound Promotional Cards", a
// different physical printing entirely.
//
// The cause was DRIFT between two copies of one rule. lib/tcgplayer.ts's
// isPromoProduct() has always been /organized\s*play|promotional\s*cards?/i;
// scripts/add-tcg-printings.ts carried its own narrower /organized play/i. Both
// promo set names hit the shared one, only the "Organized Play" one hit the
// local one — so a "Riftbound Promotional Cards" product fell through to the
// in-set VARIANT branch and was CREATED as a fake Showcase card carrying that
// product's externalId. The pricing layer then matched it straight back by
// externalId, which deliberately bypasses isPromoProduct() because an explicit
// link is meant to be authoritative. Every guard above worked; they just
// disagreed about what a promo product is.
//
// This file already had the same failure once (a private setFromTotal that never
// learned VEN), so the rule is pinned rather than merely fixed: there is ONE
// definition and every layer imports it.
// ─────────────────────────────────────────────────────────────────────────────

test("isPromoProduct also flags the OTHER set name TCGplayer files promos under", () => {
  // "Riftbound Promotional Cards" never says "Organized Play". Missing it is the
  // exact reported bug.
  assert.ok(isPromoProduct(mkProduct("Riftbound Promotional Cards")));
  assert.ok(isPromoProduct(mkProduct("Promotional Cards")));
  assert.ok(isPromoProduct(mkProduct("Riftbound Promotional Card")));
  assert.ok(isPromoProduct(mkProduct("riftbound  promotional cards")));
});

test("add-tcg-printings imports the shared promo rule instead of defining its own", () => {
  const src = readCode("scripts/add-tcg-printings.ts");
  assert.match(
    src,
    /import\s*\{[^}]*\bisPromoProduct\b[^}]*\}\s*from\s*"\.\.\/src\/lib\/tcgplayer"/,
    "add-tcg-printings must import isPromoProduct from lib/tcgplayer, not carry its own copy",
  );
  // A local regex over setName is precisely how the two copies drifted apart.
  assert.ok(
    !/\/[^/\n]*organized[^/\n]*\/i/i.test(src),
    "add-tcg-printings must not define its own promo-set regex — that private copy is what drifted",
  );
  // The branch that decides VARIANT vs PROMO must read the shared rule.
  const promoAt = src.indexOf("const isOpPromo = ");
  assert.ok(promoAt >= 0, "expected the in-set branch's promo decision");
  assert.match(
    src.slice(promoAt, promoAt + 120),
    /isPromoProduct|isOpPromoProduct/,
    "the VARIANT-vs-PROMO decision must come from the shared isPromoProduct",
  );
});

test("no other layer keeps a private promo-set regex either", () => {
  // One definition, imported everywhere. If a new caller needs the concept it
  // imports isPromoProduct; a second regex is the bug, not a shortcut.
  for (const file of ["src/lib/price-import.ts", "src/lib/ebay.ts", "scripts/add-tcg-printings.ts"]) {
    const src = readCode(file);
    assert.ok(
      !/\/[^/\n]*organized\\?s\*?\s?play[^/\n]*\/i/i.test(src),
      `${file} must not define its own organized-play/promo-set regex — import isPromoProduct instead`,
    );
  }
});

test("the repair script for cards already written by the drifted rule exists and is dry-run by default", () => {
  // Fixing the source stops NEW bad rows; it does nothing for the ones already
  // in the catalogue (Warwick among them). Those need a deliberate pass.
  const src = readCode("scripts/fix-promo-as-variant.ts");
  assert.match(src, /isPromoProduct/, "the repair must select rows using the same shared rule");
  assert.match(
    src,
    /externalId:\s*\{\s*startsWith:\s*"tcg-"\s*\}/,
    "only cards CREATED by a TCGplayer product (externalId tcg-<id>) are in scope",
  );
  assert.match(src, /isPromo:\s*false/, "a card already flagged isPromo needs no repair");
  assert.match(src, /const APPLY = process\.argv\.includes\("--apply"\)/, "must be dry-run unless --apply is passed");
  // The slug is a live indexed URL; moving it is a separate, deliberate call.
  assert.match(src, /const RESLUG = process\.argv\.includes\("--reslug"\)/);
  const applyAt = src.indexOf("if (APPLY)");
  const slugWriteAt = src.indexOf("slug: wouldSlug");
  assert.ok(applyAt >= 0 && slugWriteAt > applyAt, "the slug write must be inside the APPLY branch");
  assert.match(
    src.slice(applyAt),
    /RESLUG && wouldSlug !== c\.slug \? \{ slug: wouldSlug \}/,
    "--apply alone must NOT move a live slug; that needs --reslug as well",
  );
});

// 2026-11-18 coverage audit: TCGplayer files Vendetta's Nexus Night "b" runes under the
// set itself ("Order Rune (R06b)", set Vendetta), while our cards for them are promos.
// The number was unclaimed, yet nothing matched, so those pages had no TCGplayer price.
test("a set-less promo printing takes its set's product when no base card holds that number", async () => {
  const { buildTcgplayerRows } = await import("../src/lib/tcgplayer");
  const cards = [
    { id: "base-r06", setCode: "VEN", collectorNumber: "R06", externalId: null, isPromo: false, tags: null },
    { id: "promo-r06b", setCode: "VEN", collectorNumber: "R06B", externalId: null, isPromo: true, tags: null },
    { id: "base-041", setCode: "VEN", collectorNumber: "041/166", externalId: null, isPromo: false, tags: null },
    { id: "promo-041", setCode: "VEN", collectorNumber: "041/166", externalId: null, isPromo: true, tags: null },
  ];
  const prod = (id: number, name: string, number: string, setName: string, market: number): TcgProduct => ({
    productId: id, productName: name, productUrlName: name, setUrlName: setName, productLineUrlName: "riftbound", setName,
    marketPrice: market, lowestPrice: market, foilOnly: false, sealed: false, customAttributes: { number }, listings: [],
  });
  const matchedIds = new Set<string>();
  await buildTcgplayerRows(undefined, [
    prod(1, "Order Rune (R06b)", "R06b", "Vendetta", 5.57),
    prod(2, "Order Rune", "R06", "Vendetta", 0.25),
    // An OP promo reusing a base number still never lands by number.
    prod(3, "Riven, Shattered", "041/166", "Riftbound Organized Play Promotional Cards", 1.25),
  ], { cards, matchedIds });
  assert.ok(matchedIds.has("promo-r06b"), "the R06b product lands on the R06B promo card");
  assert.ok(matchedIds.has("base-r06"));
  assert.ok(!matchedIds.has("promo-041"), "a promo product with a base sibling's number is still never matched by number");
});

// 2026-12-22: TCGplayer prints 179*/167 on its signed Jarvan IV, which is Aphelios's number (the card is 176*/167), so
// Jarvan's page had no TCGplayer price and Aphelios's was offered a second one.
test("a pinned product is its own card's, whatever number TCGplayer prints on it", async () => {
  const { buildTcgplayerRows } = await import("../src/lib/tcgplayer");
  const cards = [
    { id: "jarvan", setCode: "RAD", collectorNumber: "176*/167", externalId: "spoiler-rad-176s-jarvan-iv-exemplar-of-demacia", isPromo: false, tags: null },
    { id: "aphelios", setCode: "RAD", collectorNumber: "179*/167", externalId: "spoiler-rad-179s-aphelios-exalted", isPromo: false, tags: null },
  ];
  const signed = (id: number, name: string, market: number): TcgProduct => ({
    productId: id, productName: name, productUrlName: name, setUrlName: "Radiance", productLineUrlName: "riftbound", setName: "Radiance",
    marketPrice: market, lowestPrice: market, foilOnly: true, sealed: false, customAttributes: { number: "179*/167" }, listings: [],
  });
  for (const jarvan of [287.79, 420]) {
    const { rows } = await buildTcgplayerRows(undefined, [
      signed(724641, "Jarvan IV, Exemplar of Demacia (Signature)", jarvan),
      signed(1, "Aphelios, Exalted (HEARTSTEEL) (Signature)", 320.8),
    ], { cards });
    const cents = Object.fromEntries(rows.map((r) => [r.cardId, r.priceCents]));
    assert.deepEqual(cents, { jarvan: Math.round(jarvan * 100), aphelios: 32080 });
  }
});

test("a product that slid over a page edge while the pages were read is found on a second read", async () => {
  const { fetchTcgplayerProducts } = await import("../src/lib/tcgplayer");
  const total = 101;
  const asked: number[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    const { from, size, sort } = JSON.parse(init.body);
    assert.deepEqual(sort, { field: "product-id", order: "asc" }, "in a fixed order, so the pages do not shift between requests");
    asked.push(from);
    // After the first page product 51 sells and moves to the top: page two then starts with 50 again, and 51 is never sent.
    const order = Array.from({ length: total }, (_, i) => i + 1);
    if (asked.length > 1) order.unshift(...order.splice(50, 1));
    const results = order.slice(from, from + size).map((productId) => ({ productId, productName: `Card ${productId}`, sealed: productId === 7 }));
    return new Response(JSON.stringify({ results: [{ results, totalResults: total }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const got = (await fetchTcgplayerProducts()).map((p) => p.productId).sort((a, b) => a - b);
    assert.deepEqual(got, Array.from({ length: total }, (_, i) => i + 1).filter((id) => id !== 7), "every card once, the sealed product left out");
    assert.deepEqual(asked, [0, 50, 100, 0], "the second read stops at the page that completes the list");
  } finally {
    globalThis.fetch = real;
  }
});
