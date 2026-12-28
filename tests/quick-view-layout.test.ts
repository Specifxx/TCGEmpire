import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { CountryProvider } from "../src/components/CountryProvider";
import { QuickEbayListings, QuickTcgListings } from "../src/components/QuickAds";
import { QuickLayout } from "../src/components/QuickLayout";
import { SealedOffers } from "../src/components/SealedQuickView";
import { PokemonBoardView } from "../src/components/pokemon/PokemonBoardView";
import { buildSealedQuick, sealedTcgUsd } from "../src/lib/sealed-quick";
import { quickExtras } from "../src/lib/pokemon/quick";
import { buildBoard } from "../src/lib/pokemon/board";
import { TCGPLAYER_AU_NOTE, isFallbackRetailer } from "../src/lib/constants";

(globalThis as { React?: typeof React }).React = React;
const router = { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} };
/** Drawn as a page draws it: inside the router and the visitor's market. */
const draw = (el: ReactElement) => {
  const err = console.error;
  console.error = () => {};
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router as any }, createElement(CountryProvider, { initial: "AU", children: el })));
  } finally {
    console.error = err;
  }
};

// The quick views' order (owner, 2026-12-28; DECISIONS.md "Quick views: the listings first") and Australia's TCGplayer row.
const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const QUICK = ["components/QuickView.tsx", "components/SealedQuickView.tsx", "components/pokemon/PokemonQuickView.tsx"];
const now = Date.now();
const seen = new Date(now - 3600_000).toISOString();

