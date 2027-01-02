import test from "node:test";
import React from "react";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

(globalThis as { React?: typeof React }).React = React;

// The Legacy landing pages answer the visit first (DECISIONS.md, 2026-12-22): the lowest open box price, then every store's row.
const read = (p: string) => readFileSync(p, "utf8");

test("the Legacy line gives a price and opens the comparison; it names and links no store (owner, 2026-12-30)", () => {
  const view = read("src/components/LegacyPreorderCtaView.tsx");
  assert.doesNotMatch(view, /offer\.retailerName|offer\.href|preorder_cta_box/);
  assert.match(view, /href="\/legacy-preorders"/);
  assert.match(read("src/lib/radiance-cta.ts"), /headlineOffer\(box\.listings\)/, "never a sold-out or stale offer");
});

test("/sets/legacy shows its pre-orders above the reveal gallery", () => {
  const page = read("src/app/sets/[set]/page.tsx");
  const line = page.indexOf('<LegacyPreorderCta placement="top" page="/sets/legacy"');
  assert.ok(line > 0 && line < page.indexOf("<LegacyRevealGallery"));
});

test("/legacy-preorders: prices with no store named, then the email sign-up, then the table", () => {
  const page = read("src/app/legacy-preorders/page.tsx");
  assert.doesNotMatch(page, /<OutboundLink|bestBox\.retailerName/);
  const signup = page.indexOf("<MsrpAlertSignup");
  assert.ok(signup > page.indexOf("Booster box from") && signup < page.indexOf("<PreorderPriceTable groups"));
});

test("a Legacy post never opens with another set's box", () => {
  // The row that named a Radiance box above the Legacy one left every article on 22 Dec 2026 (no lift; lib/us-row.ts).
  assert.doesNotMatch(read("src/components/ArticleView.tsx"), /UsCheapestRow|getUsRowPick/);
});

test("the spoilers post keeps the cards first and links down to the box prices from its first lines", () => {
  const lead = read("src/components/sets/LegacyRevealLead.tsx");
  assert.ok(lead.indexOf('href="#legacy-box-prices"') < lead.indexOf("open.map("));
  assert.match(read("src/components/LegacyPreorderCtaView.tsx"), /id="legacy-box-prices"/);
});

test("a Legacy article opens with the box's own price rows: TCGplayer, eBay, then stores, and every other offer one link away", async () => {
  assert.match(read("src/components/LegacyPreorderCta.tsx"), /const rows = await getSetBoxRows/);
  const { LegacyPreorderCtaView } = await import("../src/components/LegacyPreorderCtaView");
  const { CountryProvider } = await import("../src/components/CountryProvider");
  const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime");
  const { createElement: h } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const row = (retailer: string, retailerName: string, priceCents: number, paid = false) => ({ retailer, retailerName, priceCents, href: `https://${retailer}.example/x`, paid });
  const draw = (rows: ReturnType<typeof row>[], offers: number) => {
    const each = Object.fromEntries(["AU", "US", "UK", "CA", "EU", "SG", "NZ"].map((c) => [c, { rows, offers }]));
    const view = h(LegacyPreorderCtaView, { offers: {}, rows: each, pageType: "article" });
    const router = { refresh() {}, push() {}, replace() {}, prefetch() {}, back() {}, forward() {} };
    return renderToStaticMarkup(h(AppRouterContext.Provider, { value: router }, h(CountryProvider, { initial: "US", children: view })));
  };
  const withoutEbay = draw([row("tcgplayer", "TCGplayer", 10876, true), row("a", "Store A", 11999), row("b", "Store B", 12495)], 12);
  assert.ok(withoutEbay.indexOf("TCGplayer") < withoutEbay.indexOf("Check on eBay"), "TCGplayer first, eBay as a search right under it (owner, 2027-01-02)");
  assert.ok(withoutEbay.indexOf("Check on eBay") < withoutEbay.indexOf("Store A"));
  assert.match(withoutEbay, /See all 12 box prices/);
  assert.equal((withoutEbay.match(/View deal →<\/a>/g) ?? []).length, 3);
  const withEbay = draw([row("ebay_us", "eBay", 12999, true), row("a", "Store A", 11999)], 2);
  assert.doesNotMatch(withEbay, /Check on eBay|See all/);
  assert.doesNotMatch(withoutEbay + withEbay, /cheapest|best price/i);
});

