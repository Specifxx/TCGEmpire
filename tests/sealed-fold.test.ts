// Store-title sealed pages fold into the real product (2026-12-14, DECISIONS.md "Store-title sealed pages fold into the
// real product"), the old URL 308s there (never a 404), what is left of the title pages is noindex and out of the
// sitemap, and the page states its cheapest STORE offer in one sentence with Product JSON-LD.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { foldTitleGroups, detectSet } from "../src/lib/sealed-import";
import { foldFamily, foldSlugTarget, looseSetCode, sealedPageIndexable } from "../src/lib/sealed-fold";
import { sealedAnswer } from "../src/lib/sealed-answer";
import type { SealedGroup } from "../src/lib/sealed-import";

const row = (groupKey: string, title: string, retailer = "somestore", productType = "Booster Box", setCode: string | null = null) => ({
  groupKey, title, retailer, productType, setCode,
});

test("real store titles from the 14 Dec export name the family page", () => {
  const cases: [string, string | null][] = [
    ["Riftbound: League of Legends TCG Arcane Box Set Sealed English New", "riftboundleagueoflegendsarcaneboxset"],
    ["2025 Riftbound League of Legends TCG Arcane Promo Box Set English IN HAND", "riftboundleagueoflegendsarcaneboxset"],
    ["VAULT - Riftbound - Arcane Box Set - League of Legends", "riftboundleagueoflegendsarcaneboxset"],
    ["Riftbound: League of Legends TCG - Arcane Box Set Promo Cards", null],
    ["Arcane: Immersive Music Experience Booster", null],
    ["Riftbound TCG Exclusive ENGLISH WCS25 2025 Worlds Bundle", "riftboundworldsbundle2025"],
    ["Riftbound World Bundle 2025 (SEALED) - League Of Legends", "riftboundworldsbundle2025"],
    ["Riftbound x T1 Worlds 2025 Champion Player Bundle", "t1worldschampionplayerbundle"],
    ["0249/2025 Galio Faker Riftbound x T1 2025 Worlds Champion Signature Edition", "T1S|T1 Signature Edition|EN"],
    ["Riftbound TCG: Riftbound x K DA Couture Collection Sealed Promotional ", "KDA|K/DA Couture Collection|EN"],
    ["Worlds Bundle 2026", "W26|Worlds 2026 Edition|EN"],
    ["Riftbound TCG: Riftbound Bulk Runes Case", "riftboundbulkrunescase"],
    ["Riftbound: League of Legends TCG – 1st Anniversary Gift Box (chinesisch) – 12 Booster", null],
    ["Riftbound Worlds 2025 Bundle x3 lot", null],
  ];
  for (const [t, key] of cases) assert.equal(foldFamily(t)?.groupKey ?? null, key, t);
});

test("misspelt set words now name the set, on import and on read", () => {
  assert.equal(detectSet("Riftbound - Randiance Booster Box - League of Legends TCG"), "RAD");
  assert.equal(detectSet("Riftbound | Set Two : Spirtforged Booster Box | League of Legends Trading Card Game"), "SFD");
  assert.equal(detectSet("Riftbound: League of Legends TCG Spiritforge Case (6x Booster Boxes)"), "SFD");
  assert.equal(detectSet("Riftbound : Origin Booster Box"), "OGN");
  assert.equal(detectSet("Riftbound Original Art Sleeves"), null, "origin inside another word is not Origins");
  assert.equal(looseSetCode("Legacy Booster Box", "cardmarket"), "LGC");
  assert.equal(looseSetCode("Legacy Booster Box", "somestore"), null, "the bare word counts only in Cardmarket's Riftbound catalogue");
});