test("every quick view: photo and TCGplayer on the left; eBay, history, price rows, the rest on the right", () => {
  const html = draw(createElement(QuickLayout, { onClose() {}, head: "H", ebay: "E", tcg: "T", history: "P", rows: "R", rest: "X" }));
  assert.deepEqual([...html.matchAll(/data-qv="(\w+)"/g)].map((m) => m[1]), ["head", "tcg", "ebay", "history", "rows", "rest"]);
  // Phones: one column, by CSS order: head, eBay, TCGplayer, history, rows, rest.
  const order = [...html.matchAll(/data-qv="(\w+)" class="order-(\d)/g)].sort((a, b) => +a[2] - +b[2]).map((m) => m[1]);
  assert.deepEqual(order, ["head", "ebay", "tcg", "history", "rows", "rest"]);
  for (const f of QUICK) {
    const s = read(f);
    assert.match(s, /<QuickLayout/, f);
    assert.match(s, /size="4xl"/, f);
    const at = ["ebay={", "tcg={", "history={", "rows={"].map((k) => s.indexOf(`      ${k}`, s.lastIndexOf("      head={")));
    assert.ok(at.every((n) => n > 0), `${f}: every block`);
  }
});

test("a block with nothing in it is not drawn, and neither block names Amazon", () => {
  const base = { country: "US" as const, pageType: "quickview" };
  assert.equal(draw(createElement(QuickEbayListings, { ...base, tiles: [], searchHref: "https://www.ebay.com/sch" })), "");
  assert.equal(draw(createElement(QuickTcgListings, { ...base, tiles: [], seeAllHref: "https://www.tcgplayer.com/search" })), "");
  const tile = { key: "a", title: "Box", imageUrl: null, priceCents: 100, currency: "USD", shippingCents: 0, href: "https://www.ebay.com/itm/1" };
  const html = draw(createElement(QuickEbayListings, { ...base, tiles: Array.from({ length: 12 }, (_, i) => ({ ...tile, key: String(i) })), searchHref: "https://www.ebay.com/sch" }));
  assert.equal((html.match(/<li/g) ?? []).length, 8, "up to eight");
  assert.match(html, /rel="[^"]*sponsored/);
  assert.doesNotMatch(read("components/QuickAds.tsx").replace(/\/\/[^\n]*/g, ""), /amazon/i);
});

const group = (groupKey: string, setCode: string, listings: { retailer: string; priceCents: number; lastSeen?: string }[]) => ({
  groupKey, name: groupKey, setCode, productType: "Booster Box", imageUrl: "https://x.test/a.jpg", storeCount: 1,
  listings: listings.map((l) => ({ inStock: true, url: `https://example.com/${l.retailer}`, lastSeen: seen, ...l })),
});

test("the sealed quick view's extras: TCGplayer's own US price, the set first, and only live listings", () => {
  const us = [group("RAD|Booster Box", "RAD", [{ retailer: "tcgplayer", priceCents: 12000 }]), group("SFD|Booster Box", "SFD", [{ retailer: "tcgplayer", priceCents: 9000 }])];
  const au = [
    group("RAD|Booster Box", "RAD", [{ retailer: "ebay", priceCents: 20000 }]),
    group("SFD|Booster Box", "SFD", [{ retailer: "ebay", priceCents: 15000 }]),
    group("RAD|Booster Case", "RAD", [{ retailer: "ebay", priceCents: 90000 }]),
    group("OGN|Booster Box", "OGN", [{ retailer: "ebay", priceCents: 1, lastSeen: "2026-01-01T00:00:00Z" }]),
  ];
  const q = buildSealedQuick({ slug: "rad-booster-box", ownUs: us[0], own: au[0], us, mine: au, demand: null, history: [], now });
  assert.equal(q.tcg?.priceCents, 12000);
  assert.deepEqual(q.more.map((m) => m.name), ["SFD|Booster Box"], "never itself twice");
  assert.deepEqual(q.ebay.map((e) => e.name), ["RAD|Booster Case", "SFD|Booster Box"], "its own set first, a stale row never");
  assert.equal(sealedTcgUsd(null), null);
});

test("Australia's TCGplayer row on the sealed board: after eBay, US$, the note, the paid-link tag, never the best price", () => {
  const au = { ...group("RAD|Booster Box", "RAD", [{ retailer: "ebay", priceCents: 25000 }, { retailer: "someshop", priceCents: 20000 }]), lowestPriceCents: 20000, msrpCents: null, atMsrp: false, overMsrpPct: null, firstSeenAt: null };
  const g = { ...au, listings: au.listings.map((l) => ({ ...l, retailerName: l.retailer === "ebay" ? "eBay" : "Some Shop" })) };
  const html = draw(createElement(SealedOffers, { group: g, currency: "AUD", tcgUsd: { priceCents: 9900, url: "https://www.tcgplayer.com/product/1" } }));
  const li = /<li data-tcg-usd-row[\s\S]*?<\/li>/.exec(html)?.[0] ?? "";
  assert.match(li, /US\$99\.00|\$99\.00/);
  assert.ok(li.includes(TCGPLAYER_AU_NOTE) && />\s*(Ad|Paid link)\s*</.test(li));
  assert.doesNotMatch(li, /Best price|Cheapest/);
  assert.ok(html.indexOf(">eBay<") < html.indexOf("data-tcg-usd-row") && html.indexOf("data-tcg-usd-row") < html.indexOf("Some Shop"));
  assert.doesNotMatch(draw(createElement(SealedOffers, { group: g, currency: "AUD" })), /data-tcg-usd-row/);
  assert.match(read("components/SealedProductView.tsx"), /tcgUsd=\{own && country === "AU" \? sealedTcgUsd\(byMarket\.US\) : null\}/, "the sealed page too, Australia only");
});

test("the card page says it ships to Australia; the converted AUD row stays out of every comparison", () => {
  assert.match(read("components/CardMarketSection.tsx"), /note: tcgUsdNote\(src, country\)/);
  assert.equal(isFallbackRetailer("tcgplayer_au"), true);
});

test("Pokémon: Australia's row is US$ and display only, the reference box goes, and the extras hold live rows", () => {
  const offer = (o: object) => ({ market: "US", source: "tcgplayer" as const, priceCents: 15000, currency: "USD", shippingCents: null, url: "https://www.tcgplayer.com/product/2", title: null, inStock: true, checkedAt: seen, ...o });
  const rows = [offer({}), offer({ source: "tcgplayer_market", priceCents: 14000 }), offer({ market: "AU", source: "ebay", currency: "AUD", priceCents: 30000, url: "https://www.ebay.com.au/itm/1" })];
  const opts = { page: "/pokemon/sealed/x", surface: "quickview", now };
  const au = buildBoard("X Booster Box", rows, "AU", opts);
  assert.equal(au.tcgUsd?.priceCents, 15000);
  assert.deepEqual(au.listings.map((l) => l.source), ["ebay"]);
  assert.equal(au.headline?.source, "ebay", "a smaller US$ figure is never the headline");
  assert.equal(buildBoard("X", rows, "UK", opts).tcgUsd, null);
  const html = draw(createElement(PokemonBoardView, { board: au, preorder: false, pageType: "p", surface: "modal" }));
  assert.ok(html.includes(TCGPLAYER_AU_NOTE));
  assert.doesNotMatch(html, /TCGplayer market price/, "no separate section");

  const product = (id: number, over: object = {}) => ({ id, slug: `p${id}`, name: `P${id}`, kind: "booster-box", setId: 1, imageUrl: "https://x.test/a.jpg", active: true, ...over });
  const store = {
    products: [product(2), product(1), product(3, { setId: 9 })],
    offers: [1, 2, 3].map((id) => ({ ...offer({}), productId: id })),
  } as unknown as Parameters<typeof quickExtras>[1];
  const x = quickExtras({ id: 1, slug: "p1", name: "P1", imageUrl: null, history: [], set: null }, store, ["US", "AU"], now);
  assert.deepEqual(x.tcg.map((t) => t.slug), ["p1", "p2"], "itself first, then its set, never another set's");
  assert.deepEqual(x.ebay.AU, []);
});
