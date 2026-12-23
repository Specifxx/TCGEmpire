import test from "node:test";
import assert from "node:assert/strict";
import { signatureNamesInTwoSets } from "../src/lib/ebay";
import { clearRefusedEbayRows, ebayIdentity, storedEbayRowRefused } from "../src/lib/price-import";
import { METAL_REF_USD_CENTS } from "../src/lib/price-sanity";

// Singapore's eBay prices are searched once a week, so a row that a new rule refuses has to go at the next
// import. On 23 December 2026, an import after the rules for them had shipped, 22 such prices were still on
// the pages: only what a title says by itself was cleaned up, not what depends on the card. The titles and
// prices below are those rows' own.
const card = (id: string, name: string, setCode: string, collectorNumber: string, isPromo = false, tags: string | null = null, externalId: string | null = null) =>
  ({ id, name, setCode, collectorNumber, isPromo, tags, externalId });
const kayle = card("kayle", "Kayle, Justified", "VEN", "134/166", true, "champion");
const edge = card("edge", "Edge of Night", "SFD", "139/221", true, "top 8");
const yoneSfd = card("yone-sfd", "Yone, Blademaster", "SFD", "233*/221");
const yoneRad = card("yone-rad", "Yone, Blademaster", "RAD", "181*/167");
const kaisa = card("kaisa", "Kai'Sa, Daughter of the Void", "OGN", "247/298", true, "metal, best of");
const akali = card("akali", "Akali, Rogue Assassin", "VEN", "189*/166");
const seraphine = card("seraphine", "Seraphine, Starry-Eyed Songstress", "RAD", "174a*/167", false, null, "regional-rad-174as-seraphine-starry-eyed-songstress-cn");
const jayce = card("jayce", "Jayce, Brilliant Inventor", "VEN", "068/166", true);
const CARDS = [kayle, edge, yoneSfd, yoneRad, kaisa, akali, seraphine, jayce];
const VALUES = new Map([["kayle", 3542], ["edge", 1100], ["yone-sfd", 61939], ["yone-rad", 35341], ["kaisa", METAL_REF_USD_CENTS], ["akali", 90000], ["jayce", 3277]]);

const row = (title: string, priceCents: number, currency: string, shippingCents: number | null = 0) => ({ title, priceCents, shippingCents, currency });
const two = signatureNamesInTwoSets(CARDS);
const refused = (c: (typeof CARDS)[number], r: ReturnType<typeof row>, slab = false) => storedEbayRowRefused(r, ebayIdentity(c, two), VALUES.get(c.id), { slab });

test("another copy's row goes, the card's own stays", () => {
  assert.equal(refused(kayle, row("Kayle, Justified ® TOP 8 Promo Holo Foil VENX 134/166 ® Riftbound ® Inglese ® NM", 490, "EUR", 4000)), true);
  assert.equal(refused(kayle, row("Riftbound - Kayle Justified 134/166 - Top 8 Exclusive Promo", 4049, "USD")), true);
  assert.equal(refused(kayle, row("Kayle, Justified (Champion) Promo - OPP 134/166 EN NM Foil Riftbound", 3600, "USD")), false);
  assert.equal(refused(edge, row("Edge of Night (Champion) 139/221 Riftbound Promo Riftbound Foil NM", 15108, "AUD", 600)), true);
});

test("a signature title that names no set could be either of two cards", () => {
  assert.equal(refused(yoneSfd, row("RIFTBOUND Heartsteel Yone blademaster Signature - radiance", 73870, "AUD")), true);
  assert.equal(refused(yoneRad, row("Riftbound Spiritforge Yone Blademaster  Overnumber Signature English", 49500, "USD", 1600)), true);
  assert.equal(refused(yoneSfd, row("Riftbound Spiritforge Yone Blademaster  Overnumber Signature English", 49500, "USD", 1600)), false);
  assert.equal(refused(yoneRad, row("2026 Riftbound Yone Blademaster [Signature] Overnumber #SFD-233* PSA 10", 87500, "USD", null), true), true, "slabs too");
});

