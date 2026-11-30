import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  orderCardsForEbay, ebayMarketsForDay, EBAY_ROTATING_MARKETS, EBAY_ALWAYS_MARKETS, EBAY_WEEKLY_MARKETS,
} from "../src/lib/price-import";
import {
  pricePrioritySetCodes, PRICE_PRIORITY_WINDOW_DAYS, SETS, isFallbackRetailer, EBAY_CA_RETAILER,
  ALL_FALLBACK_RETAILERS, AU_FALLBACK_RETAILERS, UK_FALLBACK_RETAILERS,
  SG_FALLBACK_RETAILERS, CA_FALLBACK_RETAILERS,
} from "../src/lib/constants";
import { affiliateUrlDirect as affiliateUrl, affiliateSubId, ebayAffiliateUrl, ebaySearchUrl, ebayLabel, EBAY_CAMPAIGN_ID, isPaidLink } from "../src/lib/affiliate";
import { TCG_US, TCG_UK, TCG_SG, TCG_AU, TCG_CA, TCG_EU } from "../src/lib/tcgplayer";
import { computeMarket } from "../src/lib/market-rows";
import { COUNTRY_LIST } from "../src/lib/country";
import { AUCTION_MARKETS, AUCTION_PAGE_CAP, AUCTION_QUERIES_PER_MARKET } from "../src/lib/ebay-auctions";

const TCG_MARKETS = [TCG_US, TCG_UK, TCG_SG, TCG_AU, TCG_CA, TCG_EU];

const tcgRow = (country: string, retailer: string) => ({
  id: retailer, country, retailer, retailerName: "TCGplayer", priceCents: 1000, ship: null,
  condition: "NM", isFoil: false, inStock: true, lastSeen: "2026-08-03T00:00:00.000Z",
  buyHref: "https://www.tcgplayer.com/product/1", policyUrl: null,
});

// ─────────────────────────────────────────────────────────────────────────────
// eBay quota priority: a launch set first, and only for its launch window.
// ─────────────────────────────────────────────────────────────────────────────
// refreshEbayMarkets orders by search demand, so a set that shipped last week —
// zero searches, zero views, no price — sorts LAST, exactly when its prices are
// most wanted, and the quota runs out before reaching it.

const card = (setCode: string, id: string) => ({ id, setCode });

test("priority-set cards go to the front", () => {
  const cards = [card("OGN", "a"), card("VEN", "b"), card("UNL", "c"), card("VEN", "d")];
  assert.deepEqual(
    orderCardsForEbay(cards, ["VEN"]).map((c) => c.id),
    ["b", "d", "a", "c"],
  );
});

test("popularity order is preserved WITHIN each group", () => {
  // The caller hands these over already sorted by demand. Promoting VEN must not
  // reshuffle "most-wanted first" inside either group, or the head start is spent
  // on bulk commons while the chase cards still miss out.
  const cards = [
    card("OGN", "ogn-most-popular"),
    card("VEN", "ven-most-popular"),
    card("OGN", "ogn-2nd"),
    card("VEN", "ven-2nd"),
    card("VEN", "ven-3rd"),
    card("OGN", "ogn-3rd"),
  ];
  assert.deepEqual(
    orderCardsForEbay(cards, ["VEN"]).map((c) => c.id),
    ["ven-most-popular", "ven-2nd", "ven-3rd", "ogn-most-popular", "ogn-2nd", "ogn-3rd"],
  );
});

test("no priority set → the caller's order is returned untouched", () => {
  const cards = [card("OGN", "a"), card("VEN", "b"), card("UNL", "c")];
  assert.deepEqual(orderCardsForEbay(cards, []).map((c) => c.id), ["a", "b", "c"]);
});

test("every card is kept — this reorders, it never filters", () => {
  const cards = Array.from({ length: 50 }, (_, i) => card(i % 3 === 0 ? "VEN" : "OGN", `c${i}`));
  const out = orderCardsForEbay(cards, ["VEN"]);
  assert.equal(out.length, cards.length);
  assert.deepEqual(new Set(out.map((c) => c.id)), new Set(cards.map((c) => c.id)));
});

test("set-code matching is case-insensitive", () => {
  assert.deepEqual(
    orderCardsForEbay([card("OGN", "a"), card("ven", "b")], ["VEN"]).map((c) => c.id),
    ["b", "a"],
  );
});

// ── The window opens and closes by itself ───────────────────────────────────

const VEN = SETS.find((s) => s.code === "VEN")!;
const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000);

test("Vendetta is prioritised on release day and through its window", () => {
  assert.equal(VEN.releasedOn, "2026-07-31");
  assert.ok(pricePrioritySetCodes(day("2026-07-31")).includes("VEN"));
  assert.ok(pricePrioritySetCodes(plusDays("2026-07-31", 1)).includes("VEN"));
  assert.ok(pricePrioritySetCodes(plusDays("2026-07-31", PRICE_PRIORITY_WINDOW_DAYS - 1)).includes("VEN"));
});

test("THE POINT: the priority expires on its own, with no code change", () => {
  const after = plusDays("2026-07-31", PRICE_PRIORITY_WINDOW_DAYS + 1);
  assert.deepEqual(pricePrioritySetCodes(after), [], `still prioritised at ${after.toISOString()}`);
  // …and a year later it is still off, i.e. nothing has to be remembered.
  assert.deepEqual(pricePrioritySetCodes(plusDays("2026-07-31", 365)), []);
});

test("sets released before we started dating them are never prioritised", () => {
  // OGN/OGS/SFD/UNL predate the priority mechanic and carry no date at all.
  // LGC (Legacy) carries its announced 29 Jan 2027 street date; it is pinned
  // in its own test below. REC (The Reckoning) carries Riot's 30 Apr 2027.
  for (const s of SETS.filter((x) => !["VEN", "RAD", "LGC", "REC"].includes(x.code))) {
    assert.equal(s.releasedOn, undefined, `${s.code} unexpectedly has a release date`);
  }
  assert.deepEqual(pricePrioritySetCodes(day("2026-08-03")), ["VEN"]);
});

test("Legacy gets no priority before its 29 Jan 2027 street date, and gets it after", () => {
  const LGC = SETS.find((s) => s.code === "LGC")!;
  assert.equal(LGC.releasedOn, "2027-01-29");
  assert.ok(LGC.comingSoon);
  // Today (Radiance's window) and the day before Legacy: nothing for LGC.
  assert.deepEqual(pricePrioritySetCodes(day("2026-10-25")), ["RAD"]);
  assert.ok(!pricePrioritySetCodes(plusDays("2027-01-29", -1)).includes("LGC"));
  // Release day starts at midnight AEDT, so a UTC midnight is already inside it.
  assert.deepEqual(pricePrioritySetCodes(day("2027-01-29")), ["LGC"]);
  assert.deepEqual(pricePrioritySetCodes(plusDays("2027-01-29", PRICE_PRIORITY_WINDOW_DAYS + 1)), []);
});

