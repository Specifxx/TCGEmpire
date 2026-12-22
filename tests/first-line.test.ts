// The first line under the heading (AI answers, 2026-12-22): lib/sealed-answer.ts boxLine and lastChecked, and the pages that show them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HubIntro } from "../src/components/HubIntro";
import { boxLine, endStop, lastChecked } from "../src/lib/sealed-answer";
import type { SealedGroup } from "../src/lib/sealed-import";

// tsx compiles JSX with the classic runtime (React.createElement), as in tests/products-first.test.ts.
(globalThis as { React?: typeof React }).React = React;

const read = (p: string) => readFileSync(p, "utf8");
const NOW = Date.parse("2026-12-22T09:00:00Z");
const row = (retailer: string, priceCents: number, over: Record<string, unknown> = {}) =>
  ({ retailer, retailerName: retailer, priceCents, inStock: true, lastSeen: "2026-12-22T07:10:00.000Z", url: "https://x", ...over }) as unknown as SealedGroup["listings"][number];
const line = (rows: ReturnType<typeof row>[], country: "US" | "UK" | "EU" = "US") => boxLine("Radiance booster box", rows, country, NOW);

test("the line names the box, the country's stores, the day, the price and the store", () => {
  assert.equal(line([row("Shop B", 8999), row("Shop A", 8495)]), "Cheapest Radiance booster box in US stores on 22 Dec 2026: US$84.95 at Shop A.");
  assert.equal(line([row("Shop A", 7500), row("Shop B", 7999)], "UK"), "Cheapest Radiance booster box in UK stores on 22 Dec 2026: £75.00 at Shop A.");
});

test("stores only: eBay, Amazon, TCGplayer and Cardmarket are never the cheapest store", () => {
  const rows = [row("ebay", 4230), row("amazon", 5000), row("tcgplayer", 6000), row("cardmarket", 6100), row("Shop A", 7500), row("Shop B", 7999)];
  assert.match(line(rows, "EU")!, /at Shop A\.$/);
  assert.equal(line(rows.slice(0, 4)), null);
});

test("a price no second store comes near, a sold-out row and an old read are not said", () => {
  assert.equal(line([row("Shop A", 5000), row("Shop B", 9000)]), null, "a lone low price is the likeliest misread");
  assert.equal(line([row("Shop A", 5000), row("Shop A", 5100)]), null, "the same store twice is one store");
  assert.match(line([row("Shop A", 5000, { inStock: false }), row("Shop B", 8495), row("Shop C", 8999)])!, /at Shop B\.$/);
  assert.match(line([row("Shop A", 5000, { lastSeen: "2026-12-18T07:00:00.000Z" }), row("Shop B", 8495), row("Shop C", 8999)])!, /at Shop B\.$/);
  assert.equal(line([]), null);
  assert.equal(boxLine("x", undefined, "US", NOW), null);
});

test("the day is the newest read of an open offer", () => {
  assert.equal(lastChecked([row("a", 1, { lastSeen: "2026-12-21T19:10:00.000Z" }), row("b", 1)], NOW), "22 Dec 2026");
  assert.equal(lastChecked([row("a", 1, { inStock: false })], NOW), null);
});

test("a shop's name that ends in a full stop ends the sentence", () => {
  assert.equal(endStop("MasterSet Co."), "MasterSet Co.");
  assert.equal(endStop("Roll N Play"), "Roll N Play.");
  assert.match(line([row("MasterSet Co.", 8495), row("Shop B", 8999)])!, /at MasterSet Co\.$/);
  for (const f of ["src/lib/sealed-answer.ts", "src/lib/card-answer.ts"]) assert.doesNotMatch(read(f), /retailerName\}\. /, f);
});

test("the home pages, /sealed, Radiance and Legacy say it straight after the heading", () => {
  const hero = read("src/components/home/CinematicHero.tsx");
  assert.match(hero, /Buy Riftbound cards at the best price\. \{answer \? `\$\{answer\} ` : null\}Price check any card/);
  assert.match(read("src/app/page.tsx"), /answer=\{await getHomeBoxLine\(country\)\}/);
  assert.match(read("src/components/home/RegionHome.tsx"), /answer=\{await getHomeBoxLine\(region\)\}/);
  assert.match(read("src/app/sealed/page.tsx"), /<HubIntro path="\/sealed" lead=\{<MarketSlots slots=\{await getBoxLines\(\)\} \/>\} \/>/);
  assert.match(read("src/app/radiance-preorders/page.tsx"), /boxLine\("Radiance booster box", boxGroup\?\.listings, country, now\) \?\? "Radiance is out\."/);
  assert.match(read("src/app/legacy-preorders/page.tsx"), /last checked by RiftCompare on \$\{checked\}\. Sold-out stores are left out\./);
});

test("the lead stands inside the intro's first, clamped paragraph, so the page never grows or moves", () => {
  const html = renderToStaticMarkup(createElement(HubIntro, { path: "/sealed", lead: "Cheapest Radiance booster box." }));
  assert.match(html, /<p>Cheapest Radiance booster box\. Booster boxes, packs/);
  assert.equal((html.slice(0, html.indexOf("<details")).match(/<p>/g) ?? []).length, 1);
});

test("the two set pages' tiles leave eBay and Amazon out of 'from'", () => {
  for (const f of ["src/app/radiance-preorders/page.tsx", "src/app/legacy-preorders/page.tsx"])
    assert.match(read(f), /g\.listings\.filter\(\(l\) => !isAdMarketRow\(l\.retailer\) && offerStock\(l, now\) === "open"\)/, f);
});
