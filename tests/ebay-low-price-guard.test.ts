import test from "node:test";
import assert from "node:assert/strict";

import {
  searchEbayLowest,
  tooCheapForReference,
  isChasePrinting,
  titleIsSignature,
  listingMatchesCard,
  conditionInTitle,
  LOW_GUARD_MIN_REF_CENTS,
} from "../src/lib/ebay";

// searchEbayLowest asks for a token first; the keys are read at call time.
process.env.EBAY_CLIENT_ID ||= "test-id";
process.env.EBAY_CLIENT_SECRET ||= "test-secret";

// ─────────────────────────────────────────────────────────────────────────────
// Reported 2026-12-16 (inbox): Ziggs, Hexplosives Expert (RAD 169*/167,
// Signature) showed eBay AU at A$159.70 while every AU store and TCGplayer's AU
// row sat at A$900+. The listing title said "169*/167 Overnumbered Signature"
// word for word, so the title rules could not see it. With two AU listings,
// pruneCheapOutliers (needs 4) could not drop it, and the only reference guard
// rejected prices ABOVE the store value.
// ─────────────────────────────────────────────────────────────────────────────

const ZIGGS = { name: "Ziggs, Hexplosives Expert", setCode: "RAD", number: "169", total: "167", isSignature: true };
const ZIGGS_FAKE = "Ziggs - Hexplosives Expert 169*/167 Overnumbered Signature Radiance Riftbound";

const listing = (id: string, title: string, aud: string, postage = "0.00") => ({
  itemId: id,
  title,
  price: { value: aud, currency: "AUD" },
  shippingOptions: [{ shippingCost: { value: postage, currency: "AUD" } }],
  itemLocation: { country: "AU" },
  itemWebUrl: `https://www.ebay.com.au/itm/${id}`,
});

async function withBrowse<T>(items: any[], fn: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: any) => {
    const u = String(url);
    if (u.includes("/oauth2/token")) return new Response(JSON.stringify({ access_token: "t", expires_in: 7200 }));
    return new Response(JSON.stringify({ itemSummaries: items }));
  }) as typeof fetch;
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
}

test("the Ziggs listing passes every title rule (why a price guard is needed)", () => {
  assert.equal(listingMatchesCard({ title: ZIGGS_FAKE, price: { value: "159.70" } }, ZIGGS), true);
});

test("Ziggs: the A$159.70 lookalike is dropped against an A$908 reference, with only two listings", async () => {
  const funnel: any[] = [];
  const best = await withBrowse(
    [listing("880199773930", ZIGGS_FAKE, "159.70"), listing("2", "Ziggs, Hexplosives Expert Signature 169*/167 Radiance", "880.00")],
    () => searchEbayLowest({ ...ZIGGS, marketplace: "EBAY_AU", referenceCents: 90801 }, undefined, funnel),
  );
  assert.equal(best?.priceCents, 88000);
  const stage = funnel.find((s) => s.stage.startsWith("not far below store value"));
  assert.ok(stage, "the guard is a named funnel stage");
  assert.equal(stage.dropped, 1);
});

test("Ziggs: the lookalike alone gives no price (and no ad carousel row), never the wrong one", async () => {
  const ads: any[] = [];
  const best = await withBrowse([listing("880199773930", ZIGGS_FAKE, "159.70")], () =>
    searchEbayLowest({ ...ZIGGS, marketplace: "EBAY_AU", referenceCents: 90801 }, ads),
  );
  assert.equal(best, null);
  assert.equal(ads.length, 0);
});

test("no reference: nothing is judged (the card keeps its eBay price)", async () => {
  const best = await withBrowse([listing("880199773930", ZIGGS_FAKE, "159.70")], () =>
    searchEbayLowest({ ...ZIGGS, marketplace: "EBAY_AU" }),
  );
  assert.equal(best?.priceCents, 15970);
});

test("a fair cheap eBay listing survives (half of a chase card's store low, or a third of a plain card's)", () => {
  assert.equal(tooCheapForReference(46000, 90000, true), false); // 51% of a signature
  assert.equal(tooCheapForReference(44000, 90000, true), true); // 49%
  assert.equal(tooCheapForReference(3600, 10000, false), false); // 36% of a plain card
  assert.equal(tooCheapForReference(3400, 10000, false), true); // 34%
});

test("cheap cards are never judged: a store minimum under the floor says little", () => {
  assert.equal(tooCheapForReference(1, LOW_GUARD_MIN_REF_CENTS - 1, true), false);
  assert.equal(tooCheapForReference(10, 0, false), false);
  assert.equal(tooCheapForReference(10, null, false), false);
});

test("chase printings: signature, overnumbered and lettered alts; plain and prefixed in-set cards are not", () => {
  assert.equal(isChasePrinting(ZIGGS), true);
  assert.equal(isChasePrinting({ number: "232", total: "219", isSignature: false }), true); // overnumbered
  assert.equal(isChasePrinting({ number: "263a", total: "298", isSignature: false }), true); // alt art
  assert.equal(isChasePrinting({ number: "051", total: "221", isSignature: false }), false);
  assert.equal(isChasePrinting({ number: "SP3", total: "006", isSignature: false }), false);
  assert.equal(isChasePrinting({ number: "R02B", total: "", isSignature: false }), false); // rune art pair
});

