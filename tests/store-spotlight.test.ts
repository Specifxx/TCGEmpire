import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SPOTLIGHT_PRICE_CENTS, SPOTLIGHT_SITES, SPOTLIGHT_WEEKS, cleanStoreHost, spotlightStart, spotlightsFor, urlIsStore, validateSpotlight, OWNER_GRANTS } from "../src/lib/sister-ads/spotlight";
import { AD_SITES, SCOPES, scopesCovering } from "../src/lib/sister-ads/packages";

const WEEK = 7 * 86_400_000;

test("the price quoted to the first store (2026-12-09): US$49 for four weeks, now on all eight card sites together (2026-12-11)", () => {
  assert.equal(SPOTLIGHT_PRICE_CENTS, 4_900);
  assert.equal(SPOTLIGHT_WEEKS, 4);
  assert.deepEqual([...SPOTLIGHT_SITES], ["dex", "mtg", "op", "rift", "tcgprices", "lorcana", "gundam", "cyberpunk", "swu", "fab"]);
  // Every spotlight site is an ad site, so its /advertise form passes the exact-origin check on /spotlight/apply.
  for (const k of SPOTLIGHT_SITES) assert.ok(AD_SITES.some((s) => s.key === k), k);
  // The store-click beacon accepts every site key (it once allowed only 8 letters: "tcgprices" and "cyberpunk" are 9).
  const click = readFileSync(new URL("../src/app/api/sister-ads/store-click/route.ts", import.meta.url), "utf8");
  assert.match(click, /\/\^\[a-z\]\{2,12\}\$\/\.test\(site\)/);
  for (const k of SPOTLIGHT_SITES) assert.ok(/^[a-z]{2,12}$/.test(k), k);
  for (const k of SPOTLIGHT_SITES) assert.deepEqual(parseStoreKey(`store:click:iconic-tcg.com:${k}:2026-12`)?.site, k);
  // Never above our cheapest package, so it stays the small-store entry product.
  // Since 2026-12-18 (rate rule) a one-site Bronze can cost less; the spotlight runs on every card site, so it stays under all nine.
  assert.ok(SPOTLIGHT_PRICE_CENTS <= SCOPES.find((s) => s.key === "all9")!.price.bronze);
});

test("a spotlight never rides the old feed, so no deployed featured box or advertisers' box can draw one", () => {
  for (const site of ["dex", "mtg", "op", "rift", "ygo", "tcgprices"]) assert.ok(!scopesCovering(site).includes("spotlight" as never), site);
  const server = readFileSync(new URL("../src/lib/sister-ads/server.ts", import.meta.url), "utf8");
  // liveAds reads only scope-null single listings and package scopes.
  assert.match(server, /OR: \[\{ site: siteKey, scope: null \}, \{ scope: \{ in: scopesCovering\(siteKey\) \} \}\]/);
});

test("store hosts are bare, lower-case and public", () => {
  assert.equal(cleanStoreHost("https://www.Iconic-TCG.com/collections/x"), "iconic-tcg.com");
  assert.equal(cleanStoreHost("iconic-tcg.com"), "iconic-tcg.com");
  assert.equal(cleanStoreHost("localhost"), null);
  assert.equal(cleanStoreHost("10.0.0.1"), null);
  assert.equal(cleanStoreHost("https://a:b@x.com"), null);
  assert.equal(cleanStoreHost(""), null);
});

test("a row belongs to the store only by its own host or a subdomain, never a look-alike", () => {
  assert.ok(urlIsStore("https://iconic-tcg.com/products/151-booster-box", "iconic-tcg.com"));
  assert.ok(urlIsStore("https://www.iconic-tcg.com/products/x", "iconic-tcg.com"));
  assert.ok(urlIsStore("https://shop.iconic-tcg.com/x", "iconic-tcg.com"));
  assert.ok(!urlIsStore("https://noticonic-tcg.com/x", "iconic-tcg.com"));
  assert.ok(!urlIsStore("https://iconic-tcg.com.evil.io/x", "iconic-tcg.com"));
  assert.ok(!urlIsStore("javascript:alert(1)", "iconic-tcg.com"));
});

