// The card quick view's headline offer and its price request (owner's recovery brief, 2026-12-20; lib/quick-offer.ts,
// lib/quick-prices.ts, components/QuickOfferBox.tsx). Behaviour is tested with pure functions, a mocked fetch, mocked
// timers and server rendering: no browser, no network, no live affiliate click.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { postageLabel, quickOffer, validOfferHref, type QuickOfferRow } from "../src/lib/quick-offer";
import { loadQuickPrices, parseQuickPrices, QUICK_PRICES_TIMEOUT_MS } from "../src/lib/quick-prices";
import { QuickOfferBox } from "../src/components/QuickOfferBox";
import type { FetchRow } from "../src/lib/fetchtcg";

(globalThis as { React?: typeof React }).React = React;
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

const row = (o: Partial<QuickOfferRow> = {}): QuickOfferRow => ({
  retailer: "store", retailerName: "Store", priceCents: 500, ship: 150, condition: "Near Mint", isFoil: false,
  buyHref: "https://store.example/p/1", ...o,
});
const fetchRow = (o: Partial<FetchRow> = {}): FetchRow => ({ finish: "Normal", condition: "NM", priceCents: 500, url: "https://www.fetchtcg.com/x", ...o });
const link = (u: string) => `${u}?invitedBy=rc`;

test("no candidate, no headline; one row headlines with its own destination", () => {
  assert.equal(quickOffer([], [], link), null);
  const one = quickOffer([row()], [], link)!;
  assert.equal(one.buyHref, "https://store.example/p/1");
  assert.equal(one.retailerName, "Store");
  assert.equal(one.source, "comparison");
});

test("lowest item price wins; a tie goes to known postage, lower first; unknown postage is never free", () => {
  const a = row({ retailer: "a", priceCents: 600, ship: 0 });
  const b = row({ retailer: "b", priceCents: 550, ship: 900 });
  assert.equal(quickOffer([a, b], [], link)!.retailer, "b", "item price, not delivered total, decides");
  const unknown = row({ retailer: "u", priceCents: 500, ship: null });
  const known = row({ retailer: "k", priceCents: 500, ship: 200 });
  assert.equal(quickOffer([unknown, known], [], link)!.retailer, "k");
  const cheapShip = row({ retailer: "c", priceCents: 500, ship: 100 });
  assert.equal(quickOffer([known, cheapShip], [], link)!.retailer, "c");
  const u2 = row({ retailer: "u2", priceCents: 500, ship: null });
  assert.equal(quickOffer([unknown, u2], [], link)!.retailer, "u", "a full tie keeps the comparison's order");
});

test("invalid rows are never headlined: zero, negative, NaN, Infinity prices; '#', relative or empty destinations", () => {
  const bad = [
    row({ priceCents: 0 }), row({ priceCents: -5 }), row({ priceCents: Number.NaN }), row({ priceCents: Infinity }),
    row({ buyHref: "#" }), row({ buyHref: "/card/x" }), row({ buyHref: "" }), row({ buyHref: "javascript:alert(1)" }),
  ];
  assert.equal(quickOffer(bad, [], link), null);
  const good = row({ retailer: "good", priceCents: 900 });
  assert.equal(quickOffer([...bad, good], [], link)!.retailer, "good");
  assert.equal(validOfferHref("https://x.example/"), true);
  assert.equal(validOfferHref("ftp://x.example/"), false);
  assert.equal(quickOffer([row({ ship: -1 })], [], link)!.ship, null, "a nonsense postage figure is unknown, not free");
});

test("AU Fetch: wins alone or on item price, loses a tie to a store, keeps its finish, paid destination and unknown postage", () => {
  const foil = fetchRow({ finish: "Foil", priceCents: 425, url: "https://www.fetchtcg.com/foil" });
  for (const stores of [[], [row()]]) {
    const best = quickOffer(stores, [fetchRow(), foil], link)!;
    assert.equal(best.source, "fetch");
    assert.equal(best.buyHref, "https://www.fetchtcg.com/foil?invitedBy=rc");
    assert.equal(best.isFoil, true);
    assert.equal(best.ship, null);
    assert.equal(best.priceCents, 425);
  }
  assert.equal(quickOffer([row()], [fetchRow()], link)!.source, "comparison", "equal price: the store with known postage");
  assert.equal(quickOffer([row({ ship: null })], [fetchRow()], link)!.source, "comparison", "equal price, both unknown: comparison first");
  assert.equal(quickOffer([], [fetchRow({ priceCents: 0 })], link), null);
  assert.equal(quickOffer([], [fetchRow()], () => "#"), null, "a broken destination is never a button");
});