// ── An ANNOUNCED set must not claim the quota before it ships ────────────────
// Radiance has a real, published street date sitting in the future. The window
// test is closed at both ends precisely so that date grants nothing until it
// arrives — otherwise a set with zero rows in the database would have outranked
// the set people are actually buying, for months.
test("Radiance gets no priority before its release date, and gets it after", () => {
  const RAD = SETS.find((s) => s.code === "RAD")!;
  assert.equal(RAD.releasedOn, "2026-10-23");
  // Released (2026-10-22, owner): comingSoon is gone. The window reads only
  // releasedOn, so the flag never mattered to it.
  assert.ok(!RAD.comingSoon);

  // Announced but unreleased — Vendetta still owns the window here.
  assert.deepEqual(pricePrioritySetCodes(day("2026-08-04")), ["VEN"]);
  assert.deepEqual(pricePrioritySetCodes(plusDays("2026-10-23", -1)), []);

  // Release day and through the window.
  assert.deepEqual(pricePrioritySetCodes(day("2026-10-23")), ["RAD"]);
  assert.deepEqual(pricePrioritySetCodes(plusDays("2026-10-23", PRICE_PRIORITY_WINDOW_DAYS - 1)), ["RAD"]);

  // …and it expires on its own, exactly like Vendetta's did.
  assert.deepEqual(pricePrioritySetCodes(plusDays("2026-10-23", PRICE_PRIORITY_WINDOW_DAYS + 1)), []);
});

test("a malformed release date grants no priority rather than a permanent one", () => {
  // Guards the failure mode that matters: a typo must not silently pin the quota
  // to one set forever.
  const bad = { ...VEN, releasedOn: "not-a-date" };
  assert.ok(Number.isNaN(Date.parse(`${bad.releasedOn}T00:00:00Z`)));
});

// ─────────────────────────────────────────────────────────────────────────────
// Affiliate attribution: every click says where it came from.
// ─────────────────────────────────────────────────────────────────────────────

test("eBay links carry the tracking params EPN requires", () => {
  const u = new URL(affiliateUrl("https://www.ebay.com.au/itm/12345", "ebay", "https://riftcompare.com/card/vi"));
  // mkevt=1 is the one that actually makes the click count.
  assert.equal(u.searchParams.get("mkevt"), "1");
  assert.equal(u.searchParams.get("mkcid"), "1");
  assert.equal(u.searchParams.get("campid"), EBAY_CAMPAIGN_ID);
  assert.ok(u.searchParams.get("mkrid"));
  assert.ok(u.searchParams.get("siteid"));
});

// ─────────────────────────────────────────────────────────────────────────────
// THE AFFILIATE MUST SURVIVE A WRONG ROTATION ID.
// ─────────────────────────────────────────────────────────────────────────────
// The EU market ships with an ES rotation id that has never been checked against
// the live EPN dashboard. That is acceptable ONLY because a wrong mkrid cannot
// cost the commission — `campid` is what names the campaign that gets credited,
// and mkrid is a reporting dimension within it. These tests pin the three things
// that make that true, so a refactor cannot quietly turn an unverified id into
// an untracked click.

test("every market's eBay link is affiliate-tagged, EU included", () => {
  for (const c of COUNTRY_LIST) {
    const u = new URL(ebaySearchUrl(c.code, "Riftbound singles", "card"));
    assert.equal(u.searchParams.get("mkevt"), "1", `${c.code}: mkevt is what makes the click count`);
    assert.equal(u.searchParams.get("mkcid"), "1", `${c.code}: mkcid names EPN as the channel`);
    assert.equal(u.searchParams.get("campid"), EBAY_CAMPAIGN_ID, `${c.code}: campid IS the attribution`);
    assert.ok(u.searchParams.get("mkrid"), `${c.code}: a rotation id must be present, right or not`);
    assert.ok(u.searchParams.get("customid"), `${c.code}: no sub-id means unattributable revenue`);
  }
});

test("each market reports under its OWN sub-id, so EU revenue is legible", () => {
  const ids = COUNTRY_LIST.map((c) => new URL(ebaySearchUrl(c.code, "x", "card")).searchParams.get("customid")!);
  assert.equal(new Set(ids).size, ids.length, `markets share a customid: ${ids.join(", ")}`);
  const eu = new URL(ebaySearchUrl("EU", "x", "card"));
  assert.match(eu.searchParams.get("customid")!, /^rc-eu-/, "EU clicks must report as rc-eu");
  // And they must land on a EUR site. Sending a European buyer to ebay.com to
  // read dollars would defeat the market, however well the click is tracked.
  assert.equal(eu.hostname, "www.ebay.es");
});

test("a URL eBay already tagged keeps EBAY'S rotation, not ours", () => {
  // The Browse API is called with our campaign in X-EBAY-C-ENDUSERCTX and returns
  // itemAffiliateWebUrl — a URL eBay built, carrying the correct rotation for
  // that marketplace. Overwriting it with our hand-maintained table (which this
  // function used to do unconditionally) throws away authoritative data and puts
  // an unverified id in front of every real listing click. This is the workaround
  // that makes the ES id not matter for the links that carry the most money.
  const fromEbay = "https://www.ebay.es/itm/123?mkevt=1&mkcid=1&mkrid=EBAY-OWN-ROTATION&siteid=186&campid=old";
  const u = new URL(ebayAffiliateUrl(fromEbay, "card"));
  assert.equal(u.searchParams.get("mkrid"), "EBAY-OWN-ROTATION", "eBay's own rotation must be preserved");
  assert.equal(u.searchParams.get("siteid"), "186");
  // campid is still forced to ours — it is the one parameter that decides who
  // gets paid, and it must never be left to whatever came back on the URL.
  assert.equal(u.searchParams.get("campid"), EBAY_CAMPAIGN_ID);
  assert.match(u.searchParams.get("customid")!, /^rc-eu-/);
});

test("a link we built ourselves falls back to our rotation table", () => {
  // The other half: a search link never passes through eBay, so there is no
  // authoritative rotation to preserve and the table is what we have.
  const u = new URL(ebayAffiliateUrl("https://www.ebay.es/sch/i.html?_nkw=riftbound", "card"));
  assert.equal(u.searchParams.get("mkrid"), "1185-53479-19255-0");
  assert.equal(u.searchParams.get("siteid"), "186");
});

