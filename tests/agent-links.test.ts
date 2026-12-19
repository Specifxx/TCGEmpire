import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { agentLinks } from "../scripts/agent-links";
import { publicSealedGroups } from "../src/lib/public-sealed";

// AI shopping agents thread, 19 Dec 2026: what an agent reading our HTML would hand a shopper, and the sealed API.

test("agentLinks counts tagged and bare buy links", () => {
  const html = `
    <a href="https://www.ebay.com/sch/i.html?_nkw=x&amp;campid=5339155912&amp;customid=rc">eBay</a>
    <a href="https://www.ebay.com/itm/123">bare eBay</a>
    <a href="https://partner.tcgplayer.com/c/7385758/1780961/21018?u=https%3A%2F%2Fwww.tcgplayer.com%2Fproduct%2F1">TCG</a>
    <a href="https://www.tcgplayer.com/product/55/x">bare TCG</a>
    <a href="https://www.tcgplayer.com/login">not a buy link</a>
    <a href="https://www.amazon.com/dp/B0X?tag=riftcompare-20">Amazon</a>
    <a href="https://www.amazon.com/s?k=sleeves">bare Amazon</a>
    <a href="https://store.example.com/p/1">store</a>`;
  const r = agentLinks(html);
  assert.equal(r.total, 6);
  assert.equal(r.tagged, 3);
  assert.deepEqual(r.ebay, [2, 1]);
  assert.deepEqual(r.tcgplayer, [2, 1]);
  assert.deepEqual(r.amazon, [2, 1]);
  assert.equal(r.untaggedSample.length, 3);
});

test("the sealed API hands out our page, never a bare store link", () => {
  const out = publicSealedGroups([
    {
      groupKey: "OGN|Booster Box", name: "Origins Booster Box", productType: "Booster Box", setCode: "OGN", imageUrl: null,
      lowestPriceCents: 10000, storeCount: 1, msrpCents: null, atMsrp: false, overMsrpPct: null, firstSeenAt: null,
      listings: [{ retailer: "store", retailerName: "Store", priceCents: 10000, url: "https://store.example.com/p/1", inStock: true, lastSeen: "2026-12-19T00:00:00Z" }],
    },
  ]);
  assert.equal(out[0].page, "https://riftcompare.com/sealed/ogn-booster-box");
  assert.equal(out[0].listings[0].url, out[0].page);
  assert.ok(!JSON.stringify(out).includes("store.example.com"));
  assert.match(readFileSync("src/app/api/v1/sealed.json/route.ts", "utf8"), /publicSealedGroups\(groups\)/);
});

test("the AEO audit reports agent buy links", () => {
  const s = readFileSync("scripts/aeo-audit.ts", "utf8");
  assert.match(s, /buyLinks: agentLinks\(html\)/);
  assert.match(s, /Buy links an AI shopping agent would hand out/);
});
