import test from "node:test";
import assert from "node:assert/strict";
import { isChampionStamped, listingMatchesCard, type EbayCardIdentity } from "../src/lib/ebay";
import { identityOf } from "../src/lib/auction-alerts";

// A Summoner Skirmish promo comes plain, stamped "Top 8", and for the winner stamped "Champion": one name, one
// number. Every title is a real one from eBay, 22 Dec 2026.
const promo = (name: string, setCode: string, collectorNumber: string, tags: string | null) =>
  identityOf({ name, setCode, collectorNumber, isPromo: true, tags });
const takes = (card: EbayCardIdentity, title: string) => listingMatchesCard({ title, price: { value: "10.00" } }, card);

test("the tag says which promo is the winner's copy", () => {
  assert.equal(isChampionStamped("champion"), true);
  assert.equal(isChampionStamped("summoner skirmish, Champion"), true);
  assert.equal(isChampionStamped("top 8"), false);
  assert.equal(isChampionStamped(null), false);
});

test("the winner's copy takes only listings that name its stamp", () => {
  const kayle = promo("Kayle, Justified", "VEN", "134/166", "champion");
  for (const t of [
    "Kayle, Justified 134/166 - Riftbound (Champion Promo)",
    "Kayle, Justified (Champion) Promo - OPP 134/166 EN NM Foil Riftbound",
    "Kayle, Justified 134/166 VEN Riftbound Champion Skirmish Foil Promo NM",
  ]) assert.equal(takes(kayle, t), true, t);
  for (const t of [
    "Kayle, Justified ® TOP 8 Promo Holo Foil VENX 134/166 ® Riftbound ® Inglese ® NM",
    "Riftbound - Kayle Justified 134/166 - Top 8 Exclusive Promo",
    "Riftbound Kayle Justified VEN 134/166 P Promo Summoner Skirmish Top 8",
  ]) assert.equal(takes(kayle, t), false, t);

  const lillia = promo("Lillia, Protector of Dreams", "UNL", "058/219", "champion");
  assert.equal(takes(lillia, "Riftbound Lillia Protector of Dreams 058/219 Champion Stamp Promo Skirmish"), true);
  assert.equal(takes(lillia, "Lillia, Protector of Dreams Foil Promo Riftbound 058/219 NM"), false, "a plain promo sells for US$1.28, the winner's for US$85");

  const akali = promo("Akali, Brash", "RAD", "015/167", "champion");
  assert.equal(takes(akali, "Riftbound TCG Radiance RAD 015/167 PROMO SKIRMISH CHAMPION Akali Brash"), true);
  assert.equal(takes(akali, "Riftbound Akali Brash Champion Unit 015/167 CHAMPION STAMP PROMO 015/167P"), true);
  assert.equal(takes(akali, "Riftbound Akali Brash Champion Unit 015/167 Top 8 Promo"), false, "'Champion Unit' is the kind of card, not the stamp");
});

test("the plain and Top 8 promos never take the winner's copy, and keep every other listing", () => {
  const top8 = promo("Guardian Angel", "SFD", "051/221", "top 8");
  assert.equal(takes(top8, "Guardian Angel (Top 8) 051/221 Promo Riftbound Foil Near Mint"), true);
  assert.equal(takes(top8, "Guardian Angel Riftbound SFD 051/221 CHAMPION STAMP Skirmish Winner Promo"), false);
  assert.equal(takes(top8, "Guardian Angel (Champion) (OPP - 051/221) - Riftbound Organized Play P... - Foil"), false);

  const jayce = promo("Jayce, Man of Progress", "SFD", "084/221", null);
  assert.equal(takes(jayce, "Riot Games League of Legends Jayce Man of Progress Champion 084/221 Foil Promo"), true);
  const riven = promo("Riven, Shattered", "VEN", "041a/166", null);
  assert.equal(takes(riven, "Riftbound League of Legends TCG Promo Riven Shattered Champion Unit 041a/166 EN"), true);
});

test("an ordinary card is not touched by the stamp rule", () => {
  const card = { ...identityOf({ name: "Akali, Brash", setCode: "RAD", collectorNumber: "015/167", isPromo: false, tags: null }) };
  assert.equal(takes(card, "Riftbound Akali, Brash (Champion) 015/167 Radiance NM"), true);
});
