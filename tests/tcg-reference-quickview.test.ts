import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { TCGPLAYER_AU_NOTE } from "../src/lib/constants";
import { tcgReferenceRows, tcgUsdNote, type TcgRefRow } from "../src/lib/tcg-reference";

// THE TCGPLAYER REFERENCE PRICE IN THE CARD POPUP.
//
// Asked for directly: "add TCGplayer reference price to the actual cards pop ups".
// The full card page has carried this block for months; the QuickView modal —
// where most visitors actually compare prices, since it opens from every tile —
// showed no TCGplayer figure at all.
//
// THE CONSTRAINT THAT SHAPES THE WHOLE CHANGE is constants.ts's "THE RULE": a
// converted TCGplayer price is a reference value, never a comparison row.
// TCGplayer's AU/UK/SG/CA figures are its single USD market price run through an
// FX rate — nobody can buy from "TCGplayer Australia", the price excludes
// international postage and duty, and letting it into the list would undercut
// the real local stores the site exists to compare. So the tests below pin the
// SEPARATION as hard as they pin the feature.
//
// AND THE SELECTION RULE IS SHARED, NOT COPIED. It was wrong once already in
// CardMarketSection — a hand-listed `tcgplayer | tcgplayer_uk | tcgplayer_sg`
// that suppressed the block for UK and SG visitors even though their converted
// row is never rendered, so those markets saw no TCGplayer price anywhere. A
// second copy in the popup is how that recurs; lib/tcg-reference.ts is the one
// copy and both callers are pinned to it here.

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// Comments out, code in — line comments FIRST (see tests/card-type-seo.test.ts
// for the 58KB-swallowing reason), and the `[^:]` guard keeps "https://" intact.
const codeOnly = (src: string) =>
  src.replace(/(^|[^:])\/\/[^\n]*/g, "$1").replace(/\/\*[\s\S]*?\*\//g, "");

const QUICKVIEW = "src/components/QuickView.tsx";
const SECTION = "src/components/CardMarketSection.tsx";

const row = (over: Partial<TcgRefRow> = {}): TcgRefRow => ({
  retailer: "tcgplayer",
  country: "US",
  priceCents: 1234,
  isFoil: false,
  ...over,
});

// ── 1. Which markets get the block ─────────────────────────────────────────

test("Australia quotes the USD market row; the other markets show their buyable row instead", () => {
  // Since 2026-10-02 the UK, SG, CA and EU rows are buyable comparison rows, so
  // the reference block would duplicate them and is suppressed. Australia's
  // converted row is still stripped from the comparison, so it keeps the block.
  const au = tcgReferenceRows([row(), row({ retailer: "tcgplayer_au", country: "AU", priceCents: 9999 })], "AU");
  assert.ok(au, "AU must get a reference block");
  assert.equal(au.std?.priceCents, 1234, "AU must quote the USD row, not the converted one");
  for (const country of ["UK", "SG", "CA", "EU"]) {
    const rows = [row(), row({ retailer: `tcgplayer_${country.toLowerCase()}`, country, priceCents: 9999 })];
    assert.equal(tcgReferenceRows(rows, country), null, `${country}: the buyable row is shown, so no reference block`);
  }
});

test("the EU has no TCGplayer row at all, and still gets the block", () => {
  // The EU's reference source is Cardmarket (CARDMARKET_EU_RETAILER), not a
  // converted TCGplayer row — the importer writes no `tcgplayer_eu`. So nothing
  // is suppressed and the USD row carries it, which is why the predicate asks
  // "is TCGplayer in this market's table?" rather than "does a fallback exist?".
  const rows = [row(), row({ retailer: "cardmarket_eu", country: "EU", priceCents: 8888 })];
  const ref = tcgReferenceRows(rows, "EU");
  assert.ok(ref);
  assert.equal(ref.std?.priceCents, 1234);
});

test("the US is suppressed — its TCGplayer row is already in the comparison table", () => {
  // Also the case that protects TcgMarketPrice's copy, which says "converted to
  // {cur} at an approximate rate": for a US visitor that sentence would read
  // "converted to USD", about a number that was never converted.
  assert.equal(tcgReferenceRows([row()], "US"), null);
  assert.equal(tcgReferenceRows([row(), row({ isFoil: true, priceCents: 5000 })], "US"), null);
});

test("a market whose TCGplayer row is genuinely buyable is suppressed too", () => {
  // The predicate asks "is it in the table?", not "is it the US?" — so a future
  // market where TCGplayer lists natively needs no code change here.
  const rows = [row(), row({ retailer: "tcgplayer_nz", country: "NZ", priceCents: 4242 })];
  // tcgplayer_nz is not in ALL_FALLBACK_RETAILERS, so it is a real row.
  assert.equal(tcgReferenceRows(rows, "NZ"), null);
});

// ── 2. No row, no block ────────────────────────────────────────────────────

test("no USD row means no block, which is also the intl-disabled case", () => {
  // With intl off the API hard-filters to one country, so the US row never
  // reaches the client. That must degrade to "no block", not to quoting a
  // converted row as if it were USD (TcgMarketPrice would convert it twice).
  assert.equal(tcgReferenceRows([row({ retailer: "tcgplayer_au", country: "AU" })], "AU"), null);
  assert.equal(tcgReferenceRows([], "AU"), null);
  assert.equal(tcgReferenceRows([row({ retailer: "somestore", country: "AU" })], "AU"), null);
});

test("a foil-only card still gets a block", () => {
  const ref = tcgReferenceRows([row({ isFoil: true, priceCents: 7700 })], "AU");
  assert.ok(ref);
  assert.equal(ref.std, null);
  assert.equal(ref.foil?.priceCents, 7700);
});

test("standard and foil are reported separately, never conflated", () => {
  const ref = tcgReferenceRows(
    [row({ priceCents: 500 }), row({ isFoil: true, priceCents: 2500 })],
    "AU",
  );
  assert.ok(ref);
  assert.equal(ref.std?.priceCents, 500);
  assert.equal(ref.foil?.priceCents, 2500);
});

// ── 3. The separation from the comparison list ─────────────────────────────

test("the popup still strips fallback retailers from its buyable list", () => {
  // The regression that would matter most: "show the TCGplayer price" quietly
  // becoming "let TCGplayer into the comparison", where it can undercut the
  // real AU/UK stores. This filter is the thing that must not move.
  const code = codeOnly(read(QUICKVIEW));
  assert.match(code, /\.filter\(\(p\) => !isFallbackRetailer\(p\.retailer\)\)/);
});

test("TCGplayer's US$ price is a pinned row right after eBay, never one of the ranked rows (owner, 2026-12-28)", () => {
  const code = codeOnly(read(QUICKVIEW));
  assert.doesNotMatch(code, /<TcgMarketPrice/, "no separate section");
  assert.match(code, /const tcgUsdRow = tcgRef && tcgUsd != null/);
  assert.match(code, /\.\.\.qvStoresList\.slice\(0, usdAt\), \{ usd: true as const, pinned: true \}, \.\.\.qvStoresList\.slice\(usdAt\)/);
  assert.match(code, /formatMoney\(tcgUsd, "USD"\)/, "in US$, never converted");
  // The headline, the store count and "Best price" read `inStock` and Fetch only.
  assert.match(code, /quickOffer\(inStock, fetchHere,/);
  const row = code.slice(code.indexOf("const tcgUsdRow"), code.indexOf("const cardmarketRef"));
  assert.match(row, /<PaidLinkTag \/>/);
  assert.match(row, /\{tcgRef\.note\}/);
  assert.doesNotMatch(row, /BestPriceTag|Cheapest|price=\{/);
});

// ── 4. One copy of the rule ────────────────────────────────────────────────

test("both callers use the shared selector and neither re-implements it", () => {
  for (const f of [QUICKVIEW, SECTION]) {
    const code = codeOnly(read(f));
    assert.match(code, /tcgReferenceRows\(/, `${f} must call the shared selector`);
    // The hand-listed predicate that broke UK and SG must not reappear. Scoped
    // to the SUPPRESSION shape — `startsWith("tcgplayer")` on its own is also
    // how buyButtonLabel picks its wording, which is a legitimate other use.
    assert.doesNotMatch(
      code,
      /startsWith\("tcgplayer"\)[\s\S]{0,200}isFallbackRetailer/,
      `${f} must not re-implement the suppression predicate`,
    );
    assert.doesNotMatch(code, /"tcgplayer_uk"|"tcgplayer_sg"|"tcgplayer_au"|"tcgplayer_ca"/, `${f} must not hand-list market keys`);
  }
});

test("the popup quotes the USD row and wraps its own outbound link", () => {
  const code = codeOnly(read(QUICKVIEW));
  // The card page's MarketRow arrives pre-wrapped as buyHref; the popup holds a
  // raw url, so it must wrap it — an untagged TCGplayer link is lost commission.
  assert.match(code, /href: affiliateUrl\(src\.url, src\.retailer\)/);
  assert.match(codeOnly(read(SECTION)), /href: src\.buyHref/);
});

test("the shared selector reads the fallback list rather than naming markets", () => {
  const code = codeOnly(read("src/lib/tcg-reference.ts"));
  assert.match(code, /isFallbackRetailer/);
  // No market name may be hardcoded — that is what makes a new market safe.
  assert.doesNotMatch(code, /"AU"|"UK"|"SG"|"CA"|"EU"|"US"/);
});

test("a live US listing is the row's price; the market average only when there is none, and it says so (2026-12-28)", () => {
  const market = row({ retailer: "tcgplayer_market", priceCents: 110674 });
  const live = row({ priceCents: 46998, inStock: true });
  const ref = tcgReferenceRows([market, live], "AU");
  assert.equal(ref?.std?.priceCents, 46998);
  assert.equal(tcgUsdNote(ref!.std!, "AU"), TCGPLAYER_AU_NOTE);
  const none = tcgReferenceRows([market, row({ priceCents: 46998, inStock: false })], "AU");
  assert.equal(none?.std?.priceCents, 110674);
  assert.equal(tcgUsdNote(none!.std!, "AU"), `Market price, ${TCGPLAYER_AU_NOTE}`);
  assert.equal(tcgUsdNote(none!.std!, "UK"), "Market price, US$");
  // Never a listing for one printing beside an average for the other.
  const foil = tcgReferenceRows([market, row({ isFoil: true, priceCents: 5000, inStock: true })], "AU");
  assert.equal(foil?.std, null);
  assert.equal(foil?.foil?.priceCents, 5000);
});
