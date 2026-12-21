// Amazon card-care picks under the card and sealed price lists (owner, 2026-12-14: "we need more amazon clicks"). Exact
// product-name searches, the market's own tag and sub-tag, a Paid link label, the Associates statement, no price, US/UK/CA
// only, from 16 Dec 02:00 UTC, in the quick views with their own sub-tag (owner, 2026-12-16), never in a pop-up or dock.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AMAZON_PICKS_ON, accessoryEligible, ACCESSORY_FROM, ACCESSORY_PICKS, ACCESSORY_XMAS_UNTIL, accessoryUrl, showsAccessories } from "../src/lib/amazon-accessories";
import { AMAZON_STATEMENT, amazonFor } from "../src/lib/amazon";
import { AmazonAccessories } from "../src/components/AmazonAccessories";

(globalThis as { React?: typeof React }).React = React;
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const ON = ACCESSORY_FROM + 1000;

test("only the US, the UK and Canada, and only from 16 Dec 02:00 UTC", () => {
  for (const c of ["AU", "US", "UK", "SG", "CA", "EU"] as const) assert.equal(accessoryEligible(c, ON), ["US", "UK", "CA"].includes(c), c);
  assert.equal(AMAZON_PICKS_ON, false, "picks switched off 21 Dec");
  assert.equal(showsAccessories("US", ON), false);
  assert.equal(showsAccessories("US", ACCESSORY_FROM - 1), false);
});

test("each link: exact product-name search on the market's Amazon, its tag, the accessory sub-tag", { skip: AMAZON_PICKS_ON ? false : "picks switched off (owner, 2026-12-21)" }, () => {
  for (const c of ["US", "UK", "CA"] as const) {
    const a = amazonFor(c)!;
    for (const p of ACCESSORY_PICKS) {
      const u = new URL(accessoryUrl(c, p, ON)!);
      assert.equal(u.origin + u.pathname, `https://${a.host}/s`);
      assert.equal(u.searchParams.get("k"), p.query);
      assert.ok(p.query.split(" ").length >= 4, "a product name, never a bare keyword");
      assert.equal(u.searchParams.get("tag"), a.tag);
      assert.equal(u.searchParams.get("ascsubtag"), `rc-${c.toLowerCase()}-amazon-accessory`);
    }
  }
  assert.equal(accessoryUrl("AU", ACCESSORY_PICKS[0], ON), null);
});

test("the strip: Paid link, statement, sponsored links, no price, Christmas wording until 26 Dec; nothing outside US/UK/CA", { skip: AMAZON_PICKS_ON ? false : "picks switched off (owner, 2026-12-21)" }, () => {
  const html = renderToStaticMarkup(createElement(AmazonAccessories, { pageType: "card_detail", country: "US", now: ON }));
  assert.match(html, /Paid link/);
  assert.match(html, /Stocking stuffers/);
  assert.ok(html.includes(AMAZON_STATEMENT));
  const links = [...html.matchAll(/<a [^>]*href="(https:\/\/www\.amazon\.com\/s[^"]*)"[^>]*rel="([^"]*)"/g)];
  assert.equal(links.length, ACCESSORY_PICKS.length);
  for (const l of links) assert.match(l[2], /sponsored/);
  assert.doesNotMatch(html.replace(/href="[^"]*"/g, ""), /[$£€]\s?\d|\d+\.\d{2}/, "no price");
  assert.doesNotMatch(html, /<h[1-6]/, "no heading: the page outline is unchanged");
  const after = renderToStaticMarkup(createElement(AmazonAccessories, { pageType: "card_detail", country: "US", now: ACCESSORY_XMAS_UNTIL }));
  assert.match(after, /Protect this card/);
  assert.equal(renderToStaticMarkup(createElement(AmazonAccessories, { pageType: "card_detail", country: "AU", now: ON })), "");
  assert.equal(renderToStaticMarkup(createElement(AmazonAccessories, { pageType: "card_detail", country: "US", now: ACCESSORY_FROM - 1 })), "");
});

test("placed under the card comparison and the sealed list (never a pre-order), never in a pop-up or dock", () => {
  assert.match(src("app/card/[id]/page.tsx"), /<CardSpotlight rows=\{rows\} \/>\s*\{\/\*[^]*?\*\/\}\s*<AmazonAccessories pageType="card_detail"/);
  assert.match(src("app/sealed/[slug]/page.tsx"), /\{!preorder && <AmazonAccessories pageType="sealed"/);
  for (const f of ["components/AdDock.tsx", "components/TcgSalePopup.tsx"]) {
    try {
      assert.doesNotMatch(src(f), /AmazonAccessories/, f);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
});

test("quick views (owner, 2026-12-16): card and sealed, own sub-tag and surface, sealed never on a pre-order", { skip: AMAZON_PICKS_ON ? false : "picks switched off (owner, 2026-12-21)" }, () => {
  assert.match(src("components/QuickView.tsx"), /<AmazonAccessories pageType="quickview" placement="quickview"/);
  assert.match(src("components/SealedQuickView.tsx"), /\{!isPreorderSetCode\(group\.setCode\) && <AmazonAccessories pageType="quickview" kind="sealed" placement="quickview"/);
  for (const c of ["US", "UK", "CA"] as const) {
    const u = new URL(accessoryUrl(c, ACCESSORY_PICKS[0], ON, "quickview")!);
    assert.equal(u.searchParams.get("ascsubtag"), `rc-${c.toLowerCase()}-amazon-accessory-qv`);
  }
  const html = renderToStaticMarkup(createElement(AmazonAccessories, { pageType: "quickview", placement: "quickview", country: "US", now: ON }));
  assert.match(html, /data-amazon-accessories="quickview"/);
  assert.match(html, /ascsubtag=rc-us-amazon-accessory-qv/);
  assert.match(html, /Paid link/);
});