test("postage words: free only when known free", () => {
  const fmt = (c: number) => `$${(c / 100).toFixed(2)}`;
  assert.equal(postageLabel(null, fmt), "+ postage at checkout");
  assert.equal(postageLabel(0, fmt), "Free postage");
  assert.equal(postageLabel(250, fmt), "+ $2.50 postage");
});

// ---- the request ----------------------------------------------------------------------------------------------------

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;
const okBody = { retailerPrices: [{ id: "1" }], ebayAdListings: [{ rank: 1 }], ebayGradedListings: [], ebayCheckedAt: "2026-12-19", fetchRows: { rows: [] } };

test("HTTP 404, 429 and 500 are failures, never an empty list", async () => {
  for (const status of [404, 429, 500]) {
    const r = await loadQuickPrices("/api/card/x", { fetchImpl: async () => json(status, { error: "x" }) });
    assert.deepEqual(r, { ok: false, reason: "http", status });
  }
});

test("a body that is not JSON, or lacks the listings array, is malformed", async () => {
  const notJson = { ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected token <"); } } as unknown as Response;
  assert.equal((await loadQuickPrices("/u", { fetchImpl: async () => notJson })).ok, false);
  assert.deepEqual(await loadQuickPrices("/u", { fetchImpl: async () => notJson }), { ok: false, reason: "malformed" });
  for (const body of [null, "x", {}, { retailerPrices: null }, { retailerPrices: "[]" }]) {
    assert.deepEqual(await loadQuickPrices("/u", { fetchImpl: async () => json(200, body) }), { ok: false, reason: "malformed" });
  }
});

test("a good body: listings kept, missing side arrays become empty, a bad fetchRows becomes null", async () => {
  const r = await loadQuickPrices("/u", { fetchImpl: async () => json(200, okBody) });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.retailerPrices.length, 1);
    assert.equal(r.data.ebayAdListings.length, 1);
    assert.deepEqual(r.data.fetchRows, { rows: [] });
  }
  const p = parseQuickPrices({ retailerPrices: [], ebayAdListings: "no", fetchRows: { rows: "no" }, ebayCheckedAt: 5 })!;
  assert.deepEqual(p, { retailerPrices: [], ebayAdListings: [], ebayGradedListings: [], ebayCheckedAt: null, fetchRows: null });
  // A real empty list is a valid answer: "nothing in stock" is only ever said from one.
  assert.deepEqual((await loadQuickPrices("/u", { fetchImpl: async () => json(200, { retailerPrices: [] }) })).ok, true);
});

test("a hung request is cut at the timeout and reported as a timeout; its timer is always cleared", async () => {
  let fire: (() => void) | null = null;
  let armedMs = 0;
  const cleared: unknown[] = [];
  const hung: typeof fetch = (_u, init) =>
    new Promise((_res, rej) => init!.signal!.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))));
  const p = loadQuickPrices("/u", {
    fetchImpl: hung,
    setTimer: (fn, ms) => { fire = fn; armedMs = ms; return 42; },
    clearTimer: (id) => cleared.push(id),
  });
  assert.equal(armedMs, QUICK_PRICES_TIMEOUT_MS);
  fire!();
  assert.deepEqual(await p, { ok: false, reason: "timeout" });
  assert.deepEqual([...cleared], [42]);
  const ok = await loadQuickPrices("/u", { fetchImpl: async () => json(200, okBody), setTimer: () => 7, clearTimer: (id) => cleared.push(id) });
  assert.ok(ok.ok);
  assert.deepEqual(cleared, [42, 7]);
});

test("a network error is a failure; a superseded (aborted) request reports aborted and is ignored by the caller", async () => {
  assert.deepEqual(await loadQuickPrices("/u", { fetchImpl: async () => { throw new TypeError("Failed to fetch"); } }), { ok: false, reason: "network" });
  const outer = new AbortController();
  let seen: AbortSignal | undefined;
  const p = loadQuickPrices("/u", {
    signal: outer.signal,
    fetchImpl: (_u, init) => { seen = init!.signal!; return new Promise((_r, rej) => seen!.addEventListener("abort", () => rej(new Error("abort")))); },
  });
  outer.abort();
  assert.deepEqual(await p, { ok: false, reason: "aborted" });
  assert.equal(seen!.aborted, true, "the inner request is aborted with the outer one");
  const pre = new AbortController();
  pre.abort();
  let called = false;
  assert.deepEqual(await loadQuickPrices("/u", { signal: pre.signal, fetchImpl: async () => { called = true; return json(200, okBody); } }), { ok: false, reason: "aborted" });
  assert.equal(called, false);
});

