import { test } from "node:test";
import assert from "node:assert/strict";
import { ANALYTICS, TRACK, addLink, classifyLink, emptyTally, knownProgramme, trackedShare } from "../src/lib/affiliate-gaps";

test("eBay counts only with our EPN campaign and a customid", () => {
  assert.equal(classifyLink("https://www.ebay.com/itm/1?mkevt=1&campid=5339155912&toolid=10001&customid=dex-us-item"), "ebay");
  assert.equal(classifyLink("https://www.ebay.com/itm/1?mkevt=1&campid=5339155912&toolid=10001"), "ebay-no-customid");
  assert.equal(classifyLink("https://www.ebay.com/itm/1?mkevt=1&campid=5339155912&customid="), "ebay-no-customid");
  assert.equal(classifyLink("https://www.ebay.com.au/sch/i.html?_nkw=x"), "ebay-untagged");
  assert.equal(classifyLink("https://www.ebay.co.uk/itm/1?campid=5339155911"), "ebay-untagged");
});

test("Amazon needs a tag; TCGplayer needs the Impact partner host", () => {
  assert.equal(classifyLink("https://www.amazon.com.au/s?k=x&tag=dexcompare-22"), "amazon");
  assert.equal(classifyLink("https://www.amazon.com/dp/B07D384KQG"), "amazon-untagged");
  assert.equal(classifyLink("https://partner.tcgplayer.com/c/7385758/1780961/21018?u=https%3A%2F%2Fwww.tcgplayer.com"), "tcgplayer");
  assert.equal(classifyLink("https://www.tcgplayer.com/product/652821"), "tcgplayer-untagged");
  assert.equal(classifyLink("https://tcgplayer-cdn.tcgplayer.com/product/711365_in_1000x1000.jpg"), "ignore");
});

test("networks, family sites and non-shops", () => {
  assert.equal(classifyLink("https://www.awin1.com/cread.php?awinmid=90791&awinaffid=3144410"), "awin");
  assert.equal(classifyLink("https://t.cfjump.com/123/t/456?Url=x"), "network");
  assert.equal(classifyLink("https://compareempire.com/network"), "family");
  assert.equal(classifyLink("https://discord.gg/abc"), "ignore");
  assert.equal(classifyLink("https://www.dpreview.com/products/x"), "ignore");
  assert.equal(classifyLink("https://gameology.com.au/cart/1:1"), "store");
});

test("known programmes name where to apply", () => {
  assert.equal(knownProgramme("thegoodguys.com.au"), "Commission Factory");
  assert.equal(knownProgramme("fragrancex.com"), "CJ");
  assert.equal(knownProgramme("fragrancenet.com"), "FlexOffers");
  assert.equal(knownProgramme("yesstyle.com"), "Awin");
  assert.equal(knownProgramme("spellroogaming.com.au"), null);
});

test("a store we joined on Awin linked untracked is broken, not a gap", () => {
  const t = emptyTally("kaeyoung.com");
  addLink(t, "https://www.stylevana.com/en_US/x.html", ["stylevana.com"]);
  addLink(t, "https://www.yesstyle.com/en/list.html?q=x", ["stylevana.com"]);
  addLink(t, "https://www.ebay.com/itm/1?campid=5339155912&customid=rift-x", []);
  assert.equal(t.broken.length, 1);
  assert.equal(t.broken[0]!.kind, "awin-joined-untracked");
  assert.deepEqual(t.programmeGaps["yesstyle.com"], { network: "Awin", links: 1 });
  assert.equal(t.storeLinks, 1);
  assert.equal(trackedShare(t), 33);
});

test("an Amazon tag must be ours for that Amazon store (2026-12-19 leak audit)", () => {
  assert.equal(classifyLink("https://www.amazon.com/dp/B0?tag=riftcompare-20"), "amazon");
  assert.equal(classifyLink("https://www.amazon.co.uk/dp/B0?tag=compareempi03-21"), "amazon");
  assert.equal(classifyLink("https://www.amazon.ca/dp/B0?tag=compareempire-20"), "amazon");
  assert.equal(classifyLink("https://www.amazon.de/dp/B0?tag=compareempire-21"), "amazon");
  assert.equal(classifyLink("https://www.amazon.co.uk/dp/B0?tag=riftcompare-20"), "amazon-wrong-tag");
  assert.equal(classifyLink("https://www.amazon.com/dp/B0?tag=compareempire-22"), "amazon-wrong-tag");
  assert.equal(classifyLink("https://www.amazon.com.au/dp/B0?tag=compareempi03-21"), "amazon-wrong-tag");
});

test("TCGplayer must go through our Impact account", () => {
  assert.equal(classifyLink("https://partner.tcgplayer.com/c/7385758/1780961/21018?u=x"), "tcgplayer");
  assert.equal(classifyLink("https://partner.tcgplayer.com/c/1111111/1780961/21018?u=x"), "tcgplayer-wrong-account");
  assert.equal(classifyLink("https://tcgplayer.pxf.io/c/7385758/1780961/21018"), "tcgplayer");
  // Our own Impact vanity codes (Gundam, Lorcana, YGO) count; an unknown code does not.
  assert.equal(classifyLink("https://partner.tcgplayer.com/zz3A6m?subId1=lorcana-us-card_bar-1&u=https%3A%2F%2Fwww.tcgplayer.com%2Fproduct%2F1"), "tcgplayer");
  assert.equal(classifyLink("https://partner.tcgplayer.com/0G7gk3/?subId1=gundam-us-x"), "tcgplayer");
  assert.equal(classifyLink("https://partner.tcgplayer.com/Xx9Yy8?subId1=x"), "tcgplayer-wrong-account");
});

test("the leak audit sees and holds back clicks sent to Vercel's per-project address", () => {
  const event = "https://www.camcompare.app/bc9608f13aab6db8/event";
  assert.ok(TRACK.test(event) && ANALYTICS.test(event));
  for (const end of ["view", "session", "vitals"]) assert.ok(ANALYTICS.test(event.replace("event", end)) && !TRACK.test(event.replace("event", end)));
  // The script itself must load, or no page sends anything; a product page is not analytics.
  for (const u of ["https://www.camcompare.app/bc9608f13aab6db8/script.js", "https://riftcompare.com/_vercel/insights/script.js", "https://www.camcompare.app/cameras/canon-eos-r5"]) assert.ok(!ANALYTICS.test(u) && !TRACK.test(u));
  assert.ok(TRACK.test("https://riftcompare.com/_vercel/insights/event") && ANALYTICS.test("https://riftcompare.com/_vercel/insights/view"));
});