test("a seller saying 'non-signature' is not a signature listing", () => {
  assert.equal(titleIsSignature("Ziggs Hexplosives Expert 169/167 Overnumbered NON-SIGNATURE Radiance", 169), false);
  assert.equal(titleIsSignature("Ziggs Hexplosives Expert 169/167 not the signature version", 169), false);
  assert.equal(titleIsSignature("Ziggs Hexplosives Expert overnumbered no signature", 169), false);
  assert.equal(titleIsSignature("Ziggs Hexplosives Expert unsigned overnumbered", 169), false);
  // A star on the number still marks the signature, and plain wording still reads.
  assert.equal(titleIsSignature("Ziggs 169*/167 Radiance", 169), true);
  assert.equal(titleIsSignature("Ziggs Hexplosives Expert Signature Radiance", 169), true);
});

test("a metal prize card nobody has priced never shows an ordinary card's eBay price", async () => {
  const kaisa = { name: "Kai'Sa, Daughter of the Void", setCode: "OGN", number: "247", total: "298", isSignature: false, isPromo: true, metal: "Prize Wall" as const, marketplace: "EBAY_AU" };
  const cheap = listing("1", "Riftbound Kai'Sa, Daughter of the Void 247/298 Metal Prize Wall", "3.80");
  const real = listing("2", "Riftbound Kai'Sa, Daughter of the Void 247/298 Metal Prize Wall", "7500.00");
  assert.equal(await withBrowse([cheap], () => searchEbayLowest(kaisa)), null);
  assert.equal((await withBrowse([cheap, real], () => searchEbayLowest(kaisa)))?.priceCents, 750000, "and the floor never refuses a real one as too dear");
});

test("with no shop in the market, TCGplayer's market price is what an eBay price is held to", async () => {
  // Jayce, Brilliant Inventor's promo sells for US$32.77; eBay Singapore showed a S$2.73 copy of some other printing.
  const jayce = { name: "Jayce, Brilliant Inventor", setCode: "VEN", number: "068", total: "166", isSignature: false, isPromo: true, marketplace: "EBAY_AU" };
  const title = "Jayce, Brilliant Inventor 068/166 Riftbound Promotional Cards Riftbound Foil NM";
  const [other, fair] = [listing("1", title, "3.10"), listing("2", title, "39.00")];
  assert.equal(await withBrowse([other], () => searchEbayLowest({ ...jayce, marketUsdCents: 3277 })), null);
  assert.equal((await withBrowse([other, fair], () => searchEbayLowest({ ...jayce, marketUsdCents: 3277 })))?.priceCents, 3900);
  const posted = listing("4", title, "3.10", "37.00");
  assert.equal(await withBrowse([posted], () => searchEbayLowest({ ...jayce, marketUsdCents: 3277 })), null, "dear postage does not make up for it");
  assert.equal((await withBrowse([other], () => searchEbayLowest(jayce)))?.priceCents, 310, "no price anywhere: nothing to judge by");
  const played = listing("3", `${title} Heavily Played`, "9.00");
  assert.equal((await withBrowse([played], () => searchEbayLowest({ ...jayce, marketUsdCents: 3277 })))?.priceCents, 900, "a played copy may be that cheap");
});

test("a slab is never the price, whatever its title says, and still reaches the graded list", async () => {
  const graded: any[] = [];
  const slab = { ...listing("1", "Ziggs, Hexplosives Expert Signature 169*/167 Radiance", "850.00"), condition: "Graded", conditionId: "2750" };
  const raw = { ...listing("2", "Ziggs, Hexplosives Expert Signature 169*/167 Radiance NM", "980.00"), condition: "Ungraded", conditionId: "4000" };
  const best = await withBrowse([slab, raw], () => searchEbayLowest({ ...ZIGGS, marketplace: "EBAY_AU", referenceCents: 90801 }, undefined, undefined, graded));
  assert.equal(best?.priceCents, 98000);
  assert.deepEqual(graded.map((g) => g.itemId), ["1"]);
});

test("the played or damaged condition in a title is read, and never a card number", () => {
  assert.equal(conditionInTitle("Teemo Scout GG EZ 197b/298 Riftbound DAMAGED"), "DAMAGED");
  assert.equal(conditionInTitle("Riftbound Vi 036/298 Lightly Played"), "Lightly Played");
  assert.equal(conditionInTitle("Riftbound Vi 036/298 LP Foil"), "LP");
  assert.equal(conditionInTitle("Riftbound Vendetta Ahri SP4/006 Crystal Rose"), null);
  assert.equal(conditionInTitle("Riftbound Vi 036/298 NM"), null);
});

test("a damaged copy is the price only while nothing better is on sale", async () => {
  const damaged = listing("1", "Ziggs, Hexplosives Expert Signature 169*/167 Radiance DAMAGED", "700.00");
  const sound = listing("2", "Ziggs, Hexplosives Expert Signature 169*/167 Radiance", "880.00");
  const search = (items: any[]) => withBrowse(items, () => searchEbayLowest({ ...ZIGGS, marketplace: "EBAY_AU", referenceCents: 90801 }));
  assert.equal((await search([damaged, sound]))?.priceCents, 88000);
  const alone = await search([damaged]);
  assert.deepEqual([alone?.priceCents, alone?.condition], [70000, "DAMAGED"], "and it says so");
});