test("the admin form refuses what it can't draw", () => {
  assert.equal(validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic Trading Cards", region: "uk", email: "a@b.co" }).ok, true);
  assert.equal(validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic", region: "ALL", email: "a@b.co" }).ok, false);
  assert.equal(validateSpotlight({ storeHost: "", name: "Iconic", region: "UK", email: "a@b.co" }).ok, false);
  assert.equal(validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic", region: "UK", email: "nope" }).ok, false);
  const v = validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic <b>", line: "x".repeat(200), region: "UK", email: "A@B.CO" });
  assert.ok(v.ok && !v.s.name.includes("<") && v.s.line!.length === 120 && v.s.email === "a@b.co");
});

test("a paid month bought during the free month starts when the free month ends, never overlapping", () => {
  const now = Date.UTC(2026, 11, 9);
  assert.equal(spotlightStart(now, []), now);
  assert.equal(spotlightStart(now, [now + 2 * WEEK]), now + 2 * WEEK);
  assert.equal(spotlightStart(now, [now - WEEK]), now);
});

test("a product page shows the spotlight only in the store's market, inside its dates, where the store has it in stock", () => {
  const now = Date.UTC(2026, 11, 15);
  const feed = [{ id: "a", store: "iconic-tcg.com", name: "Iconic Trading Cards", line: "Fast UK dispatch", region: "UK", startsAt: new Date(now - WEEK).toISOString(), endsAt: new Date(now + WEEK).toISOString() }];
  const rows = [
    { url: "https://othershop.co.uk/p/1", inStock: true },
    { url: "https://iconic-tcg.com/products/1", inStock: true },
  ];
  const got = spotlightsFor(feed, "UK", rows, now);
  assert.equal(got.length, 1);
  assert.equal(got[0].url, "https://iconic-tcg.com/products/1");
  assert.deepEqual(spotlightsFor(feed, "US", rows, now), []);
  assert.deepEqual(spotlightsFor(feed, "UK", [{ url: "https://iconic-tcg.com/products/1", inStock: false }], now), []);
  assert.deepEqual(spotlightsFor(feed, "UK", rows, now + 2 * WEEK), []);
  assert.deepEqual(spotlightsFor("junk", "UK", rows, now), []);
  assert.deepEqual(spotlightsFor([null, { id: 1 }], "UK", rows, now), []);
});

// Fable review, 2026-12-09: the pay link must never leave a store with two card holds for one month.
test("the pay link: one Checkout per offer, no second hold, and an offer can be withdrawn", () => {
  const src = readFileSync("src/lib/sister-ads/server.ts", "utf8");
  const pay = src.slice(src.indexOf("export async function spotlightCheckout"), src.indexOf("export async function withdrawSpotlight"));
  // The claim is conditional on the row being as it was read, so two clicks at once cannot both keep a Checkout.
  assert.match(pay, /where: \{ id, status: ad\.status, stripeSessionId: ad\.stripeSessionId \}/);
  // A Checkout that is already paid (webhook still on its way) never gets a second one beside it.
  assert.match(pay, /open\.status === "complete"\) return null/);
  assert.match(pay, /capture_method: "manual"/);
  const paid = src.slice(src.indexOf("export async function adPaid"), src.indexOf("export async function adAbandoned"));
  assert.match(paid, /held\.paymentIntentId !== pi\) await stripe\(\)\.paymentIntents\.cancel\(pi\)/);
  const gone = src.slice(src.indexOf("export async function adAbandoned"), src.indexOf("function mail"));
  assert.match(gone, /tier: SPOTLIGHT, stripeSessionId: session\.id \}, data: \{ status: "offered"/);
  assert.match(src, /export async function withdrawSpotlight/);
});

import { RENEWAL_NOTICE_DAYS, goUrl, renewalsDue, validateApplication } from "../src/lib/sister-ads/spotlight";
import { foldStoreTraffic, parseStoreKey, storeClickKey, storeOrdersKey, storeSalesKey, storeValue, validateStoreSales } from "../src/lib/sister-ads/spotlight";

test("the first store's own line fits whole", () => {
  const line = "Authenticated real product from a store that reinvests in inspiring the next generation of players & collectors";
  const v = validateSpotlight({ storeHost: "iconic-tcg.com", name: "Iconic Trading Cards", line, region: "UK", email: "a@b.co" });
  assert.ok(v.ok && v.s.line === line);
});

test("the public form: an application needs a store, an address and a market; feedback needs words; only the eight spotlight sites (never YGO, folded into TCG Prices)", () => {
  const ok = validateApplication({ kind: "apply", storeName: "Shop", storeHost: "https://www.shop.co.uk/", email: "a@shop.co.uk", region: "uk" }, "dex");
  assert.ok(ok.ok && ok.a.storeHost === "shop.co.uk" && ok.a.region === "UK");
  assert.equal(validateApplication({ kind: "apply", storeName: "Shop", storeHost: "", email: "a@shop.co.uk", region: "UK" }, "dex").ok, false);
  assert.equal(validateApplication({ kind: "apply", storeName: "Shop", storeHost: "shop.co.uk", email: "a@shop.co.uk", region: "ALL" }, "mtg").ok, false);
  assert.equal(validateApplication({ kind: "apply", storeName: "Shop", storeHost: "shop.co.uk", email: "a@shop.co.uk", region: "UK" }, "ygo").ok, false);
  assert.equal(validateApplication({ kind: "apply", storeName: "Shop", storeHost: "shop.co.uk", email: "a@shop.co.uk", region: "UK" }, "rift").ok, true);
  for (const k of ["swu", "fab"]) assert.equal(validateApplication({ kind: "apply", storeName: "Shop", storeHost: "shop.co.uk", email: "a@shop.co.uk", region: "US" }, k).ok, true, k);
  assert.equal(validateApplication({ kind: "feedback", storeName: "Shop", email: "a@shop.co.uk", message: "" }, "op").ok, false);
  assert.ok(validateApplication({ kind: "feedback", storeName: "Shop", email: "a@shop.co.uk", message: "Love it" }, "op").ok);
});

test("renewal offers go out only in the last days, once, and never when something already follows", () => {
  const now = Date.UTC(2026, 11, 30);
  const D = 86_400_000;
  const base = { storeHost: "iconic-tcg.com", status: "approved", startsAt: new Date(now - 25 * D) };
  const ending = { ...base, id: "a", endsAt: new Date(now + 3 * D) };
  assert.deepEqual(renewalsDue([ending], now).map((r) => r.id), ["a"]);
  assert.deepEqual(renewalsDue([{ ...ending, endsAt: new Date(now + (RENEWAL_NOTICE_DAYS + 1) * D) }], now), []);
  assert.deepEqual(renewalsDue([{ ...ending, endsAt: new Date(now - D) }], now), []);
  assert.deepEqual(renewalsDue([ending, { id: "b", storeHost: "iconic-tcg.com", status: "offered", startsAt: null, endsAt: null }], now), []);
  assert.deepEqual(renewalsDue([ending, { id: "c", storeHost: "iconic-tcg.com", status: "approved", startsAt: ending.endsAt, endsAt: new Date(now + 31 * D) }], now), []);
  assert.deepEqual(renewalsDue([ending, { id: "d", storeHost: "other.com", status: "offered", startsAt: null, endsAt: null }], now).map((r) => r.id), ["a"]);
});

test("a box's link goes through the click counter to the store's own page", () => {
  assert.equal(goUrl("https://riftcompare.com", "abc", "https://iconic-tcg.com/p?x=1"), "https://riftcompare.com/api/sister-ads/spotlight/go?id=abc&to=https%3A%2F%2Ficonic-tcg.com%2Fp%3Fx%3D1");
});

// Fable review, 2026-12-09 (DECISIONS.md "Store spotlight pipeline: review fixes").
test("the public form cannot flood an inbox or carry a stranger's words, and is capped in the database", () => {
  const src = readFileSync(new URL("../src/lib/sister-ads/server.ts", import.meta.url), "utf8");
  const apply = src.slice(src.indexOf("export async function applySpotlight"), src.indexOf("export async function startApplied"));
  assert.match(apply, /await intakeGate\(a\.email\)/);
  assert.match(src, /n > INTAKE_DAILY_CAP\) throw/);
  assert.match(src, /<= ACK_PER_ADDRESS/);
  // Every acknowledgement is behind the per-address cap, and none repeats the typed message.
  assert.equal((apply.match(/await spotMail\(/g) ?? []).length, (apply.match(/if \(ack\)\s+await spotMail\(/g) ?? []).length);
  const mails = apply.split("spotMail(").slice(1).map((m) => m.slice(0, m.indexOf("]);")));
  for (const m of mails) assert.doesNotMatch(m, /a\.message|a\.line|a\.storeHost/);
});

test("a click goes straight to the store; the counter never redirects to a store nobody approved", () => {
  const src = readFileSync(new URL("../src/lib/sister-ads/server.ts", import.meta.url), "utf8");
  const click = src.slice(src.indexOf("export async function spotlightClick("), src.indexOf("export async function spotlightStats"));
  assert.match(click, /where: \{ id, tier: SPOTLIGHT, status: "approved" \}/);
  assert.match(click, /!urlIsStore\(to, ad\.storeHost\)\) return null/);
  const go = readFileSync(new URL("../src/app/api/sister-ads/spotlight/go/route.ts", import.meta.url), "utf8");
  assert.match(go, /export async function POST/);
  assert.match(go, /looksLikeBot/);
  assert.equal(urlIsStore("https://iconic-tcg.com@evil.com/x", "iconic-tcg.com"), false);
  assert.equal(urlIsStore("https://evil.com\\@iconic-tcg.com/x", "iconic-tcg.com"), false);
  assert.equal(urlIsStore("https://eviliconic-tcg.com/x", "iconic-tcg.com"), false);
  assert.equal(urlIsStore("javascript:alert(1)//iconic-tcg.com", "iconic-tcg.com"), false);
  assert.equal(urlIsStore("//iconic-tcg.com/x", "iconic-tcg.com"), false);
});

test("renewals: one notice per spotlight, one open offer per store, one start per application", () => {
  const src = readFileSync(new URL("../src/lib/sister-ads/server.ts", import.meta.url), "utf8");
  const life = src.slice(src.indexOf("export async function runSpotlightLifecycle"));
  assert.match(life, /filter\(\(r\) => !told\.has\(renewalKey\(r\.id\)\)\)/);
  assert.match(life, /if \(!sent\) \{[\s\S]*?withdrawSpotlight\(offerId\)/);
  assert.match(life, /await bump\(renewalKey\(r\.id\)\)/);
  const offer = src.slice(src.indexOf("export async function offerSpotlight"), src.indexOf("export async function spotlightCheckout"));
  assert.match(offer, /status: \{ in: \["offered", "awaiting_payment"\] \}[\s\S]*if \(open\) \{[\s\S]*return \{ id: open\.id/);
  const start = src.slice(src.indexOf("export async function startApplied"), src.indexOf("export async function declineApplied"));
  assert.ok(start.indexOf('updateMany({ where: { id, status: "applied" }') < start.indexOf("grantSpotlight("));
});

test("store traffic keys round-trip, and only well-formed ones count", () => {
  assert.equal(storeClickKey("iconic-tcg.com", "dex", "2026-12"), "store:click:iconic-tcg.com:dex:2026-12");
  assert.deepEqual(parseStoreKey("store:click:iconic-tcg.com:op:2026-12"), { kind: "click", host: "iconic-tcg.com", site: "op", month: "2026-12" });
  assert.deepEqual(parseStoreKey(storeSalesKey("iconic-tcg.com", "2027-01")), { kind: "sales", host: "iconic-tcg.com", site: null, month: "2027-01" });
  assert.equal(parseStoreKey("store:click:iconic-tcg.com:2026-12"), null, "a click needs its site");
  assert.equal(parseStoreKey("store:sales:iconic-tcg.com:dex:2026-12"), null, "sales are per store, not per site");
  assert.equal(parseStoreKey("spot:click:abc"), null);
});

test("foldStoreTraffic adds sites and months, and splits this month out", () => {
  const now = Date.parse("2026-12-20T00:00:00Z");
  const t = foldStoreTraffic(
    [
      { key: "store:click:a.com:dex:2026-12", value: 10 },
      { key: "store:click:a.com:op:2026-12", value: 3 },
      { key: "store:click:a.com:dex:2026-11", value: 5 },
      { key: storeSalesKey("a.com", "2026-12"), value: 40_000 },
      { key: storeOrdersKey("a.com", "2026-12"), value: 4 },
      { key: "spot:seen:x", value: 99 },
    ],
    now,
  ).get("a.com")!;
  assert.deepEqual(t.bySite, { dex: 15, op: 3 });
  assert.equal(t.clicks, 18);
  assert.equal(t.clicksThisMonth, 13);
  assert.equal(t.salesCents, 40_000);
  assert.equal(t.orders, 4);
});

test("storeValue says commission only when the store's own sales make it worth more than it paid", () => {
  assert.deepEqual(storeValue(4_900, 0), { commissionCents: 0, better: null }, "no reported sales, no verdict");
  assert.equal(storeValue(4_900, 50_000).better, "subscription"); // 5% of US$500 = US$25 < US$49
  assert.equal(storeValue(4_900, 200_000).better, "commission"); // 5% of US$2,000 = US$100 > US$49
  assert.equal(storeValue(0, 10_000).better, "commission", "free weeks: any reported sales beat nothing");
});

test("validateStoreSales takes US$ and whole orders for one YYYY-MM", () => {
  const v = validateStoreSales({ host: "https://www.iconic-tcg.com/", month: "2026-12", salesUsd: "123.45", orders: 3 });
  assert.ok(v.ok && v.host === "iconic-tcg.com" && v.salesCents === 12_345 && v.orders === 3);
  assert.equal(validateStoreSales({ host: "iconic-tcg.com", month: "2026-13", salesUsd: 1 }).ok, false);
  assert.equal(validateStoreSales({ host: "iconic-tcg.com", month: "2026-12", salesUsd: -1 }).ok, false);
  assert.equal(validateStoreSales({ host: "iconic-tcg.com", month: "2026-12", salesUsd: 1, orders: 1.5 }).ok, false);
  assert.equal(validateStoreSales({ host: "", month: "2026-12", salesUsd: 1 }).ok, false);
});

test("the renewal email counts visitors since the last one, never whole months twice, and never says 0 for a failed read", () => {
  const src = readFileSync(new URL("../src/lib/sister-ads/server.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /storeClicksDuring/, "whole overlapping months counted a shared month for both runs");
  const life = src.slice(src.indexOf("export async function runSpotlightLifecycle"));
  assert.match(life, /storeClicksSinceTold\(r\.storeHost!\)\.catch\(\(\) => null\)/);
  assert.match(life, /\.\.\.\(sentTo\s*\?/, "no visitor line when the count could not be read");
  assert.ok(life.indexOf("await bump(renewalKey(r.id))") < life.indexOf("storeToldKey(r.storeHost!), value: sentTo.total"), "the mark moves only after the email went");
  assert.equal(parseStoreKey("store:told:iconic-tcg.com"), null, "the mark is never read as traffic");
});

import { FOUNDING_RATES, spotlightPriceCents, usdText } from "../src/lib/sister-ads/spotlight";

test("the first store keeps 25% off as a founding rate; everyone else pays the standard price (owner, 2026-12-09)", () => {
  assert.equal(spotlightPriceCents("iconic-tcg.com"), 3_675);
  assert.equal(FOUNDING_RATES["iconic-tcg.com"], Math.round(SPOTLIGHT_PRICE_CENTS * 0.75));
  assert.equal(spotlightPriceCents("someshop.co.uk"), SPOTLIGHT_PRICE_CENTS);
  assert.equal(spotlightPriceCents(null), SPOTLIGHT_PRICE_CENTS);
  assert.equal(usdText(3_675), "US$36.75");
  assert.equal(usdText(4_900), "US$49");
  assert.equal(spotlightPriceCents("constructor"), SPOTLIGHT_PRICE_CENTS, "never a value off the prototype");
  assert.equal(spotlightPriceCents("shop.iconic-tcg.com"), SPOTLIGHT_PRICE_CENTS, "the exact host only");
  for (const [host, cents] of Object.entries(FOUNDING_RATES)) {
    assert.ok(Number.isInteger(cents) && cents >= 50 && cents < SPOTLIGHT_PRICE_CENTS, `${host}: whole cents, a discount, above Stripe's minimum`);
    assert.equal(cleanStoreHost(host), host, `${host} is spelled the way a row's storeHost is`);
  }
  const server = readFileSync(new URL("../src/lib/sister-ads/server.ts", import.meta.url), "utf8");
  assert.match(server, /unit_amount: ad\.amountCents/, "Stripe charges the row's own amount");
  assert.match(server, /usdText\(offerCents\)/, "the renewal email names the amount the offer row will charge");
  assert.doesNotMatch(server, /amountCents: SPOTLIGHT_PRICE_CENTS/, "no offer is priced without asking for the store's rate");
});

test("owner grants: each one validates unchanged, one per store, and keeps the store's own line", () => {
  const hosts = new Set<string>();
  for (const g of OWNER_GRANTS) {
    const v = validateSpotlight(g);
    assert.equal(v.ok, true, g.storeHost);
    if (v.ok) assert.deepEqual(v.s, g);
    assert.equal(hosts.has(g.storeHost), false);
    hosts.add(g.storeHost);
  }
  const iconic = OWNER_GRANTS.find((g) => g.storeHost === "iconic-tcg.com");
  assert.equal(iconic?.line, "Authenticated real product from a store that reinvests in inspiring the next generation of players & collectors");
  assert.equal(iconic?.region, "UK");
});