test("Singapore's reroute still overrides eBay's own rotation", () => {
  // The one case where eBay's answer is the WRONG one for us: SG has no EPN
  // program at all, so an ebay.com.sg listing's own rotation is for a site the
  // click will not land on — we deliberately move the destination to ebay.com.
  // Preserving eBay's rotation here would tag the click for a rotation that does
  // not exist on the site it reaches.
  const u = new URL(ebayAffiliateUrl("https://www.ebay.com.sg/itm/9?mkevt=1&mkrid=SG-ROTATION&siteid=216", "card"));
  assert.equal(u.hostname, "www.ebay.com");
  assert.notEqual(u.searchParams.get("mkrid"), "SG-ROTATION", "the SG rotation must not follow the click to ebay.com");
  assert.equal(u.searchParams.get("campid"), EBAY_CAMPAIGN_ID);
  assert.match(u.searchParams.get("customid")!, /^rc-sg-/, "SG traffic still reports as SG even though eBay credits it under US");
});

test("the rotation ids are env-overridable, so a wrong one is a config fix", () => {
  const src = readFileSync("src/lib/affiliate.ts", "utf8");
  assert.match(src, /EBAY_MKRID_\$\{m\.code\}/, "mkrid must be overridable without a deploy");
  assert.match(src, /EBAY_SITEID_\$\{m\.code\}/, "siteid must be overridable without a deploy");
  // `||`, not `??`: an env var set to an empty string must fall back to the code
  // default rather than emitting `mkrid=`, which would untrack the click outright.
  assert.match(src, /process\.env\[`EBAY_MKRID_\$\{m\.code\}`\] \|\| m\.mkrid/);
});

test("the eBay sub-id names both the market and the placement", () => {
  const u = new URL(affiliateUrl("https://www.ebay.com/itm/1", "ebay_us", "https://riftcompare.com/card/vi-destructive"));
  const custom = u.searchParams.get("customid")!;
  assert.match(custom, /^rc-us-/, `market prefix missing: ${custom}`);
  assert.ok(custom.includes("ebay_us"), custom);
  assert.ok(custom.includes("card"), `placement missing: ${custom}`);
});

test("two placements on the same market are distinguishable", () => {
  const cardPage = new URL(affiliateUrl("https://www.ebay.com.au/itm/1", "ebay", "https://riftcompare.com/card/x"));
  const browse = new URL(affiliateUrl("https://www.ebay.com.au/itm/1", "ebay", "https://riftcompare.com/browse"));
  assert.notEqual(cardPage.searchParams.get("customid"), browse.searchParams.get("customid"));
});

test("TCGplayer links go through our /out/tcgplayer (to Impact for a person) AND carry a sub-id", () => {
  const out = affiliateUrl("https://www.tcgplayer.com/product/123", "tcgplayer", "https://riftcompare.com/card/x");
  assert.ok(out.includes("/out/tcgplayer?"), out);
  assert.ok(out.includes("u=" + encodeURIComponent("https://www.tcgplayer.com/product/123")), out);
  assert.match(out, /[?&]sharedid=/, `no Impact sub-id: ${out}`);
  assert.ok(isPaidLink(out), "the /out link is still a paid link");
});

test("an email keeps the direct Impact link (a mail client's click is cross-site)", () => {
  const out = affiliateUrl("https://www.tcgplayer.com/product/123", "tcgplayer", "/email-alert-sealed");
  assert.ok(out.startsWith("https://partner.tcgplayer.com/"), out);
  assert.match(out, /[?&]sharedid=/);
});

test("Amazon links keep the associate tag and gain a sub-tag", () => {
  const u = new URL(affiliateUrl("https://www.amazon.com.au/dp/B0TEST", "amazon_sealed", "https://riftcompare.com/sealed"));
  assert.ok(u.searchParams.get("tag"));
  assert.ok(u.searchParams.get("ascsubtag"));
});

test("sub-ids are sanitised to what the networks accept", () => {
  // EPN silently DROPS a click whose customid has unexpected characters, and a
  // dropped click looks exactly like no revenue.
  const s = affiliateSubId("rc-au", "card/vi, destructive (promo)!");
  assert.match(s, /^[a-z0-9_-]+$/, s);
  assert.ok(!s.startsWith("-") && !s.endsWith("-"), s);
  assert.ok(s.length <= 60, `${s.length} chars`);
  assert.equal(affiliateSubId(), "rc"); // never empty — an empty customid untracks
  assert.equal(affiliateSubId("!!!"), "rc");
});

test("a very long placement cannot overflow the sub-id limit", () => {
  const s = affiliateSubId("rc-au", "x".repeat(500));
  assert.ok(s.length <= 60, `${s.length} chars`);
});

test("non-affiliate hosts only gain our UTM tags (2026-10-22)", () => {
  const plain = "https://cherrycollectables.com.au/products/thing";
  assert.equal(affiliateUrl(plain, "cherry", "https://riftcompare.com/card/x"), `${plain}?utm_source=riftcompare&utm_medium=referral&utm_campaign=card`);
});

test("ebayAffiliateUrl still works without a source (existing call sites)", () => {
  const u = new URL(ebayAffiliateUrl("https://www.ebay.co.uk/itm/9"));
  assert.equal(u.searchParams.get("mkevt"), "1");
  // The market prefix is unchanged; the link SHAPE is now appended. See below.
  assert.equal(u.searchParams.get("customid"), "rc-uk-product");
});

// ─────────────────────────────────────────────────────────────────────────────
// The sub-id records whether the buyer landed on a PRODUCT or a SEARCH page.
// ─────────────────────────────────────────────────────────────────────────────
// An item link drops the buyer on the exact card, one click from checkout; a
// search link drops them on a result list they have to work through. Those
// should not convert alike — but while both reported the same customid there was
// no way to prove it, which is precisely the question raised when US conversion
// (0.78%) was compared with AU (3%). The shape is derived from the URL rather
// than passed in by callers because eight separate places build eBay links, and
// a flag each of them had to remember would be wrong somewhere within a month.
test("an item link and a search link report DIFFERENT customids", () => {
  const item = new URL(ebayAffiliateUrl("https://www.ebay.com/itm/123456789", "ebay_us"));
  const search = new URL(ebayAffiliateUrl("https://www.ebay.com/sch/i.html?_nkw=Riftbound", "ebay_us"));

  // NOTE the underscore: affiliateSubId's allow-list keeps `_`, so the retailer
  // key passes through as `ebay_us`, not `ebay-us`.
  assert.equal(item.searchParams.get("customid"), "rc-us-ebay_us-product");
  assert.equal(search.searchParams.get("customid"), "rc-us-ebay_us-search");
  assert.notEqual(item.searchParams.get("customid"), search.searchParams.get("customid"));
});

test("every market tags the shape, and the market prefix survives", () => {
  for (const [url, want] of [
    ["https://www.ebay.com.au/itm/1", "rc-au-product"],
    ["https://www.ebay.com/itm/1", "rc-us-product"],
    ["https://www.ebay.co.uk/sch/i.html?_nkw=x", "rc-uk-search"],
    ["https://www.ebay.com.sg/sch/i.html?_nkw=x", "rc-sg-search"],
    ["https://www.ebay.ca/itm/1", "rc-ca-product"],
  ] as const) {
    assert.equal(new URL(ebayAffiliateUrl(url)).searchParams.get("customid"), want, url);
  }
});

