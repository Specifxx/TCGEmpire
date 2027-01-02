import test from "node:test";
import assert from "node:assert/strict";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { ebaySealedQuery, ebaySearchUrl, riftboundEbayQuery } from "../src/lib/affiliate";
import { CURRENT_SET_WINDOW_DAYS, isCurrentSetCode } from "../src/lib/constants";
import { offerStock } from "../src/lib/sealed-offers";
import type { SealedGroup } from "../src/lib/sealed-import";
import { PreorderPriceTable } from "../src/components/PreorderPriceTable";
import { RadianceEbayPanel } from "../src/components/RadianceEbayPanel";
import { withRadianceUpcoming } from "./helpers/upcoming-set";

// ─────────────────────────────────────────────────────────────────────────────
// Pushing eBay clicks, P1: the Radiance pre-order funnel, sealed, articles and
// the policy copy (2026-09-26, "Pushing eBay clicks" in DECISIONS.md).
//
// The owner asked for more eBay clicks, including where a store is cheaper. The
// settled position: eBay gets more places OUTSIDE every ranked comparison and a
// clearer look inside it, but a ranking never moves, a true figure is never
// hidden, eBay is never called cheaper, and every eBay link carries its
// disclosure. This file pins each placement to that position.
// ─────────────────────────────────────────────────────────────────────────────

// tsx compiles JSX with the classic runtime (React.createElement), as in
// tests/radiance-preorders-correctness.test.ts.
(globalThis as { React?: typeof React }).React = React;

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
/** Source with // and {/* *\/} comments removed, so prose about a rule never trips it. */
const code = (p: string) =>
  read(p)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
const nkw = (href: string) => new URL(href.replace(/&amp;/g, "&")).searchParams.get("_nkw") ?? "";
const customid = (href: string) => new URL(href.replace(/&amp;/g, "&")).searchParams.get("customid") ?? "";

// ── 1. ebaySealedQuery ──────────────────────────────────────────────────────

test("ebaySealedQuery: a booster box also finds UK/EU 'Booster Display' titles", () => {
  assert.equal(ebaySealedQuery("Radiance Booster Box", "Booster Box"), "Riftbound Radiance Booster (box,display)");
  assert.equal(ebaySealedQuery("radiance booster box", "Booster Box"), "Riftbound radiance booster (box,display)");
  assert.equal(ebaySealedQuery("Radiance BOOSTER  BOX", "Booster Box"), "Riftbound Radiance BOOSTER (box,display)");
  // "Riftbound" exactly once, as riftboundEbayQuery guarantees.
  assert.equal(ebaySealedQuery("Riftbound Origins Booster Box", "Booster Box"), "Riftbound Origins Booster (box,display)");
  // A box already titled "Display" has nothing to widen.
  assert.equal(ebaySealedQuery("Vendetta Booster Display", "Booster Box"), "Riftbound Vendetta Booster Display");
});

test("ebaySealedQuery: every other product type is riftboundEbayQuery(name), unchanged", () => {
  for (const [name, type] of [
    ["Radiance Booster Pack", "Booster Pack"],
    ["Radiance Vault Bundle", "Bundle"],
    ["Radiance Booster Box Case", "Booster Case"],
    ["Radiance Showdown Decks", "Showdown Decks"],
  ]) {
    assert.equal(ebaySealedQuery(name, type), riftboundEbayQuery(name), `${type} must not be rewritten`);
  }
});

