import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SEALED_BUY_BOOT, SEALED_BUY_START, sealedBuyArm, sealedHeroLinks } from "../src/lib/sealed-buy-test";

// The sealed page buy button test (2026-12-08, DECISIONS.md "The sealed buy button test").
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-08T06:00:00Z");
const l = (retailer: string, priceCents: number, inStock = true) => ({
  retailer,
  retailerName: retailer,
  priceCents,
  url: `https://example.com/${retailer}`,
  inStock,
  lastSeen: "2026-12-08T05:00:00Z",
});
const paidIf = (h: string) => h.includes("ebay") || h.includes("tcgplayer");

test("starts 8 Dec; no arm off a browser; the boot script only ever sets watch or buy", () => {
  assert.equal(SEALED_BUY_START, Date.parse("2026-12-08T00:00:00Z"));
  assert.equal(sealedBuyArm(), null);
  assert.match(SEALED_BUY_BOOT, /"watch":"buy"/);
  assert.match(SEALED_BUY_BOOT, /setAttribute\("data-sb",a\)/);
});

test("the best is never an eBay listing; the paid option is a real paid listing, never called cheaper", () => {
  const h = sealedHeroLinks([l("ebay", 9000), l("shop", 10000), l("tcgplayer", 11000), l("cheap", 5000, false)], NOW, paidIf);
  assert.ok(h);
  assert.equal(h!.best.listing.retailer, "shop", "a sold-out row is never the best");
  assert.equal(h!.paid!.link.listing.retailer, "ebay");
  assert.equal(h!.paid!.pctMore, 0);
  const tcg = sealedHeroLinks([l("tcgplayer", 9000), l("shop", 10000)], NOW, paidIf);
  assert.equal(tcg!.best.listing.retailer, "tcgplayer");
  assert.equal(tcg!.paid, null);
  assert.equal(sealedHeroLinks([l("ebay", 9000)], NOW, paidIf), null);
});

test("wired: boot script on the page, hidden by default in CSS, Ad tag, click counter", () => {
  assert.match(read("src/app/sealed/[slug]/page.tsx"), /__html: SEALED_BUY_BOOT/);
  const view = read("src/components/SealedProductView.tsx");
  assert.match(view, /<SealedBuyHero /);
  assert.match(view, />Ad<\/span>/);
  assert.match(read("src/app/globals.css"), /html\[data-sb="buy"\] \.sb-buy \{\s*display: flex;/);
  assert.match(read("src/components/OutboundLink.tsx"), /sealedBuyClick\(e\.currentTarget, isPaidLink\(href\)\)/);
});