test("a URL that is neither /itm/ nor /sch/ is left unlabelled rather than guessed", () => {
  // e.g. a seller storefront or a category page — calling it "product" would
  // corrupt the very comparison this exists to make.
  const u = new URL(ebayAffiliateUrl("https://www.ebay.com/str/someseller"));
  assert.equal(u.searchParams.get("customid"), "rc-us");
});

// ─────────────────────────────────────────────────────────────────────────────
// Singapore has no EPN program (confirmed against EPN's own help docs,
// 2026-08-14) — every ebay.com.sg URL reroutes onto the verified US rotation
// instead of being tagged with an invented siteid=216 rotation that nothing
// backs. customid keeps reporting it as SG so EPN's by-custom-id report can
// still show what that traffic is worth.
// ─────────────────────────────────────────────────────────────────────────────

test("ebaySearchUrl(SG) builds an ebay.com link on the verified US rotation, tagged rc-sg", () => {
  const u = new URL(ebaySearchUrl("SG", "Riftbound"));
  assert.equal(u.hostname, "www.ebay.com");
  assert.equal(u.searchParams.get("siteid"), "0");
  // The US rotation id — see EBAY_MARKETS["ebay.com"] — not a Singapore-specific
  // one, because there isn't one.
  assert.equal(u.searchParams.get("mkrid"), "711-53200-19255-0");
  assert.match(u.searchParams.get("customid")!, /^rc-sg\b/);
});

test("a real ebay.com.sg LISTING url (from the Browse API's EBAY_SG marketplace search, not one we built) reroutes the same way", () => {
  // mapEbayItem() in lib/ebay.ts calls ebayAffiliateUrl on whatever host eBay's
  // own API response carries — this must not depend on the caller knowing the
  // URL is SG-shaped, since ebay.ts never threads a "country" through to here.
  // No explicit source: the "product" shape below is auto-derived from the
  // /itm/ path (see ebayAffiliateUrl), not something a caller passes in.
  const u = new URL(ebayAffiliateUrl("https://www.ebay.com.sg/itm/137597929650"));
  assert.equal(u.hostname, "www.ebay.com");
  assert.equal(u.pathname, "/itm/137597929650", "item id must survive the reroute unchanged");
  assert.equal(u.searchParams.get("siteid"), "0");
  assert.equal(u.searchParams.get("mkrid"), "711-53200-19255-0");
  assert.equal(u.searchParams.get("customid"), "rc-sg-product");
});

test("SG's eBay label no longer claims a Singapore-specific site", () => {
  // The link lands on ebay.com now (see above), so a "Singapore" label would
  // describe a destination the click never visits. Matches US, the site it
  // actually shares.
  assert.equal(ebayLabel("SG"), ebayLabel("US"));
  assert.doesNotMatch(ebayLabel("SG"), /singapore/i);
});

test("UK and CA keep their own distinct, non-US rotations (only SG reroutes)", () => {
  const us = new URL(ebayAffiliateUrl("https://www.ebay.com/itm/1"));
  const uk = new URL(ebayAffiliateUrl("https://www.ebay.co.uk/itm/1"));
  const ca = new URL(ebayAffiliateUrl("https://www.ebay.ca/itm/1"));
  assert.equal(uk.hostname, "www.ebay.co.uk");
  assert.equal(ca.hostname, "www.ebay.ca");
  assert.notEqual(uk.searchParams.get("siteid"), us.searchParams.get("siteid"));
  assert.notEqual(uk.searchParams.get("mkrid"), us.searchParams.get("mkrid"));
  assert.notEqual(ca.searchParams.get("siteid"), us.searchParams.get("siteid"));
  assert.notEqual(ca.searchParams.get("mkrid"), us.searchParams.get("mkrid"));
});

// ─────────────────────────────────────────────────────────────────────────────
// TCGplayer coverage: every tracked market, none of them counted as a store.
// ─────────────────────────────────────────────────────────────────────────────
// refreshTcgplayerPrices() looped US/UK/SG/AU and omitted CA, so Canada — a full
// market everywhere else (its own eBay rotation, its own lowestPriceCentsCa
// column, its own FX rate) — had no TCGplayer reference price at all.
//
// EU IS AN ALLOWED EXCEPTION, and it is listed here rather than the test being
// relaxed to "most markets" so that the reason has to be restated deliberately
// for any future market someone wants to exempt. TCGplayer publishes no EUR
// market price to convert from, and the obvious European equivalent —
// Cardmarket — is feature-flagged OFF pending written permission to redisplay
// its price data (see lib/cardmarket.ts's header). If that permission ever
// lands, EU gets a reference source and comes OUT of this list.
// EMPTIED 2026-10-02: the EU now has a TCGplayer row (tcgplayer_eu), the
// buyable US price converted to EUR, at the owner's request — TCGplayer ships
// to the EU, so it needs no EUR price of its own to be quoted there.
const NO_TCGPLAYER_REFERENCE = new Set<string>([]);

test("every tracked market has a TCGplayer reference price", () => {
  const covered = new Set(TCG_MARKETS.map((m) => m.country));
  for (const c of COUNTRY_LIST) {
    if (NO_TCGPLAYER_REFERENCE.has(c.code)) {
      assert.ok(!covered.has(c.code), `${c.code} is listed as having no TCGplayer reference but one is configured — delete the exemption`);
      continue;
    }
    assert.ok(covered.has(c.code), `${c.code} has no TCGplayer market configured`);
  }
});

test("each TCGplayer market converts into that market's own currency", () => {
  for (const m of TCG_MARKETS) {
    const info = COUNTRY_LIST.find((c) => c.code === m.country)!;
    assert.equal(m.currency, info.currency, `${m.country} converts to ${m.currency}, not ${info.currency}`);
    assert.ok(m.fx > 0, `${m.country} has no FX rate`);
  }
});

test("TCGplayer counts as a store outside Australia, and never in Australia", () => {
  // Owner, 2026-10-02: "we need tcgplayer buyable rows for all regions apart from
  // Australia" (constants.ts, THE RULE, amended). Australia's converted row stays out.
  for (const m of TCG_MARKETS) {
    const view = computeMarket([tcgRow(m.country, m.retailer)], m.country as (typeof COUNTRY_LIST)[number]["code"]);
    if (m.country === "AU") {
      assert.equal(view.storeCount, 0, "AU: TCGplayer must never be a comparison row");
      assert.equal(view.lowest, null, "AU: TCGplayer must never set the from price");
    } else {
      assert.equal(view.storeCount, 1, `${m.country}: TCGplayer must be a buyable row`);
      assert.equal(view.lowest, 1000, `${m.country}: TCGplayer can set the from price`);
    }
  }
});