test("a price far under the card's goes, however much postage comes on top, and a graded price is not judged by a raw copy's", () => {
  assert.equal(refused(kaisa, row("Kai'Sa - Daughter of the Void (Metal) 247/298 Riftbound Origins Foil NM", 250, "USD", 100)), true);
  // Lists, charts and "lowest price" show the price without postage: this one stood on 23 December as S$2.73 for a card worth US$32.77.
  assert.equal(refused(jayce, row("Jayce, Brilliant Inventor 068/166 Riftbound Promotional Cards Riftbound Foil NM", 273, "SGD", 3263)), true);
  assert.equal(refused(jayce, row("Jayce, Brilliant Inventor 068/166 Riftbound Promotional Cards Riftbound Foil NM", 3600, "SGD")), false);
  assert.equal(refused(akali, row("Akali Rogue Assassin VEN 189*/166 Signature Foil NM", 20000, "USD", 3000)), true);
  assert.equal(refused(akali, row("Akali Rogue Assassin VEN 189*/166 Signature Foil NM", 23000, "USD")), false);
  assert.equal(refused(akali, row("Akali Rogue Assassin VEN 189*/166 Signature PSA 1", 20000, "USD", 1000), true), false);
});

test("a regional printing is left to its own search", () => {
  // Accepted there because the seller is in China, which the stored row does not say.
  assert.equal(refused(seraphine, row("Riftbound Seraphine 174a Radiance signed", 100, "USD")), false);
});

test("the import deletes exactly those rows, and reads tiles and slabs only of cards with a look-alike", async () => {
  type Stored = ReturnType<typeof row> & { id: string; cardId: string };
  const asked: Record<string, { cardId?: { in: string[] } }> = {};
  const deleted: Record<string, string[]> = {};
  const table = (name: string, rows: Stored[]) => ({
    findMany: async ({ where }: { where: { cardId?: { in: string[] } } }) => {
      asked[name] = where;
      return rows.filter((r) => !where.cardId || where.cardId.in.includes(r.cardId));
    },
    deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => {
      deleted[name] = where.id.in;
      return { count: where.id.in.length };
    },
  });
  const top8 = row("Riftbound - Kayle Justified 134/166 - Top 8 Exclusive Promo", 4049, "USD");
  const stamped = row("Kayle, Justified 134/166 - Riftbound (Champion Promo)", 3700, "USD");
  const own = row("Akali Rogue Assassin VEN 189*/166 Signature Foil NM", 95000, "USD");
  const db = {
    $executeRaw: async () => 0,
    retailerPrice: table("prices", [{ id: "p1", cardId: "kayle", ...top8 }, { id: "p2", cardId: "kayle", ...stamped }, { id: "p3", cardId: "akali", ...own }, { id: "p4", cardId: "gone", ...top8 }]),
    ebayAdListing: table("tiles", [{ id: "t1", cardId: "kayle", ...top8 }, { id: "t2", cardId: "kayle", ...stamped }, { id: "t3", cardId: "akali", ...own }]),
    ebayGradedListing: table("slabs", [{ id: "s1", cardId: "yone-rad", ...row("2026 Riftbound Yone Blademaster [Signature] Overnumber #SFD-233* PSA 10", 87500, "USD") }]),
  };
  assert.equal(await clearRefusedEbayRows(CARDS, VALUES, db as never), 3);
  assert.deepEqual(deleted, { prices: ["p1"], tiles: ["t1"], slabs: ["s1"] });
  assert.equal(asked.prices.cardId, undefined);
  assert.deepEqual(asked.tiles.cardId, { in: ["kayle", "edge", "yone-sfd", "yone-rad", "kaisa", "jayce"] });
  assert.deepEqual(asked.slabs, asked.tiles);
});