test("retry after a failure asks again and can succeed", async () => {
  let n = 0;
  const flaky: typeof fetch = async () => (++n === 1 ? json(500, {}) : json(200, okBody));
  assert.equal((await loadQuickPrices("/u", { fetchImpl: flaky })).ok, false);
  assert.equal((await loadQuickPrices("/u", { fetchImpl: flaky })).ok, true);
  assert.equal(n, 2);
});

// ---- the headline box -----------------------------------------------------------------------------------------------

const fmt = (c: number) => `A$${(c / 100).toFixed(2)}`;
const render = (o: Partial<QuickOfferRow> & { source?: "comparison" | "fetch" } = {}) =>
  renderToStaticMarkup(createElement(QuickOfferBox, {
    offer: { ...row(), source: "comparison", ...o }, country: "AU", cardId: "c1", cardName: "Jinx", fmt,
  }));

test("the box: exact store, price, postage, condition, its own destination, quickview_top placement", () => {
  const html = render();
  assert.match(html, /data-place="quickview_top"/);
  assert.match(html, /href="https:\/\/store\.example\/p\/1"/);
  assert.match(html, /View deal at Store/);
  assert.match(html, /A\$5\.00/);
  assert.match(html, /\+ A\$1\.50 postage/);
  assert.match(html, /<span>NM<\/span>/, "the condition, in the site's own grade label");
  assert.match(html, /min-h-11/, "at least 44px tall");
  assert.doesNotMatch(html, /Non-foil/i, "a plain row never claims Non-foil");
  assert.doesNotMatch(html, /Paid link/, "an unpaid store carries no paid tag");
  assert.equal((html.match(/<a /g) ?? []).length, 1, "one link, so one buy_click per tap");
});

test("the box: paid destinations carry the Paid-link tag; Foil is named; unknown postage says checkout", () => {
  const html = render({ retailer: "ebay_au", retailerName: "eBay", buyHref: "https://www.ebay.com.au/itm/1", isFoil: true, ship: null });
  assert.match(html, /Paid link/);
  assert.match(html, /✦ Foil/);
  assert.match(html, /\+ postage at checkout/);
  assert.doesNotMatch(html, /Free postage/);
  assert.match(render({ ship: 0 }), /Free postage/);
});

// ---- the wiring -----------------------------------------------------------------------------------------------------

test("QuickView: one request per card (and attempt), failure shown with Retry and the full page, never as sold out", () => {
  const qv = src("components/QuickView.tsx");
  assert.doesNotMatch(qv, /setPrices\(\[\]\)/, "a failure is never turned into an empty list");
  assert.match(qv, /loadQuickPrices<RetailerPrice, AdListing, GradedRow>\(`\/api\/card\/\$\{ref\}`, \{ signal: controller\.signal \}\)/);
  assert.match(qv, /return \(\) => controller\.abort\(\);\s*\}, \[card\.id, card\.slug, attempt, priceMarket\]\);/);
  assert.match(qv, /const priceMarket = INTL_ENABLED \? "" : country;/);
  assert.match(qv, /if \(priceError\) return \([\s\S]*?role="alert"[\s\S]*?onClick=\{\(\) => setAttempt\(\(n\) => n \+ 1\)\}>Retry<\/button>[\s\S]*?href=\{href\}/);
  assert.match(qv, /\{!priceError && <PriceDropAlertCta/, "no in-stock alert offered on a failed read");
  assert.match(qv, /unpriced=\{prices !== null && inStock\.length === 0 && fetchHere\.length === 0 &&/, "Fetch-only stock is stock");
  assert.match(qv, /quickOffer\(inStock, fetchHere, \(u\) => affiliateUrl\(u, "fetchtcg", href\)\)/);
  assert.match(qv, /if \(offer\) return <QuickOfferBox offer=\{offer\}/);
  assert.match(qv, /key=\{displayCard\.id\}/, "the modal remounts per card, so no previous card's link survives");
  assert.match(qv, /max-w-\[132px\] sm:max-w-none/, "smaller art on phones, desktop unchanged");
});

test("QuickOfferBox fires no event of its own: the buy_click is OutboundLink's", () => {
  const box = src("components/QuickOfferBox.tsx");
  assert.doesNotMatch(box, /trackEvent|sendBeacon/);
  assert.match(box, /<OutboundLink[\s\S]*?pageType="quickview"[\s\S]*?surface="modal"/);
});