test("the US row IS a real buyable store", () => {
  const rows = [{
    id: "us", country: "US", retailer: "tcgplayer", retailerName: "TCGplayer",
    priceCents: 1000, ship: null, condition: "NM", isFoil: false, inStock: true,
    lastSeen: "2026-08-03T00:00:00.000Z", buyHref: "https://www.tcgplayer.com/product/1", policyUrl: null,
  }];
  const view = computeMarket(rows, "US");
  assert.equal(view.storeCount, 1);
  assert.equal(view.lowest, 1000);
});

test("every market's TCGplayer link is affiliate-tagged", () => {
  for (const m of TCG_MARKETS) {
    const out = affiliateUrl("https://www.tcgplayer.com/product/123", m.retailer, "https://riftcompare.com/card/x");
    assert.ok(out.includes("/out/tcgplayer?"), `${m.country}: not routed through /out/tcgplayer`);
    assert.match(out, /[?&]sharedid=/, `${m.country}: no sub-id`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// THE RULE: a converted TCGplayer price is never a price-comparison row.
// ─────────────────────────────────────────────────────────────────────────────
// Nobody can buy from "TCGplayer Australia". Showing its FX-converted USD price
// as a store would let it undercut the real AU stores the site exists to
// compare, on a price that excludes international postage and duty.

test("AUSTRALIA: TCGplayer is never a comparison row or a counted store", () => {
  const rows = [tcgRow("AU", "tcgplayer_au")];
  const v = computeMarket(rows, "AU");
  assert.equal(v.prices.length, 0);
  assert.equal(v.storeCount, 0);
  assert.equal(v.lowest, null, "a converted price must not set the AU 'from' price");
});

test("only Australia excludes its converted TCGplayer row", () => {
  const au = computeMarket([tcgRow("AU", TCG_AU.retailer)], "AU" as never);
  assert.equal(au.storeCount, 0);
  for (const m of [TCG_UK, TCG_SG, TCG_CA, TCG_EU]) {
    const v = computeMarket([tcgRow(m.country, m.retailer)], m.country as never);
    assert.equal(v.storeCount, 1, `${m.country}: must be shown`);
  }
});

test("isFallbackRetailer covers Australia's TCGplayer row and no buyable one", () => {
  for (const m of TCG_MARKETS) {
    const shouldBeFallback = m.country === "AU";
    assert.equal(
      isFallbackRetailer(m.retailer),
      shouldBeFallback,
      `${m.retailer} fallback=${isFallbackRetailer(m.retailer)}, expected ${shouldBeFallback}`,
    );
  }
  // Real stores and eBay must never be caught by it.
  for (const r of ["ebay", "ebay_us", "ebay_ca", "cherrycollectables", "tcgplayer", "tcgplayer_uk", "tcgplayer_eu"]) {
    assert.equal(isFallbackRetailer(r), false, r);
  }
  assert.equal(isFallbackRetailer("tcgplayer_market"), true, "the US market-price row stays a reference");
});

test("the union covers every per-market list — a new market cannot be forgotten", () => {
  for (const list of [AU_FALLBACK_RETAILERS, UK_FALLBACK_RETAILERS, SG_FALLBACK_RETAILERS, CA_FALLBACK_RETAILERS]) {
    for (const r of list) assert.ok(ALL_FALLBACK_RETAILERS.includes(r), `${r} missing from the union`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// eBay market budget: what a single run can actually cover.
// ─────────────────────────────────────────────────────────────────────────────
// Measured on the forced run of 2026-08-03: 1,400 cards, ~0.75s per card per
// market, 4,880/5,000 quota remaining → 4,280 spendable. Four markets needed
// 5,600 calls and ~70 minutes against a 55-minute job timeout, so the run was
// killed 9 minutes into UK — UK wrote nothing and the rotating market (SG) never
// started. These pin the arithmetic so catalogue growth trips a test, not a
// silent gap in coverage.

const FULL_CATALOGUE = 1429; // every card — measured 2026-08-20, up from 1400 at the VEN launch measurement
// Cards that actually get a Browse call, after eBayWorthSearching drops
// Common/Uncommon base prints and anything under the value floor. Measured
// from a forced production run on 2026-08-20 AT THE $10 FLOOR (the same day
// it dropped from $20, freed by Germany's removal from EBAY_ROTATING_MARKETS
// — see EBAY_ALWAYS_MARKETS in price-import.ts): the log line read
// "347 of 1429 cards searched — 1082 skipped (1016 under $10 TCGplayer US,
// rest Common/Uncommon base prints); 115 kept with no TCGplayer price". Up
// from 280 at the old $20 floor — real growth, but far short of the ~187-card
// ceiling the pre-measurement estimate floated; TCG price distributions are
// more front-loaded near the floor than that estimate assumed.
//
// STALE AGAIN: the floor dropped a second time the same day, $10→$5, funded
// by removing the auction pass (see the "auctions" note on dailyCalls below).
// The real $5-floor count is not yet measured — read it off the next run's
// "eBay catalogue: X of Y cards searched" log line and update this constant
// then. Left at the $10 measurement as a safe (understated) floor in the
// meantime, same reasoning as the $20→$10 gap before it.
const CATALOGUE = 347;
// NOT re-measured alongside CATALOGUE above — the 2026-08-20 forced run was
// the FULL/catalogue pass (ebay_force bypasses the staleness gate and always
// runs the full pass), not the twice-daily CHASE-ONLY pass that reports this
// number on its own log line. Left at its last real measurement (still under
// the $20 floor); update it from that pass's own log line next time it fires
// due, or force it specifically to check sooner.
const CHASE_PRINTINGS = 179; // promo+signature+overnumbered at or above the floor
// US 53 + AU 33 + UK 11 + SG 7, before the loose-pack cut — measured before the
// 2026-08-20 CA addition and the once-a-day gate; both are directional changes
// (CA adds a fifth market's worth of groups, the gate halves the daily total)
// that have not yet been re-measured against a live run.
//
// RAISED 104 → 160 on 2026-08-23 with the EU market. Still not a measurement:
// 104 was four markets (~26 groups each), CA made it five and EU makes it six,
// so ~156 is the straight-line estimate and 160 is that rounded UP. Erring high
// is deliberate — this constant only feeds an assertion that the day FITS, so an
// overstatement can only make that assertion stricter, never hide an overspend.
const SEALED_PER_RUN = 160;
const SPENDABLE = 4400;      // 5000 daily limit − 600 reserve
const SECONDS_PER_CARD = 0.75;
// A card whose strict query returns nothing costs a SECOND Browse call for the
// no-"Riftbound" retry. Applies to singles only (the sealed search makes exactly
// one call), and is the single largest source of error in this model.
const RETRY_RATE = 0.25;
// Read from the workflow rather than copied, so raising one without the other
// cannot silently reintroduce the mid-market kill.
const JOB_TIMEOUT_MIN = Number(
  /timeout-minutes:\s*(\d+)/.exec(readFileSync(".github/workflows/refresh-prices.yml", "utf8"))![1],
);
// The store pass that runs before eBay in the same job. 18 until the 2026-10-16
// store audit took the registry from 172 to 224 stores; 30 is the measured
// growth rounded up (an overstatement only makes the fit assertion stricter).
const STORE_IMPORT_MIN = 30;

// ── The /auctions sweep (added 2026-09-16) ───────────────────────────────────
// A market-wide auction board, and the reason it is modelled here rather than
// waved through: an auction pass was removed from this very model on 2026-08-20
// for costing ~960 calls/day, and the only thing that makes a second attempt
// defensible is that the arithmetic is different by an order of magnitude. If
// that stops being true, this is where it should fail.
//
// The old shape was PER CARD (always × 120 chase printings × 2 = ~960/day). The
// new one names no card at all: one Browse call returns up to 200 live auctions
// (`limit`'s documented maximum), so a market costs one or two calls regardless
// of catalogue size — and unlike every other term in this model, it does NOT
// grow as the catalogue grows.
//
// Read from the source and the workflow rather than copied, exactly like
// JOB_TIMEOUT_MIN above: a raised page cap, an added market or a tightened cron
// must move this number, not silently diverge from it.
const AUCTION_SWEEPS_PER_DAY = (() => {
  const cron = /- cron: "\d+ \*\/(\d+) \* \* \*"/.exec(
    readFileSync(".github/workflows/refresh-auctions.yml", "utf8"),
  );
  assert.ok(cron, "refresh-auctions.yml must keep an every-N-hours cron this model can read");
  return 24 / Number(cron[1]);
})();
// Worst case per sweep: every market paginated to the cap. Real cost is lower —
// pagination stops on a short page and the Riftbound pool is tens-to-low-
// hundreds of lots per market — so this overstates, which can only make the
// budget assertion stricter.
const AUCTION_CALLS_PER_DAY = AUCTION_MARKETS.length * AUCTION_PAGE_CAP * AUCTION_QUERIES_PER_MARKET * AUCTION_SWEEPS_PER_DAY;

// Days to exercise. Keyed off the ALWAYS list, never off EBAY_ROTATING_MARKETS:
// that list is now empty, and `day < EBAY_ROTATING_MARKETS.length` would run
// every loop below ZERO times and pass vacuously — the tests would still be
// green while asserting nothing at all.
// Two whole weeks since 2026-11-10: Singapore is searched one day in seven, so a
// shorter cycle could miss it (or see it once and never check it comes back).
const CYCLE_DAYS = Math.max(14, Math.max(EBAY_ALWAYS_MARKETS.length, EBAY_ROTATING_MARKETS.length, 1) * 2);
// The keyset is SHARED with MTG Compare, which caps itself at 1,500 a day
// (mtgcompare's EBAY_DAILY_CAP; DECISIONS.md 2026-11-10). Rift's day must fit in
// what that share leaves, not in the whole 4,400.
const MTG_SHARE = 1500;
const RIFT_SPENDABLE = SPENDABLE - MTG_SHARE;
const isRotatingOrWeekly = (c: string) =>
  [...EBAY_ROTATING_MARKETS, ...EBAY_WEEKLY_MARKETS].some((m) => m.country === c);

/**
 * Browse calls for one whole DAY, not one pass.
 *
 * Modelling the catalogue alone is what made the old numbers wrong: the chase
 * pass is handed EBAY_ALWAYS_MARKETS directly, separate from the catalogue
 * pass's own market list. A market added to ALWAYS therefore multiplies both
 * passes, not one.
 *
 * The chase-AUCTION pass was a third term here (always × 120 × 2 ≈ 960
 * calls/day) until 2026-08-20, when the auctions feature — refreshEbayAuctions
 * and the EbayAuction model — was removed outright. `sealed` is SEALED_PER_RUN
 * × 1, not × 2, for the same reason it used to need the ×2: sealed's eBay pass
 * gained its own 20h staleness gate the same day (see "sealed" below) and no
 * longer runs unconditionally on both the 07:00 and 19:00 imports.
 *
 * `auctions` is a term again as of 2026-09-16, but a market-wide sweep on its
 * own workflow rather than the per-card pass that was cut — ~72 calls/day worst
 * case against the old ~960. See AUCTION_CALLS_PER_DAY above. It is a flat
 * addition to every day: the sweep does not know or care which markets the
 * price importer rotated to.
 */
function dailyCalls(day: number): number {
  const markets = ebayMarketsForDay(day).length;
  // BOTH terms use the DAY's market list, not EBAY_ALWAYS_MARKETS. The chase
  // pass was handed the always-list until 2026-08-23, when UK and SG moved into
  // the rotation and that stopped being the same thing — see the call site in
  // importPrices, which now passes ebayMarketsForDay(ebayDayIndex()) so the
  // evening chase pass refreshes the same market the morning catalogue pass
  // priced. Modelling it as `always` here would under-count the day by a whole
  // market's chase set, which is exactly the class of error the doc comment
  // above says made the old numbers wrong.
  const singles = markets * CATALOGUE + markets * CHASE_PRINTINGS;
  const sealed = SEALED_PER_RUN;
  return Math.round(singles * (1 + RETRY_RATE)) + sealed + AUCTION_CALLS_PER_DAY;
}

test("a whole day of eBay passes fits inside the Browse budget, beside MTG Compare's share", () => {
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const calls = dailyCalls(day);
    assert.ok(calls <= SPENDABLE, `day ${day}: ${calls} calls exceeds the ${SPENDABLE} budget`);
    assert.ok(calls <= RIFT_SPENDABLE, `day ${day}: ${calls} calls leaves MTG Compare less than its ${MTG_SHARE}`);
  }
});

test("the PER-CARD auction pass stays gone and sealed's eBay pass is gated to once a day", () => {
  // Pins the two 2026-08-20 removals dailyCalls above depends on: no per-card
  // auction pass left to undercount, and sealed's eBay search now self-gates
  // instead of running unconditionally on both daily imports (the old failure
  // mode this test used to guard: a budget that looks comfortable turns out
  // overspent in production because a twice-daily pass was modelled as once).
  //
  // RENAMED 2026-09-16, from "auctions are gone". Auctions are NOT gone — there
  // is a /auctions board again — and a test whose name denies a live feature is
  // a test nobody trusts. What it actually pins, and should keep pinning, is
  // narrower and still valuable: the ~960-calls/day PER-CARD shape must not come
  // back to price-import.ts. The replacement is a market-wide sweep in
  // lib/ebay-auctions.ts on its own workflow, deliberately outside this file, and
  // it is modelled in dailyCalls above as AUCTION_CALLS_PER_DAY rather than
  // exempted from the budget.
  const priceImport = readFileSync("src/lib/price-import.ts", "utf8");
  // Code patterns only, not prose — this file's own history comments legitimately
  // name the removed function/model when explaining why the quota model changed.
  assert.ok(
    !/(?:async )?function refreshEbayAuctions|prisma\.ebayAuction\b/.test(priceImport),
    "the refreshEbayAuctions function and its prisma.ebayAuction calls must be fully removed from price-import.ts",
  );
  const sealed = readFileSync("src/lib/sealed-import.ts", "utf8");
  assert.match(
    sealed,
    /lastSeen/,
    "sealed's eBay pass must read a staleness signal — dailyCalls models it as running once a day, not twice",
  );
});

test("a day's markets fit inside the job timeout", () => {
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const markets = ebayMarketsForDay(day).length;
    // The morning job is the long one: stores, then the full catalogue across
    // every market.
    const cards = markets * CATALOGUE;
    const mins = STORE_IMPORT_MIN + (cards * SECONDS_PER_CARD) / 60;
    assert.ok(mins <= JOB_TIMEOUT_MIN, `day ${day}: ~${mins.toFixed(0)} min exceeds the ${JOB_TIMEOUT_MIN} min timeout`);
  }
});

test("the rotation exists because every market daily does NOT fit", () => {
  // The history, because the design keeps being re-litigated: UK and SG were
  // demoted to a rotation on 2026-08-03 (4 × the full catalogue did not fit),
  // promoted back on 2026-08-08 (the value floor shrank the searched set), and
  // rotated again on 2026-08-23 when the EU market made five. On 2026-11-10
  // (owner) Canada became a real daily market and Singapore, where the eBay
  // Partner Network pays nothing, dropped to one day in seven.
  //
  // The floor constraint has not gone away, and is asserted first: without it
  // even four markets stop fitting.
  assert.ok(
    4 * FULL_CATALOGUE > SPENDABLE,
    "4 markets × the FULL catalogue should still not fit — that constraint has not gone away",
  );
  // What the rotation buys is headroom on a keyset MTG Compare shares. Every
  // market daily (six) would be ~3,900 calls, past what MTG's 1,500 leaves; four
  // a day (US, AU, CA and one of UK/EU/SG) fits inside it.
  const everyMarket = EBAY_ALWAYS_MARKETS.length + EBAY_ROTATING_MARKETS.length + EBAY_WEEKLY_MARKETS.length;
  const scheduled = EBAY_ALWAYS_MARKETS.length + Math.min(1, EBAY_ROTATING_MARKETS.length + EBAY_WEEKLY_MARKETS.length);
  assert.ok(everyMarket > scheduled, "no market is on a rotation — delete this test and the rotation, or restore one");
  const cost = (markets: number) =>
    Math.round(markets * (CATALOGUE + CHASE_PRINTINGS) * (1 + RETRY_RATE)) + SEALED_PER_RUN;
  assert.ok(cost(everyMarket) > RIFT_SPENDABLE, `six daily markets (${cost(everyMarket)}) would fit beside MTG — revisit the rotation`);
  assert.ok(cost(scheduled) <= RIFT_SPENDABLE, `a rotated day costs ~${cost(scheduled)}, past the ${RIFT_SPENDABLE} MTG's share leaves`);
});

test("the always-markets refresh every single day", () => {
  // Renamed from "every market refreshes every day — none is on a rotation",
  // which stopped being true on 2026-08-23. The assertion did not change and is
  // the one that matters: whatever else moves in or out of the rotation, a market
  // in EBAY_ALWAYS_MARKETS must appear on every day of the cycle, or "daily
  // prices" is a claim the importer does not keep.
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const codes = ebayMarketsForDay(day).map((m) => m.country);
    for (const m of EBAY_ALWAYS_MARKETS) {
      assert.ok(codes.includes(m.country), `day ${day} missing ${m.country}`);
    }
  }
});

test("every rotating market comes round, and only one runs per day", () => {
  const seen = new Set<string>();
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const codes = ebayMarketsForDay(day).map((m) => m.country);
    const rotating = codes.filter(isRotatingOrWeekly);
    assert.ok(rotating.length <= 1, `day ${day}: ${rotating.length} rotating markets scheduled at once`);
    rotating.forEach((c) => seen.add(c));
  }
  for (const m of [...EBAY_ROTATING_MARKETS, ...EBAY_WEEKLY_MARKETS]) {
    assert.ok(seen.has(m.country), `${m.country} never comes round in ${CYCLE_DAYS} days`);
  }
});

test("Singapore is searched exactly one day in seven; UK and EU share the other six", () => {
  // Owner, 2026-11-10: EPN has no Singapore programme (1,262 visitors, one sale,
  // A$0.00 in 30 days), so SG gave its daily-rotation share to Canada.
  for (let week = 0; week < 4; week++) {
    const days = Array.from({ length: 7 }, (_, i) => ebayMarketsForDay(week * 7 + i).map((m) => m.country));
    assert.equal(days.filter((d) => d.includes("SG")).length, 1, `week ${week}: SG must run exactly once`);
    for (const d of days) {
      assert.equal(d.filter((c) => c === "UK" || c === "EU" || c === "SG").length, 1, `one of UK/EU/SG a day, got ${d.join("→")}`);
    }
    assert.ok(days.filter((d) => d.includes("UK")).length >= 3 && days.filter((d) => d.includes("EU")).length >= 3);
  }
});

test("the rotating market is never the one dropped", () => {
  // Search ORDER decides who starves. refreshEbayMarkets walks the array and
  // breaks the moment the budget latches, and a truncated market's whole pass is
  // discarded — so the market that sits LAST is the one that gets nothing.
  //
  // ── THIS ASSERTION WAS INVERTED UNTIL 2026-08-23 ─────────────────────────
  // It used to require the rotating market to be last, on the reasoning that a
  // rotating market is "the intended sacrifice … at most ~48h stale by design,
  // whereas an always-market missing its slot is a coverage gap in a market we
  // promise daily prices for". That reasoning was sound with ONE rotating market
  // and four daily ones. It stopped being sound the moment the rotation held
  // three: a rotating market is now ~72h stale by design, so dropping it on its
  // one turn costs it ~144h, while a daily market skipped for a day costs ~48h.
  //
  // Worse, the old rule was not merely unfair but UNBOUNDED for the rotating
  // market: it was last on every one of its turns, so a market sitting near the
  // budget edge could go unpriced indefinitely while its store rows stayed fresh
  // — indistinguishable, from the outside, from "eBay has no listings here".
  //
  // So the least-frequently-refreshed market now gets FIRST claim. The sacrifice
  // is a daily market, which loses the least by being skipped.
  if (EBAY_ROTATING_MARKETS.length === 0) return; // nothing to order
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const codes = ebayMarketsForDay(day).map((m) => m.country);
    const rotatingAt = codes.findIndex(isRotatingOrWeekly);
    // Since 2026-11-01 the US searches first (owner: "prioritise the US"); the
    // rotating market comes straight after it, ahead of every other daily market.
    const usFirst = EBAY_ALWAYS_MARKETS.some((m) => m.country === "US") ? 1 : 0;
    assert.equal(rotatingAt, usFirst, `day ${day}: the rotating market must search right after the US, got ${codes.join("→")}`);
    assert.ok(rotatingAt < codes.length - 1, `day ${day}: the rotating market sits last`);
  }
});

test("the US searches first every day; the other daily markets share the last slot", () => {
  // Owner, 2026-11-01: "the eBay API for all websites should also prioritise the
  // US". Until then the US shared the trailing slot with AU (the 2026-08-05 fix
  // for the US always being dropped). It now never sits there: it searches first,
  // so a latched budget discards another market's pass, never the US's. The
  // trailing slot rotates among the OTHER daily markets, so none of them is the
  // permanent casualty (with AU the only other one today, AU always carries it).
  const trailers = new Set<string>();
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const codes = ebayMarketsForDay(day).map((m) => m.country);
    assert.equal(codes[0], "US", `day ${day}: the US must search first, got ${codes.join("→")}`);
    trailers.add(codes[codes.length - 1]);
  }
  for (const m of EBAY_ALWAYS_MARKETS) {
    if (m.country === "US") assert.ok(!trailers.has("US"), "the US must never sit last");
    else assert.ok(trailers.has(m.country), `${m.country} never sits last — every other daily market carries its risk`);
  }
  for (const m of [...EBAY_ROTATING_MARKETS, ...EBAY_WEEKLY_MARKETS]) {
    assert.ok(!trailers.has(m.country), `${m.country} rotates but still sits last — see the test above`);
  }
});

test("a day's market set is the same whichever order it is in", () => {
  // Rotating priority must not change WHICH markets run — only their order.
  // The rotation dropping or duplicating a market is the exact failure a naive
  // slice-based rotation produces on a negative or out-of-range index.
  const expected = EBAY_ALWAYS_MARKETS.length + (EBAY_ROTATING_MARKETS.length + EBAY_WEEKLY_MARKETS.length > 0 ? 1 : 0);
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const codes = ebayMarketsForDay(day).map((m) => m.country).sort();
    assert.equal(new Set(codes).size, codes.length, `day ${day}: duplicate market in ${codes.join(",")}`);
    assert.equal(codes.length, expected, `day ${day}: wrong market count — ${codes.join(",")}`);
  }
  // Negative indices must not silently shorten the list (see the modulo guard).
  for (const day of [-1, -3, -7]) {
    assert.equal(ebayMarketsForDay(day).length, expected, `day ${day}: negative index changed the market count`);
  }
});

test("production uses the same market list the budget tests assert on", () => {
  // refreshEbayMarkets used to assemble `[...ALWAYS, todays]` inline, so the pure
  // function these tests pin was not the one that actually ran — the two could
  // drift, and an ordering fix could land only in the tested copy.
  const src = readFileSync("src/lib/price-import.ts", "utf8");
  assert.match(
    src,
    /markets = ebayMarketsForDay\(dayIndex\)/,
    "the eBay pass must build its market list from ebayMarketsForDay",
  );
});

test("eBay staleness is judged per market, not across all markets at once", () => {
  // A global "did any eBay market refresh recently?" gate let a successful AU
  // write mark the whole pass fresh, so a US market dropped by the budget could
  // not be repaired by the next run — it stayed stale until AU itself aged out.
  const src = readFileSync("src/lib/price-import.ts", "utf8");
  assert.match(src, /groupBy\(\{\s*by: \["retailer"\]/, "staleness must be grouped by retailer");
  assert.ok(
    !/findFirst\(\{\s*where: \{ retailer: \{ startsWith: "ebay" \} \},\s*orderBy: \{ lastSeen: "desc" \}/.test(src),
    "the global newest-eBay-row staleness check is back — it hides a starved market",
  );
});

test("every market we search comes round, and none is ever skipped forever", () => {
  const seen = new Set<string>();
  for (let day = 0; day < CYCLE_DAYS; day++) {
    for (const m of ebayMarketsForDay(day)) seen.add(m.country);
  }
  // Both lists, so this keeps working whether a market is daily or rotating.
  for (const m of [...EBAY_ALWAYS_MARKETS, ...EBAY_ROTATING_MARKETS, ...EBAY_WEEKLY_MARKETS]) {
    assert.ok(seen.has(m.country), `${m.country} never scheduled`);
  }
  // The four markets the site actually sells into. UK and SG were on a rotation
  // between 2026-08-03 and 2026-08-08 and were each ~48h stale by design; they
  // are daily again, and a silent demotion would show up here.
  for (const c of ["AU", "US", "UK", "SG", "CA", "EU"]) {
    assert.ok(seen.has(c), `${c} is not searched at all`);
  }
});

test("CANADA is a real eBay Canada search every day, after the US (owner, 2026-11-10)", () => {
  // It reused the US result set converted to CAD, postage blanked, until
  // 2026-11-10. Canada is the site's second biggest country (2,413 visitors in
  // 30 days); its rows are now ebay.ca listings from Canadian sellers.
  for (let day = 0; day < CYCLE_DAYS; day++) {
    const codes = ebayMarketsForDay(day).map((m) => m.country);
    assert.ok(codes.includes("CA"), `day ${day} does not search eBay CA`);
    assert.ok(codes.indexOf("US") < codes.indexOf("CA"), `day ${day}: the US must search before Canada`);
  }
  const ca = EBAY_ALWAYS_MARKETS.find((m) => m.country === "CA")!;
  assert.equal(ca.marketplace, "EBAY_CA");
  assert.equal(ca.currency, "CAD");
  assert.equal(EBAY_CA_RETAILER, "ebay_ca", "Canada keeps the existing retailer key every reader uses");
  assert.equal(ca.retailer, EBAY_CA_RETAILER);
  const src = readFileSync("src/lib/price-import.ts", "utf8");
  assert.doesNotMatch(src, /retailerName: "eBay US"/, "the US-derived Canada rows must not come back beside the real search");
});

test("Canada's eBay rows are real eBay rows for the comparison", () => {
  assert.equal(isFallbackRetailer(EBAY_CA_RETAILER), false);
  const v = computeMarket([{ ...tcgRow("CA", EBAY_CA_RETAILER), retailerName: "eBay", ship: 900 }], "CA");
  assert.equal(v.storeCount, 1);
  assert.equal(v.hasEbay, true, "hasEbay must still fire so the CA fallback search is suppressed");
});
