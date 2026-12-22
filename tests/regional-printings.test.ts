import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { listingMatchesCard, type EbayCardIdentity } from "../src/lib/ebay";
import { REGIONAL_PRINTINGS, regionalPrinting } from "../src/lib/regional-printings";
import { buildCardIndex, resolveCardId, type CardLite } from "../src/lib/price-import";

// Regional exclusives (2026-10-15, DECISIONS.md "Regional exclusives"): a handful
// of cards that ARE a Korean or Chinese printing get eBay prices, while every
// other card still rejects foreign listings exactly as before.

const L = (title: string, country = "US") => ({ title, price: { value: "100.00" }, itemLocation: { country } });

function card(externalId: string | null, number: string, total: string, name: string, opts: Partial<EbayCardIdentity> = {}): EbayCardIdentity {
  return {
    name,
    setCode: total === "167" ? "RAD" : "OGN",
    number,
    total,
    isSignature: false,
    isPromo: false,
    regional: regionalPrinting(externalId),
    ...opts,
  };
}

const yasuoKr = card("promo-ogn-076b-yasuo-remorseful-kr-msi", "076b", "298", "Yasuo, Remorseful", { isPromo: true });
const ahriKr = card("regional-ogn-303a-ahri-nine-tailed-fox-kr", "303a", "298", "Ahri, Nine-Tailed Fox");
const ahriEn = card(null, "303", "298", "Ahri, Nine-Tailed Fox");
const seraCn = card("regional-rad-174as-seraphine-starry-eyed-songstress-cn", "174a", "167", "Seraphine, Starry-Eyed Songstress", { isSignature: true });
const seraEnSig = card(null, "174", "167", "Seraphine, Starry-Eyed Songstress", { isSignature: true });
const jinxKr = card("promo-ogn-030-jinx-demolitionist-kr-launch", "030", "298", "Jinx, Demolitionist", { isPromo: true });

test("every regional printing is in the manual catalogue under the same externalId", () => {
  const manual = JSON.parse(readFileSync("prisma/manual-cards.json", "utf8")) as { externalId?: string }[];
  const ids = new Set(manual.map((m) => m.externalId).filter(Boolean));
  for (const r of REGIONAL_PRINTINGS) assert.ok(ids.has(r.externalId), r.externalId);
  assert.equal(regionalPrinting("ogn-303-298"), undefined, "an ordinary card is not regional");
});

test("the Korean Yasuo promo matches how sellers actually title it, and only in Korean or Korea", () => {
  assert.ok(listingMatchesCard(L("Riftbound MSI 2026 Korea Exclusive Yasuo Promo Card Korean"), yasuoKr));
  assert.ok(listingMatchesCard(L("[Sealed] Riftbound MSI Korea Exclusive Yasuo Promo Card Limited Lucky Draw"), yasuoKr));
  assert.ok(listingMatchesCard(L("Riftbound Yasuo 076b/298 Promo Card — Korean · NM"), yasuoKr));
  assert.ok(!listingMatchesCard(L("Yasuo Remorseful 076/298 Riftbound Origins Promo"), yasuoKr), "English, no region");
  assert.ok(!listingMatchesCard(L("Korean Yasuo Remorseful 076a/298 Showcase"), yasuoKr), "a different printing's number");
  assert.ok(!listingMatchesCard(L("Riftbound Korea Exclusive Ahri Promo Card"), yasuoKr), "a different card");
});

test("the Korea-only Ahri is told apart from the ordinary 303 printed in the same packs", () => {
  assert.ok(listingMatchesCard(L("Riftbound Korean Ahri Nine-Tailed Fox 303a/298 Overnumber"), ahriKr));
  assert.ok(listingMatchesCard(L("Riftbound Korea Exclusive Gumiho Ahri Overnumber Allen Song"), ahriKr));
  assert.ok(!listingMatchesCard(L("Riftbound Korean Ahri Nine-Tailed Fox 303/298 Overnumber"), ahriKr), "the ordinary 303, in Korean");
  assert.ok(!listingMatchesCard(L("Ahri Nine-Tailed Fox 303a/298 Overnumbered Origins"), ahriKr), "no language");
});

test("English cards still reject the regional listings, unchanged", () => {
  assert.ok(!listingMatchesCard(L("Riftbound Korean Ahri Nine-Tailed Fox 303a/298 Overnumber"), ahriEn));
  assert.ok(listingMatchesCard(L("Ahri Nine-Tailed Fox 303/298 Overnumbered Origins Riftbound"), ahriEn));
  assert.ok(!listingMatchesCard(L("Riftbound Seraphine Starry-Eyed Songstress 174a*/167 S-Chinese Exclusive Presale"), seraEnSig));
});

test("the Chinese Seraphine needs its 174a number and a Chinese signal", () => {
  assert.ok(listingMatchesCard(L("Riftbound Seraphine Starry-Eyed Songstress 174a*/167 S-Chinese Exclusive Presale"), seraCn));
  assert.ok(listingMatchesCard(L("Riftbound Seraphine 174a Signature Overnumber Radiance", "CN"), seraCn), "shipped from China");
  assert.ok(!listingMatchesCard(L("Riftbound Chinese Seraphine Starry-Eyed Songstress 174*/167 Signature"), seraCn), "the ordinary signed 174");
  assert.ok(!listingMatchesCard(L("Riftbound Seraphine Starry-Eyed Songstress 174a*/167 Signature"), seraCn), "no Chinese signal");
});