test("the card gallery and the pack opener draw the same rows, each counted on its own (2027-01-01)", () => {
  const gallery = read("src/components/sets/LegacyGalleryPage.tsx");
  assert.match(gallery, /inset=\{isBeforeLegacyRelease\(\) \? \(\s*<>\s*<LegacyPreorderCta placement="top" page=\{LEGACY_GALLERY_PATH\} pageType="gallery" surface="gallery_box_rows"/);
  // The pictures lead: the rows come after the first cards, and go while a filter is on.
  assert.match(read("src/components/launch-gallery/LaunchGallery.tsx"), /inset && !filtered && n === insetAfter/);
  // The opener reads the rows with the set it deals, one answer for everyone, and keeps the plain link where a market has none.
  assert.match(read("src/app/api/games/pack-pool/route.ts"), /getSetBoxRows\(set\.code, "\/games\/pack-sim"\)/);
  const opener = read("src/components/games/PackSim.tsx");
  assert.ok(opener.indexOf("<Rip") < opener.indexOf("<BoxRows") && opener.includes("Compare sealed prices"));
});

test("every priced row says View deal, released or coming, Amazon's search stands third, and none is called the cheapest", async () => {
  const { BoxRows } = await import("../src/components/BoxRows");
  const { CountryProvider } = await import("../src/components/CountryProvider");
  const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime");
  const { createElement: h } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const router = { refresh() {}, push() {}, replace() {}, prefetch() {}, back() {}, forward() {} };
  const box = { offers: 9, rows: [{ retailer: "ebay_us", retailerName: "eBay", priceCents: 15000, href: "https://ebay.example/x", paid: true }, { retailer: "a", retailerName: "Store A", priceCents: 14000, href: "https://a.example/x", paid: false }] };
  const draw = (outOn: string | null) =>
    renderToStaticMarkup(h(AppRouterContext.Provider, { value: router }, h(CountryProvider, { initial: "US", children: h(BoxRows, { box, setName: "Radiance", outOn, surface: "pack_sim_box_rows", pageType: "pack_sim", moreHref: "/sealed?set=RAD" }) })));
  const out = draw(null);
  assert.match(out, /Radiance booster box prices/);
  assert.match(out, />View deal →<\/a>/);
  assert.match(out, /See all 9 box prices/);
  const order = ["Check on TCGplayer", "eBay", "Check on Amazon", "Store A"].map((x) => out.indexOf(x));
  assert.ok(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), order.join());
  assert.match(draw("29 January"), />View deal →<\/a>/);
  assert.doesNotMatch(out, /cheapest|best price|Pre-order/i);
});

test("every Legacy page a reader lands on has the shelf: case, box, bundle, decks, TCGplayer then eBay (owner, 2027-01-01)", async () => {
  for (const f of ["src/components/LegacyPreorderCta.tsx", "src/components/sets/LegacyGalleryPage.tsx", "src/app/games/pack-sim/page.tsx", "src/app/legacy-preorders/page.tsx", "src/app/card/[id]/page.tsx"])
    assert.match(read(f), /<LegacyPreorderShelf /, f);
  assert.match(read("src/components/LegacyPreorderShelf.tsx"), /if \(!isBeforeLegacyRelease\(\)\) return null/);

  const { shelfFor } = await import("../src/lib/preorder-shelf");
  const now = Date.parse("2027-01-01T00:00:00Z");
  const row = (retailer: string, priceCents: number, inStock = true) => ({ retailer, retailerName: retailer, priceCents, url: retailer.startsWith("ebay") ? "https://www.ebay.com/itm/1" : "https://www.tcgplayer.com/product/1", inStock, lastSeen: new Date(now).toISOString() });
  const g = (productType: string, listings: ReturnType<typeof row>[], setCode = "LGC") => ({ groupKey: `${setCode}|${productType}`, name: `Legacy ${productType}`, setCode, productType, imageUrl: null, listings });
  const markets = {
    US: [g("Booster Box", [row("tcgplayer", 12048), row("shop", 11900)]), g("Booster Case", [row("tcgplayer", 82688)]), g("Champion Deck Display", [row("tcgplayer", 14695)]), g("Booster Box", [row("tcgplayer", 1)], "RAD")],
    AU: [g("Booster Box", [row("ebay", 22099)]), g("Bundle", [row("shop", 5000, false)])],
  } as unknown as Parameters<typeof shelfFor>[0];
  const au = shelfFor(markets, "AU", "LGC", now);
  assert.deepEqual(au.map((i) => i.productType), ["Booster Case", "Booster Box", "Champion Deck Display"], "a product nobody sells is not advertised");
  assert.equal(au[1].ebay?.priceCents, 22099);
  assert.equal(au[1].tcg?.priceCents, 12048);
  assert.equal(shelfFor(markets, "US", "LGC", now)[0].ebay, null, "no listing: eBay is a search with no price");

  const { PreorderShelf } = await import("../src/components/PreorderShelf");
  const { CountryProvider } = await import("../src/components/CountryProvider");
  const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime");
  const { createElement: h } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const router = { refresh() {}, push() {}, replace() {}, prefetch() {}, back() {}, forward() {} };
  const html = renderToStaticMarkup(h(AppRouterContext.Provider, { value: router }, h(CountryProvider, { initial: "US", children: h(PreorderShelf, { shelves: { US: shelfFor(markets, "US", "LGC", now) }, setName: "Legacy", outOn: "29 January 2027", moreHref: "/legacy-preorders", page: "/blog", pageType: "article" }) })));
  assert.equal((html.match(/>Check on eBay<\/span>/g) ?? []).length, 3);
  assert.ok(html.indexOf(">TCGplayer</span>") < html.indexOf(">Check on eBay</span>"));
  assert.match(html, /US\$826\.88|\$826\.88/);
  assert.match(html, />Ad</);
  assert.doesNotMatch(html, /cheapest|best price|amazon\./i);
});