test("a group folds only when every store title names one existing page; eBay rows never vote beside a store", () => {
  const existing = new Set(["RAD|Booster Box", "RAD|Booster Pack", "riftboundleagueoflegendsarcaneboxset"]);
  const rows = [
    row("riftboundrandianceboosterboxleagueoflege", "Riftbound - Randiance Booster Box - League of Legends TCG"),
    row("riftboundarcaneboxset", "Riftbound Arcane Box Set", "storea", "Box Set"),
    row("riftboundarcaneboxset", "Riftbound: League of Legendsᵀᴹ Arcane Box Set *IN HAND*", "ebay_us", "Box Set"),
    // Store title names no set: the eBay row's "Radiance" must not decide it.
    row("riftboundleagueoflegendsboosterbox", "Riftbound - League Of Legends - Booster Box", "jawbreakers"),
    row("riftboundleagueoflegendsboosterbox", "Riftbound League of Legends TCG Radiance Booster Display Box IN HAND", "ebay_us"),
    // Target page missing in this market: no fold.
    row("riftboundorigin", "Riftbound : Origin Booster Box"),
    // The family page and TCGplayer's own set-less pages are targets, never folded.
    row("riftboundleagueoflegendsarcaneboxset", "Riftbound: League of Legends Arcane Box Set", "tcgplayer", "Box Set"),
    row("giftoftheriftbundle", "Gift of the Rift Bundle", "tcgplayer", "Bundle"),
    // Set-coded rows are never touched.
    row("RAD|Booster Box", "Riftbound Radiance Booster Box", "storeb", "Booster Box", "RAD"),
  ];
  const f = foldTitleGroups(rows, existing);
  assert.deepEqual(f.get("riftboundrandianceboosterboxleagueoflege"), { groupKey: "RAD|Booster Box", setCode: "RAD", productType: "Booster Box" });
  assert.equal(f.get("riftboundarcaneboxset")?.groupKey, "riftboundleagueoflegendsarcaneboxset");
  assert.equal(f.has("riftboundleagueoflegendsboosterbox"), false);
  assert.equal(f.has("riftboundorigin"), false);
  assert.equal(f.has("riftboundleagueoflegendsarcaneboxset"), false);
  assert.equal(f.has("giftoftheriftbundle"), false);
  assert.equal(f.has("RAD|Booster Box"), false);
});

test("an eBay-only group folds only into a page that exists", () => {
  const rows = [row("riftboundxkdacouture", "Riftbound x K/DA: Couture Collection (English Ver.)", "ebay_us", "K/DA Couture Collection")];
  assert.equal(foldTitleGroups(rows, new Set()).size, 0);
  assert.equal(foldTitleGroups(rows, new Set(["KDA|K/DA Couture Collection|EN"])).get("riftboundxkdacouture")?.groupKey, "KDA|K/DA Couture Collection|EN");
});

test("an old title slug whose rows are gone still finds its family page; others go nowhere", () => {
  assert.equal(foldSlugTarget("riftboundtcgleagueoflegendsarcaneboxset"), "riftboundleagueoflegendsarcaneboxset");
  assert.equal(foldSlugTarget("riftboundworldsbundle2025rwb"), "riftboundworldsbundle2025");
  assert.equal(foldSlugTarget("riftboundxkdacouturecollection"), "KDA|K/DA Couture Collection|EN");
  assert.equal(foldSlugTarget("riftboundleagueoflegendstcgarcaneboxsetp"), "riftboundleagueoflegendsarcaneboxset");
  assert.equal(foldSlugTarget("rad-booster-box"), null, "a set page's slug is never a fold source");
  assert.equal(foldSlugTarget("replacementcardbooster"), null);
});