test("the Korean launch Jinx promo", () => {
  assert.ok(listingMatchesCard(L("Riftbound Jinx Demolitionist 030/298 Korean Launch Promo"), jinxKr));
  assert.ok(!listingMatchesCard(L("Riftbound Jinx Demolitionist 030/298 Promo Origins"), jinxKr), "English promo wording only");
});

// A shop's title (2026-12-22): Solacido's English "Ahri - Nine-Tailed Fox (Overnumbered)" at US$330 and four UK shops' were
// filed under the Korean 303a, which then "fell 65%" on the weekly movers. Both cards are over-numbered and share the
// name, so whichever the database returned first took the listing.
const row = (id: string, name: string, setCode: string, collectorNumber: string, externalId: string | null = null, isPromo = false): CardLite => ({
  id, name, setCode, collectorNumber, rarity: "Showcase", variant: null, isPromo, externalId,
});
const AHRI = "Ahri, Nine-Tailed Fox", SERA = "Seraphine, Starry-Eyed Songstress", JINX = "Jinx, Demolitionist", YASUO = "Yasuo, Remorseful";
const REGIONAL_ROWS: CardLite[] = [
  row("ahri-kr", AHRI, "OGN", "303a/298", "regional-ogn-303a-ahri-nine-tailed-fox-kr"),
  row("sera-cn", SERA, "RAD", "174a*/167", "regional-rad-174as-seraphine-starry-eyed-songstress-cn"),
  row("jinx-kr", JINX, "OGN", "030/298", "promo-ogn-030-jinx-demolitionist-kr-launch", true),
  row("yasuo-kr", YASUO, "OGN", "076b/298", "promo-ogn-076b-yasuo-remorseful-kr-msi", true),
];
const ENGLISH_ROWS: CardLite[] = [
  row("ahri-over", AHRI, "OGN", "303/298", "ogn-303-298"),
  row("ahri-sig", AHRI, "OGN", "303*/298", "ogn-303-star-298"),
  row("sera-over", SERA, "RAD", "174/167"),
  row("sera-sig", SERA, "RAD", "174*/167"),
  { ...row("jinx", JINX, "OGN", "030/298", "ogn-030-298"), rarity: "Rare" },
  { ...row("yasuo", YASUO, "OGN", "076/298", "ogn-076-298"), rarity: "Rare" },
];

for (const [order, rows] of [["regional first", [...REGIONAL_ROWS, ...ENGLISH_ROWS]], ["English first", [...ENGLISH_ROWS, ...REGIONAL_ROWS]]] as const) {
  const idx = buildCardIndex(rows);
  const shop = (title: string) => resolveCardId({ title, handle: "h", variants: [] } as never, idx);

  test(`a shop's title is the English card unless it carries the regional number (${order})`, () => {
    // Real titles, each filed under the Korean or Chinese printing until 2026-12-22.
    assert.equal(shop("Ahri - Nine-Tailed Fox (Overnumbered)"), "ahri-over");
    assert.equal(shop("Ahri - Nine-Tailed Fox (Overnumbered) (303)"), "ahri-over");
    assert.equal(shop("Seraphine, Starry-Eyed Songstress (Signature) (RAD-174*) (Foil)"), "sera-sig");
    assert.equal(shop("Seraphine - Starry-Eyed Songstress (Signature) (174*)"), "sera-sig");
    assert.equal(shop("Seraphine, Starry-Eyed Songstress (Signature) - Radiance Foil"), "sera-sig");
  });

  test(`a shop's title that carries the regional number is the regional printing (${order})`, () => {
    assert.equal(shop("Riftbound Origins 303a/298 Ahri, Nine-Tailed Fox (Showcase)"), "ahri-kr");
    assert.equal(shop("Seraphine, Starry-Eyed Songstress 174a*/167 Radiance"), "sera-cn");
    assert.equal(shop("Yasuo, Remorseful 076b/298 Promo"), "yasuo-kr");
  });

  test(`a promo numbered like the English card is never taken from a shop's title (${order})`, () => {
    assert.equal(shop("Jinx, Demolitionist 030/298 Promo"), null);
    assert.equal(shop("Jinx, Demolitionist Promo"), null);
    assert.equal(shop("Yasuo, Remorseful Promo"), null);
    assert.equal(shop("Jinx, Demolitionist 030/298"), "jinx");
  });
}

test("a regional promo never borrows the English card's TCGplayer price", async () => {
  const { buildTcgplayerRows } = await import("../src/lib/tcgplayer");
  const cards = [
    { id: "jinx", setCode: "OGN", collectorNumber: "030/298", externalId: "ogn-030-298", isPromo: false, tags: null },
    { id: "jinx-kr", setCode: "OGN", collectorNumber: "030/298", externalId: "promo-ogn-030-jinx-demolitionist-kr-launch", isPromo: true, tags: null },
    { id: "jinx-promo", setCode: "OGN", collectorNumber: "030/298", externalId: "ogn-030-p", isPromo: true, tags: null },
  ];
  const product = {
    productId: 652802, productName: "Jinx, Demolitionist", setName: "Origins", customAttributes: { number: "030/298" }, marketPrice: 0.21, foilOnly: false, sealed: false, listings: [],
  };
  const { rows } = await buildTcgplayerRows(undefined, [product as never], { cards });
  assert.deepEqual(rows.map((r) => r.cardId).sort(), ["jinx", "jinx-promo"], "an ordinary promo still does");
});