test("ebaySealedQuery: the OR group survives the affiliate URL builder", () => {
  // riftboundEbayQuery drops commas; ebaySealedQuery must add its own after it.
  const href = ebaySearchUrl("UK", ebaySealedQuery("Radiance Booster Box", "Booster Box"), "preorders-box");
  assert.match(href, /^https:\/\/www\.ebay\.co\.uk\/sch\//);
  assert.equal(nkw(href), "Riftbound Radiance Booster (box,display)");
  assert.match(customid(href), /preorders-box/);
});

// ── 2. isCurrentSetCode ─────────────────────────────────────────────────────

test("isCurrentSetCode: unreleased, or released within the window", () => {
  assert.equal(CURRENT_SET_WINDOW_DAYS, 45);
  // Radiance before its 23 Oct 2026 release, as it was flagged then
  // (helpers/upcoming-set.ts): a pre-order set is current.
  withRadianceUpcoming(() => {
    assert.equal(isCurrentSetCode("RAD", new Date("2026-09-26T12:00:00Z")), true);
  });
  // …and after it, for 45 days, counted from the start of release day in
  // Australia (streetDateStartMs: 22 Oct 13:00 UTC).
  assert.equal(isCurrentSetCode("RAD", new Date("2026-10-23T12:00:00Z")), true);
  assert.equal(isCurrentSetCode("RAD", new Date("2026-12-06T13:00:00Z")), true, "day 45");
  assert.equal(isCurrentSetCode("RAD", new Date("2026-12-06T13:00:01Z")), false, "past day 45");
  // Vendetta (31 Jul 2026, so from 30 Jul 13:00 UTC): current through 13 Sep
  // 13:00 UTC (14 Sep in Sydney), not on 26 Sep.
  assert.equal(isCurrentSetCode("VEN", new Date("2026-08-20T00:00:00Z")), true);
  assert.equal(isCurrentSetCode("VEN", new Date("2026-09-13T12:00:00Z")), true);
  assert.equal(isCurrentSetCode("VEN", new Date("2026-09-14T00:00:00Z")), false);
  assert.equal(isCurrentSetCode("VEN", new Date("2026-09-26T00:00:00Z")), false);
});

test("isCurrentSetCode: undated, unknown and empty codes are not current", () => {
  const now = new Date("2026-09-26T00:00:00Z");
  assert.equal(isCurrentSetCode("OGN", now), false, "a released set with no releasedOn");
  assert.equal(isCurrentSetCode("XYZ", now), false);
  assert.equal(isCurrentSetCode("", now), false);
  assert.equal(isCurrentSetCode(null, now), false);
  assert.equal(isCurrentSetCode(undefined, now), false);
});

// ── 3. PreorderPriceTable: presentation changes, ranking untouched ──────────

const NOW = Date.parse("2026-09-26T12:00:00Z");
type Listing = SealedGroup["listings"][number];
const L = (retailer: string, priceCents: number, inStock: boolean, url = `https://${retailer}.example/p`): Listing => ({
  retailer,
  retailerName: retailer,
  priceCents,
  url,
  inStock,
  lastSeen: new Date(NOW - 2 * 3600_000).toISOString(),
});
function group(groupKey: string, name: string, listings: Listing[]): SealedGroup {
  const open = listings.filter((l) => offerStock(l, NOW) === "open");
  return {
    groupKey,
    name,
    productType: groupKey.split("|")[1],
    setCode: "RAD",
    imageUrl: null,
    lowestPriceCents: open.length ? Math.min(...open.map((l) => l.priceCents)) : null,
    storeCount: new Set(open.map((l) => l.retailer)).size,
    msrpCents: null,
    atMsrp: false,
    overMsrpPct: null,
    firstSeenAt: null,
    listings,
  };
}
const BOX = group("RAD|Booster Box", "Radiance Booster Box", [
  L("gamenerdz", 12997, true),
  L("ebay_us", 19000, true, "https://www.ebay.com/itm/123"),
  L("tcgplayer", 22658, true, "https://www.tcgplayer.com/product/1"),
  L("manyrealms", 11999, false),
]);
const PACK = group("RAD|Booster Pack", "Radiance Booster Pack", [L("punkouter", 699, false)]);
const render = (page?: "/radiance-preorders" | "/sets/radiance", groups = [BOX, PACK]) =>
  renderToStaticMarkup(createElement(PreorderPriceTable, { groups, country: "US", currency: "USD", now: NOW, page }));
const section = (html: string, key: string) =>
  html.match(new RegExp(`<section[^>]*data-group="${key.replace("|", "\\|")}"[\\s\\S]*?</section>`))?.[0] ?? "";

// REVERSED 2026-10-15 (owner: "move all the eBay rows to the top, even though it
// is the most expensive"). This test used to pin "eBay where its price puts it".
// It now pins the new order AND the three things that keep it honest: the
// headline is still the cheapest open offer from anyone, the dearer eBay row
// still shows its "+N%", and the store rows below keep their price order.
test("pre-order table: open TCGplayer, then eBay lead each product; stores follow in price-and-stock order", () => {
  const box = section(render(), "RAD|Booster Box");
  const rows = [...box.matchAll(/<li data-stock="(\w+)"[\s\S]*?<\/li>/g)].map(
    (m) => `${m[0].match(/truncate text-sm[^"]*">([^<]+)</)?.[1]}:${m[1]}`,
  );
  // Sold-out rows are left out since 2026-10-19 (owner: "make sure they're removed").
  assert.deepEqual(rows, ["tcgplayer:open", "ebay_us:open", "gamenerdz:open"]);
  assert.match(box, /1 sold out or unconfirmed, not shown/);
  assert.doesNotMatch(box.split("</summary>")[0], /gamenerdz/, "no store is named above the rows (owner, 2026-12-30)");
  // The true figure stays on the dearer eBay row.
  const ebayRow = box.match(/<li data-stock="open"[\s\S]*?ebay_us[\s\S]*?<\/li>/)?.[0] ?? "";
  assert.match(ebayRow, />\+46%</);
});

test("pre-order table: an open eBay row reads 'View on eBay' with the stores' ghost button (owner, 2026-11-01); stores unchanged", () => {
  const box = section(render(), "RAD|Booster Box");
  const li = (store: string) => box.match(new RegExp(`<li data-stock="\\w+"[^>]*>(?:(?!</li>)[\\s\\S])*?>${store}<[\\s\\S]*?</li>`))?.[0] ?? "";
  assert.match(li("ebay_us"), /class="btn-ghost px-2\.5 py-1 text-xs[^"]*"[^>]*>View on eBay</);
  assert.doesNotMatch(li("ebay_us"), /class="btn-ebay /, "never the one FILLED button in a ghost list");
  assert.match(li("gamenerdz"), /class="btn-ghost px-2\.5 py-1 text-xs[^"]*"[^>]*>Pre-order</);
  assert.doesNotMatch(li("manyrealms"), /btn-/, "sold-out rows keep no button emphasis");
});

test("pre-order table: every paid row carries the Paid link tag, a plain store row does not", () => {
  const box = section(render(), "RAD|Booster Box");
  const li = (store: string) => box.match(new RegExp(`<li data-stock="\\w+"[^>]*>(?:(?!</li>)[\\s\\S])*?>${store}<[\\s\\S]*?</li>`))?.[0] ?? "";
  assert.match(li("ebay_us"), />Paid link</);
  assert.match(li("tcgplayer"), />Paid link</);
  assert.doesNotMatch(li("gamenerdz"), /Paid link/);
});

test("pre-order table: the per-product eBay search sits right under TCGplayer's open row, tinted eBay blue, a search with no Paid link tag", () => {
  // 2026-10-19 (owner: "have the ebay link at the very top of the price rows and
  // make it look similar to a price row except different colour. And get rid of
  // the Paid link").
  const box = section(render(), "RAD|Booster Box");
  const search = box.indexOf("data-ebay-search");
  const ulStart = box.indexOf("<ul", search);
  assert.ok(search > 0 && search < ulStart, "above the ranked rows, inside the product's <section>");
  const above = [...box.slice(0, search).matchAll(/truncate text-sm[^"]*">([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(above, ["tcgplayer"], "only TCGplayer's open row is above it (owner, 2027-01-02)");
  const line = box.slice(search, ulStart);
  assert.doesNotMatch(line, />Paid link</);
  assert.match(line, /bg-sky-500\/10 px-4 py-2\.5/, "a row's shape, eBay's tint");
  assert.match(line, /Search eBay for Radiance Booster Box/);
  assert.match(line, /eBay may have a lower price/);
  assert.doesNotMatch(line, /US\$\d/, "a search names no price");
  const href = line.match(/href="([^"]+)"/)?.[1] ?? "";
  assert.equal(nkw(href), "Riftbound Radiance Booster (box,display)");
  assert.match(customid(href), /preorders-product/);
  assert.match(line, /class="btn-ebay-ghost shrink-0/);
  const pack = section(render(), "RAD|Booster Pack");
  assert.match(pack, /Sold out everywhere/);
  assert.equal(nkw(pack.slice(pack.indexOf("data-ebay-search")).match(/href="([^"]+)"/)?.[1] ?? ""), "Riftbound Radiance Booster Pack");
});

test("pre-order table: the hub reports its own EPN source", () => {
  const hub = section(render("/sets/radiance"), "RAD|Booster Box");
  const href = hub.slice(hub.indexOf("data-ebay-search")).match(/href="([^"]+)"/)?.[1] ?? "";
  assert.match(customid(href), /set-hub-product/);
});

test("pre-order table: the footnote says what is paid and what is ranked, with the network disclosure", () => {
  const html = render();
  assert.match(html, /Every price above is a <strong[^>]*>pre-order<\/strong>/, "the pre-order paragraph stays");
  assert.match(html, /Links marked (?:&ldquo;|“)Paid link(?:&rdquo;|”), and the blue (?:&ldquo;|“)Search eBay(?:&rdquo;|”) row in each product,\s+earn us a commission/);
  // The pinned eBay rows are disclosed as pinned, paid and often dearer; the
  // neutrality claim now covers only what is still neutral.
  assert.match(html, /Open TCGplayer and eBay listings are shown first in each product\. They are paid links\s+and are often not the cheapest/);
  assert.match(html, /Every other row is sorted purely by price, whether it pays us or not, and only offers open at our last check are listed\./);
  assert.doesNotMatch(html, /Every row above is sorted purely by price/, "no longer true of this table");
  assert.match(html, /rows are searches of eBay, not ranked results\./);
  assert.match(html, /as an eBay Partner Network affiliate and a TCGplayer affiliate/);
  assert.doesNotMatch(html, /Some store links above are affiliate links/);
});

// ── 4. "Also on eBay": /radiance-preorders and the hub ──────────────────────

test("'Also on eBay' renders four labelled searches, each with Riftbound and its own source", () => {
  const html = renderToStaticMarkup(
    createElement(RadianceEbayPanel, { country: "UK", pageType: "radiance_preorders", besideRanking: true }),
  );
  assert.match(html, /<h2[^>]*>Also on eBay<\/h2>/);
  // "price ranking" retired 2026-10-15: the table above now pins open eBay
  // listings first, so it is no longer a pure price ranking to be "separate" from.
  assert.match(html, /Searches of eBay UK, separate from the listings above\./);
  assert.doesNotMatch(html, /price ranking/);
  assert.match(html, />Paid link</);
  assert.match(html, /as an eBay Partner Network affiliate/);
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(hrefs.length, 4);
  for (const h of hrefs) {
    assert.match(h, /^https:\/\/www\.ebay\.co\.uk\//);
    assert.match(nkw(h), /\bRiftbound\b/);
  }
  assert.deepEqual(
    hrefs.map((h) => customid(h).replace(/^rc-uk-/, "").replace(/-search$/, "")),
    ["preorders-singles", "preorders-box", "preorders-bundle", "preorders-released-sealed"],
  );
  assert.match(html, /Search eBay UK for Radiance singles/);
  assert.match(html, /Search eBay UK for booster boxes from earlier sets/);
  // Nothing claims a price, a stock level, or a guarantee.
  assert.doesNotMatch(html, /cheaper|in stock|guarantee/i);
});

test("'Also on eBay' drops 'separate from the ranking above' where there is no ranking above", () => {
  const html = renderToStaticMarkup(
    createElement(RadianceEbayPanel, { country: "US", pageType: "set_hub", besideRanking: false }),
  );
  assert.match(html, /Searches of eBay\. eBay sellers set their own prices and dispatch dates/);
  const ids = [...html.matchAll(/href="([^"]+)"/g)].map((m) => customid(m[1]));
  assert.ok(ids.every((id) => /set-hub-(singles|box|bundle|released-sealed)/.test(id)), ids.join(" "));
});

test("the released-sets search is a cross-sell: hidden for ad-free members", () => {
  const src = read("src/components/RadianceEbayPanel.tsx");
  assert.match(src, /from earlier sets`,\s*href: [^\n]+\n\s*promo: true,/);
});

test("/radiance-preorders: no strip above the table, panel under it in every state, then the capture", () => {
  const src = read("src/app/radiance-preorders/page.tsx");
  const table = src.indexOf("<PreorderPriceTable ");
  const empty = src.indexOf("No Radiance stock tracked in your market yet");
  const panel = src.indexOf('<RadianceEbayPanel country={country} pageType="radiance_preorders"');
  const capture = src.indexOf('<div id="notify"');
  // The "Prefer eBay?" strip went on 2026-10-19 (owner): each product opens with its own eBay row.
  assert.doesNotMatch(src, /variant="strip"|Prefer eBay\?/);
  assert.ok(table > 0 && table < empty && empty < panel, "the panel follows the table AND the empty-state card");
  assert.ok(panel < capture, "…and precedes the release-day capture");
  assert.match(src, /\n\s*\)\}\n\n(?:\s*\{\/\*[\s\S]*?\*\/\}\n)?\s*<RadianceEbayPanel /);
  assert.match(src, /<PreorderPriceTable groups=\{listed\} country=\{country\} currency=\{currency\} page="\/radiance-preorders" released=\{!stillUpcoming\} \/>/);
  assert.doesNotMatch(src, /each sorted cheapest first/);
});

test("RadianceHub: the same panel directly under its table and its empty state", () => {
  const src = read("src/components/sets/RadianceHub.tsx");
  const table = src.indexOf("<PreorderPriceTable ");
  const empty = src.indexOf("No Radiance pre-orders are tracked in your market yet.");
  const panel = src.indexOf('<RadianceEbayPanel country={country} pageType="set_hub"');
  const timeline = src.indexOf("Release timeline</h3>");
  assert.ok(table > 0 && table < empty && empty < panel && panel < timeline);
  assert.match(src, /<PreorderPriceTable groups=\{listed\} country=\{country\} currency=\{currency\} page="\/sets\/radiance" \/>/);
});

// ── 5. The pre-order CTA's eBay line ─────────────────────────────────────────

test("pre-order CTA: an eBay line on the 'section' placement only, beside the link, never inside it", () => {
  const view = read("src/components/RadiancePreorderCtaView.tsx");
  const linkOpen = view.indexOf("<Link");
  const linkClose = view.indexOf("</Link>");
  const line = view.indexOf("{placement === \"section\" && <RadianceCtaEbayLine />}");
  const signup = view.indexOf("{withSignup && (");
  assert.ok(linkOpen > 0 && linkClose > linkOpen, "the internal link is still there");
  assert.ok(line > linkClose && line < signup, "after the </Link>, before the signup");
  assert.doesNotMatch(view.slice(linkOpen, linkClose), /RadianceCtaEbayLine|OutboundLink/, "not nested in the <Link>");
  // Nothing else in the view renders it: "top" stays internal-only.
  assert.equal((view.match(/<RadianceCtaEbayLine/g) ?? []).length, 1);
  // The pinned funnel measurement and href are unchanged.
  assert.match(view, /href="\/radiance-preorders"/);
  assert.match(view, /onClick=\{\(\) => trackEvent\("preorder_cta_click", \{ placement,/);
});

test("pre-order CTA: the eBay line is a disclosed, measured search that follows the visitor's market", () => {
  const view = read("src/components/RadiancePreorderCtaView.tsx");
  const fn = view.slice(view.indexOf("export function RadianceCtaEbayLine"));
  assert.match(fn, /const \{ country \} = useCountry\(\);/);
  // After release the line says "singles", so it searches singles only (review, 2026-09-26).
  assert.match(fn, /href=\{ebaySearchUrl\(country, released \? RADIANCE_SINGLES_QUERY : "Riftbound Radiance", "preorder-cta"\)\}/);
  assert.match(view, /const RADIANCE_SINGLES_QUERY = "Riftbound Radiance -booster -display -case";/);
  assert.match(fn, /retailer="ebay_search"/);
  assert.match(fn, /surface="preorder_cta_ebay"/);
  // Articles only: on /sets/radiance the hub's own "Also on eBay" panel sits a
  // few lines below, so the line steps aside there rather than doubling up.
  assert.match(fn, /if \(pathname\.startsWith\("\/sets\/"\)\) return null;/);
  assert.match(fn, /pageType="article"/);
  assert.match(fn, /Or search \$\{label\} for Radiance singles and sealed →/);
  assert.match(fn, /Or search \$\{label\} for Radiance singles →/);
  assert.match(fn, /className="tap-link min-h-11 text-sm text-sky-300/);
  assert.ok(fn.indexOf("<AffiliateDisclosure partner=\"ebay\"") > fn.indexOf("</OutboundLink>"), "disclosure directly under it");
});

test("pre-order CTA after release: the section placement keeps a singles-only eBay line, outside the link", () => {
  const cta = read("src/components/RadiancePreorderCta.tsx");
  const branch = cta.slice(cta.indexOf("if (!isBeforeRadianceRelease()) {"), cta.indexOf("const prices ="));
  assert.ok(branch.indexOf("</Link>") < branch.indexOf('{placement === "section" && <RadianceCtaEbayLine released />}'));
  assert.match(branch, /href="\/sets\/radiance#price-guide"/);
});

// ── 6. Articles ─────────────────────────────────────────────────────────────

test("article end: 'Search eBay for Radiance' beside the comparison, ghost weight, disclosed", () => {
  const view = read("src/components/ArticleView.tsx");
  const start = view.indexOf('article.tags.includes("radiance") && authoredCta.href !== "/radiance-preorders" && (');
  const end = view.indexOf("</section>", start);
  const block = view.slice(start, end);
  assert.ok(start > 0);
  const compare = block.indexOf("Compare Radiance preorder prices</Link>");
  const ebay = block.indexOf("<EbayCountryLink");
  assert.ok(compare > 0 && ebay > compare, "the store comparison stays first and primary");
  // From release day the same block's primary is the set's live card prices.
  const released = block.indexOf('See Radiance card prices</Link>');
  assert.ok(released > 0 && ebay > released, "after release, still a store comparison first");
  assert.match(block, /source="article-preorder-end"/);
  assert.match(block, /label="Search \{ebay\} for Radiance"/);
  assert.match(block, /surface="preorder_cta_ebay"/);
  assert.match(block, /pageType="article"/);
  assert.match(block, /className="btn-ebay-ghost max-w-full text-center"/);
  assert.ok(block.indexOf('<AffiliateDisclosure partner="ebay"') > ebay, "its disclosure inside the same section, under it");
});

test("EbayCountryLink localises on the client and always names the game", () => {
  const src = read("src/components/EbayCountryLink.tsx");
  assert.match(src, /^"use client";/);
  assert.match(src, /href=\{ebaySearchUrl\(country, riftboundEbayQuery\(query\), source\)\}/);
  assert.match(src, /label\.replace\("\{ebay\}", ebayLabel\(country\)\)/);
  assert.doesNotMatch(code("src/components/EbayCountryLink.tsx"), /cookies\(|headers\(/);
});

test("gallery eBay searches: small current-set galleries only, never the filterable tracker or a tile", () => {
  const view = read("src/components/ArticleView.tsx");
  assert.match(view, /const GALLERY_EBAY_MIN = 2;/);
  assert.match(view, /const GALLERY_EBAY_MAX = 6;/);
  const gate = view.slice(view.indexOf("function galleryHasEbaySearch"), view.indexOf("function EmbedGallery"));
  assert.match(gate, /!embed\.filterable &&/);
  assert.match(gate, /cards\.length >= GALLERY_EBAY_MIN &&/);
  assert.match(gate, /cards\.length <= GALLERY_EBAY_MAX &&/);
  assert.match(gate, /cards\.every\(\(c\) => isCurrentSetCode\(c\.setCode\)\)/);
  const gallery = view.slice(view.indexOf("function EmbedGallery"), view.indexOf("// \"Recommended reads\""));
  // Under the grid, inside the gallery's section.
  assert.ok(gallery.indexOf("<CardTile ") < gallery.indexOf("<EbayCardSearchRow"));
  assert.match(gallery, /galleryHasEbaySearch\(embed, cards\) && \(\s*<EbayCardSearchRow names=\{cards\.map\(\(c\) => c\.name\)\} source="gallery-card" pageType="article" \/>/);
  assert.doesNotMatch(read("src/components/CardTile.tsx"), /EbayCardSearchRow|ebaySearchUrl/);
  assert.doesNotMatch(read("src/components/FilterableCardGallery.tsx"), /EbayCardSearchRow/);
});

test("gallery eBay row: one search per card, Riftbound in each query, disclosure under it", () => {
  const src = read("src/components/EbayCountryLink.tsx");
  const row = src.slice(src.indexOf("export function EbayCardSearchRow"));
  assert.match(row, /names\.map\(\(n\) => \[riftboundEbayQuery\(n\), n\]\)/);
  assert.match(row, /Search \{ebayLabel\(country\)\}:/);
  assert.match(row, /retailer="ebay_search"/);
  assert.match(row, /surface="ebay_search"/);
  assert.match(row, /cardName=\{name\}/);
  assert.match(row, /\{clash \? name : short\} →/);
  assert.ok(row.indexOf("<AffiliateDisclosure partner=\"ebay\"") > row.indexOf("</OutboundLink>"));
});

// ── 7–8. Shop strip, sealed ─────────────────────────────────────────────────

test("the article shop strip's eBay chip is eBay blue — gold is Premium's", () => {
  const src = code("src/components/ArticleShopStrip.tsx");
  assert.doesNotMatch(src, /gold/);
  assert.match(src, /chip bg-\[#0064d2\]\/20 [^"]*text-sky-300">eBay</);
});

test("sealed: the quick view names the game, and /sealed's set search follows the newest released set", () => {
  const qv = read("src/components/SealedQuickView.tsx");
  assert.match(qv, /const ebayQuery = riftboundEbayQuery\(group\.name\);/);
  assert.match(qv, /ebaySearchUrl\(country, ebayQuery, "sealed-quickview"\)/);
  const page = read("src/app/sealed/page.tsx");
  assert.doesNotMatch(code("src/app/sealed/page.tsx"), /"Vendetta sealed"|"Riftbound Vendetta sealed"/);
  assert.match(page, /const current = newestReleasedSet\(now\);/);
  assert.match(page, /label: `\$\{current\.name\} sealed`, q: riftboundEbayQuery\(`\$\{current\.name\} sealed`\)/);
  // The rows are drawn in the browser since 2026-11-05 (the page is one CDN copy for every market).
  assert.match(read("src/components/SealedMarketplaceSearches.tsx"), /ebaySearchUrl\(country, x\.q, "sealed-page"\)/);
  // Every literal query names the game.
  for (const m of page.matchAll(/\bq: "([^"]+)"/g)) assert.match(m[1], /^Riftbound\b/, m[1]);
  // Nothing on the page says eBay or Amazon is cheaper.
  assert.doesNotMatch(code("src/app/sealed/page.tsx"), /better\s+prices/);
});

// ── 9. Policy copy ──────────────────────────────────────────────────────────

test("policy copy: the promise is the ORDER of a ranked comparison, and the eBay promotion is disclosed", () => {
  // AMENDED 2026-10-15 (the pre-order table) and 2026-10-27 (owner: eBay and
  // TCGplayer first in every price list, DECISIONS.md "eBay and TCGplayer lead
  // every price list"). Every page that makes a promise about order names the
  // pin, prices are never affected, and no absolute that is no longer true
  // survives in visible copy.
  const policy = code("src/app/editorial-policy/page.tsx");
  assert.match(policy, /None of it affects the prices we show\. It affects the order of a comparison in one labelled\s+way/);
  assert.match(policy, /shows TCGplayer and eBay, our affiliate partners, first,\s+marked as paid links/);
  assert.match(policy, /Every store below them is ranked by item price, with known postage\s+breaking ties;/);
  assert.match(policy, /the headline price is always the\s+cheapest offer from anyone/);
  assert.match(policy, /eBay buttons use eBay&apos;s own colour/);
  assert.doesNotMatch(policy, /price and postage alone/);
  assert.doesNotMatch(policy, /None of it affects the prices we show or the order of any ranked comparison\./, "no longer true");
  assert.doesNotMatch(policy, /its position and price are unchanged/, "no longer true");

  const about = code("src/app/about/page.tsx");
  assert.match(about, /With one labelled exception, none of that money buys a position\./);
  assert.match(about, /TCGplayer and eBay,\s+our affiliate partners, are shown first in every price comparison/);
  assert.doesNotMatch(about, /full stop/, "an absolute that is no longer absolute");

  assert.match(code("src/app/privacy/page.tsx"), /TCGplayer and eBay are shown first\s+in each price comparison/);
  assert.doesNotMatch(code("src/app/privacy/page.tsx"), /This\s+never affects the prices we show or the order in which a price comparison is ranked\./, "no longer true");
  assert.match(code("src/app/terms/page.tsx"), /TCGplayer and eBay, our affiliate partners, are shown first in each price\s+comparison/);
  assert.doesNotMatch(code("src/app/terms/page.tsx"), /None of these affects the prices we show\s+or the order in which results are ranked\./);
  assert.match(code("src/app/methodology/page.tsx"), /A card&rsquo;s comparison starts with eBay and TCGplayer/);
  assert.doesNotMatch(code("src/app/methodology/page.tsx"), /nothing is moved up or down for money/, "no longer true");
});


// ── Repo-wide: no guarantee claims about eBay's programmes ───────────────────

// Premium's own 30-day money-back guarantee (owner, 2026-12-16) is ONE constant in lib/premium-plan-copy.ts, used by name;
// no page writes "money back" itself, so an eBay guarantee still cannot slip in.
test("no page or component claims an eBay guarantee or buyer protection", () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name) && /money.?back|buyer protection/i.test(readFileSync(p, "utf8").replace(/MONEY_BACK_(LINE|DAYS)/g, ""))) offenders.push(p);
    }
  };
  walk(join(process.cwd(), "src/components"));
  walk(join(process.cwd(), "src/app"));
  assert.deepEqual(offenders, []);
});

// After release (2026-10-24, DECISIONS.md "/radiance-preorders becomes the
// Radiance prices page"): the same table, but open rows are in-stock offers.
test("released PreorderPriceTable labels open rows in stock, never pre-order", () => {
  const html = renderToStaticMarkup(
    createElement(PreorderPriceTable, { groups: [BOX, PACK], country: "US", currency: "USD", now: NOW, released: true }),
  );
  assert.match(html, /In stock/);
  assert.match(html, />Buy</);
  assert.doesNotMatch(html, /Pre-order open|taking pre-orders|>Pre-order</);
  assert.doesNotMatch(html, /manyrealms/, "sold-out stores stay out");
});

test("/radiance-preorders after release reads every Radiance product, not pre-order flags only", () => {
  const src = readFileSync(join(process.cwd(), "src/app/radiance-preorders/page.tsx"), "utf8");
  assert.match(src, /getSealedGroups\(country\)[^;]*setCode === SET_CODE/);
  assert.match(src, /released=\{!stillUpcoming\}/);
  assert.match(src, /title: \{ absolute: "Riftbound Radiance Booster Box Prices" \}/);
  assert.ok("Riftbound Radiance Booster Box Prices".length < 60);
});
