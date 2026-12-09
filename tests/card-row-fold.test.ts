// Long price lists on the card page (owner, 2026-12-09; src/lib/row-filter.ts): from 13 in-stock store rows the comparison shows a
// tools bar, the cheapest ten rows and "Show all N"; every row stays in the server HTML (folded rows carry the `hidden` utility),
// so the page's content and Product markup are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import type { MarketRow } from "../src/lib/market-rows";
import { DEFAULT_COUNTRY } from "../src/lib/country";

(globalThis as { React?: typeof React }).React = React;

const row = (retailer: string, priceCents: number, extra: Partial<MarketRow> = {}): MarketRow => ({
  id: `r-${retailer}`,
  country: DEFAULT_COUNTRY,
  retailer,
  retailerName: retailer.toUpperCase(),
  priceCents,
  ship: null,
  condition: "NM",
  isFoil: false,
  inStock: true,
  lastSeen: new Date().toISOString(),
  buyHref: `https://${retailer}.example/p`,
  policyUrl: null,
  ...extra,
});

const render = async (rows: MarketRow[]) => {
  const { CardPriceComparison } = await import("../src/components/CardMarketSection");
  const { CountryProvider } = await import("../src/components/CountryProvider");
  const err = console.error;
  console.error = () => {};
  try {
    const router = { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} };
    const el = createElement(CountryProvider, { initial: DEFAULT_COUNTRY, children: createElement(CardPriceComparison, { rows, cardId: "c1", displayName: "Card", ebaySearch: {} }) });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router as any }, createElement(PathnameContext.Provider, { value: "/card/c1" }, createElement(SearchParamsContext.Provider, { value: new URLSearchParams() }, el))));
  } finally {
    console.error = err;
  }
};
const li = (html: string, host: string) => {
  const at = html.indexOf(`${host}.example`);
  const start = html.lastIndexOf("<li", at);
  return html.slice(start, html.indexOf(">", start));
};

test("a long list: the tools bar, the cheapest ten rows shown, the rest in the HTML but hidden, Show all", async () => {
  const rows = Array.from({ length: 16 }, (_, i) => row(`s${i}`, 500 + i * 10));
  const html = await render(rows);
  assert.match(html, /data-row-tools/);
  assert.match(html, /placeholder="Find a store \(16\)"/);
  assert.doesNotMatch(html, />In stock</, "no In stock chip: sold-out stores are listed apart on this page");
  for (let i = 0; i < 16; i++) assert.ok(html.includes(`s${i}.example`), `s${i} stays in the HTML`);
  for (let i = 0; i < 10; i++) assert.doesNotMatch(li(html, `s${i}`), /\bhidden\b/, `s${i} shown`);
  for (let i = 10; i < 16; i++) assert.match(li(html, `s${i}`), /\bhidden\b/, `s${i} folded`);
  assert.match(html, /Show all 16 in-stock stores/);
});

test("a short list is drawn as before, with no tools", async () => {
  const html = await render(Array.from({ length: 12 }, (_, i) => row(`s${i}`, 500 + i)));
  assert.doesNotMatch(html, /data-row-tools|Show all/);
});

test("the sealed page folds its store rows the same way; every row stays in the HTML; eBay above the tools", async () => {
  const { SealedOffers } = await import("../src/components/SealedQuickView");
  const { CountryProvider } = await import("../src/components/CountryProvider");
  const now = new Date().toISOString();
  const listings = [
    ...Array.from({ length: 14 }, (_, i) => ({ retailer: `s${i}`, retailerName: `S${i}`, priceCents: 10000 + i * 100, url: `https://s${i}.example/p`, inStock: true, lastSeen: now })),
    ...Array.from({ length: 3 }, (_, i) => ({ retailer: `x${i}`, retailerName: `X${i}`, priceCents: 9000, url: `https://x${i}.example/p`, inStock: false, lastSeen: now })),
  ];
  const group = { groupKey: "OGN|Booster Box", name: "Origins Booster Box", productType: "Booster Box", setCode: "OGN", imageUrl: null, lowestPriceCents: 10000, storeCount: 14, msrpCents: null, atMsrp: false, overMsrpPct: null, firstSeenAt: null, listings };
  const router = { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} };
  const draw = (source: "sealed-page" | "sealed-quickview") => {
    const err = console.error;
    console.error = () => {};
    try {
      const el = createElement(CountryProvider, { initial: DEFAULT_COUNTRY, children: createElement(SealedOffers, { group, currency: "USD", source }) });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router as any }, createElement(PathnameContext.Provider, { value: "/sealed/x" }, createElement(SearchParamsContext.Provider, { value: new URLSearchParams() }, el))));
    } finally {
      console.error = err;
    }
  };
  const html = draw("sealed-page");
  assert.ok(html.indexOf("ebay") < html.indexOf("data-row-tools"), "the eBay row leads, above the tools");
  for (let i = 0; i < 14; i++) assert.ok(html.includes(`s${i}.example`), `s${i} in the HTML`);
  for (let i = 0; i < 10; i++) assert.doesNotMatch(li(html, `s${i}`), /\bhidden\b/, `s${i} shown`);
  for (let i = 10; i < 14; i++) assert.match(li(html, `s${i}`), /\bhidden\b/, `s${i} folded`);
  for (let i = 0; i < 3; i++) assert.match(li(html, `x${i}`), /\bhidden\b/, `sold-out x${i} behind In stock, still in the HTML`);
  assert.match(html, /Show all 14 in-stock stores/);
  assert.doesNotMatch(draw("sealed-quickview"), /data-row-tools/, "the quick view is unchanged");
});