// 22 Dec 2026: the title rules now refuse a single T1 card, so the page each one had goes to the product it came from.
test("the old page of one T1 card goes to the edition or the bundle it came from", () => {
  for (const slug of [
    "02492025galiofakerriftboundxt12025worlds", "09222025missfortunegumayusiriftboundxt12", "10422025xinzhaoonerriftboundxt12025world",
    "15842025ambessadoranriftboundxt12025worl", "missfortunebuccaneert1worldschampionsign", "galioindefatigablet1worldschampionsignat",
  ]) assert.equal(foldSlugTarget(slug), "T1S|T1 Signature Edition|EN", slug);
  for (const slug of ["missfortunebuccaneert1worldschampionplay", "ambessathewolft1worldschampionplayerbund"]) {
    assert.equal(foldSlugTarget(slug), "t1worldschampionplayerbundle", slug);
  }
  assert.equal(foldSlugTarget("riftboundxt1worldschampionplayerbundlex3"), null, "a lot of three is no single bundle");
});

test("title pages are noindex and out of the sitemap; set, drawing, family and TCGplayer pages stay indexable", () => {
  assert.equal(sealedPageIndexable("RAD|Booster Box"), true);
  assert.equal(sealedPageIndexable("KDA|K/DA Couture Collection|EN"), true);
  assert.equal(sealedPageIndexable("riftboundworldsbundle2025"), true);
  assert.equal(sealedPageIndexable("giftoftheriftbundle"), true);
  assert.equal(sealedPageIndexable("replacementcardbooster"), false);
  const page = readFileSync("src/app/sealed/[slug]/page.tsx", "utf8");
  assert.match(page, /getSealedSlugRedirect\(params\.slug\)[\s\S]*permanentRedirect/, "an old slug redirects before any 404");
  assert.match(page, /sealedPageIndexable\(g\.groupKey\)/);
  assert.match(readFileSync("src/lib/sitemap-sections.ts", "utf8"), /filter\(\(r\) => r\.indexable\)/);
});

const group = (listings: SealedGroup["listings"], extra: Partial<SealedGroup> = {}): SealedGroup => ({
  groupKey: "UNL|Booster Box", name: "Unleashed Booster Box", productType: "Booster Box", setCode: "UNL", imageUrl: null,
  lowestPriceCents: null, storeCount: 0, msrpCents: 12000, atMsrp: false, overMsrpPct: null, firstSeenAt: null, listings, ...extra,
});
const NOW = Date.parse("2026-12-14T12:00:00Z");
const fresh = "2026-12-14T06:00:00Z";

test("the answer names the cheapest open STORE offer with its day, never eBay or Amazon", () => {
  const a = sealedAnswer(
    {
      US: group([
        { retailer: "ebay_us", retailerName: "eBay", priceCents: 9900, url: "", inStock: true, lastSeen: fresh },
        { retailer: "amazon_us", retailerName: "Amazon", priceCents: 9800, url: "", inStock: true, lastSeen: fresh },
        { retailer: "doubleinf", retailerName: "Double Infinity Gaming", priceCents: 13999, url: "", inStock: true, lastSeen: fresh },
        { retailer: "other", retailerName: "Other Store", priceCents: 15999, url: "", inStock: true, lastSeen: fresh },
        { retailer: "gone", retailerName: "Gone Store", priceCents: 12000, url: "", inStock: false, lastSeen: fresh },
      ]),
    },
    { preorder: false, now: NOW },
  )!;
  assert.equal(a.market, "US");
  assert.equal(
    a.sentence,
    "Cheapest in-stock price for the Unleashed Booster Box in the United States (checked 14 Dec 2026): US$139.99 at Double Infinity Gaming. 2 of the 3 stores we track have it in stock. MSRP US$120.00.",
  );
  assert.deepEqual(a.rows.map((r) => r.store), ["Double Infinity Gaming", "Other Store"]);
  assert.deepEqual(a.aggregate, { lowCents: 13999, highCents: 15999, count: 2 });
});

test("no open store offer: no price is stated and no Product node is built", () => {
  const a = sealedAnswer({ UK: group([{ retailer: "s", retailerName: "S", priceCents: 9000, url: "", inStock: false, lastSeen: fresh }]) }, { preorder: false, now: NOW })!;
  assert.equal(a.market, "UK");
  assert.equal(a.aggregate, null);
  assert.doesNotMatch(a.sentence, /£/);
});
